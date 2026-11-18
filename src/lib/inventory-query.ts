import {
  DEFAULT_PRODUCT_SORT,
  isProductSortKey,
  isProductStockFilter,
  type ProductSortKey,
  type ProductStockFilter,
} from "@/lib/product-options";

/**
 * Lecture et écriture de l'état de recherche du catalogue produit —
 * `FCT-501`.
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il
 * est donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`page.tsx`) : les paramètres d'URL sont interprétés en
 *   une requête de lecture ;
 * - côté **client** (`product-filters.tsx`) : les mêmes paramètres sont
 *   réécrits dans l'URL lors d'un changement de filtre.
 *
 * L'état du catalogue vit donc **dans l'URL** : la liste est partageable,
 * rechargeable, et le serveur reste la seule source de vérité du filtrage.
 */

/** Taille de page du catalogue produit. */
export const INVENTORY_PAGE_SIZE = 20;

/** État de recherche du catalogue produit. */
export interface InventoryQueryState {
  /** Recherche libre (nom ou code-barres). */
  readonly search: string;
  /** Catégorie filtrée (`null` = toutes). */
  readonly categoryId: string | null;
  /** Filtre de stock (`RG-003`). */
  readonly stockFilter: ProductStockFilter;
  /** Clé de tri. */
  readonly sort: ProductSortKey;
  /** Page demandée (1-based). */
  readonly page: number;
}

/**
 * Lit la première valeur d'un paramètre d'URL.
 *
 * @param value Valeur brute du paramètre.
 * @returns La première valeur, ou `null`.
 */
function firstValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

/**
 * Interprète les paramètres d'URL de l'écran `/inventory`.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de recherche correspondant.
 */
export function parseInventoryQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): InventoryQueryState {
  const rawSearch = firstValue(searchParams["q"]) ?? "";
  const search = rawSearch.trim().slice(0, 120);

  const rawCategory = firstValue(searchParams["category"]) ?? "";
  const categoryId = rawCategory.trim().length > 0 ? rawCategory.trim() : null;

  const rawStock = firstValue(searchParams["stock"]) ?? "";
  const stockFilter = isProductStockFilter(rawStock) ? rawStock : "all";

  const rawSort = firstValue(searchParams["sort"]) ?? "";
  const sort = isProductSortKey(rawSort) ? rawSort : DEFAULT_PRODUCT_SORT;

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { search, categoryId, stockFilter, sort, page };
}

/**
 * Construit l'URL de l'écran `/inventory` pour un état de recherche.
 *
 * @param state État de recherche.
 * @returns L'URL correspondante (sans les paramètres par défaut).
 */
export function buildInventoryHref(state: InventoryQueryState): string {
  const params = new URLSearchParams();

  if (state.search.length > 0) {
    params.set("q", state.search);
  }

  if (state.categoryId !== null) {
    params.set("category", state.categoryId);
  }

  if (state.stockFilter !== "all") {
    params.set("stock", state.stockFilter);
  }

  if (state.sort !== DEFAULT_PRODUCT_SORT) {
    params.set("sort", state.sort);
  }

  if (state.page > 1) {
    params.set("page", String(state.page));
  }

  const query = params.toString();

  return query.length > 0 ? `/inventory?${query}` : "/inventory";
}
