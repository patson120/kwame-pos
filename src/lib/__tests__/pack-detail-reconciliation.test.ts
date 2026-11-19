import "dotenv/config";

import { MovementType, PrismaClient } from "@prisma/client";
import { createTranslator } from "next-intl";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { locales } from "@/i18n/config";
import { messageCatalogs } from "@/i18n/messages";
import { prisma } from "@/lib/db";
import {
  PACK_ERROR_MESSAGE_KEYS,
  type PackErrorCode,
} from "@/lib/pack-messages";
import { breakdownPack, StockOperationError } from "@/server/stock/pack-breakdown";

/**
 * Preuve de la **réconciliation du stock du détail** avant décomposition —
 * `RG-002`, `FCT-503`, §14.5, `RG-001`.
 *
 * ## Le défaut corrigé
 *
 * La décomposition carton → détail crédite le stock du détail de `packSize`
 * unités **et** un lot du détail de `packSize` unités. Si le détail portait
 * déjà un stock **non nul** **sans aucun lot**, le lot créé ne couvrait pas
 * ce stock préalable : l'invariant du §14.5 — « Tout produit portant un lot
 * vérifie `Σ (quantités des lots) = currentStock` » — était **rompu**.
 *
 * La correction est un **refus explicite**, symétrique du refus déjà appliqué
 * au carton parent : le code `detail-has-no-batch`.
 *
 * ## Les trois états du détail prouvés ici
 *
 * | Famille | Stock du détail | Lots du détail | Attendu |
 * | :--- | ---: | :--- | :--- |
 * | **A** — cas du §14 | **0** | aucun | décomposition **autorisée** |
 * | **B** — non réconcilié | **5** | aucun | décomposition **refusée** (`detail-has-no-batch`), **0** écriture |
 * | **C** — réconcilié | **24** | 1 lot de 24 | décomposition **autorisée** et **inchangée** |
 *
 * ## Fixtures et nettoyage
 *
 * Les produits sont **créés pour l'occasion** (jamais sur les produits du
 * seed) et supprimés en fin de fichier, mouvements et lots compris : la base
 * reste donc conforme au §14 du CDC — contrôle vérifié par
 * `npm run db:verify` (106/106).
 */

/** Code-barres du carton parent de la famille **A** (cas du §14). */
const PARENT_A_BARCODE = "9990005550001";

/** Code-barres du produit détail de la famille **A**. */
const CHILD_A_BARCODE = "9990005550002";

/** Code-barres du carton parent de la famille **B** (détail non réconcilié). */
const PARENT_B_BARCODE = "9990005550003";

/** Code-barres du produit détail de la famille **B**. */
const CHILD_B_BARCODE = "9990005550004";

/** Code-barres du carton parent de la famille **C** (détail réconcilié). */
const PARENT_C_BARCODE = "9990005550005";

/** Code-barres du produit détail de la famille **C**. */
const CHILD_C_BARCODE = "9990005550006";

/** Taille de pack des trois familles. */
const PACK_SIZE = 24;

/** Stock initial des trois cartons parents. */
const PARENT_STOCK = 12;

/** Quantité initiale des lots des trois cartons parents. */
const PARENT_BATCH_QUANTITY = 12;

/** Stock initial du détail non réconcilié (famille **B**). */
const UNRECONCILED_STOCK = 5;

/** Stock initial du détail réconcilié (famille **C**). */
const RECONCILED_STOCK = 24;

/** Numéro du lot de la famille **A** (carton parent). */
const PARENT_BATCH_NUMBER_A = "LOT-RECETTE-A";

/** Numéro du lot de la famille **B** (carton parent). */
const PARENT_BATCH_NUMBER_B = "LOT-RECETTE-B";

/** Numéro du lot de la famille **C** (carton parent). */
const PARENT_BATCH_NUMBER_C = "LOT-RECETTE-C";

/** Numéro du lot **préexistant** du détail réconcilié (famille **C**). */
const RECONCILED_BATCH_NUMBER = "LOT-RECETTE-C-EXISTING";

/** Nombre de jours avant péremption des lots de recette. */
const EXPIRATION_OFFSET_DAYS = 30;

/** Identifiant du carton parent de la famille **A**. */
let parentAId = "";

/** Identifiant du produit détail de la famille **A**. */
let childAId = "";

/** Identifiant du carton parent de la famille **B**. */
let parentBId = "";

/** Identifiant du produit détail de la famille **B**. */
let childBId = "";

/** Identifiant du carton parent de la famille **C**. */
let parentCId = "";

/** Identifiant du produit détail de la famille **C**. */
let childCId = "";

/** Identifiant de l'utilisateur auteur des écritures de recette. */
let actorId = "";

