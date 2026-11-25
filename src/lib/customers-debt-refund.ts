/**
 * Domaine **pur** du **remboursement d'une dette client** — `FCT-704`,
 * `RG-017`, `RG-022`, `RG-025`, `RG-029`, `CTX-04`, `SEC-01`, `RG-018`, et les
 * décisions `D2` à `D12` de l'architecte (sous-lot `P4.2a`, CDC v2.22).
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** du remboursement : modes admis, codes de refus
 *   **typés**, correspondance code → clé de traduction ;
 * - les **règles de saisie** : montant borné, mode **unique**, référence de
 *   transaction ;
 * - le calcul du **solde restant dû** et du **statut résultant** de la dette.
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est importable par un composant client, par un Server Component et par
 * un test unitaire, sans effet de bord. L'écriture — la **transaction
 * unique** du remboursement — appartient à `src/server/customers/
 * debt-refund-service.ts` (`D8`).
 *
 * ## Ce que ce module ne connaît pas
 *
 * - **aucun** montant de dette n'est accepté depuis l'interface : le serveur
 *   relit la dette en base, recalcule le solde restant dû et **borne** le
 *   montant (`D2`) ;
 * - le **statut `OVERDUE`** n'est jamais écrit : il reste **calculé** à la
 *   lecture (`RG-018`, `D9`).
 *
 * ## Les montants sont manipulés en **centimes entiers**
 *
 * Aucun montant n'est converti en `Float` (`RG-014`) : les sommes sont des
 * entiers de centimes, et la base les porte en `Decimal(12, 2)`.
 */

import type { DebtRefundReceiptBundle } from "@/lib/customers-debt-receipt";

/**
 * Modes de paiement **admis** pour un remboursement de dette — `D5`.
 *
 * | Mode | Effet |
 * | :--- | :--- |
 * | `CASH` | mouvement de caisse `PAY_IN` (`D10`, `RG-022`) |
 * | `MOMO` | flottant MoMo **incrémenté** (`D11`, `RG-025`) |
 * | `ORANGE_MONEY` | flottant Orange Money **incrémenté** (`D11`, `RG-025`) |
 *
 * `CREDIT` et `SPLIT` sont **refusés** : une dette ne s'éteint pas en
 * s'endettant, et un remboursement est un **mode unique** (`D5`).
 */
export const DEBT_REFUND_METHODS = [
  "CASH",
  "MOMO",
  "ORANGE_MONEY",
] as const;

/**
 * Mode de remboursement d'une dette — `D5`.
 */
export type DebtRefundMethod = (typeof DEBT_REFUND_METHODS)[number];

/**
 * Correspondance mode de remboursement → **clé de traduction** (namespace
 * `customers`).
 */
export const DEBT_REFUND_METHOD_LABEL_KEYS = {
  CASH: "refund.methods.cash",
  MOMO: "refund.methods.momo",
  ORANGE_MONEY: "refund.methods.orange",
} as const satisfies Record<DebtRefundMethod, string>;

/**
 * Indicique si un mode de remboursement exige une **référence** de transaction
 * — `D6`.
 *
 * La référence est **obligatoire** pour les modes mobiles (MoMo, Orange
 * Money) : c'est la preuve que l'argent est bien arrivé par le réseau. Elle
 * est **facultative** pour les espèces.
 *
 * @param method Mode de remboursement.
 * @returns `true` si le mode est un mode **mobile**.
 */
export function isDebtRefundMobileMethod(method: DebtRefundMethod): boolean {
  return method === "MOMO" || method === "ORANGE_MONEY";
}

/**
 * Codes de refus du **remboursement d'une dette** — `FCT-704`, `D3` à `D7`.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * **explicites** (message attendu par l'opérateur) et ne contiennent jamais
 * de clé étrangère, de trace SQL, de référence mobile ni de numéro de
 * téléphone (`SEC-01`).
 */
