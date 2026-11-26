import { isValidCivilDate } from "@/lib/customers-debts";
import { AUDIT_PAGE_SIZE, type AuditFilters } from "@/lib/audit-types";

/**
 * Lecture et écriture de l'état de **filtration** du journal d'audit —
 * `FCT-805`, `SEC-04`, décision `D6` de l'architecte (sous-lot `P4.4`).
 *
 * Module **pur** : il ne contient que des fonctions sans effet de bord. Il
 * est donc utilisé **des deux côtés** :
 *
 * - côté **serveur** (`page.tsx`) : les paramètres d'URL sont interprétés en
 *   filtres **appliqués en base** ;
 * - côté **client** (`audit-filters.tsx`) : les mêmes paramètres sont
 *   réécrits dans l'URL au changement de filtre.
 *
 * L'état du journal vit donc **dans l'URL** : la consultation est
 * partageable, rechargeable, et le serveur reste la seule source de vérité du
 * filtrage et de la pagination (`D6`, `D7`).
 *
 * ## Aucun identifiant ni secret dans l'URL (`D6`)
 *
 * L'URL ne porte que des **identifiants internes** d'utilisateur, des
 * **valeurs d'action** et des **dates** : ni PIN, ni mot de passe, ni donnée
 * d'authentification.
 */

/** Longueur maximale de la valeur d'action retenue dans l'URL. */
export const AUDIT_ACTION_MAX_LENGTH = 120;

/** Longueur maximale de l'identifiant d'utilisateur retenu dans l'URL. */
export const AUDIT_USER_ID_MAX_LENGTH = 64;

/**
 * État de filtration et de pagination du journal.
 */
export interface AuditQueryState {
  /** Identifiant de l'utilisateur filtré (`null` : aucun filtre). */
  readonly userId: string | null;
  /** Action filtrée — valeur exacte de `AuditLog.action`. */
  readonly action: string | null;
  /** Date civile de début (`AAAA-MM-JJ`), incluse. */
  readonly from: string | null;
  /** Date civile de fin (`AAAA-MM-JJ`), incluse. */
  readonly to: string | null;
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
 * Lit une date civile **valide** dans un paramètre d'URL.
 *
 * @param raw Valeur brute du paramètre.
 * @returns La date civile (`AAAA-MM-JJ`), ou `null` si elle est illisible.
 */
function parseCivilDate(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }

  const value = raw.trim();

  return isValidCivilDate(value) ? value : null;
}

/**
 * Interprète les paramètres d'URL du journal d'audit.
 *
 * ## Les bornes sont **inclusives**
 *
 * `from` et `to` sont des **dates civiles** : la borne de fin couvre
 * l'instant **entier** de la journée (`[00 h 00, 24 h 00[` heure
 * camerounaise). C'est le service qui traduit ces dates en instants.
 *
 * ## Les bornes sont **ordonnées**
 *
 * Si la borne de début est postérieure à la borne de fin, elles sont
 * **inversées** : une saisie inversée ne doit pas produire une liste vide
 * silencieuse.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de filtration correspondant.
 */
export function parseAuditQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): AuditQueryState {
  const rawUser = (firstValue(searchParams["user"]) ?? "").trim();
  const userId =
    rawUser.length === 0 ? null : rawUser.slice(0, AUDIT_USER_ID_MAX_LENGTH);

  const rawAction = (firstValue(searchParams["action"]) ?? "").trim();
  const action =
    rawAction.length === 0
      ? null
      : rawAction.slice(0, AUDIT_ACTION_MAX_LENGTH);

  const rawFrom = parseCivilDate(firstValue(searchParams["from"]));
  const rawTo = parseCivilDate(firstValue(searchParams["to"]));

  const [from, to] =
    rawFrom !== null && rawTo !== null && rawFrom > rawTo
      ? [rawTo, rawFrom]
      : [rawFrom, rawTo];

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { userId, action, from, to, page };
}

/**
 * Convertit l'état de l'URL en **filtres** de lecture.
 *
 * @param state État de l'URL.
 * @returns Les filtres correspondants.
 */
export function toAuditFilters(state: AuditQueryState): AuditFilters {
  return {
    userId: state.userId,
    action: state.action,
    from: state.from,
    to: state.to,
  };
}

/**
 * Bornes de la **page** demandée — `D7`.
 */
export interface AuditPageBounds {
  /** Page courante (1-based, bornée au nombre de pages). */
  readonly page: number;
  /** Nombre total de pages (au moins 1). */
  readonly pageCount: number;
  /** Nombre de lignes à sauter. */
  readonly offset: number;
  /** Nombre de lignes à lire. */
  readonly limit: number;
}

/**
 * Calcule les bornes de la page demandée — `D7`.
 *
 * La page est **bornée** au nombre de pages disponibles : demander la page
 * 999 d'un journal de trois pages renvoie la **dernière** page, et non une
 * page vide — un lien périmé ne doit pas laisser l'écran vide.
 *
 * @param total Nombre total d'entrées correspondant aux filtres.
 * @param page Page demandée (1-based).
 * @param pageSize Taille de page.
 * @returns Les bornes de la page.
 */
export function paginateAuditJournal(
  total: number,
  page: number,
  pageSize: number = AUDIT_PAGE_SIZE,
): AuditPageBounds {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeSize = Math.max(1, Math.trunc(pageSize));
  const pageCount = Math.max(1, Math.ceil(safeTotal / safeSize));
  const requested = Math.max(1, Math.trunc(page));
  const bounded = Math.min(requested, pageCount);

  return {
    page: bounded,
    pageCount,
    offset: (bounded - 1) * safeSize,
    limit: safeSize,
  };
}

/**
 * Construit l'URL du journal d'audit pour un état de filtration.
 *
 * Les paramètres **par défaut** ne sont pas écrits : une URL sans filtre
 * reste lisible et partageable telle quelle.
 *
 * @param state État de filtration et de pagination.
 * @returns L'URL correspondante.
 */
export function buildAuditHref(state: AuditQueryState): string {
  const params = new URLSearchParams();

  if (state.userId !== null) {
    params.set("user", state.userId);
  }

  if (state.action !== null) {
    params.set("action", state.action);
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

  return query.length > 0 ? `/admin/audit?${query}` : "/admin/audit";
}