/** Date de péremption attribuée aux lots de recette. */
const expirationDate = new Date(
  Date.now() + EXPIRATION_OFFSET_DAYS * 24 * 60 * 60 * 1000,
);

/**
 * Client Prisma instrumenté : il fait **échouer** la création du mouvement du
 * produit détail de la famille **A**, afin de prouver que la vérification du
 * détail n'altère **rien** à l'atomicité de la décomposition (`RG-001`).
 *
 * Le client étendu est **re-typé** en `PrismaClient` : les types dynamiques
 * d'une extension ne sont pas assignables au `Prisma.TransactionClient`
 * attendu par le service. Le cast est **purement statique** — le
 * comportement d'échec, lui, est bien celui de l'extension.
 */
const failingClient = new PrismaClient().$extends({
  query: {
    stockMovement: {
      create({ args, query }) {
        if (args.data.productId === childAId) {
          throw new Error("mouvement du détail interrompu par le test");
        }

        return query(args);
      },
    },
  },
}) as unknown as PrismaClient;

/**
 * Somme des quantités des lots d'un produit — invariant du §14.5.
 *
 * @param productId Identifiant du produit.
 * @returns La somme des quantités de ses lots.
 */
async function sumBatchQuantities(productId: string): Promise<number> {
  const batches = await prisma.productBatch.findMany({
    where: { productId },
    select: { quantity: true },
  });

  return batches.reduce((total, batch) => total + batch.quantity, 0);
}

/**
 * Restaure l'état initial des trois familles de recette.
 */
async function resetFixtures(): Promise<void> {
  await prisma.product.updateMany({
    where: { id: { in: [parentAId, parentBId, parentCId] } },
    data: { currentStock: PARENT_STOCK },
  });

  await prisma.product.updateMany({
    where: { id: { in: [childAId, childBId, childCId] } },
    data: { currentStock: 0 },
  });

  await prisma.product.update({
    where: { id: childBId },
    data: { currentStock: UNRECONCILED_STOCK },
  });

  await prisma.product.update({
    where: { id: childCId },
    data: { currentStock: RECONCILED_STOCK },
  });

  await prisma.productBatch.updateMany({
    where: { productId: { in: [parentAId, parentBId, parentCId] } },
    data: { quantity: PARENT_BATCH_QUANTITY },
  });

  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [parentAId, childAId, parentBId, childBId, parentCId, childCId],
      },
    },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [childAId, childBId, childCId] } },
  });

  await prisma.productBatch.create({
    data: {
      productId: childCId,
      batchNumber: RECONCILED_BATCH_NUMBER,
      quantity: RECONCILED_STOCK,
      expirationDate,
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

  const childA = await prisma.product.create({
    data: {
      name: "Détail réconciliable de recette",
      barcode: CHILD_A_BARCODE,
      categoryId: category.id,
      unit: "boîte",
      costPrice: "290.00",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: 0,
      alertThreshold: 6,
    },
    select: { id: true },
  });

  childAId = childA.id;

  const parentA = await prisma.product.create({
    data: {
      name: "Carton réconciliable de recette",
      barcode: PARENT_A_BARCODE,
      categoryId: category.id,
      unit: "carton",
      costPrice: "6500.00",
      sellPrice: "7200.00",
      trackStock: true,
      currentStock: PARENT_STOCK,
      alertThreshold: 3,
      isParentPack: true,
      childProductId: childAId,
      packSize: PACK_SIZE,
    },
    select: { id: true },
  });

  parentAId = parentA.id;

  await prisma.productBatch.create({
    data: {
      productId: parentAId,
      batchNumber: PARENT_BATCH_NUMBER_A,
      quantity: PARENT_BATCH_QUANTITY,
      expirationDate,
    },
  });

  const childB = await prisma.product.create({
    data: {
      name: "Détail non réconcilié de recette",
      barcode: CHILD_B_BARCODE,
      categoryId: category.id,
      unit: "boîte",
      costPrice: "290.00",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: UNRECONCILED_STOCK,
      alertThreshold: 6,
    },
    select: { id: true },
  });

  childBId = childB.id;

  const parentB = await prisma.product.create({
    data: {
      name: "Carton du détail non réconcilié de recette",
      barcode: PARENT_B_BARCODE,
      categoryId: category.id,
      unit: "carton",
      costPrice: "6500.00",
      sellPrice: "7200.00",
      trackStock: true,
      currentStock: PARENT_STOCK,
      alertThreshold: 3,
      isParentPack: true,
      childProductId: childBId,
      packSize: PACK_SIZE,
    },
    select: { id: true },
  });

  parentBId = parentB.id;

  await prisma.productBatch.create({
    data: {
      productId: parentBId,
      batchNumber: PARENT_BATCH_NUMBER_B,
      quantity: PARENT_BATCH_QUANTITY,
      expirationDate,
    },
  });

  const childC = await prisma.product.create({
    data: {
      name: "Détail réconcilié de recette",
      barcode: CHILD_C_BARCODE,
      categoryId: category.id,
      unit: "boîte",
      costPrice: "290.00",
      sellPrice: "350.00",
      trackStock: true,
      currentStock: RECONCILED_STOCK,
      alertThreshold: 6,
    },
    select: { id: true },
  });

  childCId = childC.id;

  const parentC = await prisma.product.create({
    data: {
      name: "Carton du détail réconcilié de recette",
      barcode: PARENT_C_BARCODE,
      categoryId: category.id,
      unit: "carton",
      costPrice: "6500.00",
      sellPrice: "7200.00",
      trackStock: true,
      currentStock: PARENT_STOCK,
      alertThreshold: 3,
      isParentPack: true,
      childProductId: childCId,
      packSize: PACK_SIZE,
    },
    select: { id: true },
  });

  parentCId = parentC.id;

  await prisma.productBatch.create({
    data: {
      productId: parentCId,
      batchNumber: PARENT_BATCH_NUMBER_C,
      quantity: PARENT_BATCH_QUANTITY,
      expirationDate,
    },
  });
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [parentAId, childAId, parentBId, childBId, parentCId, childCId],
      },
    },
  });

  await prisma.productBatch.deleteMany({
    where: {
      productId: {
        in: [parentAId, childAId, parentBId, childBId, parentCId, childCId],
      },
    },
  });

  await prisma.product.deleteMany({
    where: {
      id: { in: [parentAId, childAId, parentBId, childBId, parentCId, childCId] },
    },
  });

  await failingClient.$disconnect();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetFixtures();
});

