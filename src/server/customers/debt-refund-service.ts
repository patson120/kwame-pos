import { DebtStatus, PaymentMethod, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  buildDebtRefundCashReason,
  computeDebtRefundOutcome,
  formatDebtRefundCents,
  parseDebtRefundCents,
  validateDebtRefundAmount,
  validateDebtRefundMethod,
  validateDebtRefundReference,
  type DebtRefundErrorCode,
  type DebtRefundMethod,
  type DebtRefundStatus,
} from "@/lib/customers-debt-refund";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";
import { checkCashMovementInput } from "@/server/cash/guards";

import { appendCustomerAuditEntry } from "./audit";
import type { CustomerActor } from "./actor";
import { canRecordDebtPayment } from "./guards";

/**
 * Service du **remboursement d'une dette client** — `FCT-704`, `RG-017`,
 * `RG-022`, `RG-025`, `CTX-04`, `SEC-01`, `RG-018`, `RG-029`, et les
 * décisions `D2` à `D12` de l'architecte (sous-lot `P4.2a`, CDC v2.22).
 *
 * ## Une **seule** transaction, tout ou rien (`D8`)
 *
 * Le remboursement de dette est **atomique** : la `DebtPayment` (avec son
 * solde restant dû **figé**), la mise à jour de `Debt.paidAmount` **et**
 * `Debt.status`, l'écriture du mouvement de caisse (espèces) ou
 * l'incrément du **flottant** (mobile), et l'entrée d'audit sont écrits dans
 * **une seule** `prisma.$transaction` (isolation `Serializable`). Un échec
 * **annule tout** : ni dette, ni paiement, ni mouvement, ni flottant, ni
 * trace.
 *
 * | Écriture | Rôle |
 * | :--- | :--- |
 * | `DebtPayment` | le remboursement, avec `remainingAfter` **figé** et le **caissier** `userId` **figé** (`CDC v2.22`) |
 * | `Debt.paidAmount` / `Debt.status` | l'état réel de la dette (`RG-017`) |
 * | `ShiftCashMovement` (`PAY_IN`) | les **espèces** entrées dans le tiroir (`D10`, `RG-022`) |
 * | `Shift.momoFloat` / `orangeFloat` | les **flottants** mobiles incrémentés (`D11`, `RG-025`) |
 * | `AuditLog` (`DEBT_PAYMENT_RECORDED`) | la trace du geste (`SEC-01`, `D12`) |
 *
 * ## Le serveur est l'**autorité** (`D2`)
 *
 * Le client ne transmet **jamais** de montant de dette, de solde restant ni
 * de statut : la dette est **relue en base**, le solde restant dû est
 * **recalculé**, le montant est **borné** et le statut résultant est
 * **déduit**. Aucun montant d'affichage n'est accepté comme vérité.
 *
 * ## Le **crédit** ne rembourse pas une dette (`D5`)
 *
 * Une dette ne s'éteint pas en s'endettant : le crédit est **refusé**. Le
 * fractionnement n'est pas prévu non plus : un remboursement est un **mode
 * unique**.
 */

/** Nombre maximal de tentatives d'écriture du remboursement. */
const DEBT_REFUND_MAX_ATTEMPTS = 5;

/** Attente (ms) avant une nouvelle tentative d'écriture. */
const DEBT_REFUND_RETRY_DELAY_MS = 20;

/**
 * Erreur métier du remboursement, porteuse d'un code applicatif.
 *
 * Elle est levée **à l'intérieur** de la transaction : son fait annule
 * l'ensemble des écritures (`D8`).
 */
class DebtRefundOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: DebtRefundErrorCode) {
    super(code);
    this.name = "DebtRefundOperationError";
  }
}

/**
 * Saisie **brute** d'un remboursement de dette.
 *
 * Les valeurs sont **brutes** : leur validation est faite **côté serveur**
 * (`D2`).
 */