export type DebtRefundErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission `debts` (`D3`). */
  | "forbidden"
  /** La dette visée n'existe pas. */
  | "debt-not-found"
  /** La dette est **déjà soldée** : plus rien n'est dû (`RG-017`). */
  | "debt-already-settled"
  /** Le montant saisi est illisible, nul ou négatif (`D7`). */
  | "invalid-amount"
  /**
   * Le montant saisi **dépasse** le solde restant dû : le surpaiement est
   * **refusé** — il ne crée jamais de « trop-perçu » ni de crédit fantôme
   * (`D7`).
   */
  | "amount-exceeds-balance"
  /** Le mode demandé n'existe pas (`D5`). */
  | "invalid-method"
  /** Le **crédit** ne rembourse pas une dette (`D5`). */
  | "credit-not-allowed"
  /** Le **fractionnement** n'est pas prévu sur un remboursement (`D5`). */
  | "split-not-allowed"
  /** La **référence** est obligatoire pour les modes mobiles (`D6`). */
  | "reference-required"
  /** La **référence** saisie est invalide (`D6`). */
  | "invalid-reference"
  /**
   * Aucun **shift ouvert** : l'argent du client doit entrer dans un tiroir
   * identifié (`D4`).
   */
  | "shift-closed"
  /** Le remboursement n'a pas pu être écrit (conflit de concurrence). */
  | "debt-payment-conflict"
  /** Échec inattendu. */
  | "unknown";

/**
 * Liste des codes de refus, dans l'ordre du vocabulaire.
 *
 * Le test du sous-lot verrouille cette liste : un refus **nouveau** ne peut
 * donc pas apparaître sans que le contrat soit modifié.
 */
export const DEBT_REFUND_ERROR_CODES: readonly DebtRefundErrorCode[] = [
  "unauthenticated",
  "forbidden",
  "debt-not-found",
  "debt-already-settled",
  "invalid-amount",
  "amount-exceeds-balance",
  "invalid-method",
  "credit-not-allowed",
  "split-not-allowed",
  "reference-required",
  "invalid-reference",
  "shift-closed",
  "debt-payment-conflict",
  "unknown",
];

/**
 * Correspondance code de refus → **clé de traduction** (namespace
 * `customers`).
 *
 * Les clés sont **relatives** au namespace `customers` : l'interface les
 * résout avec `useTranslations("customers")` (`I18N-03`).
 */
export const DEBT_REFUND_ERROR_MESSAGE_KEYS = {
  unauthenticated: "refund.errors.unauthenticated",
  forbidden: "refund.errors.forbidden",
  "debt-not-found": "refund.errors.debtNotFound",
  "debt-already-settled": "refund.errors.debtAlreadySettled",
  "invalid-amount": "refund.errors.invalidAmount",
  "amount-exceeds-balance": "refund.errors.amountExceedsBalance",
  "invalid-method": "refund.errors.invalidMethod",
  "credit-not-allowed": "refund.errors.creditNotAllowed",
  "split-not-allowed": "refund.errors.splitNotAllowed",
  "reference-required": "refund.errors.referenceRequired",
  "invalid-reference": "refund.errors.invalidReference",
  "shift-closed": "refund.errors.shiftClosed",
  "debt-payment-conflict": "refund.errors.debtPaymentConflict",
  unknown: "refund.errors.unknown",
} as const satisfies Record<DebtRefundErrorCode, string>;

/**
 * Longueur **minimale** de la référence de transaction — `D6`.
 */
export const DEBT_REFUND_REFERENCE_MIN_LENGTH = 3;

/**
 * Longueur **maximale** de la référence de transaction — `D6`.
 */
export const DEBT_REFUND_REFERENCE_MAX_LENGTH = 64;

/**
 * Caractères **autorisés** dans une référence de transaction — `D6`.
 *
 * Une référence est une preuve de transaction : elle est donc **courte** et
 * **alfanumérique** (identifiants de transaction Mobile Money, points de
 * vente…). Aucun caractère de contrôle ni espace n'y est admis : la
 * référence est écrite en base et lue telle quelle.
 */
const DEBT_REFUND_REFERENCE_PATTERN = /^[A-Za-z0-9._-]+$/;

