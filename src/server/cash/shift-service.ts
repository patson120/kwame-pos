import { Prisma, TicketStatus } from "@prisma/client";

import type { CashMovementType, ShiftActionResult, ShiftErrorCode } from "@/lib/pos-shift";
import { SHIFT_AUDIT_ACTIONS } from "@/lib/pos-shift";
import { prisma } from "@/lib/db";

import { appendShiftAuditEntry } from "./audit";
import type { CashActor } from "./actor";
import {
  checkBlindCloseInput,
  checkCashMovementInput,
  checkShiftClosing,
  checkShiftOpening,
} from "./guards";
import {
  computeCashDifference,
  computeExpectedCash,
  hasCashDifference,
  saleCashReceived,
} from "./shift-math";
import { validateStartingCash } from "@/lib/pos-shift";

/**
 * Écritures du module **caisse** — `FCT-201`, `FCT-202`, `FCT-203`,
 * `RG-020`, `RG-022`, `RG-024`, `SEC-01`, `SEC-03`, `AD-10`, `AD-11`.
 *
 * ## Une transaction par opération (`AD-11`)
 *
 * Chaque opération écrit **en une seule transaction** (`prisma.$transaction`) :
 *
 * | Opération | Écritures dans la transaction |
 * | :--- | :--- |
 * | ouverture | `Shift` + `Register.isOpen` + `AuditLog` |
 * | Pay-In / Pay-Out | `ShiftCashMovement` + `AuditLog` |
 * | clôture | `Shift` (attendu, compté, écart) + `Register.isOpen` + `AuditLog` (× 1 ou 2) |
 *
 * Une opération dont l'entrée de journal échouerait serait **annulée** : la
 * trace et l'écriture métier sont indissociables (`SEC-01`).
 *
 * ## Le Blind Close est calculé **ici**, et nulle part ailleurs (`AD-10`)
 *
 * Le montant attendu est calculé **dans la transaction de clôture**, à partir
 * des ventes payées du shift et de ses mouvements de caisse (`RG-022`). Il
 * n'est **jamais** calculé, transmis ou deviné côté client : la Server Action
 * de clôture ne reçoit que le **montant compté** et la **note**, et sa
 * réponse ne contient **ni** `expectedCash` **ni** `cashDifference`
 * (`RG-021`, `SEC-03`).
 */

/**
 * Erreur métier du module caisse, porteuse d'un code applicatif.
 */
class CashOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: ShiftErrorCode) {
    super(code);
    this.name = "CashOperationError";
  }
}

/**
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapCashError(error: unknown): ShiftErrorCode {
  if (error instanceof CashOperationError) {
    return error.code;
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  ) {
    // Conflit d'écriture sérialisable : deux ouvertures simultanées de la
    // même caisse. La seconde est refusée (`AD-15`).
    return "shift-already-open";
  }

  return "unknown";
}

/**
 * Ouvre un **shift** — `FCT-201`, `RG-020`, `AD-15`.
 *
 * Le **fond de caisse est obligatoire** : c'est la valeur déclarée par le
 * caissier à l'ouverture du tiroir. Elle est le premier terme du montant
 * attendu (`RG-022`).
 *
 * ## Une caisse désactivée n'ouvre **jamais** de shift (`FCT-207`, `R8`)
 *
 * L'état actif de la caisse est **relu dans la transaction d'ouverture** :
 * le refus `register-disabled` est donc **serveur**, il ne dépend d'aucun
 * état d'interface.
 *
 * ## Un caissier n'encaisse que sur **un** poste à la fois
 *
 * Le nombre de shifts ouverts **du caissier** est **compté dans la même
 * transaction** : le refus `cashier-shift-already-open` est donc, lui
 * aussi, **serveur**. Il ne dépend d'aucun état d'interface : un client
 * qui n'afficherait pas l'avertissement serait refusé malgré tout.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Caisse visée et fond de caisse saisi.
 * @returns Le résultat de l'opération.
 */
