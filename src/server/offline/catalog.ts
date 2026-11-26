import type { Locale } from "@/i18n/config";
import { OFFLINE_CATALOG_BATCH_SIZE } from "@/lib/offline/offline-schema";
import type {
  OfflineCustomerRow,
  OfflineShopInfo,
} from "@/lib/offline/offline-types";
import type { PosCategoryOption, PosProductTile } from "@/lib/pos-types";
import { listCustomers } from "@/server/customers/service";
import { listPosCategories, listPosProducts } from "@/server/sales/catalog";
import { getShopSettings } from "@/server/settings/service";

/**
 * Lecture du **catalogue complet** pour la base locale — `D4`.
 *
 * ## Aucune requête Prisma n'est dupliquée
 *
 * Le catalogue est lu par les **fonctions existantes** du terminal :
 * `listPosProducts` (grille produits, pagination déjà en place) et
 * `listPosCategories` (filtre catégorie). Le carnet clients est lu par
 * `listCustomers` (carnet `P4.1`), et les paramètres de la boutique par
 * `getShopSettings`.
 *
 * ## Le téléchargement se fait **par lots**
 *
 * Le catalogue est lu par pages de {@link OFFLINE_CATALOG_BATCH_SIZE}
 * produits : aucune requête ne porte donc sur l'ensemble du catalogue, et le
 * poste n'attend jamais un lot énorme.
 *
 * ## Les montants restent des **chaînes décimales**
 *
 * Les fonctions de lecture renvoient déjà des prix sérialisés en chaîne
 * décimale exacte (`RG-014`) : le cache local les reçoit donc sans
 * conversion.
 */

/**
 * Lot de **catalogue** destined à la base locale — `D4`.
 */
export interface OfflineCatalogBatch {
  /** Produits du lot. */
  readonly products: readonly PosProductTile[];
  /**
   * Catégories du catalogue.
   *
   * Elles ne sont jointes qu'au **premier** lot : elles sont peu nombreuses
   * et ne changent pas d'un lot à l'autre.
   */
  readonly categories: readonly PosCategoryOption[];
  /** Nombre total de produits du catalogue. */
  readonly total: number;
  /** Rang du lot (1-based). */
  readonly page: number;
  /** Nombre total de lots. */
  readonly pageCount: number;
  /** `true` s'il reste des lots à télécharger. */
  readonly hasMore: boolean;
  /** Paramètres de la boutique (reçu hors ligne) — `D13`. */
  readonly shop: OfflineShopInfo;
}

/**
 * Lot de **clients** destiné à la base locale — `D4`, `D14`.
 */
export interface OfflineCustomerBatch {
  /** Clients du lot. */
  readonly customers: readonly OfflineCustomerRow[];
  /** Nombre total de clients. */
  readonly total: number;
  /** Rang du lot (1-based). */
  readonly page: number;
  /** Nombre total de lots. */
  readonly pageCount: number;
  /** `true` s'il reste des lots à télécharger. */
  readonly hasMore: boolean;
}

/**
 * Lit un **lot du catalogue** — `D4`.
 *
 * @param page Rang du lot (1-based).
 * @param locale Locale active — résout le libellé de catégorie (`I18N-04`).
 * @returns Le lot, avec ses métadonnées.
 */
export async function readOfflineCatalogBatch(
  page: number,
  locale: Locale,
): Promise<OfflineCatalogBatch> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1;

  const [catalog, settings] = await Promise.all([
    listPosProducts({
      search: "",
      categoryId: null,
      page: safePage,
      pageSize: OFFLINE_CATALOG_BATCH_SIZE,
      locale,
    }),
    getShopSettings(),
  ]);

  /*
   * Les catégories ne sont jointes qu'au **premier** lot : les suivantes ne
   * porteraient que les mêmes lignes.
   */
  const categories =
    safePage === 1 ? await listPosCategories(locale) : [];

  return {
    products: catalog.items,
    categories,
    total: catalog.total,
    page: catalog.page,
    pageCount: catalog.pageCount,
    hasMore: catalog.page < catalog.pageCount,
    shop: {
      shopName: settings.shopName,
      shopArea: settings.shopArea,
      shopPhone: settings.shopPhone,
    },
  };
}

/**
 * Lit un **lot de clients** — `D4`, `D14`.
 *
 * @param page Rang du lot (1-based).
 * @returns Le lot, avec ses métadonnées.
 */
export async function readOfflineCustomerBatch(
  page: number,
): Promise<OfflineCustomerBatch> {
  const safePage = Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1;

  const customers = await listCustomers({
    search: "",
    page: safePage,
    pageSize: OFFLINE_CATALOG_BATCH_SIZE,
  });

  return {
    customers: customers.items.map((customer) => ({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      creditLimit: customer.creditLimit,
      outstanding: customer.outstanding,
      loyaltyPoints: customer.loyaltyPoints,
    })),
    total: customers.total,
    page: customers.page,
    pageCount: customers.pageCount,
    hasMore: customers.page < customers.pageCount,
  };
}
