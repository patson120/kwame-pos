import {
  isMovementType,
  type MovementTypeKey,
} from "@/lib/movement-types";

/**
 * Lecture et écriture de l'état de recherche de l'**historique des
 * mouvements** — `FCT-506`.
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il est
 * donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`page.tsx`) : les paramètres d'URL sont interprétés en
 *   une requête de lecture **paginée** ;
 * - côté **client** (`movement-filters.tsx`) : les mêmes paramètres sont
 *   réécrits dans l'URL lors d'un changement de filtre.
 *
 * L'état de l'historique vit donc **dans l'URL** : la liste est partageable,
 * rechargeable, et le serveur reste la seule source de vérité du filtrage.
 *
 * ## Les filtres sont **cumulables** — `FCT-506`
 *
 * Les cinq filtres — **produit**, **recherche** (nom du produit), **type**,
 * **période** (début / fin) — s'appliquent **simultanément** : un mouvement
 * n'est affiché que s'il satisfait **tous** les filtres actifs.
 */

/** Taille de page de l'historique des mouvements. */
export const MOVEMENT_PAGE_SIZE = 20;

/** État de recherche de l'historique des mouvements. */
export interface MovementQueryState {
  /** Produit filtré (`null` = tous les produits). */
  readonly productId: string | null;
  /** Recherche libre sur le nom du produit (vide = aucune recherche). */
  readonly search: string;
  /** Type de mouvement filtré (`null` = tous les types). */
  readonly type: MovementTypeKey | null;
  /** Date de début de période (format `AAAA-MM-JJ`, `null` = aucune borne). */
  readonly from: string | null;
  /** Date de fin de période (format `AAAA-MM-JJ`, `null` = aucune borne). */
  readonly to: string | null;
  /** Page demandée (1-based). */
  readonly page: number;
}

/** Motif d'une date de période saisie. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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
 * Normalise une date de période saisie.
 *
 * @param raw Valeur brute.
 * @returns La date au format `AAAA-MM-JJ`, ou `null` si elle est absente ou
 *          invalide.
 */
function normalizeDate(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }

  const trimmed = raw.trim();

  if (!DATE_PATTERN.test(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split("-");
  const date = new Date(
    Number(year ?? "0"),
    Number(month ?? "0") - 1,
    Number(day ?? "0"),
  );

  // Une date « 31 février » est rejetée : le mois déborde.
  if (
    date.getFullYear() !== Number(year ?? "0") ||
    date.getMonth() !== Number(month ?? "0") - 1 ||
    date.getDate() !== Number(day ?? "0")
  ) {
    return null;
  }

  return trimmed;
}

/**
 * Interprète les paramètres d'URL de l'écran `/inventory/movements`.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de recherche correspondant.
 */
export function parseMovementQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): MovementQueryState {
  const rawProduct = firstValue(searchParams["product"]) ?? "";
  const productId = rawProduct.trim().length > 0 ? rawProduct.trim() : null;

  const rawSearch = firstValue(searchParams["q"]) ?? "";
  const search = rawSearch.trim();

  // Le type est **revalidé** avant d'atteindre la base : une valeur inconnue
  // (ou absente) est lue comme « pas de filtre » (`NFR-03`).
  const rawType = (firstValue(searchParams["type"]) ?? "").trim();
  const type = isMovementType(rawType) ? rawType : null;

  const from = normalizeDate(firstValue(searchParams["from"]));
  const to = normalizeDate(firstValue(searchParams["to"]));

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { productId, search, type, from, to, page };
}

/**
 * Borne de période de l'historique des mouvements.
 */
export interface MovementDateRange {
  /** Début de période (minuit local inclus), `null` si aucune borne. */
  readonly from: Date | null;
  /** Fin de période (fin de journée incluse), `null` si aucune borne. */
  readonly to: Date | null;
}

/**
 * Convertit l'état de recherche en bornes de dates exploitables par la base.
 *
 * La borne de fin couvre **toute la journée** : un mouvement écrit à 23 h 50
 * le 12 doit rester visible lorsque la période s'arrête au 12.
 *
 * @param state État de recherche.
 * @returns Les bornes de période.
 */
export function toMovementDateRange(
  state: MovementQueryState,
): MovementDateRange {
  const toBoundary = (value: string | null, endOfDay: boolean): Date | null => {
    if (value === null) {
      return null;
    }

    const [year, month, day] = value.split("-");

    return new Date(
      Number(year ?? "0"),
      Number(month ?? "0") - 1,
      Number(day ?? "0"),
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    );
  };

  return {
    from: toBoundary(state.from, false),
    to: toBoundary(state.to, true),
  };
}

/**
 * Construit l'URL de l'historique des mouvements pour un état de recherche.
 *
 * @param state État de recherche.
 * @returns L'URL correspondante (sans les paramètres par défaut).
 */
export function buildMovementHref(state: MovementQueryState): string {
  const params = new URLSearchParams();

  if (state.productId !== null) {
    params.set("product", state.productId);
  }

  if (state.search.length > 0) {
    params.set("q", state.search);
  }

  if (state.type !== null) {
    params.set("type", state.type);
  }

  if (state.from !== null) {
    params.set("from", state.from);
  }

  if (state.to !== null) {
    params.set("to", state.to);
  }

  if (state.page > 1) {
    params.set("page", String(state.page));
  }

  const query = params.toString();

  return query.length > 0 ? `/inventory/movements?${query}` : "/inventory/movements";
}
