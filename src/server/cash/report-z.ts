import { PaymentMethod, Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import type {
  CashMovementView,
  ZAlert,
  ZDebtLine,
  ZReportView,
} from "@/lib/pos-shift";

import {
  computeExpectedCash,
  isPaidSale,
  saleCashReceived,
  splitPaymentsByMethod,
} from "./shift-math";
import { toCashMovementType } from "@/lib/pos-shift";

/**
 * Construction du **Rapport Z** — `FCT-204`, `§13.3`, `AD-14`.
 *
 * ## Les 7 blocs du CDC
 *
 * | # | Bloc | Source |
 * | :--- | :--- | :--- |
 * | 1 | Identité | `Shift`, `Register`, `User`, `ShopSettings` |
 * | 2 | Chiffre d'affaires | ventes payées du shift |
 * | 3 | Encaissements par mode | ventes payées + `PaymentDetail` |
 * | 4 | Caisse | `Shift` (fond, attendu, compté, écart) |
 * | 5 | Mouvements de caisse | `ShiftCashMovement` |
 * | 6 | Dettes du shift | ventes à crédit + `Debt` + `Customer` |
 * | 7 | Alertes | écart, remises > 10 %, annulations, actions sensibles |
 *
 * ## Le Rapport Z est **réservé à l'`Admin**
 *
 * La route `/reports/shifts` exige la permission `reports` (`AD-09`) : les
 * montants attendus et les écarts — masqués au caissier (`RG-021`) — n'y sont
 * lisibles que par les porteurs de cette permission.
 *
 * ## Un shift encore ouvert a un rapport **provisoire**
 *
 * Le bloc 4 affiche alors un montant attendu **calculé à l'instant** et
 * **aucun** montant compté ni écart : le Rapport Z d'un shift ouvert est un
 * état des lieux, pas une clôture.
 */

/** Actions d'audit considérées comme « sensibles » (bloc 7 du Rapport Z). */
const SENSITIVE_AUDIT_ACTIONS: readonly string[] = [
  "VOID_ITEM",
  "CANCEL_SALE",
  "OVERRIDE_DISCOUNT",
  "REFUND",
  "STOCK_ADJUST",
  "PRICE_CHANGE",
  "SHIFT_OPEN",
  "SHIFT_CLOSE",
  "CASH_PAY_IN",
  "CASH_PAY_OUT",
  "CASH_DIFFERENCE",
  /*
   * Actions sensibles du **PIN Manager** (`P3.4`) : une remise autorisée
   * au-delà du seuil (`RG-009`) et l'annulation d'un article déjà saisi
   * (`RG-010`). Elles figurent dans le bloc « Alertes » du Rapport Z : c'est
   * là que l'expert constate les gestes sensibles du shift (`SEC-04`).
   */
  "TICKET_DISCOUNT_APPLIED",
  "LINE_DISCOUNT_AUTHORIZED",
  "TICKET_ITEM_CANCELLED",
  /*
   * Le **remboursement** d'une vente (`FCT-408`, `P3.8c`) : c'est un geste
   * sensible — il sort de l'argent du tiroir, restitue du stock et de la
   * fidélité. Il figure donc, lui aussi, dans le bloc « Alertes ».
   */
  "SALE_REFUNDED",
];

/**
 * Taux au-delà duquel une remise est considérée comme excessive — `RG-009`.
 *
 * Exprimé en points de base : `1 000` = `10 %`. La remise **exactement**
 * égale à 10 % n'est pas une remise excessive (`RG-009` vise « > 10 % »).
 */
const DISCOUNT_ALERT_BASIS_POINTS = 1000n;

/** Échelle des points de base (facteur de conversion). */
const BASIS_POINTS_SCALE = new Prisma.Decimal(10_000);

/**
 * Calcule le taux de remise d'une ligne, en points de base.
 *
 * @param discount Remise appliquée.
 * @param base Montant de base **avant** remise.
 * @returns Le taux, en points de base (arrondi vers le haut).
 */
function discountBasisPoints(
  discount: Prisma.Decimal,
  base: Prisma.Decimal,
): bigint {
  if (base.lte(0)) {
    return 0n;
  }

  const scaled = discount
    .mul(BASIS_POINTS_SCALE)
    .div(base)
    .ceil()
    .toDecimalPlaces(0);

  return BigInt(scaled.toString());
}

/**
 * Somme les montants d'une liste de `Decimal`.
 *
 * @param values Montants à sommer.
 * @returns La somme exacte.
 */
function totalOf(values: readonly Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((total, value) => total.plus(value), new Prisma.Decimal(0));
}

/**
 * Construit le **Rapport Z** d'un shift — `FCT-204`, `§13.3`.
 *
 * @param shiftId Identifiant du shift.
 * @returns Le rapport, ou `null` si le shift n'existe pas.
 */
export async function buildZReport(
  shiftId: string,
): Promise<ZReportView | null> {
  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: {
      register: { select: { name: true } },
      cashier: { select: { name: true } },
      cashMovements: { orderBy: { createdAt: "asc" } },
      sales: {
        orderBy: { createdAt: "asc" },
        include: {
          payments: { select: { method: true, amount: true } },
          items: { select: { discount: true, totalPrice: true } },
        },
      },
    },
  });

  if (shift === null) {
    return null;
  }

  const settings = await prisma.shopSettings.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { shopName: true },
  });

  const paidSales = shift.sales.filter(
    (sale) => sale.status === TicketStatus.PAID,
  );

  const revenueTotal = totalOf(paidSales.map((sale) => sale.totalAmount));
  const salesCount = paidSales.length;
  const averageBasket =
    salesCount === 0
      ? new Prisma.Decimal(0)
      : revenueTotal.div(salesCount).toDecimalPlaces(2);

  /*
   * Bloc 3 — encaissements par mode (`§13.3`). La répartition est calculée
   * par une fonction **pure** qui n'applique qu'aux ventes **encaissées**
   * (`PAID` **et** mode de paiement présent — invariant `CDC v2.9`) : un
   * ticket suspendu (`OPEN`) n'entre dans aucun total.
   *
   * C'est l'agrégat **commercial** : une vente remboursée (`REFUNDED`) en
   * **sort** (`CDC v2.19`).
   */
  const paymentsByMethod = splitPaymentsByMethod(paidSales);

  const cash = paymentsByMethod.cash;
  const momo = paymentsByMethod.momo;
  const orangeMoney = paymentsByMethod.orangeMoney;
  const credit = paymentsByMethod.credit;
  const split = paymentsByMethod.split;

  /*
   * Bloc 4 — cash effectivement entré dans le tiroir (`RG-022`). Le calcul
   * est celui de `saleCashReceived()`, qui n'accepte que les ventes
   * **encaissées dans le tiroir** (`PAID` **ou** `REFUNDED`) : l'argent
   * d'une vente encaissée y est entré, il y reste compté même si la vente a
   * été remboursée depuis (`CDC v2.19`).
   */
  const cashReceived = totalOf(
    shift.sales.map((sale) =>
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
    ),
  );

  const payInTotal = totalOf(
    shift.cashMovements
      .filter((movement) => movement.type === "PAY_IN")
      .map((movement) => movement.amount),
  );

  const payOutTotal = totalOf(
    shift.cashMovements
      .filter((movement) => movement.type === "PAY_OUT")
      .map((movement) => movement.amount),
  );

  /*
   * Les **remboursements** sont des **sorties** de caisse : ils sont
   * portés par des mouvements de type `REFUND` (`CDC v2.19`).
   */
  const refundMovements = shift.cashMovements.filter(
    (movement) => movement.type === "REFUND",
  );

  const refundTotal = totalOf(
    refundMovements.map((movement) => movement.amount),
  );

  const computedExpected = computeExpectedCash({
    startingCash: shift.startingCash,
    cashReceived,
    payInTotal,
    payOutTotal,
    refundTotal,
  });

  const movements: CashMovementView[] = shift.cashMovements.map((movement) => ({
    id: movement.id,
    type: toCashMovementType(movement.type),
    amount: movement.amount.toString(),
    reason: movement.reason,
    createdAt: movement.createdAt.toISOString(),
  }));

  const debts = await buildShiftDebts(shift.id, shift.sales);

  const alerts = await buildShiftAlerts({
    shiftId: shift.id,
    openedAt: shift.openedAt,
    closedAt: shift.closedAt,
    cashDifference: shift.cashDifference,
    notes: shift.notes,
    sales: shift.sales,
  });

  return {
    identity: {
      shopName: settings?.shopName ?? "KWAMÉ POS",
      registerName: shift.register.name,
      cashierName: shift.cashier.name,
      shiftId: shift.id,
      openedAt: shift.openedAt.toISOString(),
      closedAt: shift.closedAt === null ? null : shift.closedAt.toISOString(),
    },
    revenue: {
      total: revenueTotal.toString(),
      salesCount,
      averageBasket: averageBasket.toString(),
    },
    refunds: {
      count: refundMovements.length,
      total: refundTotal.toString(),
    },
    payments: {
      cash: cash.toString(),
      momo: momo.toString(),
      orangeMoney: orangeMoney.toString(),
      credit: credit.toString(),
      split: split.toString(),
      liquidSubtotal: cash.plus(momo).plus(orangeMoney).toString(),
    },
    cashbox: {
      startingCash: shift.startingCash.toString(),
      expectedCash:
        shift.expectedCash === null
          ? computedExpected.toString()
          : shift.expectedCash.toString(),
      actualCash:
        shift.actualCash === null ? null : shift.actualCash.toString(),
      cashDifference:
        shift.cashDifference === null ? null : shift.cashDifference.toString(),
    },
    movements: { entries: movements },
    debts,
    alerts: { alerts },
  };
}