export interface RawDebtRefundInput {
  /** Dette remboursée (`Debt.id`). */
  readonly debtId: string;
  /** Montant saisi. */
  readonly amount: string;
  /** Mode de remboursement demandé. */
  readonly method: string;
  /** Référence de transaction (mobile). */
  readonly reference: string;
}

/**
 * Résultat d'un remboursement de dette — `D8`.
 */
export interface DebtRefundResult {
  /** `true` si le remboursement a abouti. */
  readonly ok: boolean;
  /** Code de refus applicatif, `null` en cas de succès. */
  readonly code: DebtRefundErrorCode | null;
  /** Identifiant du remboursement écrit (`null` en cas de refus). */
  readonly paymentId: string | null;
  /**
   * Statut de la dette **après** le remboursement — `RG-017`.
   *
   * `null` en cas de refus.
   */
  readonly debtStatus: DebtRefundStatus | null;
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers** —
 * `RG-014`.
 *
 * La conversion passe par la **représentation décimale textuelle** du
 * `Decimal` : aucun flottant n'est traversé.
 *
 * @param value Montant stocké.
 * @returns Le montant en centimes entiers.
 */
function toCents(value: Prisma.Decimal): number {
  const cents = parseDebtRefundCents(value.toFixed(2));

  return cents === null ? 0 : cents;
}

/**
 * Indique si une exception est un **conflit à rejouer** (`D8`).
 *
 * Deux codes sont concernés : `P2002` (violation d'une contrainte unique) et
 * `P2034` (conflit de sérialisation — isolation `Serializable`).
 *
 * @param error Exception capturée.
 * @returns `true` si la transaction peut être rejouée telle quelle.
 */
function isRetryableConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  );
}

/**
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapDebtRefundError(error: unknown): DebtRefundErrorCode {
  if (error instanceof DebtRefundOperationError) {
    return error.code;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "P2034") {
      return "debt-payment-conflict";
    }

    if (error.code === "P2025") {
      return "debt-not-found";
    }
  }

  return "unknown";
}

/**
 * Attend un instant — utilisé entre deux tentatives d'écriture.
 *
 * @param ms Durée de l'attente, en millisecondes.
 */
async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Retrouve le **shift courant** du remboursement — `D4`.
 *
 * Le shift du **caissier** est préféré : l'argent entre dans le **tiroir** de
 * celui qui gère la caisse. À défaut, le **premier** shift ouvert de la
 * boutique est retenu — un remboursement exige de toute façon un tiroir
 * identifié.
 *
 * @param cashierId Identifiant du caissier demandeur.
 * @returns Le shift ouvert, ou `null`.
 */
async function findRefundShift(
  cashierId: string,
): Promise<{ readonly id: string } | null> {
  const own = await prisma.shift.findFirst({
    where: { closedAt: null, cashierId },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });

  if (own !== null) {
    return own;
  }

  return prisma.shift.findFirst({
    where: { closedAt: null },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });
}

/**
 * Enregistre un **remboursement partiel** d'une dette client — `FCT-704`,
 * `RG-017`.
 *
 * ## Ce que fait l'opération
 *
 * 1. la permission `debts` est revérifiée **côté serveur** (`D3`) ;
 * 2. le mode, le montant et la référence sont validés (`D5`, `D6`, `D7`) ;
 * 3. un **shift ouvert** est exigé : l'argent entre dans un tiroir identifié
 *    (`D4`) ;
 * 4. la dette est **relue en base** dans la transaction : le solde restant dû
 *    est **recalculé**, le montant **borné**, le statut **déduit** (`D2`,
 *    `D9`) ;
 * 5. le remboursement, l'état de la dette, le mouvement de caisse ou le
 *    flottant, et la trace d'audit sont écrits dans **une seule**
 *    transaction (`D8`).
 *
 * @param actor Auteur du remboursement (résolu depuis la session).
 * @param input Saisie brute du remboursement.
 * @returns Le résultat de l'opération.
 */
