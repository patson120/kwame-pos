"use client";

import { isOfflineCatalogFresh } from "@/lib/offline/offline-freshness";
import {
  OFFLINE_META_CATALOG_SYNCED_AT,
  OFFLINE_META_CATALOG_TOTAL,
  OFFLINE_META_SHOP,
} from "@/lib/offline/offline-schema";
import { getOfflineStore } from "@/lib/offline/offline-database";
import {
  readOfflineMetaValue,
  replaceOfflineRows,
  writeOfflineMetaValue,
} from "@/lib/offline/offline-store";
import type {
  OfflineCategoryRow,
  OfflineCustomerRow,
  OfflineProductRow,
  OfflineShopInfo,
} from "@/lib/offline/offline-types";
import {
  downloadOfflineCatalogAction,
  downloadOfflineCustomersAction,
} from "@/server/offline/actions";

/**
 * Téléchargement du **catalogue local** — `D4`, `D5`, `FCT-902`.
 *
 * ## Le catalogue est **complet**
 *
 * `FCT-902` exige que le catalogue produits, les clients et les ventes
 * fonctionnent **100 % hors ligne** : le cache local contient donc **tout** le
 * catalogue et **tous** les clients (`D4`).
 *
 * ## Le téléchargement est **conditionné à la fraîcheur** (`D5`)
 *
 * Le catalogue n'est retéléchargé que s'il est **absent** ou **périmé** de
 * plus de **24 heures**. La date du dernier téléchargement est portée par la
 * table `meta` : aucun téléchargement n'est donc déclenché à chaque
 * ouverture de l'écran.
 *
 * ## Le téléchargement se fait **par lots**
 *
 * Le catalogue et le carnet clients sont lus par lots : aucune requête ne
 * porte sur l'ensemble du catalogue, et le poste n'attend jamais un lot
 * énorme.
 *
 * ## Un téléchargement **incomplet** ne remplace rien
 *
 * Un lot qui échoue interrompt le téléchargement : le cache **existant** est
 * alors **conservé** tel quel, et la date de fraîcheur **n'est pas** mise à
 * jour — le poste retentera donc au prochain montage. Un cache **partiel**
 * (par exemple un carnet clients interrompu au milieu) ne peut donc jamais
 * remplacer un cache **complet** : le poste ne perd jamais l'accès à des
 * articles ou à des clients qu'il connaissait.
 *
 * ## Le **total local** suit toujours la table (`FCT-902`)
 *
 * `catalog.total` est réécrit **dès** l'écriture du catalogue produits :
 * la table `products` et la table `meta` ne peuvent donc jamais se
 * contredire, et l'écart « cache partiel » ne peut plus produire un message
 * trompeur. La date de fraîcheur, elle, reste conditionnée à la complétude
 * du téléchargement.
 */

/**
 * Nombre maximal de lots téléchargés — garde-fou.
 *
 * La boucle de téléchargement s'arrête sur le dernier lot annoncé par le
 * serveur ; ce plafond est une **filet de sécurité** contre une réponse
 * incohérente.
 */
const MAX_DOWNLOAD_BATCHES = 1000;

/**
 * Télécharge (ou retélécharge) le catalogue et le carnet clients — `D4`,
 * `D5`.
 *
 * @param options Options — `force` retélécharge même si le cache est frais.
 * @returns `true` si le catalogue a été rafraîchi, `false` sinon.
 */
export async function refreshOfflineCatalog(
  options: { readonly force?: boolean } = {},
): Promise<boolean> {
  const store = await getOfflineStore();
  const syncedAt = await readOfflineMetaValue<string>(
    store,
    OFFLINE_META_CATALOG_SYNCED_AT,
  );

  if (
    options.force !== true &&
    isOfflineCatalogFresh(syncedAt, Date.now())
  ) {
    return false;
  }

  const products: OfflineProductRow[] = [];
  const categories: OfflineCategoryRow[] = [];
  let shop: OfflineShopInfo = {
    shopName: null,
    shopArea: null,
    shopPhone: null,
  };

  let page = 1;
  let hasMore = true;

  while (hasMore && page <= MAX_DOWNLOAD_BATCHES) {
    const result = await downloadOfflineCatalogAction(page);

    if (!result.ok) {
      return false;
    }

    products.push(...result.data.products);
    shop = result.data.shop;

    if (page === 1) {
      categories.push(...result.data.categories);
    }

    hasMore = result.data.hasMore;
    page += 1;
  }

  await replaceOfflineRows(store.products, products, (product) => product.id);
  await replaceOfflineRows(store.categories, categories, (category) => category.id);

  /*
   * Le **total local** est réécrit **systématiquement**, dès que le
   * catalogue produits est écrit (`FCT-902`).
   *
   * Sans cette écriture, la table `products` et la table `meta` finissent par
   * se contredire : un téléchargement interrompu après l'écriture des
   * produits laissait un `catalog.total` **périmé** (ou absent), et l'écran
   * pouvait alors annoncer un catalogue de « 0 produit » alors que la base
   * locale en contenait — un **message trompeur** pour le caissier. Le total
   * suit donc **toujours** le contenu réel de la table.
   */
  await writeOfflineMetaValue(store, OFFLINE_META_CATALOG_TOTAL, products.length);

  const customers: OfflineCustomerRow[] = [];
  let customerPage = 1;
  let hasMoreCustomers = true;
  let customersComplete = true;

  while (hasMoreCustomers && customerPage <= MAX_DOWNLOAD_BATCHES) {
    const result = await downloadOfflineCustomersAction(customerPage);

    if (!result.ok) {
      /*
       * Le carnet clients n'a pas pu être téléchargé **en entier** : le
       * cache existant est conservé (un carnet partiel ferait perdre des
       * clients au poste), et la fraîcheur n'est pas enregistrée.
       */
      customersComplete = false;
      break;
    }

    customers.push(...result.data.customers);

    hasMoreCustomers = result.data.hasMore;
    customerPage += 1;
  }

  if (customersComplete) {
    await replaceOfflineRows(store.customers, customers, (customer) => customer.id);
  }

  /*
   * La date de fraîcheur n'est écrite que si **tout** a été téléchargé : le
   * poste retente donc au prochain montage si le carnet clients a échoué.
   */
  if (!customersComplete) {
    return false;
  }

  await writeOfflineMetaValue(store, OFFLINE_META_CATALOG_SYNCED_AT, new Date().toISOString());
  await writeOfflineMetaValue(store, OFFLINE_META_SHOP, shop);

  return true;
}
