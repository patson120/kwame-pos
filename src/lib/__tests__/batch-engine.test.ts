import "dotenv/config";

import { MovementType, Prisma, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { receiveBatch, recordStockWrite } from "@/server/stock/batches";
import { computeExpiryAlerts, suggestExpiryDiscount } from "@/server/stock/expiry";
import {
  allocateExpiredBatches,
  allocateFefoBatches,
} from "@/server/stock/fefo";

/**
 * Tests du moteur de lots et de pertes — `FCT-504`, `FCT-505`, `RG-004`,
 * `RG-005`, `RG-006`, `RG-007`, `CTX-02`, `SEC-01`, `RG-001`.
 *
 * ## Périmètre
 *
 * Ces tests s'exécutent contre la base PostgreSQL locale et couvrent :
 *
 * 1. le **moteur FEFO** : allocation par péremption la plus proche, refus hors
 *    stock, lots périmés (`RG-006`) ;
 * 2. la **réception de lot** : création du lot, incrément du stock, mouvement
 *    `PURCHASE_IN` valorisé au prix d'achat, et refus explicites (`RG-005`) ;
 * 3. les **sorties par perte typées** : consommation FEFO ou du lot périmé,
 *    valorisation au prix d'achat, motif obligatoire, double trace
 *    (`RG-004`, `CTX-02`, `SEC-01`) ;
 * 4. l'**atomicité** (`RG-001`) : une écriture qui échoue au milieu ne
 *    laisse **aucune** trace (ni stock, ni lot, ni mouvement, ni audit) ;
 * 5. les **alertes J-30** et la **suggestion de remise**, avec son
 *    **plancher** (prix d'achat) (`RG-007`).
 *
 * ## Fixtures et nettoyage
 *
 * Les tests s'appuient sur des **produits de recette** créés pour l'occasion
 * (jamais sur les produits du seed) : ils sont supprimés en fin de fichier,
 * mouvements, lots et entrées de journal compris. La base reste donc conforme
 * au §14 du CDC — contrôle vérifié par `npm run db:verify`.
 */

/** Code-barres du produit à trois lots (FEFO). */
const FEFO_BARCODE = "9990003334441";

/** Code-barres du produit portant un lot périmé. */
const EXPIRED_BARCODE = "9990003334442";

/** Code-barres du produit dont la remise serait non rentable. */
const FLOOR_BARCODE = "9990003334443";

/** Code-barres du produit sans lot et au stock non nul. */
const LOTLESS_BARCODE = "9990003334444";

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

/** Identifiant du produit à trois lots. */
let fefoProductId = "";

/** Identifiant du produit portant un lot périmé. */
let expiredProductId = "";

/** Identifiant du produit à remise non rentable. */
let floorProductId = "";

/** Identifiant du produit sans lot. */
let lotlessProductId = "";

/** Identifiant de l'utilisateur auteur des écritures de recette. */
let actorId = "";

/**
 * Client Prisma instrumenté : il fait **échouer** l'écriture de l'entrée
 * d'audit, afin de prouver l'**atomicité** de la sortie par perte (`RG-001`).
 * L'échec survient **après** les écritures de stock : c'est exactement le cas
 * « tout ou rien » à prouver.
 *
 * Le client étendu est **re-typé** en `PrismaClient` : les types dynamiques
 * d'une extension ne sont pas assignables au `Prisma.TransactionClient`
 * attendu par le service. Le cast est **purement statique** — le comportement
 * d'échec, lui, est bien celui de l'extension.
 */
const failingClient = new PrismaClient().$extends({
  query: {
    auditLog: {
      create() {
        throw new Error("entrée d'audit interrompue par le test");
      },
    },
  },
}) as unknown as PrismaClient;

/**
 * Réinitialise les stocks, les lots et les traces des fixtures.
 */
async function resetFixtures(): Promise<void> {
  await prisma.product.update({
    where: { id: fefoProductId },
    data: { currentStock: 60 },
  });

  await prisma.product.update({
    where: { id: expiredProductId },
    data: { currentStock: 20 },
  });

  await prisma.product.update({
    where: { id: floorProductId },
    data: { currentStock: 5 },
  });

  await prisma.product.update({
    where: { id: lotlessProductId },
    data: { currentStock: 5 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: fefoProductId, batchNumber: "FEFO-1" },
    data: { quantity: 10 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: fefoProductId, batchNumber: "FEFO-2" },
    data: { quantity: 20 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: fefoProductId, batchNumber: "FEFO-3" },
    data: { quantity: 30 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: expiredProductId, batchNumber: "PERIME-1" },
    data: { quantity: 8 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: expiredProductId, batchNumber: "PERIME-2" },
    data: { quantity: 12 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: floorProductId, batchNumber: "PLANCHER-1" },
    data: { quantity: 5 },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: fefoProductId, batchNumber: "RECU-001" },
  });

  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [fefoProductId, expiredProductId, floorProductId, lotlessProductId],
      },
    },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: fefoProductId } },
        { details: { contains: expiredProductId } },
        { details: { contains: floorProductId } },
        { details: { contains: lotlessProductId } },
      ],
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

  const fefo = await prisma.product.create({
    data: {
      name: "Produit FEFO de recette P2.3",
      barcode: FEFO_BARCODE,
      categoryId: category.id,
      unit: "kg",
      costPrice: "250.00",
      sellPrice: "400.00",
      trackStock: true,
      currentStock: 60,
      alertThreshold: 5,
    },
    select: { id: true },
  });

  fefoProductId = fefo.id;

  await prisma.productBatch.create({
    data: {
      productId: fefoProductId,
      batchNumber: "FEFO-1",
      quantity: 10,
      expirationDate: inDays(5),
    },
  });

  await prisma.productBatch.create({
    data: {
      productId: fefoProductId,
      batchNumber: "FEFO-2",
      quantity: 20,
      expirationDate: inDays(20),
    },
  });

  await prisma.productBatch.create({
    data: {
      productId: fefoProductId,
      batchNumber: "FEFO-3",
      quantity: 30,
      expirationDate: inDays(40),
    },
  });

  const expired = await prisma.product.create({
    data: {
      name: "Produit perime de recette P2.3",
      barcode: EXPIRED_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "300.00",
      sellPrice: "450.00",
      trackStock: true,
      currentStock: 20,
      alertThreshold: 5,
    },
    select: { id: true },
  });

  expiredProductId = expired.id;

  await prisma.productBatch.create({
    data: {
      productId: expiredProductId,
      batchNumber: "PERIME-1",
      quantity: 8,
      expirationDate: inDays(-2),
    },
  });

  await prisma.productBatch.create({
    data: {
      productId: expiredProductId,
      batchNumber: "PERIME-2",
      quantity: 12,
      expirationDate: inDays(10),
    },
  });

  const floor = await prisma.product.create({
    data: {
      name: "Produit plancher de recette P2.3",
      barcode: FLOOR_BARCODE,
      categoryId: category.id,
      unit: "boite",
      costPrice: "290.00",
      sellPrice: "300.00",
      trackStock: true,
      currentStock: 5,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  floorProductId = floor.id;

  await prisma.productBatch.create({
    data: {
      productId: floorProductId,
      batchNumber: "PLANCHER-1",
      quantity: 5,
      expirationDate: inDays(7),
    },
  });

  const lotless = await prisma.product.create({
    data: {
      name: "Produit sans lot de recette P2.3",
      barcode: LOTLESS_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "100.00",
      sellPrice: "150.00",
      trackStock: true,
      currentStock: 5,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  lotlessProductId = lotless.id;
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [fefoProductId, expiredProductId, floorProductId, lotlessProductId],
      },
    },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { details: { contains: fefoProductId } },
        { details: { contains: expiredProductId } },
        { details: { contains: floorProductId } },
        { details: { contains: lotlessProductId } },
      ],
    },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId: {
        in: [fefoProductId, expiredProductId, floorProductId, lotlessProductId],
      },
    },
  });

  await prisma.product.deleteMany({
    where: {
      id: {
        in: [fefoProductId, expiredProductId, floorProductId, lotlessProductId],
      },
    },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("moteur FEFO — RG-006", () => {
  it("alloue les lots par peremption la plus proche, dans l'ordre", async () => {
    const allocations = await prisma.$transaction((tx) =>
      allocateFefoBatches(tx, fefoProductId, 15),
    );

    expect(allocations).toHaveLength(2);

    const first = allocations[0];
    const second = allocations[1];

    expect(first?.batchNumber).toBe("FEFO-1");
    expect(first?.quantity).toBe(10);
    expect(first?.availableQuantity).toBe(10);
    expect(first?.unitCost.toString()).toBe("250");

    expect(second?.batchNumber).toBe("FEFO-2");
    expect(second?.quantity).toBe(5);
    expect(second?.unitCost.toString()).toBe("250");
  }, 15_000);

  it("refuse une demande superieure au stock de lots", async () => {
    await expect(
      prisma.$transaction((tx) => allocateFefoBatches(tx, fefoProductId, 61)),
    ).rejects.toMatchObject({ code: "insufficient-stock" });
  }, 15_000);

  it("refuse une quantite invalide", async () => {
    await expect(
      prisma.$transaction((tx) => allocateFefoBatches(tx, fefoProductId, 0)),
    ).rejects.toMatchObject({ code: "invalid-quantity" });
  }, 15_000);

  it("n'alloue que les lots deja perimes", async () => {
    const allocations = await prisma.$transaction((tx) =>
      allocateExpiredBatches(tx, expiredProductId, 3),
    );

    expect(allocations).toHaveLength(1);
    expect(allocations[0]?.batchNumber).toBe("PERIME-1");
    expect(allocations[0]?.quantity).toBe(3);
  }, 15_000);

  it("refuse une peremption sur un produit dont aucun lot n'est perime", async () => {
    await expect(
      prisma.$transaction((tx) => allocateExpiredBatches(tx, fefoProductId, 1)),
    ).rejects.toMatchObject({ code: "no-expired-batch" });
  }, 15_000);
});

describe("reception de lot — RG-005, FCT-505", () => {
  it("cree le lot, incremente le stock et ecrit un mouvement PURCHASE_IN", async () => {
    const expirationDate = inDays(45);

    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: fefoProductId,
        quantity: 12,
        batchNumber: "RECU-001",
        expirationDate,
        reason: "Reapprovisionnement hebdomadaire",
        actorId,
      }),
    );

    expect(outcome.batchNumber).toBe("RECU-001");
    expect(outcome.quantity).toBe(12);
    expect(outcome.stockBefore).toBe(60);
    expect(outcome.stockAfter).toBe(72);
    expect(outcome.unitCost).toBe("250");
    expect(outcome.totalCost).toBe("3000");
    expect(outcome.reason).toBe("Reapprovisionnement hebdomadaire");

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: fefoProductId, batchNumber: "RECU-001" },
    });

    expect(batch.quantity).toBe(12);
    expect(batch.expirationDate.getTime()).toBe(expirationDate.getTime());

    const product = await prisma.product.findUniqueOrThrow({
      where: { id: fefoProductId },
      select: { currentStock: true },
    });

    expect(product.currentStock).toBe(72);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: fefoProductId, type: MovementType.PURCHASE_IN },
    });

    expect(movement.quantity).toBe(12);
    expect(movement.unitCost.toString()).toBe("250");
    expect(movement.reason).toBe("Reapprovisionnement hebdomadaire");
    expect(movement.userId).toBe(actorId);

    // L'invariant « Somme lots = currentStock » tient toujours.
    const sum = await prisma.productBatch.aggregate({
      where: { productId: fefoProductId },
      _sum: { quantity: true },
    });

    expect(sum._sum.quantity).toBe(product.currentStock);
  }, 15_000);

  it("refuse un numero de lot deja present sur le produit", async () => {
    await expect(
      prisma.$transaction((tx) =>
        receiveBatch(tx, {
          productId: fefoProductId,
          quantity: 1,
          batchNumber: "FEFO-1",
          expirationDate: inDays(40),
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "duplicate-batch" });
  }, 15_000);

  it("refuse une quantite nulle ou negative", async () => {
    await expect(
      prisma.$transaction((tx) =>
        receiveBatch(tx, {
          productId: fefoProductId,
          quantity: 0,
          batchNumber: "RECU-002",
          expirationDate: inDays(40),
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "invalid-quantity" });
  }, 15_000);

  it("refuse une date de peremption deja depassee", async () => {
    await expect(
      prisma.$transaction((tx) =>
        receiveBatch(tx, {
          productId: fefoProductId,
          quantity: 1,
          batchNumber: "RECU-003",
          expirationDate: inDays(-1),
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "invalid-expiration-date" });
  }, 15_000);

  it("refuse une reception sur un produit sans lot si la date du stock existant manque", async () => {
    await expect(
      prisma.$transaction((tx) =>
        receiveBatch(tx, {
          productId: lotlessProductId,
          quantity: 1,
          batchNumber: "RECU-004",
          expirationDate: inDays(40),
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-opening-expiration-date" });
  }, 15_000);
});

describe("sorties par perte typees — RG-004, FCT-504, CTX-02, SEC-01", () => {
  it("consomme les lots en FEFO et valorise la perte au prix d'achat", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: fefoProductId,
        quantity: 12,
        type: "LOSS_DAMAGED",
        reason: "Coupure ENEO : decongelation des produits frais",
        actorId,
      }),
    );

    expect(outcome.type).toBe("LOSS_DAMAGED");
    expect(outcome.quantity).toBe(12);
    expect(outcome.stockBefore).toBe(60);
    expect(outcome.stockAfter).toBe(48);
    expect(outcome.unitCost).toBe("250");
    expect(outcome.lossAmount).toBe("3000");
    expect(outcome.audited).toBe(true);

    // Le lot le plus proche de la peremption est consomme en premier.
    expect(outcome.batches).toHaveLength(2);
    expect(outcome.batches[0]?.batchNumber).toBe("FEFO-1");
    expect(outcome.batches[0]?.quantity).toBe(10);
    expect(outcome.batches[1]?.batchNumber).toBe("FEFO-2");
    expect(outcome.batches[1]?.quantity).toBe(2);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: fefoProductId, type: MovementType.LOSS_DAMAGED },
    });

    expect(movement.quantity).toBe(-12);
    expect(movement.unitCost.toString()).toBe("250");
    expect(movement.reason).toBe(
      "Coupure ENEO : decongelation des produits frais",
    );
    expect(movement.userId).toBe(actorId);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { userId: actorId, action: "STOCK_ADJUST" },
    });

    const details = JSON.parse(audit.details) as Record<string, unknown>;

    expect(details["productId"]).toBe(fefoProductId);
    expect(details["type"]).toBe("LOSS_DAMAGED");
    expect(details["quantity"]).toBe(-12);
    expect(details["unitCost"]).toBe("250");
    expect(details["reason"]).toBe(
      "Coupure ENEO : decongelation des produits frais",
    );
    expect(Object.keys(details).sort()).toEqual([
      "productId",
      "productName",
      "quantity",
      "reason",
      "type",
      "unitCost",
    ]);
  }, 15_000);

  it("consomme le lot perime pour une sortie LOSS_EXPIRED", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: expiredProductId,
        quantity: 2,
        type: "LOSS_EXPIRED",
        reason: "Duree de consommation depassee",
        actorId,
      }),
    );

    expect(outcome.batches).toHaveLength(1);
    expect(outcome.batches[0]?.batchNumber).toBe("PERIME-1");
    expect(outcome.batches[0]?.quantity).toBe(2);
    expect(outcome.stockAfter).toBe(18);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: expiredProductId, type: MovementType.LOSS_EXPIRED },
    });

    expect(movement.quantity).toBe(-2);
    expect(movement.unitCost.toString()).toBe("300");
  }, 15_000);

  it("refuse une sortie LOSS_EXPIRED sans lot perime", async () => {
    await expect(
      prisma.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fefoProductId,
          quantity: 1,
          type: "LOSS_EXPIRED",
          reason: "Duree de consommation depassee",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "no-expired-batch" });
  }, 15_000);

  it("refuse une sortie sans motif obligatoire", async () => {
    await expect(
      prisma.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fefoProductId,
          quantity: 1,
          type: "LOSS_STOLEN",
          reason: "   ",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-reason" });

    const movements = await prisma.stockMovement.count({
      where: { productId: fefoProductId },
    });

    expect(movements).toBe(0);
  }, 15_000);

  it("refuse une sortie superieure au stock", async () => {
    await expect(
      prisma.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fefoProductId,
          quantity: 61,
          type: "LOSS_STOLEN",
          reason: "Vol interne constate en fin de shift",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "insufficient-stock" });
  }, 15_000);

  it("refuse un ajustement positif, reserve a l'inventaire physique", async () => {
    await expect(
      prisma.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fefoProductId,
          quantity: 5,
          type: "ADJUSTMENT",
          reason: "Ecart de comptage physique",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "unsupported-adjustment" });
  }, 15_000);

  it("accepte un ajustement negatif, consomme en FEFO", async () => {
    const outcome = await prisma.$transaction((tx) =>
      recordStockWrite(tx, {
        productId: fefoProductId,
        quantity: -4,
        type: "ADJUSTMENT",
        reason: "Ecart de comptage physique",
        actorId,
      }),
    );

    expect(outcome.type).toBe("ADJUSTMENT");
    expect(outcome.quantity).toBe(4);
    expect(outcome.stockAfter).toBe(56);
    expect(outcome.batches[0]?.batchNumber).toBe("FEFO-1");
    expect(outcome.batches[0]?.quantity).toBe(4);

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { productId: fefoProductId, type: MovementType.ADJUSTMENT },
    });

    expect(movement.quantity).toBe(-4);
  }, 15_000);
});

