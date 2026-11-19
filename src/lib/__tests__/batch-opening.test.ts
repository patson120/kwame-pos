import "dotenv/config";

import { MovementType, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  buildOpeningBatchNumber,
  isOpeningBatchNumber,
  requiresOpeningExpirationDate,
} from "@/lib/batch-opening";
import { readBatchForm } from "@/server/stock/batch-form";
import { prisma } from "@/lib/db";
import { listBatchProductOptions, receiveBatch } from "@/server/stock/batches";

/**
 * Preuve du **lot d'ouverture** — `FCT-505`, `RG-005`, §14.5, `RG-001`.
 *
 * ## Le défaut corrigé
 *
 * La réception d'un lot était **refusée** (`stock-not-tracked`) sur un produit
 * dont le stock était non nul et qui ne portait **aucun** lot. Conséquence :
 * **13 produits sur 20** du seed ne pouvaient recevoir aucun lot — c'est-à-dire
 * que le commerçant ne pouvait pas réceptionner un lot sur un produit qu'il
 * vend **déjà**, cas le plus courant d'une boutique de quartier.
 *
 * ## La correction
 *
 * Un produit **sans lot** mais au stock **non nul** reçoit désormais, dans la
 * **même transaction**, un **lot d'ouverture** couvrant **exactement** le stock
 * déjà en place, avec une date de péremption **fournie par l'opérateur** :
 *
 * | Cas | Lots créés |
 * | :--- | :--- |
 * | produit **avec** lots | **1** (le lot reçu) |
 * | produit **sans** lot, stock **nul** | **1** (le lot reçu) |
 * | produit **sans** lot, stock **non nul** | **2** (lot d'ouverture + lot reçu) |
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | réception sur un produit **sans lot** et au stock **non nul** : **2** lots, `Σ lots = currentStock` **exactement**, **un seul** mouvement `PURCHASE_IN`, stock incrémenté du **seul** quantum reçu |
 * | (b) | réception sur un produit **sans lot** et au stock **nul** : **un seul** lot |
 * | (c) | réception sur un produit **avec** lots : **un seul** lot ajouté, invariant préservé |
 * | (d) | **seconde** réception sur le même produit : **aucun** second lot d'ouverture |
 * | (e) | la date de péremption du stock existant est **obligatoire** : son absence **refuse** la réception, sans aucune écriture |
 * | (f) | **rollback** : une réception qui échoue ne laisse **aucun** lot, **aucun** stock modifié, **aucun** mouvement |
 *
 * ## Fixtures et nettoyage
 *
 * Les tests s'appuient sur des **produits de recette** créés pour l'occasion
 * (jamais sur les produits du seed) : ils sont supprimés en fin de fichier,
 * mouvements et lots compris. La base reste donc conforme au §14 du CDC —
 * contrôle vérifié par `npm run db:verify`.
 */

/** Code-barres du produit sans lot et au stock non nul. */
const OPENING_BARCODE = "9990005551111";

/** Code-barres du produit sans lot et au stock nul. */
const EMPTY_BARCODE = "9990005551112";

/** Code-barres du produit portant déjà un lot. */
const TRACKED_BARCODE = "9990005551113";

/** Stock initial du produit sans lot et au stock non nul. */
const OPENING_STOCK = 12;

/** Stock initial du produit portant déjà un lot. */
const TRACKED_STOCK = 10;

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
 * Client Prisma instrumenté : il fait **échouer** l'écriture du mouvement de
 * stock, c'est-à-dire **après** la création des lots (lot d'ouverture et lot
 * reçu). C'est exactement le cas « tout ou rien » à prouver (`RG-001`).
 */
const failingClient = new PrismaClient().$extends({
  query: {
    stockMovement: {
      create() {
        throw new Error("mouvement interrompu par le test");
      },
    },
  },
}) as unknown as PrismaClient;

/** Identifiant du produit sans lot et au stock non nul. */
let openingProductId = "";

/** Identifiant du produit sans lot et au stock nul. */
let emptyProductId = "";

/** Identifiant du produit portant déjà un lot. */
let trackedProductId = "";

