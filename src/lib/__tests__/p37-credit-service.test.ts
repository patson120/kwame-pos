import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { formatIsoDate } from "@/lib/pos-credit";
import {
  validatePosPaymentPlan,
  type PaymentPlanLineInput,
} from "@/server/sales/payments";
import {
  readPosCustomer,
  searchPosCustomers,
} from "@/server/sales/customers";

/**
 * Tests du **service serveur** du crédit et du split payment — sous-lot
 * `P3.7` (`FCT-404`, `FCT-405`, `RG-015`, `RG-016`, `RG-019`, `A3`, `A4`,
 * `A8`, `A9`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Le service est **en lecture seule** (`A9`) : le test vérifie
 * donc que **rien** n'est écrit — ni vente, ni paiement, ni mouvement de
 * stock, ni dette, ni trace d'audit.
 *
 * ## Les clients de la preuve sont **dédiés**
 *
 * Les fichiers de test s'exécutent **en parallèle** sur la même base : les
 * clients, les dettes et le shift créés par cette preuve portent des
 * identifiants dédiés, que nul autre test n'utilise.
 */

/** Code-barres du riz Dinor du seed (3 800 FCFA, sans prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Prix de vente du riz Dinor, en centimes. */
const RIZ_PRICE_CENTS = 380_000;

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve service P3.7";

/** Téléphone du client créditeur de la preuve (unique au §12). */
const PROOF_CUSTOMER_PHONE = "690000037";

/** Plafond de crédit du client créditeur, en centimes (100 000 FCFA). */
const PROOF_CREDIT_LIMIT_CENTS = 10_000_000;

/** Encours attendu du client créditeur, en centimes (40 000 FCFA). */
const PROOF_OUTSTANDING_CENTS = 4_000_000;

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du client créditeur de la preuve. */
let customerId = "";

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

/**
 * Échéance valide, calculée **à partir du jour du serveur**.
 *
 * @returns La date d'échéance au format `AAAA-MM-JJ`.
 */
function dueDate(): string {
  return formatIsoDate(new Date(Date.now() + 30 * 86_400_000));
}

