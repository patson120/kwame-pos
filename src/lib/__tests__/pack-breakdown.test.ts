import "dotenv/config";

import { MovementType, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";
import { ensureAvailableStock } from "@/server/stock/availability";
import {
  breakdownPack,
  breakdownPacks,
  StockOperationError,
} from "@/server/stock/pack-breakdown";

/**
 * Tests du moteur de décomposition carton → détail — `FCT-503`, `RG-002`,
 * `CTX-06`, `RG-001`.
 *
 * ## Périmètre
 *
 * Ces tests s'exécutent contre la base PostgreSQL locale et couvrent :
 *
 * 1. la **décomposition effective** d'un carton parent : stocks, lot, deux
 *    mouvements `PACK_BREAKDOWN` signés, coûts unitaires, acteur ;
 * 2. l'**atomicité** (`RG-001`) : une écriture qui échoue au milieu ne
 *    laisse **aucune** trace (ni stock, ni lot, ni mouvement) ;
 * 3. la **concurrence** : deux décompositions simultanées du même carton ne
 *    peuvent pas rendre le stock négatif — l'une réussit, l'autre est refusée ;
 * 4. les **refus** : carton indisponible, carton suivi en stock sans lot,
 *    détail sans carton parent, produit qui n'est pas un carton ;
 * 5. le **moteur de disponibilité** (`ensureAvailableStock`), qui décompose
 *    automatiquement un carton lorsque le détail est en rupture (`RG-002`,
 *    `CTX-06`).
 *
 * ## Fixtures et nettoyage
 *
 * Les tests s'appuient sur des **produits de recette** créées pour l'occasion
 * (jamais sur les produits du seed) : ils sont supprimés en fin de fichier,
 * mouvements et lots compris. La base reste donc conforme au §14 du CDC —
 * contrôle vérifié par `npm run db:verify`.
 *
 * Chaque famille de recette (carton + détail) est **isolée** : un détail
 * n'a qu'un seul carton parent, afin que la recherche de parent disponible
 * (`findAvailableParent`) soit **déterministe**.
 *
 * Le **scénario de référence du §14** (Carton Nido → Lait Nido) est vérifié par
 * le fichier opt-in `pack-scenario-proof.test.ts`, qui s'exécute sur les
 * données du seed et restaure leur état exact.
 */

/** Code-barres du carton parent de recette. */
const PARENT_BARCODE = "9990002223334";

/** Code-barres du produit détail de recette. */
const CHILD_BARCODE = "9990002223335";

/** Code-barres du carton parent de recette **sans lot**. */
const BATCHLESS_PARENT_BARCODE = "9990002223336";

/** Code-barres du détail du carton parent sans lot. */
const BATCHLESS_CHILD_BARCODE = "9990002223338";

/** Code-barres d'un produit de recette qui n'est pas un carton. */
const PLAIN_BARCODE = "9990002223337";

/** Taille du pack de recette. */
const PACK_SIZE = 24;

/** Stock initial du carton parent de recette. */
const PARENT_STOCK = 12;

/** Quantité initiale du lot de recette. */
const BATCH_QUANTITY = 12;

/** Nombre de jours avant péremption du lot de recette. */
const EXPIRATION_OFFSET_DAYS = 30;

/** Identifiant du carton parent de recette. */
let parentId = "";

/** Identifiant du produit détail de recette. */
let childId = "";

/** Identifiant du carton parent de recette **sans lot**. */
let batchlessParentId = "";

/** Identifiant du détail du carton parent sans lot. */
let batchlessChildId = "";

/** Identifiant du produit de recette qui n'est pas un carton. */
let plainProductId = "";

/** Identifiant de la catégorie des produits de recette. */
let categoryId = "";

/** Identifiant de l'utilisateur auteur des écritures de recette. */
let actorId = "";

/**
 * Client Prisma instrumenté : il fait **échouer** la création du mouvement du
 * produit détail, afin de prouver l'**atomicité** de la décomposition
 * (`RG-001`). L'échec survient **après** les écritures de stock : c'est
 * exactement le cas « tout ou rien » à prouver.
 *
 * Le client étendu est **ré-typé** en `PrismaClient` : les types dynamiques
 * d'une extension ne sont pas assignables au `Prisma.TransactionClient`
 * attendu par le service. Le cast est **purement statique** — le
 * comportement d'échec, lui, est bien celui de l'extension.
 */
const failingClient = new PrismaClient().$extends({
  query: {
    stockMovement: {
      create({ args, query }) {
        if (args.data.productId === childId) {
          throw new Error("mouvement du détail interrompu par le test");
        }

        return query(args);
      },
    },
  },
}) as unknown as PrismaClient;

/**
 * Réinitialise les stocks et les lots des fixtures.
 */
async function resetFixtures(): Promise<void> {
  await prisma.product.update({
    where: { id: parentId },
    data: { currentStock: PARENT_STOCK },
  });

  await prisma.product.update({
    where: { id: childId },
    data: { currentStock: 0 },
  });

  await prisma.product.update({
    where: { id: batchlessParentId },
    data: { currentStock: 5 },
  });

  await prisma.product.update({
    where: { id: batchlessChildId },
    data: { currentStock: 0 },
  });

  await prisma.productBatch.updateMany({
    where: { productId: parentId },
    data: { quantity: BATCH_QUANTITY },
  });

  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [parentId, childId, batchlessParentId, batchlessChildId],
      },
    },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [childId, batchlessChildId] } },
  });
}

