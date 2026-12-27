import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ExpiryAlertPanel } from "@/components/inventory/expiry-alert-panel";
import { InventoryKpiRow } from "@/components/inventory/inventory-kpi";
import { InventoryManager } from "@/components/inventory/inventory-manager";
import { StockOperations } from "@/components/inventory/stock-operations";
import { defaultLocale, isLocale } from "@/i18n/config";
import { INVENTORY_PAGE_SIZE, parseInventoryQuery } from "@/lib/inventory-query";
import { auth } from "@/server/auth/config";
import { listBatchProductOptions } from "@/server/stock/batches";
import { computeExpiryAlerts } from "@/server/stock/expiry";
import { listPackCandidates } from "@/server/stock/packs";
import {
  listChildCandidates,
  listProductCategories,
  listProducts,
} from "@/server/stock/products";
import { listStocktakeProductOptions } from "@/server/stock/stocktake";

/**
 * Écran du catalogue produit — `FCT-501`, `FCT-502`, `FCT-503`, `RG-003`.
 *
 * ## Rendu dynamique
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base (quels
 * produits existent ?) : le rendu est donc **dynamique**.
 *
 * ## La protection de la route
 *
 * La route `/inventory` est protégée par la permission **`stock`** (§16.11) :
 * c'est le **middleware** (`src/middleware.ts`) qui l'applique, et un profil
 * sans cette permission reçoit une **page 403** (`/unauthorized`). Le
 * contrôle ci-dessous est une **défense en profondeur** : il ne remplace pas
 * le middleware et ne le contourne pas.
 *
 * ## La décomposition carton → détail
 *
 * Le panneau « Cartons et décomposition » (`FCT-503`, `RG-002`) propose
 * la décomposition des **cartons parents** : il affiche le détail associé, la
 * taille du pack, les stocks et le lot qui sera prélevé, puis exécute
 * l'opération — dans **une seule transaction** — après confirmation
 * explicite.
 *
 * ## Les lots : alerte J-30, réception et pertes
 *
 * L'écran porte trois panneaux dédiés aux **lots** :
 *
 * - « Alertes de péremption (J-30) » (`RG-007`) : les lots non soldés dont la
 *   péremption tombe dans les 30 jours, avec le **J-J** exact et la
 *   **suggestion de remise** ;
 * - « Réception de lot » (`RG-005`, `FCT-505`) : entrée d'un lot avec son
 *   numéro et sa date de péremption ;
 * - « Sorties par perte » (`RG-004`, `FCT-504`) : pertes **typées** et
 *   **valorisées au prix d'achat**, avec motif obligatoire.
 *
 * Tous les calculs (délai restant, suggestion de remise) sont effectués
 * **côté serveur** : le client ne redérive rien.
 *
 * ## Le filtrage et le tri sont faits par le serveur
 *
 * L'état de recherche vit dans l'**URL** (`?q=…&category=…&stock=…&sort=…
 * page=…`) : il est interprété ici, puis appliqué **en base**. Le client ne
 * reçoit jamais le catalogue complet, mais **une page** de produits — le
 * tri par rentabilité est lui aussi calculé par PostgreSQL (`FCT-501`).
 *
 * ## Les écritures passent par des Server Actions
 *
 * La page ne fait **que lire**. La création, la modification, la suppression
 * et la décomposition sont des **Server Actions**
 * (`src/server/stock/actions.ts`), appelées depuis les composants clients
 * (`NFR-03`).
 *
 * ## La structure de l'écran (`CDC v2.32` § 4.3)
 *
 * L'écran est hiérarchisé en quatre temps : le **titre** (`type-title`), les
 * **indicateurs** (tuiles KPI — produits, ruptures, stock limite), la rangée
 * des **opérations de stock**, puis le **catalogue**, qui porte l'**action
 * primaire** de l'écran (« Nouveau produit »).
 *
 * ## Les opérations de stock sont **en tête**
 *
 * Le produit n'a **pas** de champ « stock » (`FCT-502`) : le stock entre par
 * un **mouvement**. Les quatre opérations — réception de lot, sortie par
 * perte, inventaire physique, décomposition de carton — sont donc portées par
 * une **rangée d'actions secondaires** en tête d'écran : chacune ouvre sa
 * boîte de dialogue, où le formulaire est rendu. Elles sont **atteignables
 * sans faire défiler** le catalogue paginé, ce qui était le défaut reproché
 * (« je ne vois pas le champ qui permet d'entrer du stock »).
 *
 * Les alertes de péremption (`RG-007`) restent, elles, **en bas** de l'écran :
 * elles sont **lues**, pas actionnées.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface InventoryPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Écran du catalogue produit.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function InventoryPage({
  searchParams,
}: InventoryPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/inventory");
  }

  // Défense en profondeur : le middleware exige déjà la permission `stock`
  // sur `/inventory` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("stock")) {
    redirect("/unauthorized");
  }

  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;

  const resolvedSearchParams = await searchParams;
  const state = parseInventoryQuery(resolvedSearchParams);

  const [
    result,
    categories,
    childCandidates,
    packs,
    alerts,
    batchProducts,
    stocktakeProducts,
    catalogueTotal,
    outOfStockTotal,
    lowStockTotal,
  ] = await Promise.all([
    listProducts({
      search: state.search,
      categoryId: state.categoryId,
      stockFilter: state.stockFilter,
      sort: state.sort,
      page: state.page,
      pageSize: INVENTORY_PAGE_SIZE,
      locale,
    }),
    listProductCategories(locale),
    listChildCandidates(),
    listPackCandidates(),
    computeExpiryAlerts(),
    listBatchProductOptions(),
    listStocktakeProductOptions(),
    /*
     * Les **indicateurs** de l'écran (`CDC v2.32` § 4.3, pattern « tuile
     * KPI ») sont des chiffres **du catalogue entier** : ils ne dépendent donc
     * **pas** des filtres courants de la liste. Le serveur les compte en base
     * (un simple `count` par filtre) — le client ne recalcule rien.
     */
    listProducts({
      search: "",
      categoryId: null,
      stockFilter: "all",
      sort: "name-asc",
      page: 1,
      pageSize: 1,
      locale,
    }),
    listProducts({
      search: "",
      categoryId: null,
      stockFilter: "out",
      sort: "name-asc",
      page: 1,
      pageSize: 1,
      locale,
    }),
    listProducts({
      search: "",
      categoryId: null,
      stockFilter: "low",
      sort: "name-asc",
      page: 1,
      pageSize: 1,
      locale,
    }),
  ]);

  const t = await getTranslations("products");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      <InventoryKpiRow
        items={[
          {
            label: t("title"),
            value: String(catalogueTotal.total),
          },
          {
            label: t("badges.outOfStock"),
            value: String(outOfStockTotal.total),
            tone: outOfStockTotal.total > 0 ? "destructive" : "success",
          },
          {
            label: t("badges.lowStock"),
            value: String(lowStockTotal.total),
            tone: lowStockTotal.total > 0 ? "warning" : "success",
          },
        ]}
      />

      {/*
        Les **opérations sur le stock** sont portées par la rangée d'actions
        placées en tête d'écran : chacune ouvre sa boîte de dialogue, où le
        formulaire est rendu. Le stock entre par un **mouvement** — le
        produit n'a pas de champ « stock » (`FCT-502`).
      */}
      <StockOperations
        batchProducts={batchProducts}
        stocktakeProducts={stocktakeProducts}
        packs={packs}
      />

      <InventoryManager
        items={result.items}
        total={result.total}
        page={result.page}
        pageCount={result.pageCount}
        state={state}
        categories={categories}
        childCandidates={childCandidates}
        batchProducts={batchProducts}
      />

      {/*
        Les **alertes de péremption** (`RG-007`) restent en bas de l'écran :
        elles sont **lues**, pas actionnées — les gestes qui les traitent sont
        dans les opérations de stock, en tête.
      */}
      <ExpiryAlertPanel alerts={alerts} />
    </section>
  );
}
