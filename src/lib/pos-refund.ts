/**
 * Domaine **pur** du **remboursement d'une vente** — `FCT-408`, `RG-001`,
 * `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06` (sous-lot `P3.8c`).
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** du remboursement : action d'audit, codes de refus ;
 * - les **règles de saisie** : motif obligatoire, péremption du lot de
 *   restitution, numéro de lot déterministe ;
 * - les **types de vue** échangés entre le serveur et le client (montants en
 *   chaîne décimale exacte, dates en ISO 8601).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est importable par un composant client, par un Server Component et par
 * un test unitaire, sans effet de bord. L'écriture — la **transaction
 * unique** du remboursement — appartient à `src/server/sales/refund-service.ts`
 * (`RG-001`).
 *
 * ## Le remboursement est **total**
 *
 * Ce sous-lot couvre le remboursement **total** d'une **seule** vente
 * (`status = REFUNDED`). Le remboursement **partiel** d'une dette client
 * relève de `RG-017` et du carnet de dettes (`FCT-704`, sous-lot `P4.2`) :
 * il n'est donc **pas** ici.
 *
 * ## Le **stock** rendu est **localisé** (`CDC v2.19`)
 *
 * La marchandise rendue est versée dans un **lot de restitution**
 * (`ProductBatch`), à **péremption fournie par l'opérateur** : l'invariant
 * « Σ lots = `currentStock` » reste donc vérifiable après le remboursement.
 * Le numéro du lot est **déterministe** : `REST-<n° de reçu>-<index de
 * ligne>`.
 */

/**
 * Actions de journalisation du **remboursement** — `SEC-01`.
 *
 * Le vocabulaire est **figé** : ces chaînes constituent le journal d'audit
 * et ne sont jamais construites dynamiquement.
 */
export const REFUND_AUDIT_ACTIONS = {
  /** Remboursement total d'une vente (`FCT-408`). */
  REFUNDED: "SALE_REFUNDED",
} as const;

/** Action de journalisation du remboursement. */
export type RefundAuditAction =
  (typeof REFUND_AUDIT_ACTIONS)[keyof typeof REFUND_AUDIT_ACTIONS];

/**
 * Codes d'erreur du **remboursement**.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * **explicites** (message attendu par le caissier) et ne contiennent jamais
 * de trace SQL, de code PIN, de hachage ni de référence mobile.
 */
export type RefundErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise (`checkout`). */
  | "forbidden"
  /** La vente visée n'existe pas. */
  | "sale-not-found"
  /**
   * La vente n'est **pas remboursable** : c'est un ticket **suspendu**
   * (`OPEN`) ou une vente annulée — seules les ventes **encaissées**
   * (`PAID`) sont remboursables.
   */
  | "sale-not-refundable"
  /** La vente a **déjà** été remboursée (`REFUNDED`). */
  | "sale-already-refunded"
  /**
   * Aucun **shift ouvert** : le remboursement est impossible, l'argent doit
   * sortir d'un tiroir identifié (`CDC v2.19`).
   */
  | "shift-closed"
  /** Le **motif** du remboursement est obligatoire (`NFR-06`). */
  | "reason-required"
  /**
   * La **péremption** du lot de restitution est obligatoire pour chaque
   * produit réintégré (`CDC v2.19`).
   */
  | "expiration-date-required"
  /** La **péremption** fournie est illisible (`31 février`…). */
  | "invalid-expiration-date"
  /**
   * Le **stock** d'un produit n'a pas pu être réintégré : la transaction est
   * annulée **en entier** (`RG-001`).
   */
  | "stock-unavailable"
  /**
   * L'autorisation du **PIN Manager** est absente, forgée, expirée, déjà
   * utilisée, de mauvais périmètre ou liée à une **autre vente**
   * (`FCT-408`, `SEC-02`).
   */
  | "manager-authorization-invalid"
  /**
   * Le **flottant MTN MoMo** est insuffisant : on ne rend pas ce que la
   * caisse n'a pas encaissé (`RG-025`).
   */
  | "insufficient-momo-float"
  /**
   * Le **flottant Orange Money** est insuffisant (`RG-025`).
   */
  | "insufficient-orange-float"
  /** Le remboursement n'a pas pu être écrit (conflit de concurrence). */
  | "refund-conflict"
  /** Échec inattendu. */
  | "unknown";

