import "dotenv/config";

import { MovementType, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { STOCK_ADJUST_AUDIT_ACTION } from "@/lib/batch-messages";
import { prisma } from "@/lib/db";
import { recordStocktake, recordStocktakeStock } from "@/server/stock/stocktake";
import type { UserActor } from "@/server/users/service";

/**
 * Preuve de l'**inventaire physique** — `FCT-507`, `RG-001`, `RG-004`,
 * `SEC-01`, `RG-006`, §14.5.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | L'écart est calculé **côté serveur** (`comptée − stock`) et l'écart **négatif** (manque) écrit un mouvement `ADJUSTMENT` **signé**, valorisé au prix d'achat, en consommant les lots en **FEFO** |
 * | (b) | L'écart **positif** (surplus) — refusé en `P2.3` — est **autorisé** : il écrit un mouvement `ADJUSTMENT` **positif** et verse le surplus dans un lot |
 * | (c) | L'invariant « `Σ lots = currentStock` » (§14.5) est préséré **exactement**, dans les deux sens |
 * | (d) | Le **motif est obligatoire** (`RG-004`) : son absence **refuse** l'opération, sans aucune écriture |
 * | (e) | Un stock **conforme** ne produit **ni** mouvement, **ni** lot, **ni** entrée de journal |
 * | (f) | Le **surplus sans date de péremption** est refusé : l'application n'invente aucune date |
 * | (g) | **Atomicité** : l'échec de l'entrée d'audit **annule** tout (stock, lot, mouvement) |
 * | (h) | **Permission** : un profil `CASHIER` est **refusé** et **n'écrit rien** (`FCT-116`) |
 *
 * ## Fixtures et nettoyage
 *
 * Les tests s'appuient sur des **produits de recette** créés pour l'occasion
 * (jamais sur les produits du seed) : ils sont supprimés en fin de fichier,
 * mouvements et lots compris. La base reste donc conforme au §14 du CDC —
 * contrôle vérifié par `npm run db:verify`.
 */

/** Code-barres du produit de recette **portant déjà** un lot. */
const WITH_BATCH_BARCODE = "9990005552101";

/** Code-barres du produit de recette **sans lot**. */
const WITHOUT_BATCH_BARCODE = "9990005552102";

/** Stock initial du produit portant déjà un lot. */
const WITH_BATCH_STOCK = 10;

/** Stock initial du produit sans lot. */
const WITHOUT_BATCH_STOCK = 5;

/** Prix d'achat du produit portant déjà un lot. */
const WITH_BATCH_COST = "100.00";

/** Prix d'achat du produit sans lot. */
const WITHOUT_BATCH_COST = "200.00";

/** Nombre de millisecondes par jour. */
const DAY_IN_MS = 86_400_000;

/**
 * Calcule une date calendaire située dans un nombre de jours.
 *
 * @param days Nombre de jours (négatif = passé).
 * @returns La date, à minuit local.
 */
function inDays(days: number): Date {
  const today = new Date();
  const midnight = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  return new Date(midnight.getTime() + days * DAY_IN_MS);
}

/**
 * Client Prisma instrumenté : il fait **échouer** l'écriture de l'entrée
 * d'audit, c'est-à-dire **après** la modification du stock, des lots et du
 * mouvement. C'est exactement le cas « tout ou rien » à prouver (`RG-001`).
 */
const failingClient = new PrismaClient().$extends({
  query: {
    auditLog: {
      create() {
        throw new Error("entree d'audit interrompue par la preuve");
      },
    },
  },
}) as unknown as PrismaClient;

/** Résolveur d'auteur simulé — la session est la seule source de l'auteur. */
const { resolveActorMock } = vi.hoisted(() => ({
  resolveActorMock: vi.fn<() => Promise<UserActor | null>>(),
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: resolveActorMock,
}));

const { recordStocktakeAction } = await import("@/server/stock/actions");

/** Auteur d'une session `CASHIER` : permissions `checkout` et `debts` seulement. */
const cashier: UserActor = {
  id: "utilisateur-caissier",
  name: "Caissier de recette",
  role: "CASHIER",
  capabilities: ["checkout", "debts"],
};

/** Identifiant du produit portant déjà un lot. */
let withBatchId = "";

/** Identifiant du produit sans lot. */
let withoutBatchId = "";

/** Identifiant de l'utilisateur auteur (ADMIN du seed). */
let actorId = "";

/**
 * Somme des quantités des lots d'un produit.
 *
 * @param productId Identifiant du produit.
 * @returns La somme des quantités de ses lots.
 */
async function sumBatchQuantities(productId: string): Promise<number> {
  const aggregate = await prisma.productBatch.aggregate({
    where: { productId },
    _sum: { quantity: true },
  });

  return aggregate._sum.quantity ?? 0;
}

/**
 * Stock courant d'un produit.
 *
 * @param productId Identifiant du produit.
 * @returns Le stock du produit.
 */
async function readStock(productId: string): Promise<number> {
  const product = await prisma.product.findUniqueOrThrow({
    where: { id: productId },
    select: { currentStock: true },
  });

  return product.currentStock;
}

/**
 * Remet les fixtures dans leur état initial.
 */
async function resetFixtures(): Promise<void> {
  await prisma.product.update({
    where: { id: withBatchId },
    data: { currentStock: WITH_BATCH_STOCK },
  });

  await prisma.product.update({
    where: { id: withoutBatchId },
    data: { currentStock: WITHOUT_BATCH_STOCK },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId: { in: [withBatchId, withoutBatchId] },
      batchNumber: { not: "LOT-RECETTE-001" },
    },
  });

  await prisma.productBatch.updateMany({
    where: { productId: withBatchId, batchNumber: "LOT-RECETTE-001" },
    data: { quantity: WITH_BATCH_STOCK },
  });

  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [withBatchId, withoutBatchId] } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [withBatchId, withoutBatchId].map((productId) => ({
        details: { contains: productId },
      })),
    },
  });
}