export async function recordDebtPayment(
  actor: CustomerActor,
  input: RawDebtRefundInput,
): Promise<DebtRefundResult> {
  /* La permission est revérifiée **côté serveur** (`D3`, `NFR-03`). */
  if (!canRecordDebtPayment(actor.capabilities)) {
    return { ok: false, code: "forbidden", paymentId: null, debtStatus: null };
  }

  const debtId = input.debtId.trim();

  if (debtId.length === 0) {
    return {
      ok: false,
      code: "debt-not-found",
      paymentId: null,
      debtStatus: null,
    };
  }

  const validatedMethod = validateDebtRefundMethod(input.method);

  if (!validatedMethod.ok) {
    return {
      ok: false,
      code: validatedMethod.code,
      paymentId: null,
      debtStatus: null,
    };
  }

  const method: DebtRefundMethod = validatedMethod.value;

  const validatedAmount = validateDebtRefundAmount(input.amount);

  if (!validatedAmount.ok) {
    return {
      ok: false,
      code: validatedAmount.code,
      paymentId: null,
      debtStatus: null,
    };
  }

  const validatedReference = validateDebtRefundReference(
    input.reference,
    method,
  );

  if (!validatedReference.ok) {
    return {
      ok: false,
      code: validatedReference.code,
      paymentId: null,
      debtStatus: null,
    };
  }

  const amountCents = parseDebtRefundCents(validatedAmount.value) ?? 0;
  const reference = validatedReference.value;

  /* La caisse doit être **ouverte** (`D4`). */
  const shift = await findRefundShift(actor.id);

  if (shift === null) {
    return {
      ok: false,
      code: "shift-closed",
      paymentId: null,
      debtStatus: null,
    };
  }

  for (let attempt = 1; attempt <= DEBT_REFUND_MAX_ATTEMPTS; attempt += 1) {
    try {
      const written = await prisma.$transaction(
        async (tx) => {
          /*
           * La dette est **relu dans la transaction** : elle a pu être
           * remboursée entre la préparation et l'écriture (`D2`).
           */
          const debt = await tx.debt.findUnique({
            where: { id: debtId },
            select: {
              id: true,
              customerId: true,
              totalAmount: true,
              paidAmount: true,
              status: true,
              customer: { select: { name: true } },
            },
          });

          if (debt === null) {
            throw new DebtRefundOperationError("debt-not-found");
          }

          const totalCents = toCents(debt.totalAmount);
          const paidCents = toCents(debt.paidAmount);
          const remainingCents = Math.max(0, totalCents - paidCents);

          if (debt.status === DebtStatus.PAID || remainingCents <= 0) {
            throw new DebtRefundOperationError("debt-already-settled");
          }

          /* Le surpaiement est **refusé** (`D7`). */
          if (amountCents > remainingCents) {
            throw new DebtRefundOperationError("amount-exceeds-balance");
          }

          /*
           * Le shift est **relu dans la transaction** : il a pu être clôturé
           * entre la préparation et l'écriture (`D4`).
           */
          const openShift = await tx.shift.findFirst({
            where: { id: shift.id, closedAt: null },
            select: { id: true },
          });

          if (openShift === null) {
            throw new DebtRefundOperationError("shift-closed");
          }

          const outcome = computeDebtRefundOutcome({
            totalCents,
            paidCents,
            amountCents,
          });

          /*
           * Le remboursement est écrit avec son **solde restant dû figé**
           * (`CDC v2.22`) : c'est cette valeur qui sera imprimée sur le
           * reçu, et elle ne bougera plus.
           */
          const paymentMethod =
            method === "CASH"
              ? PaymentMethod.CASH
              : method === "MOMO"
                ? PaymentMethod.MOMO
                : PaymentMethod.ORANGE_MONEY;

          const payment = await tx.debtPayment.create({
            data: {
              debtId: debt.id,
              amount: new Prisma.Decimal(formatDebtRefundCents(amountCents)),
              method: paymentMethod,
              reference,
              remainingAfter: new Prisma.Decimal(
                formatDebtRefundCents(outcome.remainingCents),
              ),
              /*
               * Le **caissier** est **figé** sur la pièce comptable
               * (`CDC v2.22`, règle 6 de `§13.4`) : c'est l'auteur de
               * l'opération, résolu **depuis la session** — jamais transmis
               * par le client. Le reçu lit donc ce champ, et **jamais** le
               * journal d'audit, qui est le journal de **sécurité**
               * (`SEC-01`) — ni le shift, qui n'est pas l'auteur.
               */
              userId: actor.id,
            },
            select: { id: true },
          });

          await tx.debt.update({
            where: { id: debt.id },
            data: {
              paidAmount: new Prisma.Decimal(
                formatDebtRefundCents(paidCents + amountCents),
              ),
              status:
                outcome.status === "PAID"
                  ? DebtStatus.PAID
                  : DebtStatus.PARTIAL,
            },
            select: { id: true },
          });

          /*
           * Les **espèces** entrent dans le tiroir par un mouvement `PAY_IN`
           * dont le motif nomme le client et la dette (`D10`) : le mouvement
           * est donc **compté** dans le montant attendu (`RG-022`), sans
           * modification de la formule. Le montant et le motif sont
           * **acceptés par le module caisse** (`checkCashMovementInput`).
           */
          if (method === "CASH") {
            const movement = checkCashMovementInput(
              formatDebtRefundCents(amountCents),
              buildDebtRefundCashReason(debt.customer.name, debt.id),
            );

            if (!movement.ok) {
              throw new DebtRefundOperationError(
                movement.code === "invalid-amount"
                  ? "invalid-amount"
                  : "unknown",
              );
            }

            await tx.shiftCashMovement.create({
              data: {
                shiftId: openShift.id,
                type: "PAY_IN",
                amount: new Prisma.Decimal(movement.amount),
                reason: movement.reason,
                userId: actor.id,
              },
              select: { id: true },
            });
          }

          /*
           * Les **modes mobiles** incrémentent le **flottant** du shift
           * (`D11`, `RG-025`) : l'argent n'entre pas dans le tiroir, et
           * **aucun** mouvement de caisse n'est créé.
           */
          if (method === "MOMO") {
            await tx.shift.update({
              where: { id: openShift.id },
              data: {
                momoFloat: {
                  increment: new Prisma.Decimal(
                    formatDebtRefundCents(amountCents),
                  ),
                },
              },
              select: { id: true },
            });
          }

          if (method === "ORANGE_MONEY") {
            await tx.shift.update({
              where: { id: openShift.id },
              data: {
                orangeFloat: {
                  increment: new Prisma.Decimal(
                    formatDebtRefundCents(amountCents),
                  ),
                },
              },
              select: { id: true },
            });
          }

          /*
           * La **trace** (`SEC-01`, `D12`) est écrite dans la **même**
           * transaction que l'écriture métier : une trace impossible annule
           * l'opération entière. Elle ne porte **ni** référence mobile, **ni**
           * numéro de téléphone, **ni** code PIN : la référence vit dans
           * `DebtPayment.reference`, le journal reste un journal de sécurité.
           */
          await appendCustomerAuditEntry(
            tx,
            actor.id,
            CUSTOMER_AUDIT_ACTIONS.debtPayment,
            {
              targetId: debt.customerId,
              targetName: debt.customer.name,
              debtId: debt.id,
              amount: formatDebtRefundCents(amountCents),
              method,
              remainingAfter: formatDebtRefundCents(outcome.remainingCents),
              shiftId: openShift.id,
            },
          );

          return { paymentId: payment.id, status: outcome.status };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      return {
        ok: true,
        code: null,
        paymentId: written.paymentId,
        debtStatus: written.status,
      };
    } catch (error) {
      if (isRetryableConflict(error) && attempt < DEBT_REFUND_MAX_ATTEMPTS) {
        await delay(DEBT_REFUND_RETRY_DELAY_MS);
        continue;
      }

      return {
        ok: false,
        code: mapDebtRefundError(error),
        paymentId: null,
        debtStatus: null,
      };
    }
  }

  return {
    ok: false,
    code: "debt-payment-conflict",
    paymentId: null,
    debtStatus: null,
  };
}