/**
 * Vocabulaire **figé** des refus du remboursement.
 *
 * Ces chaînes constituent le contrat du module : l'interface les traduit
 * (`I18N-03`), et le test du sous-lot les verrouille.
 */
export const REFUND_ERROR_CODES: readonly RefundErrorCode[] = [
  "unauthenticated",
  "forbidden",
  "sale-not-found",
  "sale-not-refundable",
  "sale-already-refunded",
  "shift-closed",
  "reason-required",
  "expiration-date-required",
  "invalid-expiration-date",
  "stock-unavailable",
  "manager-authorization-invalid",
  "insufficient-momo-float",
  "insufficient-orange-float",
  "refund-conflict",
  "unknown",
];

/**
 * Préfixe du numéro de **lot de restitution** — `CDC v2.19`.
 *
 * Le lot porte le numéro du **reçu** de la vente remboursée : il est ainsi
 * rattaché à la vente dont il provient, sans qu'aucun compteur ne soit
 * nécessaire.
 */
export const REFUND_BATCH_PREFIX = "REST-";

/** Motif d'une date de péremption saisie (`AAAA-MM-JJ`). */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Construit le **numéro du lot de restitution** — `CDC v2.19`.
 *
 * Le numéro est **déterministe** : il reprend le numéro du reçu et l'index
 * de la ligne (1-based) dans la vente. Deux remboursements de la même vente
 * produiraient donc le même numéro — mais une vente ne peut être
 * remboursée qu'**une fois** (`sale-already-refunded`).
 *
 * @param invoiceNo Numéro de reçu de la vente remboursée.
 * @param index Index de la ligne dans la vente (1-based).
 * @returns Le numéro du lot de restitution.
 */
export function buildRestockBatchNumber(
  invoiceNo: string,
  index: number,
): string {
  const safeIndex =
    Number.isFinite(index) && index > 0 ? Math.trunc(index) : 1;

  return `${REFUND_BATCH_PREFIX}${invoiceNo}-${String(safeIndex)}`;
}

/**
 * Résultat de la validation d'une saisie de remboursement.
 *
 * @typeParam T Type de la valeur normalisée.
 */
export type RefundValidation<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: RefundErrorCode };

/**
 * Valide le **motif** du remboursement — `NFR-06`.
 *
 * Le motif est **obligatoire** : il est scellé dans l'autorisation du PIN
 * Manager (`E1`) et écrit dans le journal d'audit (`SEC-01`). C'est lui qui
 * rend la trace exploitable.
 *
 * @param raw Motif saisi.
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateRefundReason(raw: string): RefundValidation<string> {
  const trimmed = raw.trim().replace(/\s+/g, " ");

  if (trimmed.length < 3) {
    return { ok: false, code: "reason-required" };
  }

  return { ok: true, value: trimmed.slice(0, 240) };
}

/**
 * Valide une **péremption de lot de restitution** — `CDC v2.19`.
 *
 * La date est **obligatoire** (`expiration-date-required` lorsqu'elle est
 * absente) et **vérifiée** : un `31 février` est refusé
 * (`invalid-expiration-date`).
 *
 * @param raw Date saisie (`AAAA-MM-JJ`).
 * @returns L'instant correspondant (minuit local), ou le code d'erreur.
 */
export function validateRestockExpirationDate(
  raw: string,
): RefundValidation<Date> {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return { ok: false, code: "expiration-date-required" };
  }

  const match = DATE_PATTERN.exec(trimmed);

  if (match === null) {
    return { ok: false, code: "invalid-expiration-date" };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return { ok: false, code: "invalid-expiration-date" };
  }

  return { ok: true, value: date };
}

/**
 * Ligne d'une vente **remboursable**, lue en base — sérialisable.
 */
