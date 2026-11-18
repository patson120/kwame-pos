import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  FCFA_CURRENCY,
  FCFA_THOUSANDS_SEPARATOR,
  formatFCFA,
  type FCFAAmount,
} from "../format";

/**
 * Tests unitaires du helper `formatFCFA()` — exigence `RG-029`.
 *
 * Référence normative : `15 000 FCFA` (montants sans décimales, séparateur de
 * milliers en espace insécable U+00A0).
 */
describe("formatFCFA", () => {
  it("formate un entier avec le séparateur de milliers insécable", () => {
    expect(formatFCFA(15000)).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
  });

  it("utilise bien U+00A0 comme séparateur de milliers", () => {
    const formatted = formatFCFA(15000);

    expect(formatted).toContain("\u00A0");
    expect(formatted).not.toContain("15 000");
  });

  it("formate zéro sans séparateur", () => {
    expect(formatFCFA(0)).toBe(`0 ${FCFA_CURRENCY}`);
  });

  it("conserve le signe négatif (remboursements)", () => {
    expect(formatFCFA(-15000)).toBe(`-15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
  });

  it("ne produit jamais de signe négatif sur un zéro", () => {
    expect(formatFCFA(-0.4)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA(-0)).toBe(`0 ${FCFA_CURRENCY}`);
  });

  it("arrondit à l'unité supérieure en mode commercial half-up symétrique", () => {
    expect(formatFCFA(15000.5)).toBe(`15${FCFA_THOUSANDS_SEPARATOR}001 ${FCFA_CURRENCY}`);
    expect(formatFCFA(15000.49)).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
    expect(formatFCFA(1.5)).toBe(`2 ${FCFA_CURRENCY}`);
    expect(formatFCFA(2.5)).toBe(`3 ${FCFA_CURRENCY}`);
    expect(formatFCFA(-1.5)).toBe(`-2 ${FCFA_CURRENCY}`);
    expect(formatFCFA(-2.5)).toBe(`-3 ${FCFA_CURRENCY}`);
  });

  it("formate une chaîne décimale sans perte de précision", () => {
    expect(formatFCFA("15000.50")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}001 ${FCFA_CURRENCY}`);
    expect(formatFCFA("15000.4999999")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
  });

  it("formate un montant issu de Prisma.Decimal", () => {
    const decimal = new Prisma.Decimal("15000.50");

    expect(formatFCFA(decimal)).toBe(`15${FCFA_THOUSANDS_SEPARATOR}001 ${FCFA_CURRENCY}`);
    expect(formatFCFA(new Prisma.Decimal("-14999.99"))).toBe(
      `-15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`,
    );
    expect(formatFCFA(new Prisma.Decimal("0"))).toBe(`0 ${FCFA_CURRENCY}`);
  });

  it("accepte une structure compatible avec Prisma.Decimal", () => {
    const decimalLike: FCFAAmount = { toString: () => "1234567.89" };

    expect(formatFCFA(decimalLike)).toBe(
      `1${FCFA_THOUSANDS_SEPARATOR}234${FCFA_THOUSANDS_SEPARATOR}568 ${FCFA_CURRENCY}`,
    );
  });

  it("groupe les milliers sur les grands montants", () => {
    expect(formatFCFA(1234567890)).toBe(
      `1${FCFA_THOUSANDS_SEPARATOR}234${FCFA_THOUSANDS_SEPARATOR}567${FCFA_THOUSANDS_SEPARATOR}890 ${FCFA_CURRENCY}`,
    );
    expect(formatFCFA(1000)).toBe(`1${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
    expect(formatFCFA(999)).toBe(`999 ${FCFA_CURRENCY}`);
  });

  it("gère la notation exponentielle sans perte", () => {
    expect(formatFCFA(1e21)).toBe(
      `1${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`,
    );
    expect(formatFCFA("1.5e3")).toBe(`1${FCFA_THOUSANDS_SEPARATOR}500 ${FCFA_CURRENCY}`);
  });

  it("accepte les séparateurs de milliers saisis manuellement", () => {
    expect(formatFCFA("1 500,50")).toBe(`1${FCFA_THOUSANDS_SEPARATOR}501 ${FCFA_CURRENCY}`);
    expect(formatFCFA("1\u00A0500.50")).toBe(`1${FCFA_THOUSANDS_SEPARATOR}501 ${FCFA_CURRENCY}`);
  });

  it("ne subit pas les artefacts de précision flottante", () => {
    expect(formatFCFA(0.1 + 0.2)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA(0.1 + 0.7)).toBe(`1 ${FCFA_CURRENCY}`);
  });

  it("retourne une valeur neutre pour les entrées absentes ou invalides", () => {
    expect(formatFCFA(null)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA(undefined)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA(Number.NaN)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA(Number.POSITIVE_INFINITY)).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA("montant invalide")).toBe(`0 ${FCFA_CURRENCY}`);
    expect(formatFCFA("")).toBe(`0 ${FCFA_CURRENCY}`);
  });

  it("peut omettre le suffixe de devise", () => {
    expect(formatFCFA(15000, { withCurrency: false })).toBe(
      `15${FCFA_THOUSANDS_SEPARATOR}000`,
    );
    expect(formatFCFA(null, { withCurrency: false })).toBe("0");
  });

  it("conserve le signe lorsque la devise est omise", () => {
    expect(formatFCFA(-15000, { withCurrency: false })).toBe(
      `-15${FCFA_THOUSANDS_SEPARATOR}000`,
    );
  });

  it("expose des constantes de format stables", () => {
    expect(FCFA_CURRENCY).toBe("FCFA");
    expect(FCFA_THOUSANDS_SEPARATOR).toBe("\u00A0");
    expect(FCFA_THOUSANDS_SEPARATOR).not.toBe(" ");
  });

  it("ignore les zéros de tête et les espaces de saisie", () => {
    expect(formatFCFA("000.50")).toBe(`1 ${FCFA_CURRENCY}`);
    expect(formatFCFA(" 15000 ")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
    expect(formatFCFA("+15000")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
  });

  it("accepte la virgule décimale", () => {
    expect(formatFCFA("15000,50")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}001 ${FCFA_CURRENCY}`);
  });

  it("arrondit à l'unité un montant exactement au demi", () => {
    expect(formatFCFA("15000.5")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}001 ${FCFA_CURRENCY}`);
    expect(formatFCFA("15000.499")).toBe(`15${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`);
  });

  it("traite un montant décimal sans perte de précision", () => {
    expect(formatFCFA("999999999.99")).toBe(
      `1${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000${FCFA_THOUSANDS_SEPARATOR}000 ${FCFA_CURRENCY}`,
    );
  });
});
