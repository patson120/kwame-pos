import { describe, expect, it } from "vitest";

import {
  boundLoyaltyPointsInput,
  computeLoyaltyConversion,
  computeSettledValueCents,
  loyaltyPointValueCents,
  maxRedeemablePoints,
  POS_LOYALTY_DEFAULT_POINT_VALUE,
} from "@/lib/pos-loyalty";
import { computeLoyaltyPointsEarned } from "@/lib/pos-sale";

/**
 * Tests du **domaine pur** de la conversion de fidélité — sous-lot `P4.1 bis`
 * (`FCT-702`, `CDC v2.21`, `RG-014`, `RG-019`, `D2`, `D3`, `D7`).
 *
 * Le module est **pur** : il ne produit aucune écriture et ne dépend ni de
 * Prisma, ni de `next/*`, ni de `next-intl`. Les tests s'exécutent donc sans
 * base de données.
 */

/** Valeur d'un point, en FCFA — celle du seed (`ShopSettings`). */
const POINT_VALUE = 1000;

/** Valeur d'un point, en centimes. */
const POINT_VALUE_CENTS = 100_000;

describe("domaine de la fidélité — valeur du point (FCT-702)", () => {
  it("expose la valeur par défaut de 1 000 FCFA par point", () => {
    expect(POS_LOYALTY_DEFAULT_POINT_VALUE).toBe(1000);
    expect(loyaltyPointValueCents(POS_LOYALTY_DEFAULT_POINT_VALUE)).toBe(
      100_000,
    );
  });

  it("refuse une valeur de point nulle ou illisible", () => {
    expect(loyaltyPointValueCents(0)).toBeNull();
    expect(loyaltyPointValueCents(-1)).toBeNull();
    expect(loyaltyPointValueCents(10.5)).toBeNull();
  });
});

describe("domaine de la fidélité — conversion (D2, D3)", () => {
  it("convertit les points en remise, sans jamais de centime", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 2,
      customerPoints: 10,
      pointValue: POINT_VALUE,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.points).toBe(2);
    expect(result.data.discountCents).toBe(200_000);
    expect(result.data.discountAmount).toBe("2000.00");
    expect(result.data.clamped).toBe(false);
  });

  it("produit une remise qui est un multiple exact de la valeur du point", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 7,
      customerPoints: 10,
      pointValue: 250,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.discountCents % (250 * 100)).toBe(0);
    expect(result.data.discountAmount).toBe("1750.00");
  });

  it("borne la remise au total du ticket et accorde le maximum possible (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 10,
      customerPoints: 10,
      pointValue: POINT_VALUE,
      ticketTotalCents: 250_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    /*
     * Le ticket ne peut absorber que 2 points (2 500 FCFA) : le serveur
     * accorde le maximum possible et **rapporte** le nombre de points
     * effectivement consommés.
     */
    expect(result.data.points).toBe(2);
    expect(result.data.discountCents).toBe(200_000);
    expect(result.data.clamped).toBe(true);
  });

  it("n'accorde aucun point quand le ticket ne peut en absorber aucun", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 3,
      customerPoints: 10,
      pointValue: POINT_VALUE,
      ticketTotalCents: 50_000,
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.points).toBe(0);
    expect(result.data.discountCents).toBe(0);
  });

  it("refuse la conversion sans client (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: null,
      requestedPoints: 2,
      customerPoints: 10,
      pointValue: POINT_VALUE,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("no-customer");
  });

  it("refuse la conversion quand le solde est nul (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 2,
      customerPoints: 0,
      pointValue: POINT_VALUE,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("no-points");
  });

  it("refuse la conversion quand le solde est insuffisant (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 5,
      customerPoints: 3,
      pointValue: POINT_VALUE,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("insufficient-points");
  });

  it("refuse la conversion quand la valeur du point est nulle (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 2,
      customerPoints: 10,
      pointValue: 0,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-point-value");
  });

  it("refuse un nombre de points illisible (D3)", () => {
    const result = computeLoyaltyConversion({
      customerId: "client-1",
      requestedPoints: 2.5,
      customerPoints: 10,
      pointValue: POINT_VALUE,
      ticketTotalCents: 500_000,
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-points");
  });

  it("calcule le maximum convertible : le solde et le total du ticket", () => {
    expect(
      maxRedeemablePoints({
        ticketTotalCents: 500_000,
        pointValue: POINT_VALUE,
        customerPoints: 10,
      }),
    ).toBe(5);

    expect(
      maxRedeemablePoints({
        ticketTotalCents: 500_000,
        pointValue: POINT_VALUE,
        customerPoints: 3,
      }),
    ).toBe(3);

    expect(
      maxRedeemablePoints({
        ticketTotalCents: 500_000,
        pointValue: 0,
        customerPoints: 10,
      }),
    ).toBe(0);
  });
});