/**
 * Résultat de la validation d'une saisie de remboursement.
 *
 * @typeParam T Type de la valeur normalisée.
 */
export type DebtRefundValidation<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: DebtRefundErrorCode };

/**
 * Convertit une saisie de montant en **centimes entiers** — `RG-014`.
 *
 * Les espaces (y compris l'espace insécable) sont **tolérés** : l'opérateur
 * peut saisir « 3 000 ». La virgule décimale est acceptée. Aucun signe n'est
 * admis : un montant négatif n'est pas un remboursement.
 *
 * @param raw Saisie brute.
 * @returns Le montant en centimes, ou `null` si la saisie est illisible.
 */
export function parseDebtRefundCents(raw: string): number | null {
  const normalized = raw
    .trim()
    .replace(/[\s\u00A0\u202F]/g, "")
    .replace(",", ".");

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const cents =
    BigInt(integerPart) * 100n + BigInt(fractionPart.padEnd(2, "0"));

  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

/**
 * Convertit des **centimes entiers** en montant décimal exact — `RG-014`.
 *
 * @param cents Montant en centimes.
 * @returns Le montant, en chaîne décimale exacte (`"3000.00"`).
 */
export function formatDebtRefundCents(cents: number): string {
  const safe = BigInt(Math.trunc(cents));
  const sign = safe < 0n ? "-" : "";
  const absolute = safe < 0n ? -safe : safe;

  return `${sign}${(absolute / 100n).toString()}.${(absolute % 100n)
    .toString()
    .padStart(2, "0")}`;
}

/**
 * Valide le **montant** du remboursement — `D7`.
 *
 * Le montant doit être **strictement positif** et lisible : un remboursement
 * de `0 FCFA` n'est pas un remboursement. La **borne supérieure** (le solde
 * restant dû) est vérifiée par le service, qui seul connaît la dette relue
 * en base (`D2`).
 *
 * @param raw Montant saisi.
 * @returns La valeur normalisée, ou le code de refus.
 */
export function validateDebtRefundAmount(
  raw: string,
): DebtRefundValidation<string> {
  const cents = parseDebtRefundCents(raw);

  if (cents === null || cents <= 0) {
    return { ok: false, code: "invalid-amount" };
  }

  return { ok: true, value: formatDebtRefundCents(cents) };
}

/**
 * Valide le **mode** du remboursement — `D5`.
 *
 * Les refus sont **distincts** : le crédit et le fractionnement ont chacun
 * leur code, car l'opérateur doit comprendre *pourquoi* son choix est
 * refusé.
 *
 * @param raw Mode demandé.
 * @returns Le mode normalisé, ou le code de refus.
 */
export function validateDebtRefundMethod(
  raw: string,
): DebtRefundValidation<DebtRefundMethod> {
  const normalized = raw.trim().toUpperCase();

  if (normalized === "CREDIT") {
    return { ok: false, code: "credit-not-allowed" };
  }

  if (normalized === "SPLIT") {
    return { ok: false, code: "split-not-allowed" };
  }

  const known = DEBT_REFUND_METHODS.find((method) => method === normalized);

  if (known === undefined) {
    return { ok: false, code: "invalid-method" };
  }

  return { ok: true, value: known };
}

/**
 * Valide la **référence** de transaction — `D6`.
 *
 * - elle est **obligatoire** pour les modes mobiles (`MOMO`,
 *   `ORANGE_MONEY`) : `reference-required` ;
 * - elle est **facultative** pour les espèces : `null` est alors accepté ;
 * - lorsqu'elle est fournie, elle doit être **lisible** : au moins
 *   {@link DEBT_REFUND_REFERENCE_MIN_LENGTH} caractères, uniquement parmi les
 *   caractères autorisés — `invalid-reference`.
 *
 * @param raw Référence saisie.
 * @param method Mode de remboursement.
 * @returns La référence normalisée (`null` si elle est absente et facultative),
 *          ou le code de refus.
 */
export function validateDebtRefundReference(
  raw: string,
  method: DebtRefundMethod,
): DebtRefundValidation<string | null> {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    if (isDebtRefundMobileMethod(method)) {
      return { ok: false, code: "reference-required" };
    }

    return { ok: true, value: null };
  }

  if (
    trimmed.length < DEBT_REFUND_REFERENCE_MIN_LENGTH ||
    trimmed.length > DEBT_REFUND_REFERENCE_MAX_LENGTH ||
    !DEBT_REFUND_REFERENCE_PATTERN.test(trimmed)
  ) {
    return { ok: false, code: "invalid-reference" };
  }

  return { ok: true, value: trimmed };
}

