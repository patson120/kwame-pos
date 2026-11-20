import { describe, expect, it } from "vitest";

import {
  computePaymentFloatIncrements,
  computePaymentPlanTotals,
  findMobileOverpayment,
  isPosPaymentMethod,
  PAYMENT_ERROR_CODES,
  PAYMENT_MAX_AMOUNT_CENTS,
  paymentDigitsToCents,
  validatePaymentEntry,
  validatePaymentPlan,
  type PaymentEntry,
} from "@/lib/pos-payment";

/**
 * Tests du **domaine pur** du plan de paiement — sous-lot `P3.6`
 * (`FCT-402`, `FCT-403`, `RG-011`, `RG-012`, `RG-025`, `CTX-05`, `A2`, `A3`,
 * `A4`, `A6`).
 *
 * Le module est **pur** : aucune base de données, aucun effet de bord. Les
 * tests portent donc sur les **règles** — complétude du paiement, calcul de
 * la monnaie, référence de transaction et répartition des flottants.
 */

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

describe("plan de paiement — saisie du montant (FCT-402)", () => {
  it("convertit une saisie de pavé en centimes exacts", () => {
    expect(paymentDigitsToCents("500")).toBe(50_000);
    expect(paymentDigitsToCents("10000")).toBe(1_000_000);
    expect(paymentDigitsToCents("3800")).toBe(380_000);
  });

  it("refuse une saisie illisible, négative ou fractionnaire", () => {
    expect(paymentDigitsToCents("")).toBeNull();
    expect(paymentDigitsToCents("38.50")).toBeNull();
    expect(paymentDigitsToCents("-100")).toBeNull();
    expect(paymentDigitsToCents("12 500")).toBeNull();
  });

  it("refuse un montant hors plafond", () => {
    expect(
      paymentDigitsToCents(String(PAYMENT_MAX_AMOUNT_CENTS / 100 + 1)),
    ).toBeNull();
  });

  it("reconnaît les trois modes du plan", () => {
    expect(isPosPaymentMethod("CASH")).toBe(true);
    expect(isPosPaymentMethod("MOMO")).toBe(true);
    expect(isPosPaymentMethod("ORANGE_MONEY")).toBe(true);
    expect(isPosPaymentMethod("CREDIT")).toBe(false);
    expect(isPosPaymentMethod("SPLIT")).toBe(false);
    expect(isPosPaymentMethod(null)).toBe(false);
  });
});

