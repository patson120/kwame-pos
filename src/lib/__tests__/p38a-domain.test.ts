import { describe, expect, it } from "vitest";

import {
  computeLoyaltyPointsEarned,
  computeSalePaymentLines,
  LOYALTY_POINT_VALUE_FALLBACK_CENTS,
  resolveSalePaymentMethod,
  SALE_AUDIT_ACTIONS,
  SALE_ERROR_CODES,
  sumSalePaymentLines,
} from "@/lib/pos-sale";
import type { PaymentEntry } from "@/lib/pos-payment";

/**
 * Tests du **domaine pur** de la validation d'une vente — sous-lot
 * `P3.8a` (`FCT-406`, `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`,
 * `SEC-01`, `A5`, `A7`, `A11`, `A12`).
 *
 * Le module est **pur** : il ne produit aucune écriture et ne dépend ni de
 * Prisma, ni de `next/*`, ni de `next-intl`. Les tests s'exécutent donc sans
 * base de données.
 */

/**
 * Construit une ligne de paiement validée.
 *
 * @param method Mode de paiement.
 * @param amountCents Montant en centimes.
 * @param reference Référence de transaction.
 * @returns La ligne de paiement.
 */
function entry(
  method: PaymentEntry["method"],
  amountCents: number,
  reference: string | null = null,
): PaymentEntry {
  return { method, amountCents, reference };
}

describe("domaine de la vente — mode de paiement effectif (A5)", () => {
  it("porte le mode unique du plan", () => {
    expect(resolveSalePaymentMethod([entry("CASH", 380_000)])).toBe("CASH");
    expect(
      resolveSalePaymentMethod([entry("MOMO", 380_000, "MP-1")]),
    ).toBe("MOMO");
    expect(
      resolveSalePaymentMethod([entry("ORANGE_MONEY", 380_000, "OM-1")]),
    ).toBe("ORANGE_MONEY");
    expect(
      resolveSalePaymentMethod([entry("CREDIT", 380_000)]),
    ).toBe("CREDIT");
  });

  it("porte SPLIT dès que le plan comporte deux modes distincts", () => {
    expect(
      resolveSalePaymentMethod([
        entry("CASH", 200_000),
        entry("MOMO", 180_000, "MP-2"),
      ]),
    ).toBe("SPLIT");
  });

  it("ne confond pas deux lignes du même mode avec un paiement fractionné", () => {
    expect(
      resolveSalePaymentMethod([
        entry("CASH", 200_000),
        entry("CASH", 180_000),
      ]),
    ).toBe("CASH");
  });

  it("renvoie null pour un plan vide", () => {
    expect(resolveSalePaymentMethod([])).toBeNull();
  });
});

describe("domaine de la vente — points de fidélité (A7, FCT-702)", () => {
  it("compte un point par tranche de 1 000 FCFA encaissée", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(3);
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 1_000_000,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(10);
  });

  it("arrondit au plancher : 999 FCFA encaissés n'attribuent aucun point", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 99_900,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(0);
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 100_000,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(1);
  });

  it("n'attribue aucun point à un encaissement nul ou invalide", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 0,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(0);
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: -1,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(0);
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        pointValueCents: 0,
        customerId: "client-1",
      }),
    ).toBe(0);
  });

  /*
   * La règle de l'architecte : la fidélité ne se gagne que sur l'argent
   * **encaissé**. Une vente **100 % créditée** n'encaisse rien : elle ne
   * rapporte donc **aucun** point.
   */
  it("ne rapporte aucun point à une vente entièrement créditée", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 0,
        pointValueCents: 100_000,
        customerId: "client-1",
      }),
    ).toBe(0);
  });

  /*
   * L'invariant : le nombre de points portés par la vente est **exactement**
   * le nombre de points crédités au client. Une vente **sans client** ne
   * crédite donc **aucun** point, et n'en porte aucun.
   */
  it("ne crédite aucun point à une vente sans client", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        pointValueCents: 100_000,
        customerId: null,
      }),
    ).toBe(0);
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        pointValueCents: 100_000,
        customerId: "   ",
      }),
    ).toBe(0);
  });

  it("expose une valeur par défaut de 1 000 FCFA par point", () => {
    expect(LOYALTY_POINT_VALUE_FALLBACK_CENTS).toBe(100_000);
  });
});

describe("domaine de la vente — lignes de paiement nettes (A5, FCT-405)", () => {
  it("déduit la monnaie des espèces et conserve les références mobiles", () => {
    const lines = computeSalePaymentLines(
      [
        entry("CASH", 250_000),
        entry("MOMO", 180_000, "MP-3"),
      ],
      50_000,
    );

    expect(lines).toEqual([
      { method: "CASH", amountCents: 200_000, reference: null },
      { method: "MOMO", amountCents: 180_000, reference: "MP-3" },
    ]);
  });

  it("donne une somme de lignes exactement égale au total de la vente", () => {
    const lines = computeSalePaymentLines(
      [entry("CASH", 430_000)],
      50_000,
    );

    expect(sumSalePaymentLines(lines)).toBe(380_000);
  });

  it("ne modifie rien lorsque la vente ne rend pas de monnaie", () => {
    const lines = computeSalePaymentLines(
      [entry("CASH", 380_000), entry("MOMO", 1, "MP-4")],
      0,
    );

    expect(lines[0]?.amountCents).toBe(380_000);
    expect(sumSalePaymentLines(lines)).toBe(380_001);
  });

  it("déduit la monnaie de la dernière ligne espèces", () => {
    const lines = computeSalePaymentLines(
      [entry("CASH", 100_000), entry("CASH", 150_000)],
      50_000,
    );

    expect(lines).toEqual([
      { method: "CASH", amountCents: 100_000, reference: null },
      { method: "CASH", amountCents: 100_000, reference: null },
    ]);
  });

  it("ignore une monnaie nulle ou négative", () => {
    const lines = computeSalePaymentLines([entry("CASH", 380_000)], -10);

    expect(lines[0]?.amountCents).toBe(380_000);
  });
});

describe("domaine de la vente — vocabulaire des refus (A11)", () => {
  it("porte tous les refus explicites attendus", () => {
    for (const code of [
      "shift-closed",
      "payment-incomplete",
      "credit-limit-exceeded",
      "credit-customer-required",
      "stock-unavailable",
      "sale-conflict",
      "loyalty-conversion-forbidden",
      "loyalty-conversion-refused",
    ]) {
      expect(SALE_ERROR_CODES).toContain(code);
    }
  });

  it("ne porte aucun refus en double", () => {
    expect(new Set(SALE_ERROR_CODES).size).toBe(SALE_ERROR_CODES.length);
  });
});

describe("domaine de la vente — journal d'audit (SEC-01, A12)", () => {
  it("trace la validation de la vente sous l'action SALE_VALIDATED", () => {
    expect(SALE_AUDIT_ACTIONS.VALIDATED).toBe("SALE_VALIDATED");
  });

  it("réutilise le vocabulaire des remises et des dérogations", () => {
    expect(SALE_AUDIT_ACTIONS.LINE_DISCOUNT_AUTHORIZED).toBe(
      "LINE_DISCOUNT_AUTHORIZED",
    );
    expect(SALE_AUDIT_ACTIONS.TICKET_DISCOUNT_APPLIED).toBe(
      "TICKET_DISCOUNT_APPLIED",
    );
    expect(SALE_AUDIT_ACTIONS.LINE_DETAIL_PRICE_AUTHORIZED).toBe(
      "LINE_DETAIL_PRICE_AUTHORIZED",
    );
  });
});