export async function openShift(
  actor: CashActor,
  input: { readonly registerId: string; readonly startingCash: string },
): Promise<ShiftActionResult> {
  const startingCash = validateStartingCash(input.startingCash);

  if (!startingCash.ok) {
    return { ok: false, code: startingCash.code, shiftId: null };
  }

  if (input.registerId.trim().length === 0) {
    return { ok: false, code: "register-not-found", shiftId: null };
  }

  try {
    const shift = await prisma.$transaction(
      async (tx) => {
        const register = await tx.register.findUnique({
          where: { id: input.registerId },
          select: { id: true, name: true, isActive: true },
        });

        if (register === null) {
          throw new CashOperationError("register-not-found");
        }

        const openShift = await tx.shift.findFirst({
          where: { registerId: register.id, closedAt: null },
          select: { id: true },
        });

        /*
         * Shifts ouverts **du caissier** : le décompte est fait **dans la
         * transaction d'ouverture**, donc sous le même niveau d'isolation que
         * la création du shift. Le refus est ainsi **serveur** : il ne
         * dépend d'aucun état d'interface (`FCT-208`, `NFR-03`).
         */
        const cashierOpenShiftCount = await tx.shift.count({
          where: { cashierId: actor.id, closedAt: null },
        });

        /*
         * L'état actif de la caisse est **relu dans la transaction**
         * (`FCT-207`, `R8`) : une caisse désactivée n'ouvre **jamais** de
         * shift, même si l'interface ne propose pas la caisse désactivée.
         */
        const guard = checkShiftOpening({
          registerExists: true,
          registerIsActive: register.isActive,
          hasOpenShift: openShift !== null,
          cashierHasOpenShift: cashierOpenShiftCount > 0,
        });

        if (!guard.ok) {
          throw new CashOperationError(guard.code);
        }

        const created = await tx.shift.create({
          data: {
            registerId: register.id,
            cashierId: actor.id,
            startingCash: new Prisma.Decimal(startingCash.value),
          },
          select: { id: true },
        });

        await tx.register.update({
          where: { id: register.id },
          data: { isOpen: true },
        });

        await appendShiftAuditEntry(
          tx,
          actor.id,
          SHIFT_AUDIT_ACTIONS.SHIFT_OPEN,
          {
            shiftId: created.id,
            registerId: register.id,
            registerName: register.name,
            cashierName: actor.name,
            startingCash: startingCash.value,
          },
        );

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return { ok: true, code: null, shiftId: shift.id };
  } catch (error) {
    return { ok: false, code: mapCashError(error), shiftId: null };
  }
}

/**
 * Enregistre un **Pay-In / Pay-Out** — `FCT-202`, `RG-024`.
 *
 * Le **motif est obligatoire** : il est la justification écrite du mouvement
 * et il figure au Rapport Z (bloc 5). Le Pay-Out est déduit de la
 * **trésorerie du shift** (il entre dans la formule `RG-022` avec un signe
 * négatif) et **n'est jamais** enregistré comme dépense comptable : le
 * module des dépenses est distinct (`P4.3`) et n'est pas touché ici.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Mouvement demandé.
 * @returns Le résultat de l'opération.
 */
export async function recordCashMovement(
  actor: CashActor,
  input: {
    readonly shiftId: string;
    readonly type: CashMovementType;
    readonly amount: string;
    readonly reason: string;
  },
): Promise<ShiftActionResult> {
  const movement = checkCashMovementInput(input.amount, input.reason);

  if (!movement.ok) {
    return { ok: false, code: movement.code, shiftId: input.shiftId };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const shift = await tx.shift.findUnique({
        where: { id: input.shiftId },
        select: {
          id: true,
          closedAt: true,
          registerId: true,
          register: { select: { name: true } },
        },
      });

      const guard = checkShiftClosing({
        shiftExists: shift !== null,
        isClosed: shift !== null && shift.closedAt !== null,
      });

      if (!guard.ok) {
        throw new CashOperationError(guard.code);
      }

      await tx.shiftCashMovement.create({
        data: {
          shiftId: input.shiftId,
          type: input.type,
          amount: new Prisma.Decimal(movement.amount),
          reason: movement.reason,
          userId: actor.id,
        },
      });

      await appendShiftAuditEntry(
        tx,
        actor.id,
        input.type === "PAY_IN"
          ? SHIFT_AUDIT_ACTIONS.CASH_PAY_IN
          : SHIFT_AUDIT_ACTIONS.CASH_PAY_OUT,
        {
          shiftId: input.shiftId,
          registerId: shift?.registerId,
          registerName: shift?.register.name,
          cashierName: actor.name,
          movementType: input.type,
          amount: movement.amount,
          reason: movement.reason,
        },
      );
    });

    return { ok: true, code: null, shiftId: input.shiftId };
  } catch (error) {
    return { ok: false, code: mapCashError(error), shiftId: input.shiftId };
  }
}

/**
 * Clôture **à l'aveugle** d'un shift — `FCT-203`, `RG-021`, `RG-023`,
 * `SEC-03`, `AD-10`.
 *
 * ## Ce que le caissier fournit
 *
 * Le **montant compté** et la **note** de clôture. Rien d'autre : ni le
 * montant attendu, ni l'écart, ni aucun paramètre d'URL ne peut les
 * alimenter.
 *
 * ## Ce que fait le serveur
 *
 * Dans **une seule transaction** :
 *
 * 1. le montant attendu est calculé (`RG-022`) ;
 * 2. l'écart est calculé (`actualCash − expectedCash`) ;
 * 3. le shift est clôturé (`closedAt`, `expectedCash`, `actualCash`,
 *    `cashDifference`, `notes`) ;
 * 4. la caisse est marquée fermée (`Register.isOpen`) ;
 * 5. la clôture est tracée (`AuditLog`), et l'écart **en plus** s'il est non
 *    nul (`RG-023`).
 *
 * ## Ce que le caissier reçoit
 *
 * Un simple succès : **ni** `expectedCash` **ni** `cashDifference`. L'écart
 * n'est visible que par l'`Admin`, dans le Rapport Z (`AD-09`, `AD-10`).
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Montant compté et note de clôture.
 * @returns Le résultat de l'opération (sans donnée de clôture).
 */
