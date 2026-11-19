/**
 * Lecture et écriture de l'état de recherche de la grille du terminal POS —
 * `FCT-302`.
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il
 * est donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`src/app/(pos)/pos/page.tsx`) : les paramètres d'URL
 *   sont interprétés en une requête de lecture ;
 * - côté **client** (`src/components/pos/pos-terminal.tsx`) : les mêmes
 *   paramètres sont réécrits dans l'URL lors d'une frappe ou d'un changement
 *   de filtre.
 *
 * L'état de la grille vit donc **dans l'URL** : la liste est partageable,
 * rechargeable, et le serveur reste la seule source de vérité du filtrage
 * (même approche que le catalogue produit, `src/lib/inventory-query.ts`).
 */

/**
 * Taille de page de la grille produits.
 *
 * Le nombre de tuiles **rendues** est borné par cette valeur : c'est le
 * principal levier de la fluidité de la grille (`CTX-08`, 60 FPS). Sur
 * téléphone, une page de 24 tuiles tient en deux à trois écrans défilables ;
 * au-delà, le coût de composition devient inutilement élevé pour un prix que
 * l'utilisateur ne lit pas.
 */
export const POS_PAGE_SIZE = 24;

/**
 * Longueur maximale du terme de recherche (URL et base).
 *
 * Un terme plus long n'apporte rien : il est tronqué, ce qui borne aussi le
 * coût de la requête.
 */
export const POS_SEARCH_MAX_LENGTH = 120;

/**
 * État de recherche de la grille produits.
 */
export interface PosQueryState {
  /** Recherche libre (nom ou code-barres). */
  readonly search: string;
  /** Catégorie filtrée (`null` = toutes). */
  readonly categoryId: string | null;
  /** Page demandée (1-based). */
  readonly page: number;
}

/**
 * Jokers d'une recherche `LIKE` / `ILIKE` (`%` et `_`).
 *
 * Un terme de recherche est **littéral** : il doit être cherché tel quel.
 * Or `%` et `_` sont des jokers SQL — un terme qui les contient chercherait un
 * motif et non une chaîne. Ils sont donc retirés **à la source**, une seule
 * fois, avant tout rendu de requête.
 */
const LIKE_WILDCARDS_PATTERN = /[%_]/g;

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
 * Normalise le terme de recherche — `FCT-302`.
 *
 * - les espaces de début et de fin sont retirés ;
 * - les jokers SQL (`%`, `_`) sont retirés : le terme est cherché
 *   **literalement** ;
 * - la longueur est bornée.
 *
 * @param value Terme de recherche brut.
 * @returns Le terme normalisé.
 */
export function normalizePosSearchTerm(value: string): string {
  return value
    .trim()
    .replace(LIKE_WILDCARDS_PATTERN, "")
    .slice(0, POS_SEARCH_MAX_LENGTH);
}

/**
 * Interprète les paramètres d'URL de l'écran `/pos`.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de recherche correspondant.
 */
export function parsePosQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): PosQueryState {
  const rawSearch = firstValue(searchParams["q"]) ?? "";
  const search = rawSearch.trim().slice(0, POS_SEARCH_MAX_LENGTH);

  const rawCategory = firstValue(searchParams["category"]) ?? "";
  const categoryId = rawCategory.trim().length > 0 ? rawCategory.trim() : null;

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { search, categoryId, page };
}

/**
 * Construit l'URL de l'écran `/pos` pour un état de recherche.
 *
 * @param state État de recherche.
 * @returns L'URL correspondante (sans les paramètres par défaut).
 */
export function buildPosHref(state: PosQueryState): string {
  const params = new URLSearchParams();

  if (state.search.length > 0) {
    params.set("q", state.search);
  }

  if (state.categoryId !== null) {
    params.set("category", state.categoryId);
  }

  if (state.page > 1) {
    params.set("page", String(state.page));
  }

  const query = params.toString();

  return query.length > 0 ? `/pos?${query}` : "/pos";
}
