import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  allocateSaleDiscount,
  accumulateProductMargins,
  computeBreakEvenThreshold,
  computeLineGrossMargin,
  computeNetProfit,
  computeSaleGrossMargin,
  computeSaleNetMargin,
  rankProductsByMargin,
  toQuantityString,
  type MarginLine,
  type RankedMarginLine,
} from "@/lib/analytics-margin";
import {
  centsToDecimalString,
  decimalToCents,
  parseMoneyToCents,
  toDecimal,
} from "@/lib/analytics-money";
import {
  computeAnalyticsPeriods,
  civilDateToInstant,
} from "@/lib/analytics-periods";

/**
 * Tests du **domaine** du tableau de bord — sous-lot `P4.3` (`RG-026`,
 * `RG-027`, `RG-028`, `RG-029`, `RG-014`, décisions `D7`, `D8`, `D9`, `D12`,
 * `D15`, `D19`).
 *
 * Module **pur** : aucun accès à la base, aucun rendu. Les montants sont
 * manipulés en **`Decimal`** exclusivement : un `Float` y introduirait un
 * arrondi binaire silencieux (`RG-014`).
 */

/**
 * Lignes de la **vente témoin** du §14.8 du CDC.
 *
 * | Ligne | Quantité | Prix | Coût | Marge brute |
 * | :--- | ---: | ---: | ---: | ---: |
 * | Riz Dinor 5kg | 2 | 3 800 | 3 200 | 1 200 |
 * | Huile Palme 1L | 1 | 1 100 | 950 | 150 |
 * | Lait Nido (boîte) | 10 | 320 | 290 | 300 |
 */
const WITNESS_LINES: readonly RankedMarginLine[] = [
  {
    productId: "produit-riz",
    productName: "Riz Dinor 5kg",
    unitPrice: "3800.00",
    unitCost: "3200.00",
    quantity: "2",
  },
  {
    productId: "produit-huile",
    productName: "Huile Palme 1L",
    unitPrice: "1100.00",
    unitCost: "950.00",
    quantity: "1",
  },
  {
    productId: "produit-nido",
    productName: "Lait Nido (boîte)",
    unitPrice: "320.00",
    unitCost: "290.00",
    quantity: "10",
  },
];

/** Remise de ticket de la vente témoin : **400 FCFA**. */
const WITNESS_DISCOUNT = "400.00";

/** Total encaissé de la vente témoin : **11 500 FCFA**. */
const WITNESS_REVENUE = "11500.00";

/** Coût de revient de la vente témoin : **10 250 FCFA**. */
const WITNESS_COST_OF_GOODS = "10250.00";

describe("P4.3 — marge brute et marge nette (RG-026, D7)", () => {
  it("calcule la marge brute de la vente témoin : 1 650 FCFA", () => {
    const gross = computeSaleGrossMargin(WITNESS_LINES);

    expect(gross.toFixed(2)).toBe("1650.00");
  });

  it("calcule la marge brute ligne par ligne", () => {
    expect(
      WITNESS_LINES.map((line) => computeLineGrossMargin(line).toFixed(2)),
    ).toEqual(["1200.00", "150.00", "300.00"]);
  });

  it("calcule la marge nette de la vente témoin : 1 250 FCFA", () => {
    const net = computeSaleNetMargin(WITNESS_LINES, WITNESS_DISCOUNT);

    expect(net.toFixed(2)).toBe("1250.00");
  });

  it("réconcilie la marge nette avec le total encaissé moins le coût de revient", () => {
    // `RG-026` : marge nette = total encaissé − coût de revient.
    const costOfGoods = WITNESS_LINES.reduce(
      (total, line) =>
        total.plus(toDecimal(line.unitCost).times(toDecimal(line.quantity))),
      new Prisma.Decimal(0),
    );

    expect(costOfGoods.toFixed(2)).toBe(WITNESS_COST_OF_GOODS);
    expect(
      toDecimal(WITNESS_REVENUE).minus(costOfGoods).toFixed(2),
    ).toBe("1250.00");
    expect(
      computeSaleNetMargin(WITNESS_LINES, WITNESS_DISCOUNT).toFixed(2),
    ).toBe("1250.00");
  });

  it("convertit une quantité en `Float` en chaîne décimale la plus courte", () => {
    expect(toQuantityString(2)).toBe("2");
    expect(toQuantityString(2.5)).toBe("2.5");
    expect(toQuantityString(10)).toBe("10");
  });

  it("ne fait transiter aucun montant par un `Float`", () => {
    // 0.1 + 0.2 = 0.30000000000000004 en binaire : l'écart est visible ici.
    const lines: readonly MarginLine[] = [
      { unitPrice: "0.30", unitCost: "0.00", quantity: "1" },
    ];

    expect(computeSaleGrossMargin(lines).toFixed(2)).toBe("0.30");
  });
});