describe("atomicite de la sortie par perte — RG-001", () => {
  it("annule l'integralite de l'operation si l'ecriture d'audit echoue", async () => {
    const productBefore = await prisma.product.findUniqueOrThrow({
      where: { id: fefoProductId },
      select: { currentStock: true },
    });

    const batchBefore = await prisma.productBatch.findFirstOrThrow({
      where: { productId: fefoProductId, batchNumber: "FEFO-1" },
    });

    await expect(
      failingClient.$transaction((tx) =>
        recordStockWrite(tx, {
          productId: fefoProductId,
          quantity: 5,
          type: "LOSS_DAMAGED",
          reason: "Coupure ENEO : decongelation des produits frais",
          actorId,
        }),
      ),
    ).rejects.toThrow();

    const productAfter = await prisma.product.findUniqueOrThrow({
      where: { id: fefoProductId },
      select: { currentStock: true },
    });

    const batchAfter = await prisma.productBatch.findFirstOrThrow({
      where: { productId: fefoProductId, batchNumber: "FEFO-1" },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: fefoProductId },
    });

    const audits = await prisma.auditLog.count({
      where: { action: "STOCK_ADJUST" },
    });

    expect(productAfter.currentStock).toBe(productBefore.currentStock);
    expect(batchAfter.quantity).toBe(batchBefore.quantity);
    expect(movements).toBe(0);
    expect(audits).toBe(0);
  }, 15_000);
});

