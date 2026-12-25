import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  CLOSING_NOTE_MIN_LENGTH,
  QUICK_DENOMINATIONS,
  addDenomination,
  buildCsv,
  parseShiftHistoryFilters,
  toKeypadDigits,
  validateCashReason,
  validateClosingNote,
  validateMovementAmount,
  validateStartingCash,
} from "@/lib/pos-shift";
import {
  checkBlindCloseInput,
  checkCashMovementInput,
  checkShiftClosing,
  checkShiftOpening,
} from "@/server/cash/guards";
import {
  computeCashDifference,
  computeExpectedCash,
  hasCashDifference,
  sumCashReceived,
  sumDecimals,
} from "@/server/cash/shift-math";

/**
 * Tests unitaires du **module caisse** — `FCT-201`…`FCT-203`, `RG-020`,
 * `RG-021`, `RG-022`, `RG-023`, `RG-024`, `SEC-03`, `AD-10`, `AD-13`.
 *
 * Les règles testées ici sont **pures** : aucune base de données n'est
 * touchée, aucun composant React n'est rendu. La preuve **HTTP** (écran réel
 * servi) est portée par `src/lib/__tests__/p35-http-proof.test.ts`, et la
 * preuve **base de données** (transaction, audit, formule) par
 * `src/lib/__tests__/p35-scenario-proof.test.ts`.
 */

