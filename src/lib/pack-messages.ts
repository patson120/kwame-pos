/**
 * Vocabulaire d'erreur du moteur de décomposition carton → détail — `FCT-503`,
 * `RG-002`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-auth`, ni de `next/headers`. Il porte le vocabulaire d'erreur du
 * moteur de stock et la correspondance code → **clé de traduction**, afin que
 * l'interface affiche un message **explicite et traduit** (`I18N-03`) sans
 * jamais connaître la logique métier.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (garde-fou d'interface attendu) et ne contiennent jamais de donnée
 * technique (clé étrangère, trace SQL, hachage).
 */

import type { PackBreakdownOutcomeView } from "@/lib/pack-types";

/** Codes d'erreur du moteur de décomposition — `RG-002`. */
export type PackErrorCode =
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
  /** Le produit n'est pas un carton parent exploitable (détail ou `packSize` absent). */
  | "not-a-pack"
  /** Le carton parent n'a plus de stock disponible. */
  | "parent-unavailable"
  /** Le carton parent est suivi en stock mais ne porte aucun lot exploitable. */
  | "parent-has-no-batch"
  /**
   * Le produit détail porte un stock **non nul** mais **aucun lot** : son
   * stock n'est rattaché à aucune péremption. La décomposition est refusée,
   * car elle romprait l'invariant « Σ (quantités des lots) = currentStock »
   * du §14.5. Le stock du détail doit d'abord être **réconcilié** (réception
   * avec lot d'ouverture ou inventaire physique).
   */
  | "detail-has-no-batch"
  /** Le stock du détail est insuffisant et aucun carton parent n'est disponible. */
  | "detail-unavailable"
  /** Le stock a été modifié par une opération concurrente : opération annulée. */
  | "stock-changed"
  /** La quantité demandée est invalide (non finie, nulle ou négative). */
  | "invalid-quantity"
  /** Échec inattendu. */
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `packs`).
 *
 * Les clés sont **relatives** au namespace `packs` : l'interface les résout
 * avec `useTranslations("packs")`.
 */
export const PACK_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "not-a-pack": "errors.notAPack",
  "parent-unavailable": "errors.parentUnavailable",
  "parent-has-no-batch": "errors.parentHasNoBatch",
  "detail-has-no-batch": "errors.detailHasNoBatch",
  "detail-unavailable": "errors.detailUnavailable",
  "stock-changed": "errors.stockChanged",
  "invalid-quantity": "errors.invalidQuantity",
  unknown: "errors.unknown",
} as const satisfies Record<PackErrorCode, string>;

/**
 * Résultat d'une Server Action de décomposition.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif (traduit par l'interface) et, en cas de succès, le
 * **bilan** de l'opération (stocks avant/après, lot touché, mouvements écrits).
 */
export interface PackActionResult {
  /** `true` si la décomposition a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: PackErrorCode | null;
  /** Bilan de la décomposition, `null` en cas d'échec. */
  readonly outcome: PackBreakdownOutcomeView | null;
}