export interface RefundableSaleLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité vendue, en chaîne décimale exacte. */
  readonly quantity: string;
  /** Prix unitaire appliqué, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Total net de la ligne, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** `true` si le produit **suit** son stock (`D5`). */
  readonly trackStock: boolean;
}

/**
 * Ligne de paiement d'une vente **remboursable** — sérialisable.
 */
export interface RefundableSalePayment {
  /** Mode de paiement. */
  readonly method: string;
  /** Montant **net** de la ligne, en chaîne décimale exacte. */
  readonly amount: string;
}

/**
 * Vente **remboursable**, lue en base — sérialisable.
 */
export interface RefundableSaleView {
  /** Identifiant de la vente. */
  readonly id: string;
  /** Numéro de reçu (`REC-YYYYMMDD-XXXX`). */
  readonly invoiceNo: string;
  /** Date de la vente — ISO 8601. */
  readonly soldAt: string;
  /** Total de la vente, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Nom du client (`null` si la vente n'a pas de client). */
  readonly customerName: string | null;
  /** Téléphone du client (`null` si la vente n'a pas de client). */
  readonly customerPhone: string | null;
  /** Mode de paiement effectif. */
  readonly paymentMethod: string;
  /** Points de fidélité gagnés par la vente. */
  readonly loyaltyPointsEarned: number;
  /** `true` si la vente a ouvert une dette de crédit. */
  readonly hasDebt: boolean;
  /** Lignes de la vente. */
  readonly lines: readonly RefundableSaleLine[];
  /** Lignes de paiement de la vente. */
  readonly payments: readonly RefundableSalePayment[];
}

/**
 * Convertit un montant décimal en **centimes entiers** — `RG-014`.
 *
 * La conversion est faite sur la **chaîne** : aucun flottant n'est
 * traversé, et le montant affiché est donc exactement celui qui a été
 * écrit.
 *
 * @param value Montant décimal (`"11500.00"`).
 * @returns Le montant en centimes, ou `null` si la valeur est illisible.
 */
export function parseRefundCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const fraction = `${fractionPart}00`.slice(0, 2);
  const cents = Number.parseInt(integerPart, 10) * 100 + Number.parseInt(fraction, 10);

  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Convertit des **centimes entiers** en montant décimal — `RG-014`.
 *
 * @param cents Montant en centimes.
 * @returns Le montant, en chaîne décimale exacte.
 */
export function formatRefundCents(cents: number): string {
  const safe = Number.isSafeInteger(cents) ? cents : 0;
  const integerPart = Math.trunc(safe / 100).toString();
  const fraction = Math.abs(safe % 100)
    .toString()
    .padStart(2, "0");

  return `${integerPart}.${fraction}`;
}

/**
 * Récapitulatif d'un remboursement — ce qui va être restitué.
 *
 * Il est calculé **par le serveur**, à partir de la vente relue en base :
 * l'interface ne fait donc qu'**afficher** ce que le serveur va écrire.
 */
export interface RefundSummary {
  /** Numéro de reçu de la vente remboursée. */
  readonly invoiceNo: string;
  /** Total remboursé, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Part **espèces** rendue, en chaîne décimale exacte. */
  readonly cashAmount: string;
  /** Part **MTN MoMo** rendue, en chaîne décimale exacte. */
  readonly momoAmount: string;
  /** Part **Orange Money** rendue, en chaîne décimale exacte. */
  readonly orangeAmount: string;
  /** Part **crédit** soldée, en chaîne décimale exacte. */
  readonly creditAmount: string;
  /** Points de fidélité restitués. */
  readonly loyaltyPointsRestored: number;
  /**
   * Points de fidélité **consommés** par la conversion et **restitués** par
   * le remboursement (`FCT-408`, `CDC v2.21`).
   *
   * La valeur est **zéro** si la vente ne comportait aucune conversion.
   */
  readonly loyaltyPointsRedeemedRestored: number;
  /** `true` si la vente a ouvert une dette, qui sera soldée. */
  readonly debtSettled: boolean;
  /** Lignes de stock réintégrées. */
  readonly restockedLines: readonly RefundableSaleLine[];
}