describe("P4.3 — prorata de la remise de ticket (RG-026, D7)", () => {
  it("répartit la remise au prorata des montants de ligne", () => {
    const allocations = allocateSaleDiscount(WITNESS_LINES, WITNESS_DISCOUNT);

    expect(allocations.map((allocation) => allocation.share)).toEqual([
      "255.47",
      "36.97",
      "107.56",
    ]);
  });

  it("produit une somme de quotes-parts exactement égale à la remise", () => {
    const allocations = allocateSaleDiscount(WITNESS_LINES, WITNESS_DISCOUNT);

    const sum = allocations.reduce(
      (total, allocation) => total.plus(toDecimal(allocation.share)),
      new Prisma.Decimal(0),
    );

    expect(sum.toFixed(2)).toBe(WITNESS_DISCOUNT);
  });

  it("impute le reliquat de centimes à la ligne la plus longue", () => {
    const allocations = allocateSaleDiscount(WITNESS_LINES, WITNESS_DISCOUNT);

    // La ligne la plus longue est « Riz Dinor 5kg » (7 600 FCFA bruts) :
    // elle porte le centime de reliquat (255.46 + 0.01 = 255.47).
    expect(allocations[0]?.share).toBe("255.47");
  });

  it("ne perd aucun centime sur une remise à trois décimales", () => {
    const lines: readonly MarginLine[] = [
      { unitPrice: "33.33", unitCost: "0.00", quantity: "3" },
      { unitPrice: "10.00", unitCost: "0.00", quantity: "1" },
    ];

    const allocations = allocateSaleDiscount(lines, "10.00");

    const sum = allocations.reduce(
      (total, allocation) => total.plus(toDecimal(allocation.share)),
      new Prisma.Decimal(0),
    );

    expect(sum.toFixed(2)).toBe("10.00");
  });

  it("renvoie des quotes-parts nulles pour une vente sans remise", () => {
    const allocations = allocateSaleDiscount(WITNESS_LINES, "0.00");

    expect(allocations.map((allocation) => allocation.share)).toEqual([
      "0.00",
      "0.00",
      "0.00",
    ]);
  });

  it("ne divise jamais par zéro sur une vente sans ligne", () => {
    expect(allocateSaleDiscount([], "400.00")).toEqual([]);
  });
});

describe("P4.3 — classement des produits par marge (D12)", () => {
  it("classe par marge décroissante et répartit la remise de ticket", () => {
    const margins = accumulateProductMargins([
      { discount: WITNESS_DISCOUNT, lines: WITNESS_LINES },
    ]);

    const ranked = rankProductsByMargin(margins, 5);

    expect(ranked.map((product) => product.productName)).toEqual([
      "Riz Dinor 5kg",
      "Lait Nido (boîte)",
      "Huile Palme 1L",
    ]);
    expect(ranked.map((product) => product.margin.toFixed(2))).toEqual([
      "944.53",
      "192.44",
      "113.03",
    ]);

    // La somme des marges par produit est **exactement** la marge nette.
    const sum = ranked.reduce(
      (total, product) => total.plus(product.margin),
      new Prisma.Decimal(0),
    );

    expect(sum.toFixed(2)).toBe("1250.00");
  });

  it("conserve la quantité vendue par produit", () => {
    const margins = accumulateProductMargins([
      { discount: WITNESS_DISCOUNT, lines: WITNESS_LINES },
    ]);

    const riz = margins.find(
      (product) => product.productName === "Riz Dinor 5kg",
    );

    expect(riz?.quantity.toString()).toBe("2");
  });

  it("tranche l'égalité de marge par le nom du produit", () => {
    const margins = accumulateProductMargins([
      {
        discount: "0.00",
        lines: [
          {
            productId: "b",
            productName: "Braise",
            unitPrice: "100.00",
            unitCost: "50.00",
            quantity: "1",
          },
          {
            productId: "a",
            productName: "Arachide",
            unitPrice: "100.00",
            unitCost: "50.00",
            quantity: "1",
          },
        ],
      },
    ]);

    expect(
      rankProductsByMargin(margins, 5).map((product) => product.productName),
    ).toEqual(["Arachide", "Braise"]);
  });

  it("limite le classement au nombre demandé", () => {
    const margins = accumulateProductMargins([
      { discount: "0.00", lines: WITNESS_LINES },
    ]);

    expect(rankProductsByMargin(margins, 2)).toHaveLength(2);
    expect(rankProductsByMargin(margins, 0)).toHaveLength(0);
  });
});

