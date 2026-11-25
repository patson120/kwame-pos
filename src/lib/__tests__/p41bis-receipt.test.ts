import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  renderReceiptText,
  type ReceiptInput,
  type ReceiptLabels,
} from "@/lib/pos-receipt";

/**
 * Tests du **reçu de vente** face à la **conversion de fidélité** — sous-lot
 * `P4.1 bis` (`FCT-407`, `FCT-702`, `CDC v2.21`, `§13.1`, `D9`).
 *
 * ## La preuve centrale : le reçu **sans** conversion est inchangé
 *
 * La ligne « Dont fidélité » est **conditionnelle** : le scénario de
 * référence de `TEMPLATE_RECU.md` ne comporte aucune conversion, et le reçu
 * produit doit donc lui rester **identique octet pour octet** (**783 octets**).
 *
 * ## La ligne **détaille** la remise
 *
 * La ligne « Dont fidélité : -2 points (-2 000 FCFA) » est imprimée **entre**
 * la ligne `Remise` et la ligne `TOTAL` : elle **détaille** la remise, elle
 * n'est **pas** soustraite une seconde fois (`CDC v2.21`).
 */

/** Modèle de référence du reçu — `TEMPLATE_RECU.md`. */
const TEMPLATE_PATH = resolve(process.cwd(), "TEMPLATE_RECU.md");

/** Taille **attendue** du reçu du modèle, en octets UTF-8. */
const MODEL_RECEIPT_BYTES = 783;

/** Libellés du reçu en français — ceux du modèle `TEMPLATE_RECU.md`. */
const FRENCH_LABELS: ReceiptLabels = {
  appName: "KWAMÉ POS SUPER-APP",
  shopLine: "[Quartier] — Tél : [6XX XXX XXX]",
  ticket: "Ticket",
  date: "Date",
  cashier: "Caissier",
  subtotal: "Sous-total",
  discount: "Remise",
  total: "TOTAL",
  payment: "Paiement",
  change: "Rendu",
  loyalty: "Points fidélité",
  loyaltyTotal: "Total : 47",
  loyaltyRedeemed: "Dont fidélité",
  loyaltyPointsUnit: "points",
  wholesalePrice: "Prix gros",
  detailPrice: "Prix détail autorisé",
  creditMarker: "Crédit",
  footer: "Merci de votre visite ! / Thank you!",
  cashMode: "Cash",
  momoMode: "MTN MoMo",
  orangeMode: "Orange Money",
  creditMode: "Crédit",
};

/**
 * Construit l'entrée du reçu du **modèle** `TEMPLATE_RECU.md`.
 *
 * @param overrides Surcharges de l'entrée.
 * @returns L'entrée du modèle.
 */
function modelInput(overrides: Partial<ReceiptInput> = {}): ReceiptInput {
  return {
    width: 42,
    shopName: "KWAMÉ POS SUPER-APP",
    labels: FRENCH_LABELS,
    invoiceNo: "REC-20250601-0042",
    soldAt: new Date("2025-06-01T17:34:00.000Z"),
    cashierName: "Marie",
    lines: [
      {
        name: "Riz Dinor 5kg",
        quantityLabel: "2",
        unitPriceCents: 380_000n,
        grossTotalCents: 760_000n,
        netTotalCents: 760_000n,
        isWholesale: false,
        detailPriceAuthorized: false,
      },
      {
        name: "Huile 1L",
        quantityLabel: "1",
        unitPriceCents: 110_000n,
        grossTotalCents: 110_000n,
        netTotalCents: 110_000n,
        isWholesale: false,
        detailPriceAuthorized: false,
      },
      {
        name: "Lait Nido",
        quantityLabel: "10",
        unitPriceCents: 32_000n,
        grossTotalCents: 320_000n,
        netTotalCents: 320_000n,
        isWholesale: true,
        detailPriceAuthorized: false,
      },
    ],
    subTotalCents: 1_190_000n,
    discountCents: 40_000n,
    totalCents: 1_150_000n,
    payments: [{ method: "CASH", amountCents: 1_500_000n }],
    changeCents: 350_000n,
    loyaltyPointsEarned: 11,
    customerLoyaltyPoints: 47,
    ...overrides,
  };
}