beforeAll(async () => {
  const category = await prisma.category.findFirstOrThrow({
    where: { nameFr: "Frais" },
    select: { id: true },
  });

  categoryId = category.id;

  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  actorId = author.id;

  const child = await prisma.product.create({
    data: {
      name: "Boîte de recette P2.2",
      barcode: CHILD_BARCODE,
      categoryId,
      unit: "boîte",
      costPrice: "290.00",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 6,
    },
    select: { id: true },
  });

  childId = child.id;

  const parent = await prisma.product.create({
    data: {
      name: "Carton de recette P2.2",
      barcode: PARENT_BARCODE,
      categoryId,
      unit: "carton",
      costPrice: "6500.00",
      sellPrice: "7200.00",
      trackStock: true,
      currentStock: PARENT_STOCK,
      alertThreshold: 3,
      isParentPack: true,
      childProductId: childId,
      packSize: PACK_SIZE,
    },
    select: { id: true },
  });

  parentId = parent.id;

  await prisma.productBatch.create({
    data: {
      productId: parentId,
      batchNumber: "LOT-RECETTE-001",
      quantity: BATCH_QUANTITY,
      expirationDate: new Date(
        Date.now() + EXPIRATION_OFFSET_DAYS * 24 * 60 * 60 * 1000,
      ),
    },
  });

  const batchlessChild = await prisma.product.create({
    data: {
      name: "Boîte orpheline de recette P2.2",
      barcode: BATCHLESS_CHILD_BARCODE,
      categoryId,
      unit: "boîte",
      costPrice: "290.00",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 6,
    },
    select: { id: true },
  });

  batchlessChildId = batchlessChild.id;

  const batchlessParent = await prisma.product.create({
    data: {
      name: "Carton sans lot de recette P2.2",
      barcode: BATCHLESS_PARENT_BARCODE,
      categoryId,
      unit: "carton",
      costPrice: "6500.00",
      sellPrice: "7200.00",
      trackStock: true,
      currentStock: 5,
      alertThreshold: 3,
      isParentPack: true,
      childProductId: batchlessChildId,
      packSize: PACK_SIZE,
    },
    select: { id: true },
  });

  batchlessParentId = batchlessParent.id;

  const plain = await prisma.product.create({
    data: {
      name: "Produit simple de recette P2.2",
      barcode: PLAIN_BARCODE,
      categoryId,
      unit: "pièce",
      costPrice: "100.00",
      sellPrice: "150.00",
      trackStock: true,
      currentStock: 10,
      alertThreshold: 2,
    },
    select: { id: true },
  });

  plainProductId = plain.id;
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [parentId, childId, batchlessParentId, batchlessChildId],
      },
    },
  });

  // Les décompositions de ce fichier sont **tracées** (`SEC-01`, sous-lot
  // `P8.4`) : les entrées de journal de la preuve sont supprimées — filtre
  // **borné** sur le **nom du carton de recette** de ce fichier.
  await prisma.auditLog.deleteMany({
    where: {
      action: "STOCK_PACK_BREAKDOWN",
      details: { contains: "Carton de recette P2.2" },
    },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [parentId, childId, batchlessParentId, batchlessChildId] } },
  });

  await prisma.product.deleteMany({
    where: {
      id: {
        in: [childId, parentId, batchlessChildId, batchlessParentId, plainProductId],
      },
    },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("décomposition carton → détail — RG-002, FCT-503", () => {
  it("consomme un carton et libère packSize unités détail", async () => {
    const outcome = await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
      }),
    );

    expect(outcome.parentStockBefore).toBe(PARENT_STOCK);
    expect(outcome.parentStockAfter).toBe(PARENT_STOCK - 1);
    expect(outcome.childStockBefore).toBe(0);
    expect(outcome.childStockAfter).toBe(PACK_SIZE);
    expect(outcome.packSize).toBe(PACK_SIZE);

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    expect(parent.currentStock).toBe(PARENT_STOCK - 1);
    expect(child.currentStock).toBe(PACK_SIZE);
  }, 15_000);

  it("prélève un carton sur le lot le plus proche de la péremption", async () => {
    await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
      }),
    );

    const batches = await prisma.productBatch.findMany({
      where: { productId: parentId },
      select: { batchNumber: true, quantity: true },
    });

    expect(batches).toHaveLength(1);
    expect(batches[0]?.batchNumber).toBe("LOT-RECETTE-001");
    expect(batches[0]?.quantity).toBe(BATCH_QUANTITY - 1);
  }, 15_000);

  it("écrit deux mouvements PACK_BREAKDOWN signés, avec coût, acteur et horodatage", async () => {
    await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
      }),
    );

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
      orderBy: { createdAt: "asc" },
    });

    expect(movements).toHaveLength(2);

    const parentMovement = movements.find(
      (movement) => movement.productId === parentId,
    );
    const childMovement = movements.find(
      (movement) => movement.productId === childId,
    );

    expect(parentMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(parentMovement?.quantity).toBe(-1);
    expect(parentMovement?.unitCost.toString()).toBe("6500");
    expect(parentMovement?.userId).toBe(actorId);
    expect(parentMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(parentMovement?.createdAt).toBeInstanceOf(Date);

    expect(childMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(childMovement?.quantity).toBe(PACK_SIZE);
    expect(childMovement?.unitCost.toString()).toBe("290");
    expect(childMovement?.userId).toBe(actorId);
    expect(childMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
  }, 15_000);

  it("écrit l'identifiant métier du motif quand l'opérateur ne saisit rien", async () => {
    await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
        reason: "   ",
      }),
    );

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(movements).toHaveLength(2);

    for (const movement of movements) {
      expect(movement.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    }
  }, 15_000);

  it("conserve le motif saisi par l'opérateur tel quel", async () => {
    await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
        reason: "Réapprovisionnement avant la promotion",
      }),
    );

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(movements).toHaveLength(2);

    for (const movement of movements) {
      expect(movement.reason).toBe("Réapprovisionnement avant la promotion");
    }
  }, 15_000);

  it("crée le lot du détail, qui hérite de la péremption du lot parent", async () => {
    await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
      }),
    );

    const parentBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId },
    });

    const childBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: childId },
    });

    expect(childBatch.batchNumber).toBe(parentBatch.batchNumber);
    expect(childBatch.quantity).toBe(PACK_SIZE);
    expect(childBatch.expirationDate.getTime()).toBe(
      parentBatch.expirationDate.getTime(),
    );

    // L'invariant « Σ lots = currentStock » tient sur le produit détail.
    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    expect(childBatch.quantity).toBe(child.currentStock);
  }, 15_000);

  it("décompose plusieurs cartons et cumule les mouvements", async () => {
    const outcomes = await prisma.$transaction((tx) =>
      breakdownPacks(tx, parentId, 3, {
        actorId,
      }),
    );

    expect(outcomes).toHaveLength(3);

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(movements).toBe(6);

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    expect(parent.currentStock).toBe(PARENT_STOCK - 3);
    expect(child.currentStock).toBe(PACK_SIZE * 3);
  }, 15_000);
});

