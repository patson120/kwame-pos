import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tests du **service** de remboursement d'une vente — sous-lot `P3.8c`
 * (`FCT-408`, `RG-001`, `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06`).
 *
 * ## Les **10** tests obligatoires de l'architecte (`D11`)
 *
 * | # | Objet | Test |
 * | :--- | :--- | :--- |
 * | 1 | caisse, **même** shift | `(1)` |
 * | 2 | caisse, **shifts différents** | `(2)` |
 * | 3 | **chiffre d'affaires** | `(3)` |
 * | 4 | **stock** | `(4)` |
 * | 5 | **fidélité** | `(5)` |
 * | 6 | **dette de crédit** | `(6)` |
 * | 7 | **flottants** | `(7)` |
 * | 8 | **gardes** | `(8a)`…`(8h)` |
 * | 9 | **audit** | `(9)` |
 * | 10 | **atomicité** | `(10)` |
 *
 * ## Le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Les fichiers de test s'exécutent **en parallèle** sur la même base : ce
 * fichier écrit donc dans un **schéma dédié**, dont les tables sont créées
 * par les migrations du projet. Le client Prisma du schéma isolé
 * **remplace** le client partagé (`@/lib/db`) pour la seule durée de ce
 * fichier : aucun code de production n'est modifié.
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "p38c_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

const { prisma: testClient } = await import("@/lib/db");
const { formatIsoDate } = await import("@/lib/pos-credit");
const { requestManagerAuthorization } = await import(
  "@/server/sales/manager-authorization"
);
const { validatePosSale } = await import("@/server/sales/sale-service");
const { refundSale } = await import("@/server/sales/refund-service");
const { sumShiftCashMovements, sumShiftCashReceived } = await import(
  "@/server/cash/shifts"
);
const { computeExpectedCash } = await import("@/server/cash/shift-math");

/** Type de la vente transmise au service de validation. */
type ValidateSaleInput = Parameters<typeof validatePosSale>[1];

/** Type de l'entrée de paiement transmise au service de validation. */
type SaleEntry = ValidateSaleInput["entries"][number];

/** Code PIN du responsable (porteur de `management`). */
const MANAGER_PIN = "1111";

/** Code PIN du caissier — porteur de `checkout`, **sans** `management`. */
const CASHIER_PIN = "2222";

/** Prix de vente du produit « 11 500 », en centimes. */
const PRICE_11500_CENTS = 1_150_000;

/** Coût unitaire du produit « 11 500 », en centimes. */
const COST_11500_CENTS = 900_000;

/** Prix de vente du produit suivi « A », en centimes. */
const PRICE_A_CENTS = 380_000;

/** Coût unitaire du produit suivi « A », en centimes. */
const COST_A_CENTS = 320_000;

/** Prix de vente du produit suivi « B », en centimes. */
const PRICE_B_CENTS = 200_000;

/** Coût unitaire du produit suivi « B », en centimes. */
const COST_B_CENTS = 150_000;

/** Prix de vente du produit **non suivi**, en centimes. */
const PRICE_UNTRACKED_CENTS = 500_000;

/** Péremption du lot de restitution — dans le futur. */
const RESTOCK_EXPIRATION = "2027-06-30";

/** Péremption **impossible** du lot de restitution. */
const INVALID_EXPIRATION = "2027-02-31";

/** Motif signé utilisé par les tests. */
const REASON = "Marchandise défectueuse";

/** Auteur des ventes du test — un caissier créé pour la preuve. */
const actor: { id: string; name: string } = { id: "", name: "Caissier P3.8c" };

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du produit « 11 500 » (suivi). */
let product11500Id = "";

/** Identifiant du produit suivi « A ». */
let productAId = "";

/** Identifiant du produit suivi « B ». */
let productBId = "";

/** Identifiant du produit **non suivi**. */
let untrackedId = "";

/** Identifiant du client fidèle. */
let customerId = "";

/** Identifiant du client crédité. */
let creditCustomerId = "";

/**
 * Garantit que le schéma isolé porte **exactement** les migrations du
 * projet.
 */