beforeAll(async () => {
  const category = await prisma.category.findFirstOrThrow({
    where: { nameFr: "Frais" },
    select: { id: true },
  });

  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  actorId = author.id;

  const withBatch = await prisma.product.create({
    data: {
      name: "Produit de recette suivi en lots",
      barcode: WITH_BATCH_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: WITH_BATCH_COST,
      sellPrice: "150.00",
      trackStock: true,
      currentStock: WITH_BATCH_STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  withBatchId = withBatch.id;

  const withoutBatch = await prisma.product.create({
    data: {
      name: "Produit de recette sans lot",
      barcode: WITHOUT_BATCH_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: WITHOUT_BATCH_COST,
      sellPrice: "260.00",
      trackStock: true,
      currentStock: WITHOUT_BATCH_STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  withoutBatchId = withoutBatch.id;

  await prisma.productBatch.create({
    data: {
      productId: withBatchId,
      batchNumber: "LOT-RECETTE-001",
      quantity: WITH_BATCH_STOCK,
      expirationDate: inDays(60),
    },
  });
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [withBatchId, withoutBatchId] } },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [withBatchId, withoutBatchId] } },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [withBatchId, withoutBatchId].map((productId) => ({
        details: { contains: productId },
      })),
    },
  });

  await prisma.product.deleteMany({
    where: { id: { in: [withBatchId, withoutBatchId] } },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("inventaire physique — ecart et mouvement ADJUSTMENT — FCT-507", () => {
  it("(a) ecrit un ADJUSTMENT negatif, valorise au prix d'achat, et consomme les lots en FEFO", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: withBatchId,
        countedQuantity: 8,
        reason: "Ecart d'inventaire constate en fin de journee",
        surplusExpirationDate: null,
        actorId,
      }),
    );

    // L'ecart est calcule **cote serveur** : 8 − 10 = −2.
    expect(outcome.difference).toBe(-2);
    expect(outcome.countedQuantity).toBe(8);
    expect(outcome.stockBefore).toBe(10);
    expect(outcome.stockAfter).toBe(8);
    expect(outcome.unitCost).toBe("100");
    expect(outcome.audited).toBe(true);
    expect(outcome.movementId).not.toBeNull();

    // Le lot existant est consomme.
    expect(outcome.batches).toHaveLength(1);
    expect(outcome.batches[0]?.batchNumber).toBe("LOT-RECETTE-001");
    expect(outcome.batches[0]?.quantity).toBe(2);

    // Le stock et le lot sont mis a jour.
    expect(await readStock(withBatchId)).toBe(8);

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: withBatchId, batchNumber: "LOT-RECETTE-001" },
    });

    expect(batch.quantity).toBe(8);

    // Le mouvement est signe, type ADJUSTMENT, valorise au prix d'achat.
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { id: outcome.movementId ?? "" },
    });

    expect(movement.type).toBe(MovementType.ADJUSTMENT);
    expect(movement.quantity).toBe(-2);
    expect(movement.unitCost.toString()).toBe("100");
    expect(movement.reason).toBe("Ecart d'inventaire constate en fin de journee");
    expect(movement.userId).toBe(actorId);

    // La double trace : mouvement de stock + entree d'audit.
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
      orderBy: { createdAt: "desc" },
    });

    const details = JSON.parse(audit.details) as Record<string, unknown>;

    expect(details["type"]).toBe("ADJUSTMENT");
    expect(details["quantity"]).toBe(-2);
    expect(details["reason"]).toBe(
      "Ecart d'inventaire constate en fin de journee",
    );
  }, 15_000);

  it("(b) autorise l'ecart positif (surplus) et le verse dans un lot", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: withoutBatchId,
        countedQuantity: 7,
        reason: "Surplus de comptage constate en rayon",
        surplusExpirationDate: inDays(90),
        actorId,
      }),
    );

    // Le surplus est **positif** : il etait refuse en `P2.3`, il est
    // accepte ici (`FCT-507`).
    expect(outcome.difference).toBe(2);
    expect(outcome.stockBefore).toBe(5);
    expect(outcome.stockAfter).toBe(7);
    expect(outcome.unitCost).toBe("200");
    expect(outcome.audited).toBe(true);

    // Le produit ne portait aucun lot : le lot cree couvre l'integralite du
    // stock physique compte (stock anterieur + surplus), afin de preserver
    // l'invariant « somme des lots = currentStock » sans inventer de date.
    expect(outcome.batches).toHaveLength(1);
    expect(outcome.batches[0]?.quantity).toBe(7);
    expect(outcome.batches[0]?.expirationDate).toBe(
      inDays(90).toISOString(),
    );

    // Le mouvement est **positif**.
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { id: outcome.movementId ?? "" },
    });

    expect(movement.type).toBe(MovementType.ADJUSTMENT);
    expect(movement.quantity).toBe(2);
    expect(movement.unitCost.toString()).toBe("200");

    // L'invariant « somme des lots = currentStock » tient exactement.
    expect(await sumBatchQuantities(withoutBatchId)).toBe(
      await readStock(withoutBatchId),
    );
  }, 15_000);

  it("(c) preserve l'invariant « somme des lots = currentStock » dans les deux sens", async () => {
    // Manque sur un produit qui porte des lots.
    await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: withBatchId,
        countedQuantity: 6,
        reason: "Manque constate",
        surplusExpirationDate: null,
        actorId,
      }),
    );

    expect(await sumBatchQuantities(withBatchId)).toBe(
      await readStock(withBatchId),
    );

    // Surplus sur ce meme produit : un lot **supplementaire** porte le
    // surplus, sans toucher au lot existant.
    const surplus = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: withBatchId,
        countedQuantity: 9,
        reason: "Surplus constate",
        surplusExpirationDate: inDays(120),
        actorId,
      }),
    );

    expect(surplus.difference).toBe(3);
    expect(await sumBatchQuantities(withBatchId)).toBe(
      await readStock(withBatchId),
    );
    expect(await readStock(withBatchId)).toBe(9);
  }, 15_000);
});

