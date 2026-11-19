import type { StocktakeOutcomeView } from "@/lib/stocktake-types";

/**
 * Vocabulaire d'erreur de l'**inventaire physique** — `FCT-507`.
 *
 * Module **pur et partagé** (serveur + client) : il porte le vocabulaire
 * d'erreur du module et la correspondance code → **clé de traduction**, afin
 * que l'interface affiche un message **explicite et traduit** (`I18N-03`).
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites et ne contiennent jamais de donnée technique.
 */

/** Codes d'erreur de l'inventaire physique — `FCT-507`. */
export type StocktakeErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission `stock`. */
  | "forbidden"
  /**
   * La requête a été **refusée par le middleware** avant d'atteindre la
   * Server Action : celle-ci ne renvoie alors aucun résultat, et l'interface
   * affiche ce refus de protocole — traduit (`FCT-105`, `SEC-05`).
   */
  | "access-denied"
  /** Le produit visé n'existe pas. */
  | "not-found"
  /** Le produit n'est pas suivi en stock : aucun inventaire n'est possible. */
  | "stock-not-tracked"
  /** La quantité comptée est invalide (négative, non finie). */
  | "invalid-quantity"
  /** Le motif est **obligatoire** et n'a pas été saisi. */
  | "missing-reason"
  /**
   * La **date de péremption du surplus** est **obligatoire** : elle l'est dès
   * que le compté dépasse le stock en base, car le surplus doit être versé
   * dans un lot.
   */
  | "missing-surplus-expiration-date"
  /** La date de péremption du surplus est invalide. */
  | "invalid-surplus-expiration-date"
  /** Le stock disponible (ou le stock de lots) est insuffisant. */
  | "insufficient-stock"
  /** Le stock a été modifié par une opération concurrente. */
  | "stock-changed"
  /** Échec inattendu. */
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `stocktake`).
 */
export const STOCKTAKE_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "stock-not-tracked": "errors.stockNotTracked",
  "invalid-quantity": "errors.invalidQuantity",
  "missing-reason": "errors.missingReason",
  "missing-surplus-expiration-date": "errors.missingSurplusExpirationDate",
  "invalid-surplus-expiration-date": "errors.invalidSurplusExpirationDate",
  "insufficient-stock": "errors.insufficientStock",
  "stock-changed": "errors.stockChanged",
  unknown: "errors.unknown",
} as const satisfies Record<StocktakeErrorCode, string>;

/**
 * Résultat d'une Server Action d'inventaire physique.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif (traduit par l'interface) et, en cas de succès, le
 * **bilan** de l'opération.
 */
export interface StocktakeActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: StocktakeErrorCode | null;
  /** Bilan de l'opération, `null` en cas d'échec. */
  readonly outcome: StocktakeOutcomeView | null;
}