describe("reçu de vente — conversion de fidélité (P4.1 bis)", () => {
  it("(a) le reçu sans conversion reste identique octet pour octet au modèle (D9)", () => {
    const file = readFileSync(TEMPLATE_PATH, "utf8");
    const template = file.replace(/\n$/, "");
    const rendered = renderReceiptText(modelInput());

    expect(rendered).toBe(template);
    expect(file).toBe(`${rendered}\n`);
    expect(Buffer.byteLength(rendered, "utf8")).toBe(MODEL_RECEIPT_BYTES);
    expect(rendered.split("\n")).toHaveLength(19);
  });

  it("(b) la ligne « Dont fidélité » est absente d'une vente sans conversion", () => {
    const lines = renderReceiptText(modelInput()).split("\n");

    expect(lines.some((line) => line.includes("Dont fidélité"))).toBe(false);
  });

  it("(c) la ligne « Dont fidélité » est imprimée entre la remise et le total", () => {
    const lines = renderReceiptText(
      modelInput({
        loyaltyPointsRedeemed: 2,
        loyaltyRedeemedAmountCents: 200_000n,
      }),
    ).split("\n");

    const discountIndex = lines.findIndex((line) =>
      line.startsWith("Remise"),
    );
    const redeemedIndex = lines.findIndex((line) =>
      line.startsWith("Dont fidélité"),
    );
    const totalIndex = lines.findIndex((line) => line.startsWith("TOTAL"));

    expect(discountIndex).toBeGreaterThanOrEqual(0);
    expect(redeemedIndex).toBe(discountIndex + 1);
    expect(totalIndex).toBe(redeemedIndex + 1);
  });

  it("(d) la ligne porte les points consommés et le montant de la remise", () => {
    const lines = renderReceiptText(
      modelInput({
        loyaltyPointsRedeemed: 2,
        loyaltyRedeemedAmountCents: 200_000n,
      }),
    ).split("\n");

    const line = lines.find((entry) => entry.startsWith("Dont fidélité"));

    expect(line).toBeDefined();
    expect(line).toContain("-2 points");
    expect(line).toContain("(-2\u00A0000 FCFA)");

    /*
     * La ligne est rendue **exactement** comme le modèle du CDC (`§13.1`) :
     * le libellé, deux-points, la valeur.
     */
    expect(line).toBe("Dont fidélité : -2 points (-2\u00A0000 FCFA)");
    expect(line?.length).toBeLessThanOrEqual(42);
  });

  it("(e) la ligne détaille la remise : le total n'est pas soustrait deux fois", () => {
    const withoutConversion = renderReceiptText(modelInput());
    const withConversion = renderReceiptText(
      modelInput({
        loyaltyPointsRedeemed: 2,
        loyaltyRedeemedAmountCents: 200_000n,
      }),
    );

    /*
     * La remise **inclut** la conversion : le total reste
     * `sous-total − remise` (`CDC v2.21`). La ligne « Dont fidélité » est un
     * **détail** : elle n'ajoute aucune soustraction.
     */
    expect(withConversion.split("\n").find((line) => line.startsWith("TOTAL"))).toBe(
      withoutConversion.split("\n").find((line) => line.startsWith("TOTAL")),
    );
  });

  it("(f) la ligne ne déborde jamais du papier (règle 2 de §13.1)", () => {
    const lines = renderReceiptText(
      modelInput({
        loyaltyPointsRedeemed: 1_234,
        loyaltyRedeemedAmountCents: 123_400_000n,
      }),
    ).split("\n");

    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(42);
    }
  });
});
