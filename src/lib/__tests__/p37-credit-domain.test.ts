import { describe, expect, it } from "vitest";

import {
  addDaysToIsoDate,
  checkCreditLimit,
  computeOutstandingCents,
  CREDIT_DUE_DATE_DEFAULT_DAYS,
  defaultCreditDueDate,
  formatIsoDate,
  isCreditDueDatePast,
  isValidIsoDate,
  remainingCreditCents,
  type CustomerDebtSnapshot,
} from "@/lib/pos-credit";
import {
  computePaymentFloatIncrements,
  computePaymentPlanTotals,
  findCreditOverpayment,
  findModeOverpayment,
  isPosPaymentMethod,
  isPosPlanMethod,
  PAYMENT_ERROR_CODES,
  sumPaymentEntries,
  validateCreditContext,
  validatePaymentEntry,
  validatePaymentPlan,
  type CreditPlanContext,
  type PaymentEntry,
} from "@/lib/pos-payment";

/**
 * Tests du **domaine pur** du crédit et du split payment — sous-lot `P3.7`
 * (`FCT-404`, `FCT-405`, `RG-015`, `RG-016`, `RG-019`, `CTX-04`, `A2`, `A3`,
 * `A4`, `A5`, `A6`, `A8`).
 *
 * Les modules testés sont ** purs** : aucune base de données, aucun effet de
 * bord. Les tests portent donc sur les **règles** — encours, plafond,
 * échéance, couverture exacte du total et trésorerie.
 */

/** Total du ticket de référence : 3 800 FCFA (le riz du seed). */
const TOTAL_CENTS = 380_000;

/** Date du jour de référence des tests. */
const TODAY = "2026-03-10";

/** Échéance valide, postérieure au jour de référence. */
const DUE_DATE = "2026-04-09";

/** Une ligne de paiement espèces, en centimes. */
function cash(amountCents: number): PaymentEntry {
  return { method: "CASH", amountCents, reference: null };
}

/** Une ligne de paiement MTN MoMo, en centimes. */
function momo(amountCents: number, reference = "MP231104.1234.ABCDE"): PaymentEntry {
  return { method: "MOMO", amountCents, reference };
}

/** Une ligne de paiement Orange Money, en centimes. */
function orange(amountCents: number, reference = "OM-CAM-0001"): PaymentEntry {
  return { method: "ORANGE_MONEY", amountCents, reference };
}

/** Une ligne de paiement **crédit**, en centimes. */
function credit(amountCents: number): PaymentEntry {
  return { method: "CREDIT", amountCents, reference: null };
}

/**
 * Contexte de crédit valide — encours nul, plafond large.
 *
 * @returns Le contexte.
 */
function creditContext(
  overrides: Partial<CreditPlanContext> = {},
): CreditPlanContext {
  return {
    customerId: "client-1",
    dueDate: DUE_DATE,
    today: TODAY,
    outstandingCents: 0,
    creditLimitCents: 5_000_000,
    ...overrides,
  };
}

describe("crédit — vocabulaire du plan (FCT-404)", () => {
  it("reconnaît le crédit comme mode du plan, sans le confondre avec un mode qui rapporte de l'argent", () => {
    expect(isPosPlanMethod("CREDIT")).toBe(true);
    expect(isPosPaymentMethod("CREDIT")).toBe(false);
    expect(isPosPlanMethod("SPLIT")).toBe(false);
    expect(isPosPlanMethod(null)).toBe(false);
  });

  it("accepte une ligne de crédit sans référence", () => {
    const result = validatePaymentEntry({
      method: "CREDIT",
      amountCents: 380_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.method).toBe("CREDIT");
    expect(result.data.reference).toBeNull();
  });

  it("refuse une ligne de crédit qui porte une référence (A7)", () => {
    const result = validatePaymentEntry({
      method: "CREDIT",
      amountCents: 380_000,
      reference: "MP-2026-0001",
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-reference-forbidden");
    }
  });

  it("refuse un montant de crédit nul ou négatif", () => {
    for (const amountCents of [0, -100]) {
      const result = validatePaymentEntry({ method: "CREDIT", amountCents });

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.code).toBe("invalid-amount");
      }
    }
  });

  it("publie les codes de refus du crédit dans le vocabulaire figé", () => {
    for (const code of [
      "credit-customer-required",
      "credit-due-date-required",
      "credit-due-date-invalid",
      "credit-limit-exceeded",
      "credit-overpayment",
      "credit-reference-forbidden",
      "unknown-customer",
      "credit-customer-mismatch",
    ] as const) {
      expect(PAYMENT_ERROR_CODES).toContain(code);
    }
  });
});