describe("domaine de la fidélité — saisie bornée (C4)", () => {
  it("ramène la saisie au maximum convertible", () => {
    expect(
      boundLoyaltyPointsInput({ value: "12", maxPoints: 3 }),
    ).toBe("3");
  });

  it("laisse une saisie inférieure ou égale au maximum", () => {
    expect(
      boundLoyaltyPointsInput({ value: "2", maxPoints: 3 }),
    ).toBe("2");
    expect(
      boundLoyaltyPointsInput({ value: "3", maxPoints: 3 }),
    ).toBe("3");
  });

  it("écarte les caractères non numériques, puis borne", () => {
    expect(
      boundLoyaltyPointsInput({ value: "1a2", maxPoints: 20 }),
    ).toBe("12");
    expect(
      boundLoyaltyPointsInput({ value: "1a2", maxPoints: 5 }),
    ).toBe("5");
  });

  it("accepte une saisie vide", () => {
    expect(boundLoyaltyPointsInput({ value: "", maxPoints: 5 })).toBe("");
  });

  it("borne à zéro quand aucun point n'est convertible", () => {
    expect(
      boundLoyaltyPointsInput({ value: "4", maxPoints: 0 }),
    ).toBe("0");
  });
});

describe("domaine de la fidélité — valeur réglée (D7, RG-019)", () => {
  it("additionne l'argent encaissé et les points convertis", () => {
    expect(
      computeSettledValueCents({
        collectedCents: 380_000,
        redeemedPointsCents: 200_000,
      }),
    ).toBe(580_000);
  });

  it("ignore les montants invalides", () => {
    expect(
      computeSettledValueCents({
        collectedCents: -1,
        redeemedPointsCents: 200_000,
      }),
    ).toBe(200_000);

    expect(
      computeSettledValueCents({
        collectedCents: 380_000,
        redeemedPointsCents: -5,
      }),
    ).toBe(380_000);
  });
});

describe("domaine de la fidélité — points gagnés sur la valeur réglée (D7)", () => {
  it("compte les points sur l'argent encaissé seul", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        pointValueCents: POINT_VALUE_CENTS,
        customerId: "client-1",
      }),
    ).toBe(3);
  });

  it("compte les points convertis comme de la valeur réglée", () => {
    /*
     * 3 800 FCFA encaissés + 2 000 FCFA convertis = 5 800 FCFA réglés :
     * la vente rapporte 5 points — et non 3.
     */
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        redeemedPointsCents: 200_000,
        pointValueCents: POINT_VALUE_CENTS,
        customerId: "client-1",
      }),
    ).toBe(5);
  });

  it("compte les points convertis seuls, quand rien n'est encaissé", () => {
    /*
     * 2 000 FCFA convertis et **rien** d'encaissé : la valeur réglée vaut
     * 2 000 FCFA — la vente rapporte 2 points.
     */
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 0,
        redeemedPointsCents: 200_000,
        pointValueCents: POINT_VALUE_CENTS,
        customerId: "client-1",
      }),
    ).toBe(2);
  });

  it("ne rapporte aucun point à une vente 100 % créditée (RG-019)", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 0,
        redeemedPointsCents: 0,
        pointValueCents: POINT_VALUE_CENTS,
        customerId: "client-1",
      }),
    ).toBe(0);
  });

  it("ne rapporte aucun point à une vente sans client", () => {
    expect(
      computeLoyaltyPointsEarned({
        collectedCents: 380_000,
        redeemedPointsCents: 200_000,
        pointValueCents: POINT_VALUE_CENTS,
        customerId: null,
      }),
    ).toBe(0);
  });
});