describe("réconciliation du stock du détail — §14.5, RG-002", () => {
  it("(a) autorise la décomposition quand le détail est à stock 0 et sans lot (cas du CDC)", async () => {
    const outcome = await prisma.$transaction((tx) =>
      breakdownPack(tx, parentAId, { actorId }),
    );

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentAId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childAId },
      select: { currentStock: true },
    });

    const parentBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentAId },
    });

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentAId, childAId] } },
      orderBy: { createdAt: "asc" },
    });

    // Carton 12 → 11, lot 12 → 11, détail 0 → 24.
    expect(outcome.parentStockBefore).toBe(PARENT_STOCK);
    expect(outcome.parentStockAfter).toBe(PARENT_STOCK - 1);
    expect(parent.currentStock).toBe(PARENT_STOCK - 1);
    expect(parentBatch.quantity).toBe(PARENT_BATCH_QUANTITY - 1);
    expect(outcome.childStockBefore).toBe(0);
    expect(outcome.childStockAfter).toBe(PACK_SIZE);
    expect(child.currentStock).toBe(PACK_SIZE);

    // Deux mouvements PACK_BREAKDOWN signés.
    expect(movements).toHaveLength(2);
    expect(
      movements.every(
        (movement) => movement.type === MovementType.PACK_BREAKDOWN,
      ),
    ).toBe(true);
    expect(movements.map((movement) => movement.quantity).sort()).toEqual([
      -1, PACK_SIZE,
    ]);

    // L'invariant « Σ lots = currentStock » tient sur le détail.
    const childBatches = await prisma.productBatch.findMany({
      where: { productId: childAId },
    });

    expect(childBatches).toHaveLength(1);
    expect(childBatches[0]?.batchNumber).toBe(PARENT_BATCH_NUMBER_A);
    expect(await sumBatchQuantities(childAId)).toBe(child.currentStock);
  }, 15_000);

  it("(b) refuse la décomposition quand le détail porte un stock non nul et aucun lot", async () => {
    await expect(
      prisma.$transaction((tx) => breakdownPack(tx, parentBId, { actorId })),
    ).rejects.toMatchObject({ code: "detail-has-no-batch" });

    // Aucune écriture : stocks, lots et mouvements sont inchangés.
    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentBId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childBId },
      select: { currentStock: true },
    });

    const parentBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentBId },
    });

    const childBatches = await prisma.productBatch.count({
      where: { productId: childBId },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentBId, childBId] } },
    });

    expect(parent.currentStock).toBe(PARENT_STOCK);
    expect(child.currentStock).toBe(UNRECONCILED_STOCK);
    expect(parentBatch.quantity).toBe(PARENT_BATCH_QUANTITY);
    expect(childBatches).toBe(0);
    expect(movements).toBe(0);
  }, 15_000);

  it("(c) autorise et ne modifie rien quand le détail porte déjà ses lots", async () => {
    const outcome = await prisma.$transaction((tx) =>
      breakdownPack(tx, parentCId, { actorId }),
    );

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentCId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childCId },
      select: { currentStock: true },
    });

    const childBatches = await prisma.productBatch.findMany({
      where: { productId: childCId },
      orderBy: { createdAt: "asc" },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentCId, childCId] } },
    });

    expect(outcome.parentStockAfter).toBe(PARENT_STOCK - 1);
    expect(parent.currentStock).toBe(PARENT_STOCK - 1);
    expect(outcome.childStockBefore).toBe(RECONCILED_STOCK);
    expect(outcome.childStockAfter).toBe(RECONCILED_STOCK + PACK_SIZE);
    expect(child.currentStock).toBe(RECONCILED_STOCK + PACK_SIZE);

    // Le lot préexistant est conservé, le lot hérité du parent est ajouté.
    expect(childBatches).toHaveLength(2);
    expect(
      childBatches.map((batch) => batch.batchNumber).sort(),
    ).toEqual([PARENT_BATCH_NUMBER_C, RECONCILED_BATCH_NUMBER].sort());
    expect(await sumBatchQuantities(childCId)).toBe(child.currentStock);
    expect(movements).toBe(2);
  }, 15_000);

  it("(d) annule l'intégralité de la décomposition si une écriture échoue", async () => {
    const parentBefore = await prisma.product.findUniqueOrThrow({
      where: { id: parentAId },
      select: { currentStock: true },
    });

    const parentBatchBefore = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentAId },
    });

    await expect(
      failingClient.$transaction((tx) =>
        breakdownPack(tx, parentAId, { actorId }),
      ),
    ).rejects.toThrow();

    const parentAfter = await prisma.product.findUniqueOrThrow({
      where: { id: parentAId },
      select: { currentStock: true },
    });

    const childAfter = await prisma.product.findUniqueOrThrow({
      where: { id: childAId },
      select: { currentStock: true },
    });

    const parentBatchAfter = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentAId },
    });

    const childBatches = await prisma.productBatch.count({
      where: { productId: childAId },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentAId, childAId] } },
    });

    expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
    expect(childAfter.currentStock).toBe(0);
    expect(parentBatchAfter.quantity).toBe(parentBatchBefore.quantity);
    expect(childBatches).toBe(0);
    expect(movements).toBe(0);
  }, 15_000);

  it("(e) porte les deux refus dans la même transaction, avant toute écriture", async () => {
    // Le carton parent est valide (il porte son lot) : c'est donc le refus
    // du détail qui se déclenche, et le lot du parent reste **intact** —
    // la vérification du détail précède toute écriture.
    const error = await prisma
      .$transaction((tx) => breakdownPack(tx, parentBId, { actorId }))
      .then(
        () => null,
        (thrown: unknown) => thrown,
      );

    expect(error).toBeInstanceOf(StockOperationError);
    expect((error as StockOperationError).code).toBe("detail-has-no-batch");

    const parentBatches = await prisma.productBatch.findMany({
      where: { productId: parentBId },
      select: { quantity: true },
    });

    expect(parentBatches).toHaveLength(1);
    expect(parentBatches[0]?.quantity).toBe(PARENT_BATCH_QUANTITY);
  }, 15_000);
});