/** Convertit une chaîne décimale en `Decimal` exact. */
function decimal(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

describe("caisse — formule du montant attendu (RG-022)", () => {
  it("applique expectedCash = startingCash + ventes Cash + Pay-In − Pay-Out", () => {
    const expected = computeExpectedCash({
      startingCash: decimal("10000.00"),
      cashReceived: decimal("15000.00"),
      payInTotal: decimal("5000.00"),
      payOutTotal: decimal("2000.00"),
    });

    // 10 000 + 15 000 + 5 000 − 2 000 = 28 000
    expect(expected.toString()).toBe("28000");
  });

  it("reste correct quand le compteur de ventes est nul (état actuel de la base)", () => {
    const expected = computeExpectedCash({
      startingCash: decimal("15000.00"),
      cashReceived: decimal("0"),
      payInTotal: decimal("0"),
      payOutTotal: decimal("0"),
    });

    expect(expected.toString()).toBe("15000");
  });

  it("déduit le Pay-Out de la trésorerie du shift (RG-024)", () => {
    const expected = computeExpectedCash({
      startingCash: decimal("10000.00"),
      cashReceived: decimal("0"),
      payInTotal: decimal("0"),
      payOutTotal: decimal("3500.50"),
    });

    expect(expected.toString()).toBe("6499.5");
  });

  it("ne perd pas de centime sur les montants décimaux (AD-13)", () => {
    const expected = computeExpectedCash({
      startingCash: decimal("0.10"),
      cashReceived: decimal("0.20"),
      payInTotal: decimal("0"),
      payOutTotal: decimal("0"),
    });

    expect(expected.toString()).toBe("0.3");
  });

  it("calcule l'écart comme actualCash − expectedCash (RG-023)", () => {
    const expected = decimal("10000.00");
    const actual = decimal("9500.00");

    const difference = computeCashDifference(expected, actual);

    expect(difference.toString()).toBe("-500");
    expect(hasCashDifference(difference)).toBe(true);
    expect(hasCashDifference(computeCashDifference(expected, expected))).toBe(
      false,
    );
  });

  it("compte les espèces selon la modalité de la vente (RG-025)", () => {
    const cash = sumCashReceived([
      {
        status: "PAID",
        paymentMethod: "CASH",
        amountTendered: decimal("10000.00"),
        changeGiven: decimal("2000.00"),
        payments: [],
      },
      {
        status: "PAID",
        paymentMethod: "MOMO",
        amountTendered: decimal("5000.00"),
        changeGiven: decimal("0"),
        payments: [],
      },
      {
        status: "PAID",
        paymentMethod: "SPLIT",
        amountTendered: decimal("0"),
        changeGiven: decimal("0"),
        payments: [
          { method: "CASH", amount: decimal("3000.00") },
          { method: "MOMO", amount: decimal("2000.00") },
        ],
      },
    ]);

    // 10 000 − 2 000 (rendu) + 3 000 (composante cash du fractionnement).
    expect(cash.toString()).toBe("11000");
  });

  it("somme des montants décimaux exacts", () => {
    const total = sumDecimals([decimal("0.10"), decimal("0.20")]);

    expect(total.toString()).toBe("0.3");
  });
});

describe("caisse — ouverture (RG-020, AD-15)", () => {
  it("refuse l'ouverture sur une caisse inexistante", () => {
    const guard = checkShiftOpening({
      registerExists: false,
      registerIsActive: true,
      hasOpenShift: false,
      cashierHasOpenShift: false,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("register-not-found");
  });

  it("refuse l'ouverture d'un second shift sur la même caisse", () => {
    const guard = checkShiftOpening({
      registerExists: true,
      registerIsActive: true,
      hasOpenShift: true,
      cashierHasOpenShift: false,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("shift-already-open");
  });

  it("autorise l'ouverture quand la caisse ne porte aucun shift", () => {
    const guard = checkShiftOpening({
      registerExists: true,
      registerIsActive: true,
      hasOpenShift: false,
      cashierHasOpenShift: false,
    });

    expect(guard.ok).toBe(true);
  });

  it("exige un fond de caisse lisible et positif ou nul", () => {
    expect(validateStartingCash("").ok).toBe(false);
    expect(validateStartingCash("abc").ok).toBe(false);
    expect(validateStartingCash("-100").ok).toBe(false);
    expect(validateStartingCash("15000")).toEqual({
      ok: true,
      value: "15000.00",
    });
    expect(validateStartingCash("15000,5")).toEqual({
      ok: true,
      value: "15000.50",
    });
  });
});

describe("caisse — poste de travail mobile (FCT-208, RG-020)", () => {
  /*
   * Le poste de travail mobile est « **un caissier qui change de caisse** »
   * (`P13.4`) : un caissier n'encaisse que sur **un** poste à la fois. Il doit
   * donc **clôturer** son shift courant avant d'en ouvrir un autre sur une
   * autre caisse.
   *
   * L'ordre des refus est **normatif** :
   *
   * ```
   * register-not-found → register-disabled → shift-already-open → cashier-shift-already-open
   * ```
   *
   * Le refus le plus **spécifique** passe d'abord : l'état de la caisse prime
   * sur l'historique de ses shifts, qui prime sur l'état du caissier.
   */

  it("refuse l'ouverture quand le caissier porte déjà un shift ouvert", () => {
    const guard = checkShiftOpening({
      registerExists: true,
      registerIsActive: true,
      hasOpenShift: false,
      cashierHasOpenShift: true,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("cashier-shift-already-open");
  });

  it("priorise le shift déjà ouvert sur la caisse", () => {
    const guard = checkShiftOpening({
      registerExists: true,
      registerIsActive: true,
      hasOpenShift: true,
      cashierHasOpenShift: true,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("shift-already-open");
  });

  it("priorise la caisse désactivée sur les deux autres refus", () => {
    const guard = checkShiftOpening({
      registerExists: true,
      registerIsActive: false,
      hasOpenShift: true,
      cashierHasOpenShift: true,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("register-disabled");
  });

  it("priorise la caisse inexistante sur tous les autres refus", () => {
    const guard = checkShiftOpening({
      registerExists: false,
      registerIsActive: false,
      hasOpenShift: true,
      cashierHasOpenShift: true,
    });

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("register-not-found");
  });
});

describe("caisse — Pay-In / Pay-Out (FCT-202, RG-024)", () => {
  it("refuse un mouvement sans motif", () => {
    const guard = checkCashMovementInput("5000", "");

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("reason-required");
  });

  it("refuse un montant nul ou négatif", () => {
    expect(validateMovementAmount("0").ok).toBe(false);
    expect(validateMovementAmount("-500").ok).toBe(false);
    expect(validateMovementAmount("500").ok).toBe(true);
  });

  it("accepte un mouvement complet et le normalise", () => {
    const guard = checkCashMovementInput(" 5000 ", "Ration du personnel");

    expect(guard.ok).toBe(true);
    expect(guard.ok && guard.amount).toBe("5000.00");
    expect(guard.ok && guard.reason).toBe("Ration du personnel");
  });

  it("exige un motif d'une longueur minimale", () => {
    expect(validateCashReason("  a  ").ok).toBe(false);
    expect(validateCashReason("Ration").ok).toBe(true);
  });
});

describe("caisse — clôture à l'aveugle (FCT-203, RG-021, RG-023, SEC-03)", () => {
  it("exige une note de clôture (RG-023)", () => {
    const guard = checkBlindCloseInput("15000", "");

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("note-required");
  });

  it("exige une note d'une longueur minimale", () => {
    expect(validateClosingNote("x".repeat(CLOSING_NOTE_MIN_LENGTH - 1)).ok).toBe(
      false,
    );
    expect(
      validateClosingNote("x".repeat(CLOSING_NOTE_MIN_LENGTH)).ok,
    ).toBe(true);
  });

  it("refuse un montant compté illisible", () => {
    const guard = checkBlindCloseInput("abc", "Clôture normale");

    expect(guard.ok).toBe(false);
    expect(!guard.ok && guard.code).toBe("invalid-amount");
  });

  it("accepte un montant compté nul (caisse vide)", () => {
    const guard = checkBlindCloseInput("0", "Caisse vide");

    expect(guard.ok).toBe(true);
    expect(guard.ok && guard.counted).toBe("0.00");
  });

  it("ne transporte que le montant compté et la note (AD-10)", () => {
    const guard = checkBlindCloseInput("15000", "Clôture normale");

    expect(guard.ok).toBe(true);

    if (guard.ok) {
      const keys = Object.keys(guard).sort();

      expect(keys).toEqual(["counted", "note", "ok"]);
      expect(keys).not.toContain("expectedCash");
      expect(keys).not.toContain("cashDifference");
    }
  });

  it("refuse la clôture d'un shift inexistant ou déjà clôturé (AD-15)", () => {
    expect(
      checkShiftClosing({ shiftExists: false, isClosed: false }).ok,
    ).toBe(false);
    expect(
      checkShiftClosing({ shiftExists: true, isClosed: true }).ok,
    ).toBe(false);
    expect(checkShiftClosing({ shiftExists: true, isClosed: false }).ok).toBe(
      true,
    );
  });
});

describe("caisse — saisie tactile (FCT-201, NFR-07)", () => {
  it("compose les coupures rapides de façon additive", () => {
    expect(addDenomination("", 500)).toBe("500");
    expect(addDenomination("500", 1_000)).toBe("1500");
    expect(addDenomination("1500", 10_000)).toBe("11500");
  });

  it("propose les coupures usuelles de la monnaie observable", () => {
    expect([...QUICK_DENOMINATIONS]).toEqual([500, 1_000, 2_000, 5_000, 10_000]);
  });

  it("ramène un fond de caisse proposé par défaut à sa partie entière", () => {
    expect(toKeypadDigits("10000.00")).toBe("10000");
    expect(toKeypadDigits("15000.50")).toBe("15000");
    expect(toKeypadDigits("")).toBe("");
  });
});

describe("caisse — filtres d'historique (FCT-205)", () => {
  it("lit les filtres et ignore les dates illisibles", () => {
    const filters = parseShiftHistoryFilters({
      register: "register-1",
      cashier: "cashier-1",
      from: "2026-11-01",
      to: "pas-une-date",
    });

    expect(filters.registerId).toBe("register-1");
    expect(filters.cashierId).toBe("cashier-1");
    expect(filters.from).toBe("2026-11-01");
    expect(filters.to).toBeNull();
  });

  it("traite l'absence de filtre comme « toutes les caisses »", () => {
    const filters = parseShiftHistoryFilters({});

    expect(filters.registerId).toBeNull();
    expect(filters.cashierId).toBeNull();
    expect(filters.from).toBeNull();
    expect(filters.to).toBeNull();
  });
});

describe("caisse — export CSV (AD-14)", () => {
  it("sépare les colonnes par un point-virgule", () => {
    const csv = buildCsv([
      ["Caisse", "Caissier"],
      ["Caisse 1", "Jean Bikoi"],
    ]);

    expect(csv).toBe("Caisse;Caissier\r\nCaisse 1;Jean Bikoi");
  });

  it("échappe les cellules contenant un séparateur ou un guillemet", () => {
    const csv = buildCsv([["Ration; du personnel", 'Un "besoin"']]);

    expect(csv).toBe('"Ration; du personnel";"Un ""besoin"""');
  });
});