describe("service du crédit — re-résolution serveur (P3.7)", () => {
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

    /*
     * Le client créditeur de la preuve : un plafond de 100 000 FCFA et trois
     * dettes — une **échue** (`PENDING`), une **partiellement réglée**
     * (`PARTIAL`) et une **soldée** (`PAID`, exclue de l'encours).
     */
    const customer = await prisma.customer.create({
      data: {
        name: "Client de preuve P3.7",
        phone: PROOF_CUSTOMER_PHONE,
        creditLimit: new Prisma.Decimal("100000.00"),
      },
      select: { id: true },
    });

    customerId = customer.id;

    await prisma.debt.createMany({
      data: [
        {
          customerId,
          totalAmount: new Prisma.Decimal("20000.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-12-31T00:00:00.000Z"),
          status: "PENDING",
        },
        {
          customerId,
          totalAmount: new Prisma.Decimal("30000.00"),
          paidAmount: new Prisma.Decimal("10000.00"),
          dueDate: new Date("2026-12-31T00:00:00.000Z"),
          status: "PARTIAL",
        },
        {
          customerId,
          totalAmount: new Prisma.Decimal("50000.00"),
          paidAmount: new Prisma.Decimal("50000.00"),
          dueDate: new Date("2026-12-31T00:00:00.000Z"),
          status: "PAID",
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.debt.deleteMany({ where: { customerId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) calcule l'encours sur les dettes non soldées et relit le plafond", async () => {
    const customer = await readPosCustomer(customerId);

    expect(customer).not.toBeNull();

    if (customer === null) {
      return;
    }

    // 20 000 (PENDING) + 20 000 (PARTIAL restant) — la dette soldée est exclue.
    expect(customer.outstandingCents).toBe(PROOF_OUTSTANDING_CENTS);
    expect(customer.creditLimitCents).toBe(PROOF_CREDIT_LIMIT_CENTS);
  });

  it("(b) recherche un client par nom et par téléphone (A8)", async () => {
    const byName = await searchPosCustomers("Client de preuve");

    expect(byName.length).toBeGreaterThan(0);
    expect(byName[0]?.id).toBe(customerId);

    const byPhone = await searchPosCustomers(PROOF_CUSTOMER_PHONE);

    expect(byPhone.length).toBeGreaterThan(0);
    expect(byPhone[0]?.id).toBe(customerId);

    // Une recherche trop courte ne rend **rien** : elle ne vide pas le fichier.
    expect(await searchPosCustomers("C")).toEqual([]);
  });

  it("(c) valide un crédit dans la limite du plafond (RG-015)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId, dueDate: dueDate() },
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.credit?.customerId).toBe(customerId);
    expect(result.data.creditCents).toBe(RIZ_PRICE_CENTS);
    expect(result.data.credit?.outstandingCents).toBe(
      PROOF_OUTSTANDING_CENTS,
    );
    expect(result.data.credit?.creditLimitCents).toBe(
      PROOF_CREDIT_LIMIT_CENTS,
    );
  });

  it("(d) refuse un crédit qui dépasse le plafond (RG-015)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: 7_000_000 }],
      credit: { customerId, dueDate: dueDate() },
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-limit-exceeded");
    }
  });

  it("(e) refuse un crédit sans client (RG-016)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId: null, dueDate: dueDate() },
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-customer-required");
    }
  });

  it("(f) refuse un client inconnu (A8)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId: "client-inexistant-p3-7", dueDate: dueDate() },
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("unknown-customer");
    }
  });

  it("(g) refuse une échéance déjà passée (RG-016)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId, dueDate: "2020-01-01" },
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-due-date-invalid");
    }
  });

  it("(h) refuse une échéance absente (RG-016)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId, dueDate: null },
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("credit-due-date-required");
    }
  });

  it("(i) accepte un split payment exact (FCT-405)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "CASH", amountCents: 200_000 },
        { method: "MOMO", amountCents: 180_000, reference: "MP-SPLIT-0001" },
      ],
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
    expect(result.data.coveredCents).toBe(RIZ_PRICE_CENTS);
  });

  it("(j) refuse un split payment qui ne couvre pas le total (FCT-405)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "CASH", amountCents: 100_000 },
        { method: "MOMO", amountCents: 180_000, reference: "MP-SPLIT-0002" },
      ],
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("payment-incomplete");
    }
  });

  it("(k) accepte un split mêlant crédit, espèces et mobile (FCT-405)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [
        { method: "CASH", amountCents: 100_000 },
        { method: "ORANGE_MONEY", amountCents: 80_000, reference: "OM-SPLIT-1" },
        { method: "CREDIT", amountCents: 200_000 },
      ],
      credit: { customerId, dueDate: dueDate() },
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.changeCents).toBe(0);
    expect(result.data.creditCents).toBe(200_000);
    expect(result.data.receivedCents).toBe(180_000);
    expect(result.data.coveredCents).toBe(RIZ_PRICE_CENTS);
  });

  it("(l) ne touche ni la caisse ni les flottants (RG-019, A6, A9)", async () => {
    const productId = await rizId();

    const result = await validatePosPaymentPlan({
      lines: [rizLine(productId)],
      entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
      credit: { customerId, dueDate: dueDate() },
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    // Le crédit ne rapporte **aucun** argent : les trois soldes sont nuls.
    expect(result.data.floatIncrements.cashCents).toBe(0);
    expect(result.data.floatIncrements.momoCents).toBe(0);
    expect(result.data.floatIncrements.orangeCents).toBe(0);

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(shift?.momoFloat.toString()).toBe("0");
    expect(shift?.orangeFloat.toString()).toBe("0");
  });

  it("(m) n'écrit aucune vente, aucun paiement, aucune dette ni trace d'audit (A9)", async () => {
    expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
    expect(
      await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    ).toBe(0);
    expect(
      await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
    ).toBe(0);
    expect(await prisma.debt.count({ where: { sale: { shiftId } } })).toBe(0);
    expect(
      await prisma.debtPayment.count({ where: { debt: { customerId } } }),
    ).toBe(0);
    expect(await prisma.auditLog.count({ where: { details: { contains: shiftId } } })).toBe(0);
  });
});