describe("plan de paiement — validation d'une ligne (FCT-402, FCT-403)", () => {
  it("accepte un paiement espèces et normalise la référence à null", () => {
    const result = validatePaymentEntry({
      method: "CASH",
      amountCents: 380_000,
      reference: "IGNORÉ",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data).toEqual({
      method: "CASH",
      amountCents: 380_000,
      reference: null,
    });
  });

  it("refuse un montant nul, négatif ou fractionnaire", () => {
    for (const amountCents of [0, -100, 12.5, Number.NaN]) {
      const result = validatePaymentEntry({ method: "CASH", amountCents });

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.code).toBe("invalid-amount");
      }
    }
  });

  it("refuse un mode inconnu", () => {
    const result = validatePaymentEntry({
      method: "BITCOIN",
      amountCents: 380_000,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("invalid-method");
    }
  });

  it("exige une référence de transaction pour MTN MoMo et Orange Money", () => {
    for (const method of ["MOMO", "ORANGE_MONEY"] as const) {
      const missing = validatePaymentEntry({ method, amountCents: 380_000 });

      expect(missing.ok).toBe(false);

      if (!missing.ok) {
        expect(missing.code).toBe("reference-required");
      }

      const blank = validatePaymentEntry({
        method,
        amountCents: 380_000,
        reference: "   ",
      });

      expect(blank.ok).toBe(false);

      if (!blank.ok) {
        expect(blank.code).toBe("reference-required");
      }
    }
  });

  it("normalise la référence de transaction", () => {
    const result = validatePaymentEntry({
      method: "MOMO",
      amountCents: 380_000,
      reference: "  MP231104.1234.ABCDE  ",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.reference).toBe("MP231104.1234.ABCDE");
  });

  it("refuse une référence trop longue ou comportant des caractères interdits", () => {
    const tooLong = validatePaymentEntry({
      method: "MOMO",
      amountCents: 380_000,
      reference: "A".repeat(65),
    });

    expect(tooLong.ok).toBe(false);

    if (!tooLong.ok) {
      expect(tooLong.code).toBe("invalid-reference");
    }

    const forbidden = validatePaymentEntry({
      method: "MOMO",
      amountCents: 380_000,
      reference: "MP<script>",
    });

    expect(forbidden.ok).toBe(false);

    if (!forbidden.ok) {
      expect(forbidden.code).toBe("invalid-reference");
    }
  });
});

describe("plan de paiement — monnaie à rendre (RG-012, A3)", () => {
  it("calcule la monnaie d'un paiement espèces", () => {
    const totals = computePaymentPlanTotals([cash(500_000)], 380_000);

    expect(totals.cashCents).toBe(500_000);
    expect(totals.cashDueCents).toBe(380_000);
    expect(totals.changeCents).toBe(120_000);
  });

  it("ne rend aucune monnaie sur un paiement mobile", () => {
    const totals = computePaymentPlanTotals([momo(380_000)], 380_000);

    expect(totals.momoCents).toBe(380_000);
    expect(totals.cashCents).toBe(0);
    expect(totals.cashDueCents).toBe(0);
    expect(totals.changeCents).toBe(0);
  });

  it("calcule la monnaie sur la part espèces du total", () => {
    // 2 000 FCFA dus en espèces, 1 000 FCFA reçus en MoMo, 5 000 FCFA en
    // espèces : la monnaie est donc de 3 000 FCFA.
    const totals = computePaymentPlanTotals(
      [cash(500_000), momo(100_000)],
      300_000,
    );

    expect(totals.cashDueCents).toBe(200_000);
    expect(totals.changeCents).toBe(300_000);
  });

  it("additionne plusieurs lignes du même mode", () => {
    const totals = computePaymentPlanTotals(
      [cash(200_000), cash(180_000)],
      380_000,
    );

    expect(totals.cashCents).toBe(380_000);
    expect(totals.changeCents).toBe(0);
  });
});

describe("plan de paiement — complétude (RG-011, A2)", () => {
  it("refuse un panier vide", () => {
    const result = validatePaymentPlan({
      entries: [cash(380_000)],
      totalCents: 380_000,
      lineCount: 0,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("empty-cart");
    }
  });

  it("refuse un plan sans aucune ligne de paiement", () => {
    const result = validatePaymentPlan({
      entries: [],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("no-payment");
    }
  });

  it("refuse un paiement incomplet", () => {
    const result = validatePaymentPlan({
      entries: [cash(100_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("payment-incomplete");
    }
  });

  it("accepte un paiement complet et calcule la monnaie", () => {
    const result = validatePaymentPlan({
      entries: [cash(500_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(120_000);
    expect(result.data.firstMethod).toBe("CASH");
    expect(result.data.entries).toHaveLength(1);
  });

  it("accepte un plan fractionné et retient le premier mode (A6)", () => {
    const result = validatePaymentPlan({
      entries: [momo(200_000), cash(180_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.firstMethod).toBe("MOMO");
    expect(result.data.momoCents).toBe(200_000);
    expect(result.data.cashCents).toBe(180_000);
    expect(result.data.changeCents).toBe(0);
  });

  it("refuse un paiement mobile sans référence", () => {
    const result = validatePaymentPlan({
      entries: [{ method: "ORANGE_MONEY", amountCents: 380_000 }],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("reference-required");
    }
  });
});

describe("plan de paiement — surpaiement mobile (G1)", () => {
  it("refuse un surpaiement MTN MoMo", () => {
    const result = validatePaymentPlan({
      entries: [momo(500_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }
  });

  it("refuse un surpaiement Orange Money", () => {
    const result = validatePaymentPlan({
      entries: [orange(400_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }
  });

  it("additionne les lignes d'un même mode avant de comparer", () => {
    const result = validatePaymentPlan({
      entries: [momo(200_000, "MP-1"), momo(200_000, "MP-2")],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }
  });

  it("accepte un paiement mobile qui couvre exactement sa part", () => {
    const result = validatePaymentPlan({
      entries: [momo(380_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
  });

  it("accepte un paiement fractionné où le mobile ne fait que combler", () => {
    // 1 800 FCFA en espèces, 2 000 FCFA par MoMo : le mobile couvre
    // exactement la part qui lui revient.
    const result = validatePaymentPlan({
      entries: [cash(180_000), momo(200_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
  });

  it("accepte un excès d'espèces : c'est la monnaie à rendre", () => {
    const result = validatePaymentPlan({
      entries: [cash(500_000)],
      totalCents: 380_000,
      lineCount: 1,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(120_000);
  });

  it("désigne le mode mobile qui surpaie", () => {
    expect(findMobileOverpayment([momo(500_000)], 380_000)).toBe("MOMO");
    expect(findMobileOverpayment([orange(500_000)], 380_000)).toBe(
      "ORANGE_MONEY",
    );
    expect(findMobileOverpayment([cash(500_000)], 380_000)).toBeNull();
    expect(findMobileOverpayment([momo(380_000)], 380_000)).toBeNull();
  });
});

describe("plan de paiement — flottants séparés (RG-025, A4)", () => {
  it("ne fusionne jamais les espèces avec un flottant mobile", () => {
    const increments = computePaymentFloatIncrements([
      cash(500_000),
      momo(100_000),
      orange(50_000),
    ]);

    expect(increments.cashCents).toBe(500_000);
    expect(increments.momoCents).toBe(100_000);
    expect(increments.orangeCents).toBe(50_000);
  });

  it("laisse un flottant mobile à zéro lorsque le paiement est espèces", () => {
    const increments = computePaymentFloatIncrements([cash(500_000)]);

    expect(increments.cashCents).toBe(500_000);
    expect(increments.momoCents).toBe(0);
    expect(increments.orangeCents).toBe(0);
  });

  it("ne confond jamais les deux flottants mobiles", () => {
    const increments = computePaymentFloatIncrements([
      momo(100_000),
      orange(50_000),
    ]);

    expect(increments.momoCents).toBe(100_000);
    expect(increments.orangeCents).toBe(50_000);
  });
});

describe("plan de paiement — vocabulaire des refus", () => {
  it("expose un vocabulaire figé et sans doublon", () => {
    expect(new Set(PAYMENT_ERROR_CODES).size).toBe(PAYMENT_ERROR_CODES.length);
    expect(PAYMENT_ERROR_CODES).toContain("payment-incomplete");
    expect(PAYMENT_ERROR_CODES).toContain("reference-required");
    expect(PAYMENT_ERROR_CODES).toContain("empty-cart");
    expect(PAYMENT_ERROR_CODES).toContain("mobile-overpayment");
    expect(PAYMENT_ERROR_CODES).toContain("shift-closed");
  });
});
