import { PaymentMethod, Prisma, TicketStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  computeExpectedCash,
  isPaidSale,
  paidSalesOf,
  saleCashReceived,
  splitPaymentsByMethod,
  sumCashReceived,
  type SaleAggregateInput,
  type ShiftSaleCashInput,
} from "@/server/cash/shift-math";

/**
 * Tests de l'**invariant de nullabilité** du mode de paiement — CDC v2.9.
 *
 * ## L'invariant
 *
 * `Sale.paymentMethod` est **nullable** depuis l'amendement CDC v2.9 : un
 * ticket **suspendu** (`TicketStatus.OPEN`, `FCT-307`) n'est pas encaissé —
 * son mode de paiement n'existe qu'à la validation (`P3.8`). L'invariant
 * métier est donc :
 *
 * - une vente **`PAID`** porte **toujours** un mode de paiement ;
 * - un ticket **`OPEN`** n'en porte **aucun**.
 *
 * Ce module de caisse applique l'invariant **explicitement** : un ticket
 * suspendu, ou une vente `PAID` dont le mode de paiement ferait défaut, est
 * **écarté** des agrégats — chiffre d'affaires, caisse, dette — plutôt que
 * d'y être imputé à une modalité arbitraire.
 *
 * Les tests sont ** purs** : aucune base de données n'est touchée. L'invariant
 * lui-même est vérifié en base par `npm run db:verify` (122/122).
 */

/** Convertit une chaîne décimale en `Decimal` exact. */
function decimal(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

/** Vente encaissée en espèces. */
function cashSale(amount: string): ShiftSaleCashInput {
  return {
    status: TicketStatus.PAID,
    paymentMethod: PaymentMethod.CASH,
    amountTendered: decimal(amount),
    changeGiven: decimal("0"),
    payments: [],
  };
}

/** Ticket suspendu : statut `OPEN`, mode de paiement nul. */
function suspendedTicket(): ShiftSaleCashInput {
  return {
    status: TicketStatus.OPEN,
    paymentMethod: null,
    amountTendered: decimal("0"),
    changeGiven: decimal("0"),
    payments: [],
  };
}

/** Vente à crédit encaissée. */
function creditSale(amount: string): SaleAggregateInput {
  return {
    status: TicketStatus.PAID,
    paymentMethod: PaymentMethod.CREDIT,
    totalAmount: decimal(amount),
    payments: [],
  };
}

describe("caisse — invariant « PAID ⇒ mode de paiement présent » (CDC v2.9)", () => {
  it("reconnaît une vente encaissée", () => {
    expect(
      isPaidSale({
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
      }),
    ).toBe(true);
  });

  it("ne reconnaît pas un ticket suspendu", () => {
    expect(
      isPaidSale({ status: TicketStatus.OPEN, paymentMethod: null }),
    ).toBe(false);
  });

  it("ne reconnaît pas une vente encaissée sans mode de paiement", () => {
    // Cette vente ne doit pas exister (invariant vérifié par `db:verify`) :
    // si elle existait, elle serait écartée des agrégats.
    expect(
      isPaidSale({ status: TicketStatus.PAID, paymentMethod: null }),
    ).toBe(false);
  });

  it("n'extrait que les ventes encaissées", () => {
    const sales = [
      { id: "a", status: TicketStatus.PAID, paymentMethod: PaymentMethod.CASH },
      { id: "b", status: TicketStatus.OPEN, paymentMethod: null },
      { id: "c", status: TicketStatus.PAID, paymentMethod: null },
      {
        id: "d",
        status: TicketStatus.CANCELLED,
        paymentMethod: PaymentMethod.CASH,
      },
    ];

    const paid = paidSalesOf(sales);

    expect(paid.map((sale) => sale.id)).toEqual(["a"]);
  });
});

describe("caisse — un ticket suspendu n'entre dans aucun agrégat", () => {
  it("ne contribue à aucun cash encaissé", () => {
    expect(saleCashReceived(suspendedTicket()).toString()).toBe("0");
  });

  it("ne contribue à aucun cash dans la somme du shift", () => {
    const total = sumCashReceived([
      cashSale("10000"),
      suspendedTicket(),
    ]);

    expect(total.toString()).toBe("10000");
  });

  it("ne modifie pas le montant attendu du shift (RG-022)", () => {
    const sales = [cashSale("10000"), suspendedTicket()];

    const expected = computeExpectedCash({
      startingCash: decimal("10000.00"),
      cashReceived: sumCashReceived(sales),
      payInTotal: decimal("0"),
      payOutTotal: decimal("0"),
    });

    // 10 000 (fond) + 10 000 (vente encaissée) — le ticket suspendu n'apporte rien.
    expect(expected.toString()).toBe("20000");
  });

  it("n'entre dans aucune répartition par mode (bloc 3 du Rapport Z)", () => {
    const totals = splitPaymentsByMethod([
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        totalAmount: decimal("10000"),
        payments: [],
      },
      {
        status: TicketStatus.OPEN,
        paymentMethod: null,
        totalAmount: decimal("50000"),
        payments: [],
      },
    ]);

    expect(totals.cash.toString()).toBe("10000");
    expect(totals.momo.toString()).toBe("0");
    expect(totals.orangeMoney.toString()).toBe("0");
    expect(totals.credit.toString()).toBe("0");
    expect(totals.split.toString()).toBe("0");
  });

  it("n'entre dans aucune dette du shift (bloc 6 du Rapport Z)", () => {
    // Un ticket suspendu ne porte aucun mode de paiement : il ne peut pas
    // être une vente à crédit, et ne peut donc pas générer de dette.
    const totals = splitPaymentsByMethod([
      creditSale("12000"),
      {
        status: TicketStatus.OPEN,
        paymentMethod: null,
        totalAmount: decimal("50000"),
        payments: [],
      },
    ]);

    expect(totals.credit.toString()).toBe("12000");
  });
});