async function ensureIsolatedSchema(): Promise<void> {
  const migrationsDirectory = resolve(process.cwd(), "prisma/migrations");
  const expected = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;

  let applied = 0;

  try {
    const rows = await testClient.$queryRaw<readonly { readonly count: bigint }[]>(
      Prisma.sql`SELECT count(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    );

    applied = Number(rows[0]?.count ?? 0);
  } catch {
    applied = 0;
  }

  if (applied > 0 && applied >= expected) {
    return;
  }

  execFileSync(
    resolve(process.cwd(), "node_modules/.bin/prisma"),
    ["migrate", "deploy"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: "ignore",
    },
  );
}

/**
 * Ouvre un **shift** pour le caissier du test.
 *
 * Les shifts ouverts précédents sont **clôturés** : le shift courant du
 * remboursement est ainsi toujours **le plus récent**, et le test ne dépend
 * d'aucun ordre d'exécution.
 *
 * @param startingCash Fond de caisse, en centimes.
 * @returns L'identifiant du shift ouvert.
 */
async function openShift(startingCash = 0): Promise<string> {
  await testClient.shift.updateMany({
    where: { cashierId: actor.id, closedAt: null },
    data: { closedAt: new Date() },
  });

  const shift = await testClient.shift.create({
    data: {
      registerId,
      cashierId: actor.id,
      startingCash: new Prisma.Decimal(startingCash).div(100),
    },
    select: { id: true },
  });

  return shift.id;
}

/**
 * Construit une ligne de panier transmise au serveur.
 *
 * @param productId Produit de la ligne.
 * @param quantityMilli Quantité en milli-unités.
 * @returns La ligne transmise.
 */
function line(
  productId: string,
  quantityMilli = 1_000,
): ValidateSaleInput["lines"][number] {
  return {
    productId,
    quantityMilli,
    discountCents: 0,
    note: "",
    detailPriceAuthorization: null,
  };
}

/**
 * Construit une entrée de paiement en espèces.
 *
 * @param amountCents Montant, en centimes.
 * @returns L'entrée transmise.
 */
function cash(amountCents: number): SaleEntry {
  return { method: "CASH", amountCents };
}

/**
 * Construit une entrée de paiement MTN MoMo.
 *
 * @param amountCents Montant, en centimes.
 * @param reference Référence de la transaction mobile.
 * @returns L'entrée transmise.
 */
function momo(amountCents: number, reference: string): SaleEntry {
  return { method: "MOMO", amountCents, reference };
}

/**
 * Encaisse une vente de test.
 *
 * @param shiftId Shift porteur de la vente.
 * @param overrides Champs à surcharger.
 * @returns L'identifiant de la vente encaissée.
 */
async function createSale(
  shiftId: string,
  overrides: Partial<ValidateSaleInput> = {},
): Promise<string> {
  const result = await validatePosSale(actor, {
    shiftId,
    sourceTicketId: null,
    customerId: null,
    lines: [line(product11500Id)],
    ticketDiscountCents: 0,
    entries: [cash(PRICE_11500_CENTS)],
    credit: null,
    managerAuthorizations: [],
    ...overrides,
  });

  if (!result.ok) {
    throw new Error(`vente de test refusée : ${result.code}`);
  }

  return result.data.saleId;
}

/**
 * Émet une autorisation de portée `REFUND` liée à une vente.
 *
 * @param saleId Vente visée.
 * @param reason Motif scellé dans la signature.
 * @param pin Code PIN du responsable.
 * @returns Le jeton signé, ou `null` si l'émission a échoué.
 */
async function issueRefundToken(
  saleId: string,
  reason: string,
  pin: string = MANAGER_PIN,
): Promise<string | null> {
  const result = await requestManagerAuthorization({
    pin,
    scope: "REFUND",
    reason,
    sale: { saleId },
  });

  return result.ok ? result.token : null;
}

/**
 * Calcule le **montant attendu** du tiroir d'un shift.
 *
 * L'agrégat de **caisse** compte les ventes encaissées — y compris les ventes
 * désormais **remboursées** — et la **sortie** produite par le remboursement
 * est soustraite.
 *
 * @param shiftId Shift considéré.
 * @returns Le montant attendu, en centimes.
 */
async function expectedCashOf(shiftId: string): Promise<number> {
  const shift = await testClient.shift.findUniqueOrThrow({
    where: { id: shiftId },
    select: { startingCash: true },
  });

  const cashReceived = await sumShiftCashReceived(shiftId);
  const movements = await sumShiftCashMovements(shiftId);

  return Number(
    computeExpectedCash({
      startingCash: shift.startingCash,
      cashReceived,
      payInTotal: movements.payInTotal,
      payOutTotal: movements.payOutTotal,
      refundTotal: movements.refundTotal,
    }).toFixed(2),
  );
}

/**
 * Calcule le **chiffre d'affaires** d'un shift — agrégat **commercial**.
 *
 * @param shiftId Shift considéré.
 * @returns Le chiffre d'affaires, en centimes.
 */
async function revenueOf(shiftId: string): Promise<number> {
  const sales = await testClient.sale.findMany({
    where: { shiftId, status: "PAID" },
    select: { totalAmount: true },
  });

  return Number(
    sales
      .reduce(
        (total, sale) => total.plus(sale.totalAmount),
        new Prisma.Decimal(0),
      )
      .toFixed(2),
  );
}

/**
 * Somme l'**encours** d'un client — dettes `PENDING`, `PARTIAL` ou `OVERDUE`.
 *
 * @param customerId Client considéré.
 * @returns L'encours, en centimes.
 */
async function outstandingOf(customerId: string): Promise<number> {
  const debts = await testClient.debt.findMany({
    where: {
      customerId,
      status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
    },
    select: { totalAmount: true, paidAmount: true },
  });

  return Number(
    debts
      .reduce(
        (total, debt) => total.plus(debt.totalAmount).minus(debt.paidAmount),
        new Prisma.Decimal(0),
      )
      .toFixed(2),
  );
}

describe("remboursement d'une vente — service (P3.8c)", () => {
  beforeAll(async () => {
    await ensureIsolatedSchema();

    await testClient.auditLog.deleteMany({});
    await testClient.stockMovement.deleteMany({});
    await testClient.paymentDetail.deleteMany({});
    await testClient.debt.deleteMany({});
    await testClient.saleItem.deleteMany({});
    await testClient.sale.deleteMany({});
    await testClient.shiftCashMovement.deleteMany({});
    await testClient.shift.deleteMany({});
    await testClient.register.deleteMany({});
    await testClient.customer.deleteMany({});
    await testClient.productBatch.deleteMany({});
    await testClient.product.deleteMany({});
    await testClient.category.deleteMany({});
    await testClient.shopSettings.deleteMany({});
    await testClient.rolePermission.deleteMany({});
    await testClient.user.deleteMany({});

    const category = await testClient.category.create({
      data: { nameFr: "Preuve P3.8c", nameEn: "Proof P3.8c" },
      select: { id: true },
    });

    const cashier = await testClient.user.create({
      data: {
        name: actor.name,
        email: "p38c-cashier@example.test",
        pinCode: bcrypt.hashSync(CASHIER_PIN, 10),
        role: "CASHIER",
      },
      select: { id: true },
    });

    actor.id = cashier.id;

    await testClient.user.create({
      data: {
        name: "Responsable de preuve P3.8c",
        email: "p38c-manager@example.test",
        pinCode: bcrypt.hashSync(MANAGER_PIN, 10),
        role: "MANAGER",
      },
      select: { id: true },
    });

    /*
     * Le **caissier** porte `discounts` mais **pas** `management` : il peut
     * donc autoriser une remise, mais **jamais** un remboursement (`D3`).
     */
    await testClient.rolePermission.createMany({
      data: [
        { role: "CASHIER", capability: "checkout", granted: true },
        { role: "CASHIER", capability: "debts", granted: true },
        { role: "CASHIER", capability: "discounts", granted: true },
        { role: "CASHIER", capability: "management", granted: false },
      ],
    });

    await testClient.shopSettings.create({
      data: {
        id: "shop-default",
        shopName: "KWAMÉ POS Super-App",
        loyaltyPointValue: 1000,
      },
      select: { id: true },
    });

    const register = await testClient.register.create({
      data: { name: "Caisse de test P3.8c", isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const product11500 = await testClient.product.create({
      data: {
        name: "Article 11 500 P3.8c",
        barcode: "6999900003001",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal(COST_11500_CENTS).div(100),
        sellPrice: new Prisma.Decimal(PRICE_11500_CENTS).div(100),
        currentStock: 10,
        batches: {
          create: {
            batchNumber: "LOT-P38C-11500",
            quantity: 10,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    product11500Id = product11500.id;

    const productA = await testClient.product.create({
      data: {
        name: "Article suivi A P3.8c",
        barcode: "6999900003002",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal(COST_A_CENTS).div(100),
        sellPrice: new Prisma.Decimal(PRICE_A_CENTS).div(100),
        currentStock: 10,
        batches: {
          create: {
            batchNumber: "LOT-P38C-A",
            quantity: 10,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    productAId = productA.id;

    const productB = await testClient.product.create({
      data: {
        name: "Article suivi B P3.8c",
        barcode: "6999900003003",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal(COST_B_CENTS).div(100),
        sellPrice: new Prisma.Decimal(PRICE_B_CENTS).div(100),
        currentStock: 5,
        batches: {
          create: {
            batchNumber: "LOT-P38C-B",
            quantity: 5,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    productBId = productB.id;

    const untracked = await testClient.product.create({
      data: {
        name: "Article non suivi P3.8c",
        barcode: "6999900003004",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal("100.00"),
        sellPrice: new Prisma.Decimal(PRICE_UNTRACKED_CENTS).div(100),
        trackStock: false,
        currentStock: 0,
      },
      select: { id: true },
    });

    untrackedId = untracked.id;

    const customer = await testClient.customer.create({
      data: {
        name: "Client fidèle P3.8c",
        phone: "690000041",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 36,
      },
      select: { id: true },
    });

    customerId = customer.id;

    const creditCustomer = await testClient.customer.create({
      data: {
        name: "Client crédité P3.8c",
        phone: "690000042",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 0,
      },
      select: { id: true },
    });

    creditCustomerId = creditCustomer.id;
  });

  afterAll(async () => {
    await testClient.$disconnect();
  });

  it("(1) caisse, même shift : l'encaissement et le remboursement se neutralisent (RG-022)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    // L'argent de la vente est entré dans le tiroir : 11 500.
    expect(await expectedCashOf(shiftId)).toBe(11_500);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // L'attendu du tiroir est **zéro** — et **jamais** −11 500.
    expect(await expectedCashOf(shiftId)).toBe(0);

    // Le mouvement de remboursement est une **sortie**, de type `REFUND`.
    const movement = await testClient.shiftCashMovement.findFirstOrThrow({
      where: { shiftId },
      select: { type: true, amount: true, reason: true, userId: true },
    });

    expect(movement.type).toBe("REFUND");
    expect(movement.amount.toFixed(2)).toBe("11500.00");
    expect(movement.reason).toBe(REASON);
    expect(movement.userId).toBe(actor.id);

    // La vente reste **encaissée dans son tiroir** : elle n'est pas retirée
    // de l'agrégat de caisse.
    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("REFUNDED");
    expect(await sumShiftCashReceived(shiftId)).toEqual(
      new Prisma.Decimal("11500.00"),
    );
  });

  it("(2) caisse, shifts différents : l'ancien garde +11 500, le nouveau porte −11 500 (RG-022)", async () => {
    const oldShiftId = await openShift(0);

    const saleId = await createSale(oldShiftId);

    // Le shift d'origine est **clôturé** : le remboursement se fera dans un
    // autre tiroir.
    await testClient.shift.update({
      where: { id: oldShiftId },
      data: { closedAt: new Date() },
    });

    const newShiftId = await openShift(0);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // L'ancien shift : l'encaissement y reste compté, **sans** la sortie.
    expect(await expectedCashOf(oldShiftId)).toBe(11_500);

    // Le shift courant : la **sortie** de l'argent.
    expect(await expectedCashOf(newShiftId)).toBe(-11_500);

    // Le mouvement de remboursement est porté par le shift **courant**.
    const movement = await testClient.shiftCashMovement.findFirstOrThrow({
      where: { shiftId: newShiftId },
      select: { type: true, amount: true },
    });

    expect(movement.type).toBe("REFUND");
    expect(movement.amount.toFixed(2)).toBe("11500.00");

    const oldMovements = await testClient.shiftCashMovement.findMany({
      where: { shiftId: oldShiftId },
      select: { id: true },
    });

    expect(oldMovements).toHaveLength(0);
  });

  it("(3) chiffre d'affaires : la vente remboursée sort du CA (D9)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    expect(await revenueOf(shiftId)).toBe(11_500);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // Agrégat **commercial** : la vente remboursée n'est plus du CA.
    expect(await revenueOf(shiftId)).toBe(0);

    // Agrégat de **caisse** : l'argent y est resté entré.
    expect(await expectedCashOf(shiftId)).toBe(0);
  });

  it("(4) stock : réintégration, mouvement SALE_CANCEL positif au coût figé, lot de restitution (D5)", async () => {
    const shiftId = await openShift(0);

    const stockBefore = await testClient.product.findUniqueOrThrow({
      where: { id: productAId },
      select: { currentStock: true },
    });

    const saleId = await createSale(shiftId, {
      lines: [line(productAId), line(productBId)],
      entries: [cash(PRICE_A_CENTS + PRICE_B_CENTS)],
    });

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: {
        invoiceNo: true,
        items: {
          select: { productId: true, quantity: true, unitCost: true },
        },
      },
    });

    const stockAfterSale = await testClient.product.findUniqueOrThrow({
      where: { id: productAId },
      select: { currentStock: true },
    });

    expect(stockAfterSale.currentStock).toBe(stockBefore.currentStock - 1);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: productAId, expirationDate: RESTOCK_EXPIRATION },
        { productId: productBId, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // Le stock est **réintégré**.
    const stockRestored = await testClient.product.findUniqueOrThrow({
      where: { id: productAId },
      select: { currentStock: true },
    });

    expect(stockRestored.currentStock).toBe(stockBefore.currentStock);

    // Le mouvement est **positif**, de type `SALE_CANCEL`, au **coût figé**
    // de la vente (`RG-026`), rattaché à la vente et à l'acteur.
    const movement = await testClient.stockMovement.findFirstOrThrow({
      where: { saleId, productId: productAId, type: "SALE_CANCEL" },
      select: {
        quantity: true,
        unitCost: true,
        reason: true,
        userId: true,
        saleId: true,
      },
    });

    expect(movement.quantity).toBe(1);
    expect(movement.unitCost.toFixed(2)).toBe(
      new Prisma.Decimal(COST_A_CENTS).div(100).toFixed(2),
    );
    expect(movement.reason).toBe(sale.invoiceNo);
    expect(movement.userId).toBe(actor.id);
    expect(movement.saleId).toBe(saleId);

    // Le **lot de restitution** est créé, au numéro **déterministe**.
    const batches = await testClient.productBatch.findMany({
      where: {
        productId: { in: [productAId, productBId] },
        batchNumber: { startsWith: "REST-" },
      },
      orderBy: { batchNumber: "asc" },
      select: { batchNumber: true, productId: true, quantity: true },
    });

    expect(batches).toHaveLength(2);
    expect(batches.map((batch) => batch.batchNumber).sort()).toEqual([
      `REST-${sale.invoiceNo}-1`,
      `REST-${sale.invoiceNo}-2`,
    ]);

    // L'index du lot suit **l'ordre des lignes** de la vente : il est donc
    // reproductible.
    const first = batches.find(
      (batch) => batch.batchNumber === `REST-${sale.invoiceNo}-1`,
    );
    const second = batches.find(
      (batch) => batch.batchNumber === `REST-${sale.invoiceNo}-2`,
    );

    expect(first?.productId).toBe(productAId);
    expect(second?.productId).toBe(productBId);

    // L'invariant « Σ lots = `currentStock` » reste **vrai**.
    for (const productId of [productAId, productBId]) {
      const product = await testClient.product.findUniqueOrThrow({
        where: { id: productId },
        select: { currentStock: true },
      });

      const sum = await testClient.productBatch.aggregate({
        where: { productId },
        _sum: { quantity: true },
      });

      expect(sum._sum.quantity).toBe(product.currentStock);
    }
  });

  it("(5) fidélité : les points sont restitués, au plancher 0 (D6)", async () => {
    const shiftId = await openShift(0);

    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const saleId = await createSale(shiftId, { customerId });

    // La vente de 11 500 FCFA rapporte 11 points.
    const pointsAfterSale = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfterSale.loyaltyPoints).toBe(pointsBefore.loyaltyPoints + 11);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.data.loyaltyPointsRestored).toBe(11);

    // Le solde est **restitué** à sa valeur d'avant la vente.
    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);

    // Les **faits** de la vente sont **inchangés** (`D6`).
    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { loyaltyPointsEarned: true, loyaltyPointsBalanceAfter: true },
    });

    expect(sale.loyaltyPointsEarned).toBe(11);
    expect(sale.loyaltyPointsBalanceAfter).toBe(pointsBefore.loyaltyPoints + 11);
  });

  it("(5b) fidélité : le solde ne descend jamais sous zéro (D6)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId, { customerId });

    // Le client a **consommé** ses points entre-temps : son solde est
    // désormais inférieur aux points gagnés par la vente.
    await testClient.customer.update({
      where: { id: customerId },
      data: { loyaltyPoints: 1 },
    });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    const points = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(points.loyaltyPoints).toBe(0);
  });

  it("(6) dette de crédit : la dette est soldée, l'encours réduit (D7)", async () => {
    const shiftId = await openShift(0);

    const dueDate = formatIsoDate(new Date(Date.now() + 30 * 86_400_000));

    const saleId = await createSale(shiftId, {
      customerId: creditCustomerId,
      entries: [{ method: "CREDIT", amountCents: PRICE_11500_CENTS }],
      credit: { customerId: creditCustomerId, dueDate },
    });

    const debtBefore = await testClient.debt.findUniqueOrThrow({
      where: { saleId },
      select: { status: true, totalAmount: true, paidAmount: true },
    });

    expect(debtBefore.status).toBe("PENDING");
    expect(debtBefore.paidAmount.toFixed(2)).toBe("0.00");
    expect(await outstandingOf(creditCustomerId)).toBe(11_500);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // La dette est **soldée** — et **jamais supprimée** : l'historique reste
    // lisible.
    const debtAfter = await testClient.debt.findUniqueOrThrow({
      where: { saleId },
      select: { status: true, totalAmount: true, paidAmount: true },
    });

    expect(debtAfter.status).toBe("PAID");
    expect(debtAfter.paidAmount.toFixed(2)).toBe("11500.00");
    expect(debtAfter.totalAmount.toFixed(2)).toBe("11500.00");

    // L'encours du client est **réduit** : la dette ne compte plus.
    expect(await outstandingOf(creditCustomerId)).toBe(0);

    // Le crédit ne touche **jamais** la trésorerie (`RG-019`) : aucun
    // mouvement de caisse n'est écrit.
    const movements = await testClient.shiftCashMovement.findMany({
      where: { shiftId },
      select: { id: true },
    });

    expect(movements).toHaveLength(0);
  });

  it("(7) flottants : MoMo et Orange Money sont décrémentés, et leur insuffisance est refusée (D8, RG-025)", async () => {
    const shiftId = await openShift(0);

    const momoBefore = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    const saleId = await createSale(shiftId, {
      entries: [momo(PRICE_11500_CENTS, "MP-P38C-1")],
    });

    const momoAfterSale = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true },
    });

    expect(momoAfterSale.momoFloat.toFixed(2)).toBe("11500.00");

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    // Le flottant MoMo est **restitué** ; le flottant Orange n'est **pas**
    // touché : les deux soldes sont **séparés** (`RG-025`).
    const momoAfterRefund = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { momoFloat: true, orangeFloat: true },
    });

    expect(momoAfterRefund.momoFloat.toFixed(2)).toBe(
      momoBefore.momoFloat.toFixed(2),
    );
    expect(momoAfterRefund.orangeFloat.toFixed(2)).toBe(
      momoBefore.orangeFloat.toFixed(2),
    );

    // Un flottant **insuffisant** est un refus **explicite** : on ne rend
    // pas ce que la caisse n'a pas encaissé.
    const secondShiftId = await openShift(0);

    const secondSaleId = await createSale(secondShiftId, {
      entries: [momo(PRICE_11500_CENTS, "MP-P38C-2")],
    });

    await testClient.shift.update({
      where: { id: secondShiftId },
      data: { momoFloat: new Prisma.Decimal("100.00") },
    });

    const secondToken = await issueRefundToken(secondSaleId, REASON);

    expect(secondToken).not.toBeNull();

    const refused = await refundSale(actor, {
      saleId: secondSaleId,
      reason: REASON,
      token: secondToken ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("insufficient-momo-float");

    // La vente **n'est pas** remboursée, et rien n'a été réintégré.
    const stillPaid = await testClient.sale.findUniqueOrThrow({
      where: { id: secondSaleId },
      select: { status: true },
    });

    expect(stillPaid.status).toBe("PAID");
  });

  it("(7b) flottants : le flottant Orange Money est décrémenté, lui aussi", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId, {
      entries: [
        {
          method: "ORANGE_MONEY",
          amountCents: PRICE_11500_CENTS,
          reference: "OM-P38C-1",
        },
      ],
    });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    const shift = await testClient.shift.findUniqueOrThrow({
      where: { id: shiftId },
      select: { orangeFloat: true },
    });

    expect(shift.orangeFloat.toFixed(2)).toBe("0.00");
  });

  it("(8a) garde : sans jeton, le remboursement est refusé (SEC-02)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(8b) garde : un jeton d'une autre portée est refusé (D2)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const discount = await requestManagerAuthorization({
      pin: MANAGER_PIN,
      scope: "DISCOUNT",
      reason: REASON,
    });

    expect(discount.ok).toBe(true);

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: discount.ok ? discount.token : "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");
  });

  it("(8c) garde : un jeton REFUND lié à une autre vente est refusé (D2)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const otherSaleId = await createSale(shiftId, {
      lines: [line(productAId)],
      entries: [cash(PRICE_A_CENTS)],
    });

    // Le jeton est émis pour **l'autre** vente : il ne peut pas
    // rembourser la première.
    const token = await issueRefundToken(otherSaleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(8d) garde : un jeton rejoué est refusé (usage unique)", async () => {
    const shiftId = await openShift(0);

    const firstSaleId = await createSale(shiftId);

    const secondSaleId = await createSale(shiftId, {
      lines: [line(productAId)],
      entries: [cash(PRICE_A_CENTS)],
    });

    const token = await issueRefundToken(firstSaleId, REASON);

    expect(token).not.toBeNull();

    const first = await refundSale(actor, {
      saleId: firstSaleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(first.ok).toBe(true);

    // Le **même** jeton, rejoué sur une autre vente : l'usage est unique.
    const replayed = await refundSale(actor, {
      saleId: secondSaleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: productAId, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(replayed.ok).toBe(false);
    expect(replayed.code).toBe("manager-authorization-invalid");

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: secondSaleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(8e) garde : un motif non concordant est refusé (E1)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: "Autre motif",
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(8f) garde : une vente déjà remboursée est refusée (D1)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const first = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(first.ok).toBe(true);

    const secondToken = await issueRefundToken(saleId, REASON);

    const second = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: secondToken ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(second.ok).toBe(false);
    expect(second.code).toBe("sale-already-refunded");
  });

  it("(8g) garde : un ticket suspendu n'est pas remboursable (D1)", async () => {
    const shiftId = await openShift(0);

    const ticket = await testClient.sale.create({
      data: {
        invoiceNo: "SUSP-20260101-0001",
        registerId,
        shiftId,
        cashierId: actor.id,
        status: "OPEN",
        soldAt: null,
        subTotal: new Prisma.Decimal("11500.00"),
        totalAmount: new Prisma.Decimal("11500.00"),
        paymentMethod: null,
      },
      select: { id: true },
    });

    const token = await issueRefundToken(ticket.id, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId: ticket.id,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("sale-not-refundable");
  });

  it("(8h) garde : sans shift ouvert, le remboursement est refusé (D1)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    // Le tiroir est **fermé** : l'argent n'a nulle part où sortir.
    await testClient.shift.updateMany({
      where: { cashierId: actor.id, closedAt: null },
      data: { closedAt: new Date() },
    });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("shift-closed");

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(8i) garde : un caissier ne peut pas s'auto-valider (D3)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    // Le caissier **peut** autoriser une remise : son compte porte
    // `discounts`.
    const discount = await requestManagerAuthorization({
      pin: CASHIER_PIN,
      scope: "DISCOUNT",
      reason: REASON,
    });

    expect(discount.ok).toBe(true);

    // Il **ne peut pas** autoriser un remboursement : son compte ne porte
    // pas `management`.
    const refund = await requestManagerAuthorization({
      pin: CASHIER_PIN,
      scope: "REFUND",
      reason: REASON,
      sale: { saleId },
    });

    expect(refund.ok).toBe(false);

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");
  });

  it("(8j) garde : un produit non suivi n'est ni réintégré ni mouvementé (D5)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId, {
      lines: [line(untrackedId)],
      entries: [cash(PRICE_UNTRACKED_CENTS)],
    });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [],
    });

    expect(result.ok).toBe(true);

    const movements = await testClient.stockMovement.findMany({
      where: { saleId },
      select: { id: true },
    });

    expect(movements).toHaveLength(0);

    const batches = await testClient.productBatch.findMany({
      where: { productId: untrackedId },
      select: { id: true },
    });

    expect(batches).toHaveLength(0);
  });

  it("(8k) garde : la péremption du lot de restitution est obligatoire (D5)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId);

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("expiration-date-required");

    // Le jeton a été **consommé** par la tentative précédente : un nouveau
    // jeton est nécessaire pour éprouver la péremption **impossible**.
    const secondToken = await issueRefundToken(saleId, REASON);

    const invalid = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: secondToken ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: INVALID_EXPIRATION },
      ],
    });

    expect(invalid.ok).toBe(false);
    expect(invalid.code).toBe("invalid-expiration-date");
  });

  it("(9) audit : une entrée SALE_REFUNDED, en liste blanche, sans donnée sensible (SEC-01, D10)", async () => {
    const shiftId = await openShift(0);

    const saleId = await createSale(shiftId, { customerId });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: product11500Id, expirationDate: RESTOCK_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(true);

    const entry = await testClient.auditLog.findFirstOrThrow({
      where: { action: "SALE_REFUNDED", details: { contains: saleId } },
      select: { userId: true, action: true, details: true, createdAt: true },
    });

    expect(entry.userId).toBe(actor.id);

    const details = JSON.parse(entry.details) as Record<string, unknown>;

    // La **liste blanche** est **stricte** (`D10`).
    expect(Object.keys(details).sort()).toEqual([
      "authorId",
      "cashAmount",
      "creditAmount",
      "invoiceNo",
      "loyaltyPointsRestored",
      "momoAmount",
      "occurredAt",
      "orangeAmount",
      "reason",
      "saleId",
      "stockRestored",
      "totalAmount",
    ]);

    expect(details["saleId"]).toBe(saleId);
    expect(details["authorId"]).toBe(actor.id);
    expect(details["reason"]).toBe(REASON);
    expect(details["totalAmount"]).toBe("11500.00");
    expect(details["cashAmount"]).toBe("11500.00");
    expect(details["loyaltyPointsRestored"]).toBe(11);
    expect(details["stockRestored"]).toBe("1.000");

    // Aucune donnée **sensible** : ni PIN, ni hachage, ni référence mobile.
    const serialized = entry.details;

    expect(serialized).not.toContain(MANAGER_PIN);
    expect(serialized).not.toContain("$2");
    expect(serialized).not.toContain("MP-");
    expect(serialized).not.toContain("token");
  });

  it("(10) atomicité : un échec annule l'intégralité des écritures (RG-001)", async () => {
    const shiftId = await openShift(0);

    const stockBefore = await testClient.product.findUniqueOrThrow({
      where: { id: productAId },
      select: { currentStock: true },
    });

    const saleId = await createSale(shiftId, {
      customerId,
      lines: [line(productAId), line(productBId)],
      entries: [cash(PRICE_A_CENTS + PRICE_B_CENTS)],
    });

    const movementsBefore = await testClient.stockMovement.count({
      where: { saleId },
    });

    const batchesBefore = await testClient.productBatch.count({
      where: { productId: productAId },
    });

    const pointsBefore = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    const cashMovementsBefore = await testClient.shiftCashMovement.count({
      where: { shiftId },
    });

    const auditBefore = await testClient.auditLog.count({
      where: { action: "SALE_REFUNDED" },
    });

    const token = await issueRefundToken(saleId, REASON);

    expect(token).not.toBeNull();

    /*
     * La **seconde** ligne porte une péremption **impossible** : le
     * remboursement échoue **après** avoir réintégré la première ligne.
     *
     * L'ordre des lignes est celui de la saisie (identifiant chronologique) :
     * la ligne « A » est donc traitée **avant** la ligne « B ».
     */
    expect(productAId < productBId).toBe(true);

    const result = await refundSale(actor, {
      saleId,
      reason: REASON,
      token: token ?? "",
      restockExpirations: [
        { productId: productAId, expirationDate: RESTOCK_EXPIRATION },
        { productId: productBId, expirationDate: INVALID_EXPIRATION },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("invalid-expiration-date");

    // **Rollback intégral** : aucune écriture n'a survécu.
    const stockAfter = await testClient.product.findUniqueOrThrow({
      where: { id: productAId },
      select: { currentStock: true },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock - 1);

    const movementsAfter = await testClient.stockMovement.count({
      where: { saleId },
    });

    expect(movementsAfter).toBe(movementsBefore);

    const batchesAfter = await testClient.productBatch.count({
      where: { productId: productAId },
    });

    expect(batchesAfter).toBe(batchesBefore);

    const pointsAfter = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);

    const cashMovementsAfter = await testClient.shiftCashMovement.count({
      where: { shiftId },
    });

    expect(cashMovementsAfter).toBe(cashMovementsBefore);

    const auditAfter = await testClient.auditLog.count({
      where: { action: "SALE_REFUNDED" },
    });

    expect(auditAfter).toBe(auditBefore);

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });
});