describe("atomicité de la décomposition — RG-001", () => {
  it("annule l'intégralité de l'opération si une écriture échoue au milieu", async () => {
    const parentBefore = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const batchBefore = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId },
    });

    await expect(
      failingClient.$transaction((tx) =>
        breakdownPack(tx, parentId, {
          actorId,
          reason: "Décomposition carton → détail",
        }),
      ),
    ).rejects.toThrow();

    const parentAfter = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const childAfter = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    const batchAfter = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    const childBatches = await prisma.productBatch.count({
      where: { productId: childId },
    });

    expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
    expect(childAfter.currentStock).toBe(0);
    expect(batchAfter.quantity).toBe(batchBefore.quantity);
    expect(movements).toBe(0);
    expect(childBatches).toBe(0);
  }, 15_000);
});

describe("concurrence — décrémentation conditionnelle", () => {
  it("refuse la seconde décomposition et ne rend jamais le stock négatif", async () => {
    await prisma.product.update({
      where: { id: parentId },
      data: { currentStock: 1 },
    });

    const results = await Promise.allSettled([
      prisma.$transaction((tx) => breakdownPack(tx, parentId, { actorId })),
      prisma.$transaction((tx) => breakdownPack(tx, parentId, { actorId })),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const failure = rejected[0];

    if (failure?.status !== "rejected") {
      throw new Error("la seconde décomposition aurait dû échouer");
    }

    expect(failure.reason).toBeInstanceOf(StockOperationError);
    expect((failure.reason as StockOperationError).code).toBe(
      "parent-unavailable",
    );

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    expect(parent.currentStock).toBe(0);
    expect(parent.currentStock).toBeGreaterThanOrEqual(0);

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(movements).toBe(2);
  }, 15_000);
});

describe("refus explicites — RG-002", () => {
  it("refuse un carton parent dont le stock est épuisé", async () => {
    await prisma.product.update({
      where: { id: parentId },
      data: { currentStock: 0 },
    });

    await expect(
      prisma.$transaction((tx) => breakdownPack(tx, parentId, { actorId })),
    ).rejects.toMatchObject({ code: "parent-unavailable" });
  }, 15_000);

  it("refuse un carton suivi en stock qui ne porte aucun lot", async () => {
    await expect(
      prisma.$transaction((tx) =>
        breakdownPack(tx, batchlessParentId, { actorId }),
      ),
    ).rejects.toMatchObject({ code: "parent-has-no-batch" });
  }, 15_000);

  it("refuse un produit qui n'est pas un carton parent", async () => {
    await expect(
      prisma.$transaction((tx) =>
        breakdownPack(tx, plainProductId, { actorId }),
      ),
    ).rejects.toMatchObject({ code: "not-a-pack" });
  }, 15_000);

  it("refuse un produit inexistant", async () => {
    await expect(
      prisma.$transaction((tx) =>
        breakdownPack(tx, "produit-inexistant-p2-2", { actorId }),
      ),
    ).rejects.toMatchObject({ code: "not-found" });
  }, 15_000);
});

describe("moteur de disponibilité — RG-002, CTX-06", () => {
  it("décompose automatiquement un carton lorsque le détail est en rupture", async () => {
    const outcome = await prisma.$transaction((tx) =>
      ensureAvailableStock(tx, childId, 10, {
        actorId,
      }),
    );

    expect(outcome.breakdowns).toHaveLength(1);
    expect(outcome.consumption.quantity).toBe(10);
    expect(outcome.consumption.unitCost.toString()).toBe("290");

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    expect(parent.currentStock).toBe(PARENT_STOCK - 1);
    expect(child.currentStock).toBe(PACK_SIZE - 10);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(movements).toHaveLength(2);
    expect(
      movements.every(
        (movement) => movement.type === MovementType.PACK_BREAKDOWN,
      ),
    ).toBe(true);
  }, 15_000);

  it("refuse une quantité demandée supérieure au stock, carton indisponible", async () => {
    await prisma.product.update({
      where: { id: parentId },
      data: { currentStock: 0 },
    });

    await expect(
      prisma.$transaction((tx) =>
        ensureAvailableStock(tx, childId, 5, { actorId }),
      ),
    ).rejects.toMatchObject({ code: "detail-unavailable" });
  }, 15_000);

  it("refuse une quantité invalide", async () => {
    await expect(
      prisma.$transaction((tx) =>
        ensureAvailableStock(tx, childId, 0, { actorId }),
      ),
    ).rejects.toMatchObject({ code: "invalid-quantity" });
  }, 15_000);
});
