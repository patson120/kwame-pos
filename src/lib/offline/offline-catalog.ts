import type { OfflineProductRow } from "@/lib/offline/offline-types";
import { normalizePosSearchTerm } from "@/lib/pos-query";
import type { PosCatalogPage, PosSearchMatchMode } from "@/lib/pos-types";

/**
 * Recherche **locale** dans le catalogue mis en cache — `D7`, `FCT-302`.
 *
 * ## Les règles sont **celles du serveur**
 *
 * La recherche hors ligne applique **exactement** les mêmes règles que la
 * recherche en base (`src/server/sales/catalog.ts`) :
 *
 * | Étape | Règle | Mode |
 * | :--- | :--- | :--- |
 * | 1 | **code-barres exact** (le filtre catégorie est ignoré) | `barcode` |
 * | 2 | aucune recherche → tous les produits de la catégorie | `all` |
 * | 3 | **préfixe** du nom (insensible à la casse) | `prefix` |
 * | 4 | **contient** le nom **ou** le code-barres | `contains` |
 *
 * Le terme est **normalisé** par la même fonction que le serveur
 * (`normalizePosSearchTerm`) : les jokers SQL (`%`, `_`) sont retirés et la
 * longueur est bornée (`POS_SEARCH_MAX_LENGTH`).
 *
 * ## Le tri est **le tri du serveur**
 *
 * Le serveur trie par `name` croissant ; la base locale est en
 * collation `C` (ordre des octets UTF-8). La comparaison porte donc sur les
 * **unités de code** des chaînes, qui reproduisent cet ordre.
 */

/**
 * Requête de recherche **locale** — `D7`.
 */
export interface OfflineCatalogQuery {
  /** Recherche libre (nom ou code-barres). */
  readonly search: string;
  /** Catégorie filtrée (`null` = toutes). */
  readonly categoryId: string | null;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page (24 — `POS_PAGE_SIZE`). */
  readonly pageSize: number;
}

/**
 * Compare deux noms de produit — tri du serveur (collation `C`).
 *
 * @param left Premier nom.
 * @param right Second nom.
 * @returns Un nombre négatif, nul ou positif.
 */
function compareProductNames(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

/**
 * Applique le **filtre catégorie** — `D7`.
 *
 * @param product Produit concerné.
 * @param categoryId Catégorie filtrée (`null` = toutes).
 * @returns `true` si le produit appartient à la catégorie.
 */
function matchesCategory(
  product: OfflineProductRow,
  categoryId: string | null,
): boolean {
  return categoryId === null || product.categoryId === categoryId;
}

/**
 * Pagine un ensemble de produits — `D7`.
 *
 * La page demandée est **ramenée** sur la dernière page disponibles : le
 * compteur « X produits » et la pagination restent donc cohérents, comme
 * côté serveur.
 *
 * @param rows Produits correspondants.
 * @param query Requête (page et taille de page).
 * @param matchMode Mode de correspondance appliqué.
 * @returns La page de produits et ses métadonnées.
 */
function paginateOfflineProducts(
  rows: readonly OfflineProductRow[],
  query: OfflineCatalogQuery,
  matchMode: PosSearchMatchMode,
): PosCatalogPage {
  const sorted = [...rows].sort((left, right) =>
    compareProductNames(left.name, right.name),
  );

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize));
  const currentPage = Math.min(Math.max(1, Math.trunc(query.page)), pageCount);
  const offset = (currentPage - 1) * query.pageSize;

  return {
    items: sorted.slice(offset, offset + query.pageSize),
    total,
    page: currentPage,
    pageCount,
    matchMode,
  };
}

/**
 * Cherche un produit dans le **catalogue local** — `D7`.
 *
 * @param products Catalogue local (complet).
 * @param query Requête de recherche.
 * @returns La page de produits et ses métadonnées.
 */
export function searchOfflineCatalog(
  products: readonly OfflineProductRow[],
  query: OfflineCatalogQuery,
): PosCatalogPage {
  const term = normalizePosSearchTerm(query.search);

  /*
   * Étape 1 — le **code-barres exact** : il désigne un produit unique, la
   * correspondance est donc certaine. Le filtre catégorie est ignoré, comme
   * côté serveur : le scan doit toujours aboutir.
   */
  if (term.length > 0) {
    const exact = products.find((product) => product.barcode === term);

    if (exact !== undefined) {
      return {
        items: [exact],
        total: 1,
        page: 1,
        pageCount: 1,
        matchMode: "barcode",
      };
    }
  }

  /* Étape 2 — aucune recherche : tout le catalogue de la catégorie. */
  if (term.length === 0) {
    return paginateOfflineProducts(
      products.filter((product) => matchesCategory(product, query.categoryId)),
      query,
      "all",
    );
  }

  const lowered = term.toLowerCase();

  /* Étape 3 — le **préfixe** du nom. */
  const prefixed = products.filter(
    (product) =>
      matchesCategory(product, query.categoryId) &&
      product.name.toLowerCase().startsWith(lowered),
  );

  if (prefixed.length > 0) {
    return paginateOfflineProducts(prefixed, query, "prefix");
  }

  /* Étape 4 — le repli « contient », sur le nom **ou** le code-barres. */
  const contained = products.filter(
    (product) =>
      matchesCategory(product, query.categoryId) &&
      (product.name.toLowerCase().includes(lowered) ||
        (product.barcode ?? "").toLowerCase().includes(lowered)),
  );

  return paginateOfflineProducts(contained, query, "contains");
}