describe("vocabulaire d'erreur traduit — I18N-03", () => {
  it("associe une clé de traduction à chaque code d'erreur", () => {
    const codes: readonly PackErrorCode[] = [
      "unauthenticated",
      "forbidden",
      "access-denied",
      "not-found",
      "not-a-pack",
      "parent-unavailable",
      "parent-has-no-batch",
      "detail-has-no-batch",
      "detail-unavailable",
      "stock-changed",
      "invalid-quantity",
      "unknown",
    ];

    expect(Object.keys(PACK_ERROR_MESSAGE_KEYS).sort()).toEqual(
      [...codes].sort(),
    );
  });

  it("traduit le refus de réconciliation dans les deux langues", () => {
    for (const locale of locales) {
      const translate = createTranslator({
        locale,
        messages: messageCatalogs[locale],
        namespace: "packs",
      }) as unknown as (key: string) => string;

      const message = translate(
        PACK_ERROR_MESSAGE_KEYS["detail-has-no-batch"],
      );

      expect(message.length).toBeGreaterThan(0);
      expect(message).not.toContain("{");
    }
  });

  it("reste traduit pour tous les codes d'erreur, dans les deux langues", () => {
    for (const locale of locales) {
      const translate = createTranslator({
        locale,
        messages: messageCatalogs[locale],
        namespace: "packs",
      }) as unknown as (key: string) => string;

      for (const code of Object.keys(
        PACK_ERROR_MESSAGE_KEYS,
      ) as PackErrorCode[]) {
        const message = translate(PACK_ERROR_MESSAGE_KEYS[code]);

        expect(message.length).toBeGreaterThan(0);
        expect(message).not.toContain("{");
      }
    }
  });
});
