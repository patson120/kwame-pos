import {
  DEFAULT_CUSTOMER_DEBT_SORT,
  isCustomerDebtSortKey,
  type CustomerDebtSortKey,
} from "@/lib/customers-types";

/**
 * Lecture et écriture de l'état de recherche de l'écran `/customers` —
 * `FCT-701`, `FCT-703`, `D12`.
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il
 * est donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`page.tsx`) : les paramètres d'URL sont interprétés en
 *   une requête de lecture ;
 * - côté **client** (`customers-manager.tsx`) : les mêmes paramètres sont
 *   réécrits dans l'URL lors d'une frappe ou d'un changement de tri.
 *
 * L'état de l'écran vit donc **dans l'URL** : la liste est partageable,
 * rechargeable, et le serveur reste la seule source de vérité du filtrage et
 * de la pagination.
 */

/** Longueur **maximale** du terme de recherche. */
export const CUSTOMER_SEARCH_MAX_LENGTH = 120;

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
 * État de recherche de l'écran `/customers`.
 */
export interface CustomersQueryState {
  /** Recherche libre (nom ou téléphone). */
  readonly search: string;
  /** Clé de tri du carnet de dettes. */
  readonly sort: CustomerDebtSortKey;
  /** Page demandée (1-based). */
  readonly page: number;
}

/**
 * Interprète les paramètres d'URL de l'écran `/customers`.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de recherche correspondant.
 */
export function parseCustomersQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): CustomersQueryState {
  const rawSearch = firstValue(searchParams["q"]) ?? "";
  const search = rawSearch.trim().slice(0, CUSTOMER_SEARCH_MAX_LENGTH);

  const rawSort = firstValue(searchParams["sort"]) ?? "";
  const sort = isCustomerDebtSortKey(rawSort)
    ? rawSort
    : DEFAULT_CUSTOMER_DEBT_SORT;

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { search, sort, page };
}

/**
 * Construit l'URL de l'écran `/customers` pour un état de recherche.
 *
 * @param state État de recherche.
 * @returns L'URL correspondante (sans les paramètres par défaut).
 */
export function buildCustomersHref(state: CustomersQueryState): string {
  const params = new URLSearchParams();

  if (state.search.length > 0) {
    params.set("q", state.search);
  }

  if (state.sort !== DEFAULT_CUSTOMER_DEBT_SORT) {
    params.set("sort", state.sort);
  }

  if (state.page > 1) {
    params.set("page", String(state.page));
  }

  const query = params.toString();

  return query.length > 0 ? `/customers?${query}` : "/customers";
}