describe("crédit — encours du client (RG-015, A3)", () => {
  it("additionne les dettes non soldées et exclut les dettes soldées", () => {
    const debts: readonly CustomerDebtSnapshot[] = [
      { totalAmountCents: 100_000, paidAmountCents: 0, status: "PENDING" },
      { totalAmountCents: 200_000, paidAmountCents: 50_000, status: "PARTIAL" },
      { totalAmountCents: 300_000, paidAmountCents: 300_000, status: "PAID" },
    ];

    // 100 000 (PENDING) + 150 000 (PARTIAL) — la dette soldée est exclue.
    expect(computeOutstandingCents(debts)).toBe(250_000);
  });

  it("compte une dette échue non soldée (OVERDUE)", () => {
    const debts: readonly CustomerDebtSnapshot[] = [
      { totalAmountCents: 120_000, paidAmountCents: 0, status: "OVERDUE" },
    ];

    expect(computeOutstandingCents(debts)).toBe(120_000);
  });

  it("ramène à zéro un reste de dette négatif", () => {
    const debts: readonly CustomerDebtSnapshot[] = [
      { totalAmountCents: 100_000, paidAmountCents: 120_000, status: "PARTIAL" },
    ];

    expect(computeOutstandingCents(debts)).toBe(0);
  });

  it("refuse le crédit qui dépasse le plafond (RG-015)", () => {
    expect(
      checkCreditLimit({
        outstandingCents: 400_000,
        creditLimitCents: 500_000,
        creditAmountCents: 150_000,
      }),
    ).toBe(false);
  });

  it("accepte le crédit qui tient dans le plafond", () => {
    expect(
      checkCreditLimit({
        outstandingCents: 400_000,
        creditLimitCents: 500_000,
        creditAmountCents: 100_000,
      }),
    ).toBe(true);
  });

  it("calcule le crédit restant", () => {
    expect(
      remainingCreditCents({
        outstandingCents: 400_000,
        creditLimitCents: 500_000,
        creditAmountCents: 150_000,
      }),
    ).toBe(-50_000);
  });
});