/**
 * Construit le bloc 6 — **dettes du shift** (`§13.3`).
 *
 * Seules les ventes **encaissées** (`PAID` **et** mode de paiement présent
 * — invariant `CDC v2.9`) sont retenues : un ticket suspendu n'est pas une
 * dette, il n'entre dans aucun agrégat.
 *
 * @param shiftId Identifiant du shift.
 * @param sales Ventes du shift.
 * @returns Les dettes du shift et leur total.
 */
async function buildShiftDebts(
  shiftId: string,
  sales: readonly {
    readonly id: string;
    readonly invoiceNo: string;
    readonly status: TicketStatus;
    readonly paymentMethod: PaymentMethod | null;
    readonly totalAmount: Prisma.Decimal;
    readonly payments: readonly {
      readonly method: PaymentMethod;
      readonly amount: Prisma.Decimal;
    }[];
  }[],
): Promise<{ readonly lines: readonly ZDebtLine[]; readonly total: string }> {
  const creditSaleIds = sales
    .filter(
      (sale) =>
        isPaidSale(sale) &&
        (sale.paymentMethod === PaymentMethod.CREDIT ||
          (sale.paymentMethod === PaymentMethod.SPLIT &&
            sale.payments.some(
              (payment) => payment.method === PaymentMethod.CREDIT,
            ))),
    )
    .map((sale) => sale.id);

  if (creditSaleIds.length === 0) {
    return { lines: [], total: "0.00" };
  }

  const debts = await prisma.debt.findMany({
    where: { saleId: { in: creditSaleIds } },
    include: {
      customer: { select: { name: true, phone: true } },
    },
  });

  if (debts.length === 0) {
    return { lines: [], total: "0.00" };
  }

  const customerIds = [...new Set(debts.map((debt) => debt.customerId))];

  const customerDebts = await prisma.debt.findMany({
    where: { customerId: { in: customerIds } },
    select: { customerId: true, totalAmount: true, paidAmount: true },
  });

  const outstandingByCustomer = new Map<string, Prisma.Decimal>();

  for (const customerId of customerIds) {
    const outstanding = customerDebts
      .filter((debt) => debt.customerId === customerId)
      .reduce(
        (total, debt) => total.plus(debt.totalAmount.minus(debt.paidAmount)),
        new Prisma.Decimal(0),
      );

    outstandingByCustomer.set(customerId, outstanding);
  }

  const lines: ZDebtLine[] = debts.map((debt) => ({
    saleId: debt.saleId ?? "",
    invoiceNo:
      sales.find((sale) => sale.id === debt.saleId)?.invoiceNo ?? "",
    customerName: debt.customer.name,
    customerPhone: debt.customer.phone,
    amount: debt.totalAmount.minus(debt.paidAmount).toString(),
    outstanding: (outstandingByCustomer.get(debt.customerId) ?? new Prisma.Decimal(0)).toString(),
    dueDate: debt.dueDate.toISOString(),
  }));

  const total = totalOf(
    lines.map((line) => new Prisma.Decimal(line.amount)),
  );

  return { lines, total: total.toString() };
}