/** Identifiant de l'utilisateur auteur des écritures de recette. */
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
    where: { id: openingProductId },
    data: { currentStock: OPENING_STOCK },
  });

  await prisma.product.update({
    where: { id: emptyProductId },
    data: { currentStock: 0 },
  });

  await prisma.product.update({
    where: { id: trackedProductId },
    data: { currentStock: TRACKED_STOCK },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId: { in: [openingProductId, emptyProductId, trackedProductId] },
      batchNumber: { not: "LOT-TRACKED-001" },
    },
  });

  await prisma.productBatch.updateMany({
    where: { productId: trackedProductId, batchNumber: "LOT-TRACKED-001" },
    data: { quantity: TRACKED_STOCK },
  });

  await prisma.stockMovement.deleteMany({
    where: {
      productId: { in: [openingProductId, emptyProductId, trackedProductId] },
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

  const opening = await prisma.product.create({
    data: {
      name: "Produit lot d'ouverture de recette",
      barcode: OPENING_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "100.00",
      sellPrice: "150.00",
      trackStock: true,
      currentStock: OPENING_STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  openingProductId = opening.id;

  const empty = await prisma.product.create({
    data: {
      name: "Produit sans stock de recette",
      barcode: EMPTY_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "200.00",
      sellPrice: "260.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  emptyProductId = empty.id;

  const tracked = await prisma.product.create({
    data: {
      name: "Produit deja suivi en lots de recette",
      barcode: TRACKED_BARCODE,
      categoryId: category.id,
      unit: "piece",
      costPrice: "300.00",
      sellPrice: "380.00",
      trackStock: true,
      currentStock: TRACKED_STOCK,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  trackedProductId = tracked.id;

  await prisma.productBatch.create({
    data: {
      productId: trackedProductId,
      batchNumber: "LOT-TRACKED-001",
      quantity: TRACKED_STOCK,
      expirationDate: inDays(60),
    },
  });
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({
    where: {
      productId: { in: [openingProductId, emptyProductId, trackedProductId] },
    },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId: { in: [openingProductId, emptyProductId, trackedProductId] },
    },
  });

  await prisma.product.deleteMany({
    where: {
      id: { in: [openingProductId, emptyProductId, trackedProductId] },
    },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("lot d'ouverture — reception sur un produit sans lot — FCT-505, RG-005", () => {
  it("(a) cree un lot d'ouverture et un lot recu, et preserve l'invariant exactement", async () => {
    const openingExpiration = inDays(20);
    const receivedExpiration = inDays(45);

    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: openingProductId,
        quantity: 5,
        batchNumber: "LOT-RECU-A",
        expirationDate: receivedExpiration,
        openingExpirationDate: openingExpiration,
        reason: "Reapprovisionnement de recette",
        actorId,
      }),
    );

    // Le stock n'est incremente que du quantum recu.
    expect(outcome.stockBefore).toBe(OPENING_STOCK);
    expect(outcome.stockAfter).toBe(OPENING_STOCK + 5);
    expect(outcome.quantity).toBe(5);

    // Le lot d'ouverture est signale dans le bilan.
    expect(outcome.openingBatchNumber).not.toBeNull();
    expect(isOpeningBatchNumber(outcome.openingBatchNumber ?? "")).toBe(true);
    expect(outcome.openingBatchQuantity).toBe(OPENING_STOCK);
    expect(outcome.openingBatchExpirationDate).toBe(
      openingExpiration.toISOString(),
    );

    // Deux lots sont crees : l'ouverture (stock deja en place) et le recu.
    const batches = await prisma.productBatch.findMany({
      where: { productId: openingProductId },
      orderBy: { batchNumber: "asc" },
      select: {
        batchNumber: true,
        quantity: true,
        expirationDate: true,
      },
    });

    expect(batches).toHaveLength(2);

    const openingBatch = batches.find((batch) =>
      isOpeningBatchNumber(batch.batchNumber),
    );
    const receivedBatch = batches.find(
      (batch) => batch.batchNumber === "LOT-RECU-A",
    );

    expect(openingBatch?.quantity).toBe(OPENING_STOCK);
    expect(openingBatch?.expirationDate.getTime()).toBe(
      openingExpiration.getTime(),
    );
    expect(receivedBatch?.quantity).toBe(5);
    expect(receivedBatch?.expirationDate.getTime()).toBe(
      receivedExpiration.getTime(),
    );

    // L'invariant « somme des lots = currentStock » tient exactement.
    expect(await sumBatchQuantities(openingProductId)).toBe(
      await readStock(openingProductId),
    );

    // Un seul mouvement PURCHASE_IN, valorise au prix d'achat.
    const movements = await prisma.stockMovement.findMany({
      where: { productId: openingProductId, type: MovementType.PURCHASE_IN },
    });

    expect(movements).toHaveLength(1);
    expect(movements[0]?.quantity).toBe(5);
    expect(movements[0]?.unitCost.toString()).toBe("100");
    expect(movements[0]?.userId).toBe(actorId);
  }, 15_000);

  it("(b) cree un seul lot sur un produit sans lot et au stock nul", async () => {
    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: emptyProductId,
        quantity: 7,
        batchNumber: "LOT-RECU-B",
        expirationDate: inDays(30),
        reason: "Reapprovisionnement de recette",
        actorId,
      }),
    );

    expect(outcome.openingBatchNumber).toBeNull();
    expect(outcome.openingBatchQuantity).toBeNull();
    expect(outcome.stockBefore).toBe(0);
    expect(outcome.stockAfter).toBe(7);

    const batches = await prisma.productBatch.findMany({
      where: { productId: emptyProductId },
    });

    expect(batches).toHaveLength(1);
    expect(batches[0]?.batchNumber).toBe("LOT-RECU-B");
    expect(await sumBatchQuantities(emptyProductId)).toBe(
      await readStock(emptyProductId),
    );
  }, 15_000);

  it("(c) ajoute un seul lot sur un produit qui porte deja des lots", async () => {
    const outcome = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: trackedProductId,
        quantity: 4,
        batchNumber: "LOT-RECU-C",
        expirationDate: inDays(30),
        reason: "Reapprovisionnement de recette",
        actorId,
      }),
    );

    expect(outcome.openingBatchNumber).toBeNull();
    expect(outcome.stockBefore).toBe(TRACKED_STOCK);
    expect(outcome.stockAfter).toBe(TRACKED_STOCK + 4);

    const batches = await prisma.productBatch.findMany({
      where: { productId: trackedProductId },
    });

    expect(batches).toHaveLength(2);
    expect(await sumBatchQuantities(trackedProductId)).toBe(
      await readStock(trackedProductId),
    );
  }, 15_000);

  it("(d) ne cree aucun second lot d'ouverture a la reception suivante", async () => {
    await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: openingProductId,
        quantity: 5,
        batchNumber: "LOT-RECU-D1",
        expirationDate: inDays(45),
        openingExpirationDate: inDays(20),
        reason: "Premiere reception de recette",
        actorId,
      }),
    );

    const second = await prisma.$transaction((tx) =>
      receiveBatch(tx, {
        productId: openingProductId,
        quantity: 3,
        batchNumber: "LOT-RECU-D2",
        expirationDate: inDays(50),
        reason: "Seconde reception de recette",
        actorId,
      }),
    );

    // Le produit porte desormais un lot : aucune date supplementaire n'est
    // demandee et aucun second lot d'ouverture n'est cree.
    expect(second.openingBatchNumber).toBeNull();

    const openingBatches = await prisma.productBatch.findMany({
      where: { productId: openingProductId },
    });

    const openings = openingBatches.filter((batch) =>
      isOpeningBatchNumber(batch.batchNumber),
    );

    expect(openings).toHaveLength(1);
    expect(openingBatches).toHaveLength(3);
    expect(await sumBatchQuantities(openingProductId)).toBe(
      await readStock(openingProductId),
    );
  }, 15_000);

  it("(e) refuse la reception sans la date de peremption du stock existant", async () => {
    const batchesBefore = await prisma.productBatch.count({
      where: { productId: openingProductId },
    });
    const stockBefore = await readStock(openingProductId);
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: openingProductId },
    });

    await expect(
      prisma.$transaction((tx) =>
        receiveBatch(tx, {
          productId: openingProductId,
          quantity: 5,
          batchNumber: "LOT-RECU-E",
          expirationDate: inDays(45),
          reason: "Reapprovisionnement de recette",
          actorId,
        }),
      ),
    ).rejects.toMatchObject({ code: "missing-opening-expiration-date" });

    expect(
      await prisma.productBatch.count({ where: { productId: openingProductId } }),
    ).toBe(batchesBefore);
    expect(await readStock(openingProductId)).toBe(stockBefore);
    expect(
      await prisma.stockMovement.count({
        where: { productId: openingProductId },
      }),
    ).toBe(movementsBefore);
  }, 15_000);

  it("(f) annule tout si l'ecriture du mouvement echoue", async () => {
    const stockBefore = await readStock(openingProductId);
    const batchesBefore = await prisma.productBatch.count({
      where: { productId: openingProductId },
    });
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: openingProductId },
    });

    await expect(
      failingClient.$transaction((tx) =>
        receiveBatch(tx, {
          productId: openingProductId,
          quantity: 5,
          batchNumber: "LOT-RECU-F",
          expirationDate: inDays(45),
          openingExpirationDate: inDays(20),
          reason: "Reapprovisionnement de recette",
          actorId,
        }),
      ),
    ).rejects.toThrow();

    // Ni lot d'ouverture, ni lot recu, ni stock modifie, ni mouvement.
    expect(
      await prisma.productBatch.count({ where: { productId: openingProductId } }),
    ).toBe(batchesBefore);
    expect(await readStock(openingProductId)).toBe(stockBefore);
    expect(
      await prisma.stockMovement.count({
        where: { productId: openingProductId },
      }),
    ).toBe(movementsBefore);
  }, 15_000);
});