describe("crédit — date d'échéance (RG-016, A4)", () => {
  it("propose une échéance à trente jours par défaut", () => {
    expect(CREDIT_DUE_DATE_DEFAULT_DAYS).toBe(30);
    expect(defaultCreditDueDate(TODAY)).toBe("2026-04-09");
  });

  it("ajoute des jours sans saute de jour", () => {
    expect(addDaysToIsoDate("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToIsoDate("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("refuse une date illisible ou inexistante", () => {
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-3-1")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
    expect(isValidIsoDate("2026-02-28")).toBe(true);
  });

  it("détecte une échéance déjà passée", () => {
    expect(isCreditDueDatePast("2026-03-09", TODAY)).toBe(true);
    expect(isCreditDueDatePast(TODAY, TODAY)).toBe(false);
    expect(isCreditDueDatePast(DUE_DATE, TODAY)).toBe(false);
  });

  it("formate une date en date civile", () => {
    expect(formatIsoDate(new Date(2026, 2, 10))).toBe("2026-03-10");
  });

  it("refuse un crédit sans client (RG-016, A2)", () => {
    const result = validateCreditContext(
      creditContext({ customerId: null }),
      380_000,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-customer-required");
    }
  });

  it("refuse un crédit sans échéance (RG-016)", () => {
    const result = validateCreditContext(
      creditContext({ dueDate: null }),
      380_000,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-due-date-required");
    }
  });

  it("refuse une échéance passée (RG-016)", () => {
    const result = validateCreditContext(
      creditContext({ dueDate: "2026-03-09" }),
      380_000,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-due-date-invalid");
    }
  });

  it("refuse un crédit qui dépasse le plafond (RG-015)", () => {
    const result = validateCreditContext(
      creditContext({
        outstandingCents: 400_000,
        creditLimitCents: 500_000,
      }),
      380_000,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-limit-exceeded");
    }
  });

  it("valide un crédit conforme et rend ses données", () => {
    const result = validateCreditContext(
      creditContext({
        outstandingCents: 100_000,
        creditLimitCents: 500_000,
      }),
      380_000,
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.customerId).toBe("client-1");
    expect(result.data.dueDate).toBe(DUE_DATE);
    expect(result.data.amountCents).toBe(380_000);
    expect(result.data.outstandingCents).toBe(100_000);
    expect(result.data.creditLimitCents).toBe(500_000);
  });
});

describe("split payment — couverture exacte du total (FCT-405, A5)", () => {
  it("accepte un plan fractionné qui couvre exactement le total", () => {
    const result = validatePaymentPlan({
      entries: [cash(200_000), momo(180_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
    expect(result.data.cashDueCents).toBe(200_000);
    expect(result.data.coveredCents).toBe(TOTAL_CENTS);
  });

  it("accepte toujours un excès d'espèces : c'est la monnaie (RG-012)", () => {
    const result = validatePaymentPlan({
      entries: [cash(500_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(120_000);
  });

  it("refuse un sous-paiement fractionné (RG-011)", () => {
    const result = validatePaymentPlan({
      entries: [cash(100_000), momo(180_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("payment-incomplete");
    }
  });

  it("refuse un surpaiement mobile (G1)", () => {
    const result = validatePaymentPlan({
      entries: [momo(500_000, "MP-SURPAYE")],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }
  });

  it("additionne les lignes d'un même mode avant de comparer", () => {
    const sums = sumPaymentEntries([momo(100_000, "MP-1"), momo(80_000, "MP-2")]);

    expect(sums.momoCents).toBe(180_000);
  });

  it("couvre exactement le total avec des espèces et Orange Money", () => {
    const result = validatePaymentPlan({
      entries: [cash(180_000), orange(200_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
    expect(result.data.orangeCents).toBe(200_000);
  });

  it("accepte un plan mêlant espèces, mobile et crédit", () => {
    const result = validatePaymentPlan({
      entries: [cash(100_000), momo(80_000, "MP-1"), credit(200_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
      credit: creditContext(),
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
    expect(result.data.creditCents).toBe(200_000);
    expect(result.data.credit?.amountCents).toBe(200_000);
  });

  it("refuse un crédit qui couvre une part déjà couverte (FCT-405)", () => {
    const result = validatePaymentPlan({
      entries: [cash(100_000), credit(380_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
      credit: creditContext(),
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-overpayment");
    }
  });

  it("refuse un mobile qui empiète sur la part créditée (FCT-405)", () => {
    const result = validatePaymentPlan({
      entries: [momo(200_000, "MP-1"), credit(200_000)],
      totalCents: TOTAL_CENTS,
      lineCount: 1,
      credit: creditContext(),
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }
  });

  it("identifie le mode qui dépasse sa part", () => {
    expect(findModeOverpayment([credit(500_000)], TOTAL_CENTS)).toBe("CREDIT");
    expect(findCreditOverpayment([credit(500_000)], TOTAL_CENTS)).toBe(true);
    expect(findCreditOverpayment([credit(380_000)], TOTAL_CENTS)).toBe(false);
  });
});

describe("crédit — trésorerie et flottants (RG-019, A6)", () => {
  it("ne rapporte aucun argent : ni espèces, ni flottant MoMo, ni flottant Orange Money", () => {
    const floats = computePaymentFloatIncrements([credit(380_000)]);

    expect(floats.cashCents).toBe(0);
    expect(floats.momoCents).toBe(0);
    expect(floats.orangeCents).toBe(0);
  });

  it("n'entre pas dans le total encaissé, mais couvre bien le total", () => {
    const totals = computePaymentPlanTotals([credit(380_000)], TOTAL_CENTS);

    expect(totals.receivedCents).toBe(0);
    expect(totals.coveredCents).toBe(TOTAL_CENTS);
    expect(totals.creditCents).toBe(TOTAL_CENTS);
    expect(totals.changeCents).toBe(0);
  });

  it("ne crée pas de monnaie : le crédit occupe sa part du total", () => {
    const totals = computePaymentPlanTotals(
      [cash(100_000), credit(280_000)],
      TOTAL_CENTS,
    );

    expect(totals.cashDueCents).toBe(100_000);
    expect(totals.changeCents).toBe(0);
  });
});