describe("alertes de peremption et suggestion de remise — RG-007", () => {
  it("signale les lots dont la peremption tombe dans les 30 jours", async () => {
    const alerts = await computeExpiryAlerts();
    const fefoAlerts = alerts.filter(
      (alert) => alert.productId === fefoProductId,
    );

    expect(fefoAlerts).toHaveLength(2);

    const closest = fefoAlerts.find(
      (alert) => alert.batchNumber === "FEFO-1",
    );

    expect(closest?.daysRemaining).toBe(5);
    expect(closest?.status).toBe("expiring");
    expect(closest?.thresholdDays).toBe(30);
    expect(closest?.quantity).toBe(10);

    const expiredAlert = alerts.find(
      (alert) => alert.batchNumber === "PERIME-1",
    );

    expect(expiredAlert?.status).toBe("expired");
    expect(expiredAlert?.daysRemaining).toBe(-2);
    expect(expiredAlert?.discount).toBeNull();
  }, 15_000);

  it("applique l'echelle de remise documentee", async () => {
    const alerts = await computeExpiryAlerts();

    const at30 = alerts.find((alert) => alert.batchNumber === "FEFO-2");
    const at5 = alerts.find((alert) => alert.batchNumber === "FEFO-1");

    // Echelle documentee : « <= 7 j » → 30 %, « <= 15 j » → 20 %,
    // « <= 30 j » → 10 %. Un lot a J+20 releve donc du palier « <= 30 j ».
    expect(at30?.daysRemaining).toBe(20);
    expect(at30?.discount?.rate).toBe(10);

    expect(at5?.daysRemaining).toBe(5);
    expect(at5?.discount?.rate).toBe(30);
  }, 15_000);

  it("signale une remise non rentable lorsque le prix passe sous le prix d'achat", async () => {
    const alerts = await computeExpiryAlerts();
    const floorAlert = alerts.find(
      (alert) => alert.productId === floorProductId,
    );

    expect(floorAlert?.daysRemaining).toBe(7);
    // La remise de 30 % ferait passer le prix de 300 FCFA sous le prix
    // d'achat de 290 FCFA : la suggestion affiche « non rentable » et ne
    // propose donc **aucun** pourcentage.
    expect(floorAlert?.discount?.rate).toBeNull();
    expect(floorAlert?.discount?.isProfitable).toBe(false);
    expect(floorAlert?.discount?.suggestedPrice).toBeNull();
  }, 15_000);

  it("calcule un prix conseille exact au-dessus du prix d'achat", () => {
    const suggestion = suggestExpiryDiscount(
      30,
      new Prisma.Decimal(400),
      new Prisma.Decimal(250),
    );

    expect(suggestion.rate).toBe(10);
    expect(suggestion.isProfitable).toBe(true);
    expect(suggestion.suggestedPrice).toBe("360");
  });
});