describe("inventaire physique — refus et atomicite — FCT-507, RG-001, RG-004", () => {
  it("(d) refuse l'ecart sans motif, sans ecrire quoi que ce soit", async () => {
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: withBatchId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { action: STOCK_ADJUST_AUDIT_ACTION },
    });

    await expect(
      prisma.$transaction((tx) =>
        recordStocktake(tx, {
          productId: withBatchId,
          countedQuantity: 5,
          reason: "   ",
          surplusExpirationDate: null,
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-reason" });

    expect(
      await prisma.stockMovement.count({ where: { productId: withBatchId } }),
    ).toBe(movementsBefore);
    expect(
      await prisma.auditLog.count({
        where: { action: STOCK_ADJUST_AUDIT_ACTION },
      }),
    ).toBe(auditsBefore);
    expect(await readStock(withBatchId)).toBe(WITH_BATCH_STOCK);
  }, 15_000);

  it("(e) n'ecrit rien lorsque le stock est deja conforme", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, {
        productId: withBatchId,
        countedQuantity: WITH_BATCH_STOCK,
        reason: "Comptage conforme",
        surplusExpirationDate: null,
        actorId,
      }),
    );

    expect(outcome.difference).toBe(0);
    expect(outcome.movementId).toBeNull();
    expect(outcome.audited).toBe(false);
    expect(outcome.batches).toHaveLength(0);

    expect(
      await prisma.stockMovement.count({ where: { productId: withBatchId } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { action: STOCK_ADJUST_AUDIT_ACTION },
      }),
    ).toBe(0);
  }, 15_000);

  it("(f) refuse le surplus sans date de peremption : l'application n'invente aucune date", async () => {
    await expect(
      prisma.$transaction((tx) =>
        recordStocktake(tx, {
          productId: withoutBatchId,
          countedQuantity: 9,
          reason: "Surplus sans date",
          surplusExpirationDate: null,
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-surplus-expiration-date" });

    expect(
      await prisma.stockMovement.count({
        where: { productId: withoutBatchId },
      }),
    ).toBe(0);
    expect(await readStock(withoutBatchId)).toBe(WITHOUT_BATCH_STOCK);
    expect(await sumBatchQuantities(withoutBatchId)).toBe(0);
  }, 15_000);

  it("(g) annule tout si l'ecriture de l'entree d'audit echoue", async () => {
    const stockBefore = await readStock(withBatchId);
    const batchesBefore = await prisma.productBatch.count({
      where: { productId: withBatchId },
    });
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: withBatchId },
    });

    await expect(
      failingClient.$transaction((tx) =>
        recordStocktake(tx, {
          productId: withBatchId,
          countedQuantity: 4,
          reason: "Ecart avec audit interrompu",
          surplusExpirationDate: null,
          actorId,
        }),
      ),
    ).rejects.toThrow();

    // Ni stock, ni lot, ni mouvement : l'integralite est annulee.
    expect(await readStock(withBatchId)).toBe(stockBefore);
    expect(
      await prisma.productBatch.count({ where: { productId: withBatchId } }),
    ).toBe(batchesBefore);
    expect(
      await prisma.stockMovement.count({ where: { productId: withBatchId } }),
    ).toBe(movementsBefore);
  }, 15_000);

  it("(h) refuse un caissier et n'ecrit rien", async () => {
    resolveActorMock.mockResolvedValue(cashier);

    const formData = new FormData();
    formData.set("productId", withBatchId);
    formData.set("countedQuantity", "4");
    formData.set("reason", "Tentative interdite");

    const result = await recordStocktakeAction(formData);

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(result.outcome).toBeNull();

    expect(await readStock(withBatchId)).toBe(WITH_BATCH_STOCK);
    expect(
      await prisma.stockMovement.count({ where: { productId: withBatchId } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({
        where: { action: STOCK_ADJUST_AUDIT_ACTION },
      }),
    ).toBe(0);

    resolveActorMock.mockResolvedValue(null);
  }, 15_000);
});

describe("inventaire physique — service — FCT-507", () => {
  it("expose un bilan complet et un code d'erreur applicatif", async () => {
    const actor = { id: actorId, name: "Administrateur de recette" };

    const success = await recordStocktakeStock(actor, {
      productId: withBatchId,
      countedQuantity: 7,
      reason: "Ecart d'inventaire",
      surplusExpirationDate: null,
    });

    expect(success.ok).toBe(true);
    expect(success.code).toBeNull();
    expect(success.outcome?.difference).toBe(-3);
    expect(success.outcome?.stockAfter).toBe(7);

    const failure = await recordStocktakeStock(actor, {
      productId: withBatchId,
      countedQuantity: 7,
      reason: "",
      surplusExpirationDate: null,
    });

    expect(failure.ok).toBe(false);
    expect(failure.code).toBe("missing-reason");
    expect(failure.outcome).toBeNull();
  }, 15_000);
});