describe("lot d'ouverture — nomination, formulaire et eligibilite — FCT-505", () => {
  it("construit un numero de lot d'ouverture deterministe et lisible", () => {
    const product = {
      id: "produit-de-recette",
      barcode: "6134001234510",
    };

    expect(buildOpeningBatchNumber(product)).toBe("OUVERTURE-6134001234510");
    // Deterministe : le meme produit produit toujours le meme numero.
    expect(buildOpeningBatchNumber(product)).toBe(
      buildOpeningBatchNumber(product),
    );
    // Repli sur l'identifiant interne lorsque le produit n'a pas de code-barres.
    expect(
      buildOpeningBatchNumber({ id: "produit-sans-code", barcode: null }),
    ).toBe("OUVERTURE-produit-sans-code");
    expect(isOpeningBatchNumber("OUVERTURE-6134001234510")).toBe(true);
    expect(isOpeningBatchNumber("LOT-NIDO-001")).toBe(false);
  });

  it("n'exige la date du stock existant que pour le cas du lot d'ouverture", () => {
    // Produit avec des lots : le stock est deja rattache, la date est inutile.
    expect(
      requiresOpeningExpirationDate({ hasBatches: true, currentStock: 12 }),
    ).toBe(false);

    // Produit sans lot et au stock nul : il n'y a de stock a rattacher.
    expect(
      requiresOpeningExpirationDate({ hasBatches: false, currentStock: 0 }),
    ).toBe(false);

    // Produit sans lot et au stock non nul : la date est obligatoire.
    expect(
      requiresOpeningExpirationDate({ hasBatches: false, currentStock: 12 }),
    ).toBe(true);
  });

  it("lit la date de peremption du stock existant dans le formulaire", () => {
    const formData = new FormData();
    formData.set("productId", "produit-de-recette");
    formData.set("quantity", "4");
    formData.set("batchNumber", "LOT-RECU-FORM");
    formData.set("expirationDate", "2099-01-01");
    formData.set("openingExpirationDate", "2098-12-24");

    const read = readBatchForm(formData);

    expect(read.ok).toBe(true);

    if (!read.ok) {
      throw new Error("le formulaire aurait du etre lu");
    }

    expect(read.value.openingExpirationDate).not.toBeNull();
    expect(read.value.openingExpirationDate?.getFullYear()).toBe(2098);
    expect(read.value.openingExpirationDate?.getMonth()).toBe(11);
    expect(read.value.openingExpirationDate?.getDate()).toBe(24);
  });

  it("refuse une date de peremption du stock existant mal formee", () => {
    const formData = new FormData();
    formData.set("productId", "produit-de-recette");
    formData.set("quantity", "4");
    formData.set("batchNumber", "LOT-RECU-FORM");
    formData.set("expirationDate", "2099-01-01");
    formData.set("openingExpirationDate", "2099-02-31");

    const read = readBatchForm(formData);

    expect(read.ok).toBe(false);

    if (read.ok) {
      throw new Error("une date invalide aurait du etre refusee");
    }

    expect(read.code).toBe("invalid-opening-expiration-date");
  });

  it("declare l'exigence de date et l'eligilibilite cote serveur", async () => {
    const options = await listBatchProductOptions();

    const opening = options.find(
      (option) => option.id === openingProductId,
    );
    const empty = options.find((option) => option.id === emptyProductId);
    const tracked = options.find((option) => option.id === trackedProductId);

    // Un produit sans lot et au stock non nul est recevable, mais exige la
    // date de peremption du stock existant.
    expect(opening?.canReceiveBatch).toBe(true);
    expect(opening?.hasBatches).toBe(false);
    expect(opening?.requiresOpeningExpirationDate).toBe(true);

    // Un produit sans lot et au stock nul : recevable, sans date supplementaire.
    expect(empty?.canReceiveBatch).toBe(true);
    expect(empty?.requiresOpeningExpirationDate).toBe(false);

    // Un produit deja suivi en lots : recevable, sans date supplementaire.
    expect(tracked?.canReceiveBatch).toBe(true);
    expect(tracked?.hasBatches).toBe(true);
    expect(tracked?.requiresOpeningExpirationDate).toBe(false);
  });
});