/**
 * Statut **résultant** d'une dette après remboursement — `RG-017`, `D9`.
 *
 * - `PARTIAL` tant que `paidAmount < totalAmount` ;
 * - `PAID` quand la dette est soldée.
 *
 * `OVERDUE` **n'est jamais écrit** : le caractère « en retard » reste un
 * état **calculé** à la lecture (`RG-018`).
 */
export type DebtRefundStatus = "PARTIAL" | "PAID";

/**
 * Résultat du calcul du **solde restant dû** et du **statut résultant** —
 * `RG-017`, `D9`.
 */
export interface DebtRefundOutcome {
  /** Solde restant dû **après** le remboursement, en centimes. */
  readonly remainingCents: number;
  /** Statut de la dette après le remboursement. */
  readonly status: DebtRefundStatus;
}

/**
 * Calcule le **solde restant dû** et le **statut résultant** d'un
 * remboursement — `RG-017`, `D9`.
 *
 * Le solde restant dû est **figé** au moment du remboursement
 * (`DebtPayment.remainingAfter`, CDC v2.22) : c'est cette valeur qui est
 * imprimée sur le reçu, et elle ne bouge plus — même si le client rembourse
 * de nouveau (`D13`).
 *
 * @param input Total de la dette, déjà réglé et montant remboursé, en
 *              centimes.
 * @returns Le solde restant dû et le statut résultant.
 */
export function computeDebtRefundOutcome(input: {
  /** Total de la dette, en centimes. */
  readonly totalCents: number;
  /** Déjà réglé avant ce remboursement, en centimes. */
  readonly paidCents: number;
  /** Montant de ce remboursement, en centimes. */
  readonly amountCents: number;
}): DebtRefundOutcome {
  const remainingCents = Math.max(
    0,
    input.totalCents - input.paidCents - input.amountCents,
  );

  return {
    remainingCents,
    status: remainingCents === 0 ? "PAID" : "PARTIAL",
  };
}

/**
 * Construit le **motif** du mouvement de caisse `PAY_IN` — `D10`.
 *
 * Le motif nomme **le client** et **la dette** : c'est lui qui rend le
 * mouvement traçable dans le Rapport Z (bloc 5), sans que l'expert ait à
 * recouper avec le carnet.
 *
 * @param customerName Nom du client, **tel que stocké** (`I18N-04`).
 * @param debtId Identifiant de la dette remboursée.
 * @returns Le motif du mouvement.
 */
export function buildDebtRefundCashReason(
  customerName: string,
  debtId: string,
): string {
  return `Remboursement de dette — ${customerName.trim()} (dette ${debtId})`;
}

/**
 * Résultat d'une Server Action de **remboursement de dette** — `D13`.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif, traduit par l'interface (`I18N-03`), et le **reçu**
 * relu en base — donc jamais recalculé à l'affichage (`D2`).
 */
export interface DebtRefundActionResult {
  /** `true` si le remboursement a abouti. */
  readonly ok: boolean;
  /** Code de refus applicatif, `null` en cas de succès. */
  readonly code: DebtRefundErrorCode | null;
  /** Identifiant du remboursement écrit (`null` en cas de refus). */
  readonly paymentId: string | null;
  /**
   * Reçu de remboursement **relu en base** (`null` en cas de refus).
   *
   * Le reçu est une **donnée serveur** : le composant client ne fait que
   * l'afficher et l'imprimer (`D13`).
   */
  readonly receipt: DebtRefundReceiptBundle | null;
}
