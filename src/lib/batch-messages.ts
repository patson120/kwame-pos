/**
 * Vocabulaire d'erreur du moteur de lots et de pertes — `FCT-504`,
 * `FCT-505`, `RG-004`, `RG-007`.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-auth`, ni de `next/headers`. Il porte le vocabulaire d'erreur du
 * module et la correspondance code → **clé de traduction**, afin que
 * l'interface affiche un message **explicite et traduit** (`I18N-03`) sans
 * jamais connaître la logique métier.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (garde-fou d'interface attendu) et ne contiennent jamais de donnée
 * technique (clé étrangère, trace SQL, hachage).
 */

import type { BatchOutcomeView, LossOutcomeView } from "@/lib/batch-types";

/** Codes d'erreur du moteur de lots et de pertes — `FCT-504`, `FCT-505`. */
export type BatchErrorCode =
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
  /** La quantité demandée est invalide (non finie, nulle ou négative). */
  | "invalid-quantity"
  /** Le numéro de lot est vide ou invalide. */
  | "invalid-batch-number"
  /** La date de péremption est invalide ou déjà dépassée. */
  | "invalid-expiration-date"
  /** Le numéro de lot existe déjà pour ce produit. */
  | "duplicate-batch"
  /**
   * Le produit n'est **pas suivi en stock** : aucune réception de lot n'est
   * possible.
   */
  | "stock-not-tracked"
  /**
   * La **date de péremption du stock existant** est **obligatoire** : elle
   * l'est pour la réception qui crée un **lot d'ouverture**, c'est-à-dire
   * pour un produit sans lot dont le stock est non nul.
   */
  | "missing-opening-expiration-date"
  /**
   * La **date de péremption du stock existant** est **invalide**.
   */
  | "invalid-opening-expiration-date"
  /** Le motif de la perte est **obligatoire** et n'a pas été saisi — `RG-004`. */
  | "missing-reason"
  /** Le type de sortie par perte est hors de la liste blanche. */
  | "invalid-loss-type"
  /** Le stock disponible (ou le stock de lots) est insuffisant. */
  | "insufficient-stock"
  /** Le stock ou le lot a été modifié par une opération concurrente. */
  | "stock-changed"
  /** Aucun lot périmé n'est disponible pour une perte `LOSS_EXPIRED`. */
  | "no-expired-batch"
  /**
   * Un ajustement **positif** (surplus d'inventaire) n'est pas encore
   * attribué à un lot : l'inventaire physique (`FCT-507`, `P2.4`) en définit la
   * règle.
   */
  | "unsupported-adjustment"
  /** Échec inattendu. */
  | "unknown";

/**
 * Action du journal d'audit tracée par les sorties par perte et les
 * ajustements de stock — `SEC-01`.
 *
 * `STOCK_ADJUST` est **explicitement prévue** par le commentaire du modèle
 * `AuditLog` (§12) : toute sortie par perte et tout ajustement de stock y est
 * inscrit.
 */
export const STOCK_ADJUST_AUDIT_ACTION = "STOCK_ADJUST";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `batches`).
 *
 * Les clés sont **relatives** au namespace `batches` : l'interface les résout
 * avec `useTranslations("batches")`.
 */
export const BATCH_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "invalid-quantity": "errors.invalidQuantity",
  "invalid-batch-number": "errors.invalidBatchNumber",
  "invalid-expiration-date": "errors.invalidExpirationDate",
  "duplicate-batch": "errors.duplicateBatch",
  "stock-not-tracked": "errors.stockNotTracked",
  "missing-opening-expiration-date": "errors.missingOpeningExpirationDate",
  "invalid-opening-expiration-date": "errors.invalidOpeningExpirationDate",
  "missing-reason": "errors.missingReason",
  "invalid-loss-type": "errors.invalidLossType",
  "insufficient-stock": "errors.insufficientStock",
  "stock-changed": "errors.stockChanged",
  "no-expired-batch": "errors.noExpiredBatch",
  "unsupported-adjustment": "errors.unsupportedAdjustment",
  unknown: "errors.unknown",
} as const satisfies Record<BatchErrorCode, string>;

/**
 * Résultat d'une Server Action de réception de lot.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif (traduit par l'interface) et, en cas de succès, le
 * **bilan** de l'opération.
 */
export interface BatchActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: BatchErrorCode | null;
  /** Bilan de l'opération, `null` en cas d'échec. */
  readonly outcome: BatchOutcomeView | null;
}

/**
 * Résultat d'une Server Action de sortie par perte.
 */
export interface LossActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: BatchErrorCode | null;
  /** Bilan de l'opération, `null` en cas d'échec. */
  readonly outcome: LossOutcomeView | null;
}