describe("P4.3 — pertes et bénéfice net (RG-028, D8)", () => {
  it("déduit les pertes et les dépenses de la marge nette", () => {
    const profit = computeNetProfit({
      netMargin: toDecimal("1250.00"),
      losses: toDecimal("300.00"),
      expenses: toDecimal("40500.00"),
    });

    expect(profit.netProfit.toFixed(2)).toBe("-39550.00");
  });

  it("renvoie chaque terme séparément, pour un calcul vérifiable à l'écran", () => {
    const profit = computeNetProfit({
      netMargin: toDecimal("1250.00"),
      losses: toDecimal("300.00"),
      expenses: toDecimal("450.00"),
    });

    expect(profit.netMargin.toFixed(2)).toBe("1250.00");
    expect(profit.losses.toFixed(2)).toBe("300.00");
    expect(profit.expenses.toFixed(2)).toBe("450.00");
    expect(profit.netProfit.toFixed(2)).toBe("500.00");
  });
});

describe("P4.3 — seuil de rentabilité (RG-027, D9)", () => {
  it("calcule le seuil à partir des charges fixes et du taux de marge brute", () => {
    // charges fixes = loyer 25 000 + ENEO 12 500 + Camwater 3 000.
    const threshold = computeBreakEvenThreshold({
      fixedCosts: toDecimal("40500.00"),
      grossMargin: toDecimal("1650.00"),
      revenue: toDecimal(WITNESS_REVENUE),
    });

    expect(threshold?.toFixed(2)).toBe("282272.73");
  });

  it("laisse le seuil indéfini quand le chiffre d'affaires est nul", () => {
    const threshold = computeBreakEvenThreshold({
      fixedCosts: toDecimal("40500.00"),
      grossMargin: toDecimal("0.00"),
      revenue: toDecimal("0.00"),
    });

    expect(threshold).toBeNull();
  });

  it("laisse le seuil indéfini quand le taux de marge brute n'est pas positif", () => {
    const threshold = computeBreakEvenThreshold({
      fixedCosts: toDecimal("40500.00"),
      grossMargin: toDecimal("-100.00"),
      revenue: toDecimal("11500.00"),
    });

    expect(threshold).toBeNull();
  });
});

describe("P4.3 — périodes civiles camerounaises (D15)", () => {
  it("borne la journée à la date du jour", () => {
    const periods = computeAnalyticsPeriods("2026-11-25");

    expect(periods.day.startCivil).toBe("2026-11-25");
    expect(periods.day.endCivil).toBe("2026-11-25");
    expect(periods.day.start.toISOString()).toBe("2026-11-24T23:00:00.000Z");
    expect(periods.day.end.toISOString()).toBe("2026-11-25T23:00:00.000Z");
  });

  it("fait courir la semaine civile du lundi à aujourd'hui", () => {
    const periods = computeAnalyticsPeriods("2026-11-25");

    expect(periods.week.startCivil).toBe("2026-11-23");
    expect(periods.week.endCivil).toBe("2026-11-25");
    expect(periods.week.start.toISOString()).toBe("2026-11-22T23:00:00.000Z");
  });

  it("borne le mois au mois civil complet", () => {
    const periods = computeAnalyticsPeriods("2026-11-25");

    expect(periods.month.startCivil).toBe("2026-11-01");
    expect(periods.month.endCivil).toBe("2026-11-30");
    expect(periods.month.start.toISOString()).toBe("2026-10-31T23:00:00.000Z");
    expect(periods.month.end.toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });

  it("applique le décalage camerounais UTC+01:00 au minuit civil", () => {
    expect(civilDateToInstant("2026-11-01").toISOString()).toBe(
      "2026-10-31T23:00:00.000Z",
    );
  });
});

describe("P4.3 — montants exacts (RG-014, RG-029, D19)", () => {
  it("lit un montant négatif sans le ramener à zéro", () => {
    // Un écart de caisse manquant est **négatif** : le ramener à zéro le
    // ferait disparaître du tableau de caisse.
    expect(decimalToCents(new Prisma.Decimal("-500.00"))).toBe(-50_000);
    expect(centsToDecimalString(-50_000)).toBe("-500.00");
  });

  it("lit un montant positif et un montant décimal", () => {
    expect(decimalToCents(new Prisma.Decimal("1250.00"))).toBe(125_000);
    expect(decimalToCents(new Prisma.Decimal("0.05"))).toBe(5);
  });

  it("tolère les séparateurs de milliers et la virgule décimale", () => {
    expect(parseMoneyToCents("12 500")).toBe(1_250_000);
    expect(parseMoneyToCents("12\u00A0500")).toBe(1_250_000);
    expect(parseMoneyToCents("12\u202F500")).toBe(1_250_000);
    expect(parseMoneyToCents("12500,50")).toBe(1_250_050);
  });

  it("refuse une saisie illisible", () => {
    expect(parseMoneyToCents("")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("12.345")).toBeNull();
  });
});