/**
 * Construit le bloc 7 — **alertes** du shift (`§13.3`, `RG-023`, `RG-009`,
 * `RG-010`).
 *
 * @param input Éléments du calcul des alertes.
 * @returns Les alertes, de la plus récente à la plus ancienne.
 */
async function buildShiftAlerts(input: {
  readonly shiftId: string;
  readonly openedAt: Date;
  readonly closedAt: Date | null;
  readonly cashDifference: Prisma.Decimal | null;
  readonly notes: string | null;
  readonly sales: readonly {
    readonly id: string;
    readonly invoiceNo: string;
    readonly status: TicketStatus;
    readonly subTotal: Prisma.Decimal;
    readonly discountAmount: Prisma.Decimal;
    readonly createdAt: Date;
    readonly items: readonly {
      readonly discount: Prisma.Decimal;
      readonly totalPrice: Prisma.Decimal;
    }[];
  }[];
}): Promise<readonly ZAlert[]> {
  const alerts: ZAlert[] = [];

  if (input.cashDifference !== null && !input.cashDifference.isZero()) {
    alerts.push({
      kind: "cash-difference",
      amount: input.cashDifference.toString(),
      occurredAt: (input.closedAt ?? new Date()).toISOString(),
      detail: input.notes,
    });
  }

  for (const sale of input.sales) {
    if (sale.status === TicketStatus.CANCELLED || sale.status === TicketStatus.REFUNDED) {
      alerts.push({
        kind: "cancelled-sale",
        amount: sale.subTotal.toString(),
        occurredAt: sale.createdAt.toISOString(),
        detail: sale.invoiceNo,
      });
    }

    const ticketBase = sale.subTotal;
    const ticketRate = discountBasisPoints(sale.discountAmount, ticketBase);

    if (ticketRate > DISCOUNT_ALERT_BASIS_POINTS) {
      alerts.push({
        kind: "discount-over-limit",
        amount: sale.discountAmount.toString(),
        occurredAt: sale.createdAt.toISOString(),
        detail: sale.invoiceNo,
      });
    }

    for (const item of sale.items) {
      const lineBase = item.totalPrice.plus(item.discount);
      const lineRate = discountBasisPoints(item.discount, lineBase);

      if (lineRate > DISCOUNT_ALERT_BASIS_POINTS) {
        alerts.push({
          kind: "discount-over-limit",
          amount: item.discount.toString(),
          occurredAt: sale.createdAt.toISOString(),
          detail: sale.invoiceNo,
        });
      }
    }
  }

  const auditEntries = await prisma.auditLog.findMany({
    where: {
      action: { in: [...SENSITIVE_AUDIT_ACTIONS] },
      createdAt: {
        gte: input.openedAt,
        ...(input.closedAt !== null ? { lte: input.closedAt } : {}),
      },
    },
    orderBy: { createdAt: "asc" },
    select: { action: true, createdAt: true, details: true },
  });

  for (const entry of auditEntries) {
    alerts.push({
      kind: "sensitive-action",
      amount: null,
      occurredAt: entry.createdAt.toISOString(),
      detail: entry.action,
    });
  }

  return alerts.sort((left, right) =>
    right.occurredAt.localeCompare(left.occurredAt),
  );
}
