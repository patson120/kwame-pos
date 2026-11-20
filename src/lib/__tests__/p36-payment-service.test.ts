import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  validatePosPaymentPlan,
  type PaymentPlanLineInput,
} from "@/server/sales/payments";

/**
 * Tests du **service serveur** du plan de paiement — sous-lot `P3.6`
 * (`FCT-402`, `FCT-403`, `RG-011`, `RG-012`, `RG-025`, `A1`, `A2`, `A4`,
 * `A7`, `G1`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Le service est **en lecture seule** (`A7`) : le test vérifie
 * donc que **rien** n'est écrit — ni vente, ni paiement, ni mouvement de
 * stock, ni dette, ni flottant.
 *
 * ## Les comptages sont **bornés au shift de la preuve**
 *
 * Les fichiers de test s'exécutent **en parallèle** sur la même base : un
 * comptage global serait faussé par les écritures des autres fichiers. Les
 * assertions portent donc sur le **shift créé par cette preuve**, que
 * nul autre test n'utilise.
 */

/** Code-barres du riz Dinor du seed (3 800 FCFA, sans prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Prix de vente du riz Dinor, en centimes. */
const RIZ_PRICE_CENTS = 380_000;

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve service P3.6";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/**
 * Lit l'identifiant du riz Dinor du seed.
 *
 * @returns L'identifiant du produit.
 */
async function rizId(): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { barcode: RIZ_BARCODE },
    select: { id: true },
  });

  if (product === null) {
    throw new Error("riz Dinor introuvable dans le seed");
  }

  return product.id;
}

/**
 * Ligne de panier transmise au service — une boîte de riz.
 *
 * @param productId Produit de la ligne.
 * @returns La ligne.
 */
function rizLine(productId: string): PaymentPlanLineInput {
  return { productId, quantityMilli: 1_000, discountCents: 0 };
}

describe("service du plan de paiement — validation serveur (P3.6)", () => {
  beforeAll(async () => {
    const product = await prisma.product.findUnique({
      where: { barcode: RIZ_BARCODE },
      select: { id: true },
    });

    if (product === null) {
      throw new Error("riz Dinor introuvable dans le seed");
    }

    const cashier = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    if (cashier === null) {
      throw new Error("CASHIER du seed introuvable");
    }

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;
  });

  afterAll(async () => {
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) valide un paiement espèces complet et calcule la monnaie", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CASH", amountCents: 500_000 }],
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    // Le total est recalculé côté serveur (3 800 FCFA).
    expect(result.data.totalCents).toBe(RIZ_PRICE_CENTS);
    // Monnaie : 5 000 − 3 800 = 1 200 FCFA (`RG-012`).
    expect(result.data.changeCents).toBe(120_000);
    expect(result.data.cashCents).toBe(500_000);
    expect(result.data.firstMethod).toBe("CASH");
  });

  it("(b) refuse un paiement incomplet", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CASH", amountCents: 100_000 }],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("payment-incomplete");
    }
  });

  it("(c) refuse une vente sans article", async () => {
    const result = await validatePosPaymentPlan({
      lines: [],
      entries: [{ method: "CASH", amountCents: 500_000 }],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("empty-cart");
    }
  });

  it("(c-bis) refuse un surpaiement mobile et n'écrit rien (G1)", async () => {
    const productId = await rizId();

    const salesBefore = await prisma.sale.count({ where: { shiftId } });
    const paymentsBefore = await prisma.paymentDetail.count({
      where: { sale: { shiftId } },
    });

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "MOMO", amountCents: 500_000, reference: "MP-SURPAYE" },
      ],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("mobile-overpayment");
    }

    expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
    expect(
      await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    ).toBe(paymentsBefore);
  });

  it("(d) refuse un paiement MoMo sans référence", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "MOMO", amountCents: RIZ_PRICE_CENTS }],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("reference-required");
    }
  });

  it("(e) enregistre la référence MoMo dans le plan validé", async () => {
    const productId = await rizId();
    const reference = "MP231104.1234.ABCDE";

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "MOMO", amountCents: RIZ_PRICE_CENTS, reference }],
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.entries[0]?.reference).toBe(reference);
    expect(result.data.entries[0]?.method).toBe("MOMO");
  });

  it("(f) garde les flottants MoMo et OM distincts des espèces", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "CASH", amountCents: 180_000 },
        { method: "MOMO", amountCents: 100_000, reference: "MP-0001" },
        { method: "ORANGE_MONEY", amountCents: 100_000, reference: "OM-0001" },
      ],
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.floatIncrements.cashCents).toBe(180_000);
    expect(result.data.floatIncrements.momoCents).toBe(100_000);
    expect(result.data.floatIncrements.orangeCents).toBe(100_000);

    // Les trois soldes ne sont **jamais** fusionnés.
    expect(
      result.data.floatIncrements.cashCents +
        result.data.floatIncrements.momoCents +
        result.data.floatIncrements.orangeCents,
    ).toBe(380_000);
  });

  it("(g) refuse un article qui n'existe plus au catalogue", async () => {
    const result = await validatePosPaymentPlan({
      lines: [
        { productId: "produit-inexistant", quantityMilli: 1_000, discountCents: 0 },
      ],
      entries: [{ method: "CASH", amountCents: 500_000 }],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("unknown-product");
    }
  });

  it("(h) n'écrit rien : ni vente, ni paiement, ni mouvement, ni dette", async () => {
    const productId = await rizId();

    const salesBefore = await prisma.sale.count({ where: { shiftId } });
    const paymentsBefore = await prisma.paymentDetail.count({
      where: { sale: { shiftId } },
    });
    const movementsBefore = await prisma.stockMovement.count({
      where: { sale: { shiftId } },
    });
    const debtsBefore = await prisma.debt.count({
      where: { sale: { shiftId } },
    });

    await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "CASH", amountCents: 180_000 },
        { method: "MOMO", amountCents: 200_000, reference: "MP-0002" },
      ],
    });

    expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
    expect(
      await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    ).toBe(paymentsBefore);
    expect(
      await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
    ).toBe(movementsBefore);
    expect(
      await prisma.debt.count({ where: { sale: { shiftId } } }),
    ).toBe(debtsBefore);
  });

  it("(i) ne touche aucun flottant de shift", async () => {
    const productId = await rizId();

    const before = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "MOMO", amountCents: 200_000, reference: "MP-0003" },
        { method: "ORANGE_MONEY", amountCents: 180_000, reference: "OM-0002" },
      ],
    });

    const after = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(after?.momoFloat.toString()).toBe(before?.momoFloat.toString());
    expect(after?.orangeFloat.toString()).toBe(before?.orangeFloat.toString());
  });
});