describe("caisse — une vente encaissée sans mode de paiement est écartée", () => {
  it("ne contribue à aucun cash", () => {
    const anomalous: ShiftSaleCashInput = {
      status: TicketStatus.PAID,
      paymentMethod: null,
      amountTendered: decimal("15000"),
      changeGiven: decimal("0"),
      payments: [],
    };

    expect(saleCashReceived(anomalous).toString()).toBe("0");
  });

  it("n'entre dans aucune répartition par mode", () => {
    const totals = splitPaymentsByMethod([
      {
        status: TicketStatus.PAID,
        paymentMethod: null,
        totalAmount: decimal("15000"),
        payments: [],
      },
    ]);

    expect(totals.cash.toString()).toBe("0");
    expect(totals.momo.toString()).toBe("0");
    expect(totals.orangeMoney.toString()).toBe("0");
    expect(totals.credit.toString()).toBe("0");
    expect(totals.split.toString()).toBe("0");
  });
});

describe("caisse — répartition par mode (bloc 3 du Rapport Z)", () => {
  it("impute chaque vente à sa modalité et les composantes du fractionnement", () => {
    const totals = splitPaymentsByMethod([
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        totalAmount: decimal("10000"),
        payments: [],
      },
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.MOMO,
        totalAmount: decimal("5000"),
        payments: [],
      },
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.ORANGE_MONEY,
        totalAmount: decimal("4000"),
        payments: [],
      },
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.CREDIT,
        totalAmount: decimal("3000"),
        payments: [],
      },
      {
        status: TicketStatus.PAID,
        paymentMethod: PaymentMethod.SPLIT,
        totalAmount: decimal("6000"),
        payments: [
          { method: PaymentMethod.CASH, amount: decimal("2000") },
          { method: PaymentMethod.MOMO, amount: decimal("3000") },
          { method: PaymentMethod.CREDIT, amount: decimal("1000") },
        ],
      },
    ]);

    expect(totals.cash.toString()).toBe("12000");
    expect(totals.momo.toString()).toBe("8000");
    expect(totals.orangeMoney.toString()).toBe("4000");
    expect(totals.credit.toString()).toBe("4000");
    expect(totals.split.toString()).toBe("6000");
  });
});
