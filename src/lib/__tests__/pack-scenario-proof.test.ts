import "dotenv/config";

import { MovementType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";
import { breakdownPack } from "@/server/stock/pack-breakdown";

/**
 * Preuve d'exécution du **scénario de référence du §14** — `RG-002`,
 * `FCT-503`, `CTX-06`.
 *
 * ## Le scénario
 *
 * | Produit | État initial | État attendu |
 * | :--- | :--- | :--- |
 * | `Carton Nido (24 boîtes)` (parent, `packSize = 24`) | stock **12** | stock **11** |
 * | `LOT-NIDO-001` (lot du parent, péremption **J-30**) | quantité **12** | quantité **11** |
 * | `Lait Nido (boîte)` (détail) | stock **0** | stock **24** |
 *
 * Attendu : **deux** mouvements `PACK_BREAKDOWN` (parent **−1**, détail
 * **+24**), chacun avec son `unitCost` (coût d'achat au moment du
 * mouvement), son `userId` (acteur de la session) et son horodatage.
 *
 * Le motif porté par les mouvements est l'**identifiant métier**
 * `PACK_BREAKDOWN` : le scénario ne comporte aucune saisie d'opérateur, et
 * la trace ne dépend donc **pas** de la langue de l'interface.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si `P22_SCENARIO_PROOF=1` est
 * positionnée. Il modifie les données du seed : il doit donc être exécuté
 * **seul** (`npx vitest run src/lib/__tests__/pack-scenario-proof.test.ts`),
 * afin qu'aucun autre test n'observe un état transitoire.
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : stock du carton **12**,
 * lot **12**, stock du détail **0**, aucun lot sur le détail, **aucun**
 * mouvement. L'état final est vérifié par `npm run db:verify` (106/106).
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P22_SCENARIO_PROOF"] === "1";

/** Code-barres du carton parent du §14. */
const PARENT_BARCODE = "6134001234504";

/** Numéro de lot du §14. */
const BATCH_NUMBER = "LOT-NIDO-001";

/** Identifiant du carton parent. */
let parentId = "";

/** Identifiant du produit détail. */
let childId = "";

/** Identifiant de l'utilisateur auteur (ADMIN du seed). */
let actorId = "";

/** État initial du lot parent (quantité et péremption). */
let batchQuantityBefore = 0;

/** Date de péremption initiale du lot parent. */
let batchExpirationBefore = new Date(0);

beforeAll(async () => {
  const parent = await prisma.product.findUniqueOrThrow({
    where: { barcode: PARENT_BARCODE },
    select: { id: true, childProductId: true, packSize: true, isParentPack: true },
  });

  parentId = parent.id;

  if (
    !parent.isParentPack ||
    parent.packSize !== 24 ||
    parent.childProductId === null
  ) {
    throw new Error("la relation carton → détail du §14 est absente");
  }

  childId = parent.childProductId;

  const author = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@kwame.cm" },
    select: { id: true },
  });

  actorId = author.id;

  const batch = await prisma.productBatch.findFirstOrThrow({
    where: { productId: parentId, batchNumber: BATCH_NUMBER },
  });

  batchQuantityBefore = batch.quantity;
  batchExpirationBefore = batch.expirationDate;
});

afterAll(async () => {
  // Restauration exacte de l'état du seed.
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [parentId, childId] } },
  });

  await prisma.productBatch.deleteMany({ where: { productId: childId } });

  await prisma.productBatch.updateMany({
    where: { productId: parentId, batchNumber: BATCH_NUMBER },
    data: { quantity: batchQuantityBefore, expirationDate: batchExpirationBefore },
  });

  await prisma.product.update({
    where: { id: parentId },
    data: { currentStock: 12 },
  });

  await prisma.product.update({
    where: { id: childId },
    data: { currentStock: 0 },
  });

  await prisma.$disconnect();
});

describe.skipIf(!enabled)("scénario de référence du §14 — RG-002", () => {
  it("décompose le carton Nido : −1 carton, +24 boîtes, 2 mouvements PACK_BREAKDOWN", async () => {
    const outcome = await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, {
        actorId,
      }),
    );

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId, batchNumber: BATCH_NUMBER },
    });

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
      orderBy: { createdAt: "asc" },
    });

    const parentMovement = movements.find(
      (movement) => movement.productId === parentId,
    );
    const childMovement = movements.find(
      (movement) => movement.productId === childId,
    );

    // Stocks et lot.
    expect(outcome.parentStockBefore).toBe(12);
    expect(outcome.parentStockAfter).toBe(11);
    expect(parent.currentStock).toBe(11);
    expect(batch.quantity).toBe(11);
    expect(outcome.childStockBefore).toBe(0);
    expect(outcome.childStockAfter).toBe(24);
    expect(child.currentStock).toBe(24);

    // Mouvements : deux, signés, avec coût, acteur et horodatage.
    expect(movements).toHaveLength(2);
    expect(parentMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(parentMovement?.quantity).toBe(-1);
    expect(parentMovement?.unitCost.toString()).toBe("6500");
    expect(parentMovement?.userId).toBe(actorId);
    expect(parentMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(parentMovement?.createdAt).toBeInstanceOf(Date);

    expect(childMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(childMovement?.quantity).toBe(24);
    expect(childMovement?.unitCost.toString()).toBe("290");
    expect(childMovement?.userId).toBe(actorId);
    expect(childMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(childMovement?.createdAt).toBeInstanceOf(Date);

    // Le lot du détail hérite du lot parent (CDC §14.5).
    const childBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: childId },
    });

    expect(childBatch.batchNumber).toBe(BATCH_NUMBER);
    expect(childBatch.quantity).toBe(24);
    expect(childBatch.expirationDate.getTime()).toBe(batch.expirationDate.getTime());

    console.log(
      [
        "Scénario §14 — décomposition du carton Nido :",
        `  carton : ${String(outcome.parentStockBefore)} → ${String(parent.currentStock)}`,
        `  lot ${BATCH_NUMBER} : ${String(batchQuantityBefore)} → ${String(batch.quantity)}`,
        `  détail : ${String(outcome.childStockBefore)} → ${String(child.currentStock)}`,
        `  mouvements : ${String(movements.length)} (parent ${String(parentMovement?.quantity)} @ ${String(parentMovement?.unitCost)}, détail ${String(childMovement?.quantity)} @ ${String(childMovement?.unitCost)})`,
        `  lot du détail créé : ${childBatch.batchNumber} × ${String(childBatch.quantity)}`,
      ].join("\n"),
    );
  }, 30_000);
});