export async function closeShiftBlind(
  actor: CashActor,
  input: {
    readonly shiftId: string;
    readonly counted: string;
    readonly note: string;
  },
): Promise<ShiftActionResult> {
  const closing = checkBlindCloseInput(input.counted, input.note);

  if (!closing.ok) {
    return { ok: false, code: closing.code, shiftId: input.shiftId };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const shift = await tx.shift.findUnique({
        where: { id: input.shiftId },
        select: {
          id: true,
          registerId: true,
          startingCash: true,
          closedAt: true,
          register: { select: { name: true } },
        },
      });

      const guard = checkShiftClosing({
        shiftExists: shift !== null,
        isClosed: shift !== null && shift.closedAt !== null,
      });

      if (!guard.ok) {
        throw new CashOperationError(guard.code);
      }

      if (shift === null) {
        throw new CashOperationError("not-found");
      }

      /*
       * Les ventes retenues sont les ventes **encaissées dans le tiroir** du
       * shift (`PAID` **ou** `REFUNDED`) : l'argent d'une vente encaissée y
       * est entré, il y reste compté même si la vente a été remboursée
       * depuis (`CDC v2.19`). Le mode de paiement est nullable
       * (`CDC v2.9`) : `saleCashReceived()` applique explicitement l'invariant
       * « `PAID` ⇒ mode de paiement présent » et écarte toute vente qui n'en
       * porterait pas.
       */
      const sales = await tx.sale.findMany({
        where: {
          shiftId: shift.id,
          status: { in: [TicketStatus.PAID, TicketStatus.REFUNDED] },
        },
        select: {
          status: true,
          paymentMethod: true,
          amountTendered: true,
          changeGiven: true,
          payments: { select: { method: true, amount: true } },
        },
      });

      const cashReceived = sales
        .map((sale) =>
          saleCashReceived({
            status: sale.status,
            paymentMethod: sale.paymentMethod,
            amountTendered: sale.amountTendered,
            changeGiven: sale.changeGiven,
            payments: sale.payments.map((payment) => ({
              method: payment.method,
              amount: payment.amount,
            })),
          }),
        )
        .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0));

      const movements = await tx.shiftCashMovement.findMany({
        where: { shiftId: shift.id },
        select: { type: true, amount: true },
      });

      const payInTotal = movements
        .filter((movement) => movement.type === "PAY_IN")
        .reduce(
          (total, movement) => total.plus(movement.amount),
          new Prisma.Decimal(0),
        );

      const payOutTotal = movements
        .filter((movement) => movement.type === "PAY_OUT")
        .reduce(
          (total, movement) => total.plus(movement.amount),
          new Prisma.Decimal(0),
        );

      /*
       * Les **remboursements** sont des **sorties** de caisse : ils sont
       * portés par des mouvements de type `REFUND` (`CDC v2.19`, `RG-022`).
       */
      const refundTotal = movements
        .filter((movement) => movement.type === "REFUND")
        .reduce(
          (total, movement) => total.plus(movement.amount),
          new Prisma.Decimal(0),
        );

      const expectedCash = computeExpectedCash({
        startingCash: shift.startingCash,
        cashReceived,
        payInTotal,
        payOutTotal,
        refundTotal,
      });

      const actualCash = new Prisma.Decimal(closing.counted);
      const cashDifference = computeCashDifference(expectedCash, actualCash);
      const closedAt = new Date();

      await tx.shift.update({
        where: { id: shift.id },
        data: {
          closedAt,
          expectedCash,
          actualCash,
          cashDifference,
          notes: closing.note,
        },
      });

      await tx.register.update({
        where: { id: shift.registerId },
        data: { isOpen: false },
      });

      await appendShiftAuditEntry(tx, actor.id, SHIFT_AUDIT_ACTIONS.SHIFT_CLOSE, {
        shiftId: shift.id,
        registerId: shift.registerId,
        registerName: shift.register.name,
        cashierName: actor.name,
        expectedCash: expectedCash.toString(),
        actualCash: actualCash.toString(),
        cashDifference: cashDifference.toString(),
        note: closing.note,
        closedAt: closedAt.toISOString(),
      });

      if (hasCashDifference(cashDifference)) {
        await appendShiftAuditEntry(
          tx,
          actor.id,
          SHIFT_AUDIT_ACTIONS.CASH_DIFFERENCE,
          {
            shiftId: shift.id,
            registerId: shift.registerId,
            registerName: shift.register.name,
            cashierName: actor.name,
            amount: cashDifference.toString(),
            expectedCash: expectedCash.toString(),
            actualCash: actualCash.toString(),
            cashDifference: cashDifference.toString(),
            note: closing.note,
            closedAt: closedAt.toISOString(),
          },
        );
      }
    });

    return { ok: true, code: null, shiftId: input.shiftId };
  } catch (error) {
    return { ok: false, code: mapCashError(error), shiftId: input.shiftId };
  }
}
