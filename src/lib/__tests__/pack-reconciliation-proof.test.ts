import "dotenv/config";

import { MovementType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { breakdownPack } from "@/server/stock/pack-breakdown";

/**
 * Preuve d'exécution de la **réconciliation du détail** sur les données du
 * **seed** — `RG-002`, `FCT-503`, §14.5, `RG-001`.
 *
 * ## Les deux états prouvés
 *
 * | Cas | État du détail `Lait Nido (boîte)` | Attendu |
 * | :--- | :--- | :--- |
 * | **(b)** | stock **5**, **aucun lot** | décomposition **refusée** (`detail-has-no-batch`), **0** écriture |
 * | **(c)** | stock **24**, **1 lot** de 24 | décomposition **autorisée**, **inchangée**, invariant respecté |
 *
 * Le cas **(a)** — le détail au stock **0** et **sans lot** — est prouvé par
 * `pack-scenario-proof.test.ts` (carton 12 → 11, lot 12 → 11, détail 0 → 24,
 * 2 mouvements `PACK_BREAKDOWN`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si `P23_SCENARIO_PROOF=1` est
 * positionnée. Il modifie les données du seed : il doit donc être exécuté
 * **seul** (`npx vitest run src/lib/__tests__/pack-reconciliation-proof.test.ts`),
 * afin qu'aucun autre test n'observe un état transitoire.
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : stock du carton **12**,
 * lot **12**, stock du détail **0**, aucun lot sur le détail, **aucun**
 * mouvement. L'état final est vérifié par `npm run db:verify` (106/106).
 */

/** Le test est ignoré si la preuve n'est pas demandée explicitement. */
const enabled = process.env["P23_SCENARIO_PROOF"] === "1";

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

/** Stock initial du carton parent. */
const PARENT_STOCK = 12;

/** Quantité initiale du lot parent. */
const PARENT_BATCH_QUANTITY = 12;

/** Stock du détail dans le cas **(b)** — non réconcilié. */
const UNRECONCILED_STOCK = 5;

/** Stock du détail dans le cas **(c)** — réconcilié. */
const RECONCILED_STOCK = 24;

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
});

afterAll(async () => {
  // Restauration exacte de l'état du seed.
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: [parentId, childId] } },
  });

  await prisma.productBatch.deleteMany({ where: { productId: childId } });

  await prisma.productBatch.updateMany({
    where: { productId: parentId, batchNumber: BATCH_NUMBER },
    data: { quantity: PARENT_BATCH_QUANTITY },
  });

  await prisma.product.update({
    where: { id: parentId },
    data: { currentStock: PARENT_STOCK },
  });

  await prisma.product.update({
    where: { id: childId },
    data: { currentStock: 0 },
  });

  await prisma.$disconnect();
});

describe.skipIf(!enabled)("réconciliation du détail sur le seed — §14.5", () => {
  it("(b) refuse la décomposition quand le détail porte un stock non nul et aucun lot", async () => {
    await prisma.product.update({
      where: { id: childId },
      data: { currentStock: UNRECONCILED_STOCK },
    });

    const error = await prisma
      .$transaction((tx) => breakdownPack(tx, parentId, { actorId }))
      .then(
        () => null,
        (thrown: unknown) => thrown,
      );

    expect(error).not.toBeNull();
    expect((error as { code?: string }).code).toBe("detail-has-no-batch");

    // Aucune écriture : stocks, lots et mouvements sont inchangés.
    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    const parentBatch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId, batchNumber: BATCH_NUMBER },
    });

    const childBatches = await prisma.productBatch.count({
      where: { productId: childId },
    });

    const movements = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(parent.currentStock).toBe(PARENT_STOCK);
    expect(child.currentStock).toBe(UNRECONCILED_STOCK);
    expect(parentBatch.quantity).toBe(PARENT_BATCH_QUANTITY);
    expect(childBatches).toBe(0);
    expect(movements).toBe(0);

    console.log(
      [
        "Preuve (b) — détail au stock non nul et sans lot :",
        `  décomposition : REFUSÉE (${String((error as { code?: string }).code)})`,
        `  carton : ${String(parent.currentStock)} (inchangé)`,
        `  lot ${BATCH_NUMBER} : ${String(parentBatch.quantity)} (inchangé)`,
        `  détail : ${String(child.currentStock)} (inchangé)`,
        `  lots du détail : ${String(childBatches)} · mouvements : ${String(movements)}`,
      ].join("\n"),
    );
  }, 30_000);

  it("(c) autorise la décomposition quand le détail porte déjà ses lots", async () => {
    await prisma.product.update({
      where: { id: childId },
      data: { currentStock: RECONCILED_STOCK },
    });

    await prisma.productBatch.create({
      data: {
        productId: childId,
        batchNumber: BATCH_NUMBER,
        quantity: RECONCILED_STOCK,
        expirationDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const outcome = await prisma.$transaction((tx) =>
      breakdownPack(tx, parentId, { actorId }),
    );

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    const childBatches = await prisma.productBatch.findMany({
      where: { productId: childId },
      select: { batchNumber: true, quantity: true },
    });

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
      orderBy: { createdAt: "asc" },
    });

    expect(outcome.parentStockAfter).toBe(PARENT_STOCK - 1);
    expect(parent.currentStock).toBe(PARENT_STOCK - 1);
    expect(outcome.childStockBefore).toBe(RECONCILED_STOCK);
    expect(outcome.childStockAfter).toBe(RECONCILED_STOCK + 24);
    expect(child.currentStock).toBe(RECONCILED_STOCK + 24);

    // Le lot du détail porte le même numéro que le lot parent : il est
    // incrémenté de 24 unités, et l'invariant « Σ lots = currentStock »
    // reste vérifié.
    expect(childBatches).toHaveLength(1);
    expect(childBatches[0]?.batchNumber).toBe(BATCH_NUMBER);
    expect(childBatches[0]?.quantity).toBe(RECONCILED_STOCK + 24);

    expect(movements).toHaveLength(2);
    expect(
      movements.every(
        (movement) => movement.type === MovementType.PACK_BREAKDOWN,
      ),
    ).toBe(true);

    console.log(
      [
        "Preuve (c) — détail réconcilié (1 lot de 24) :",
        `  carton : ${String(outcome.parentStockBefore)} → ${String(parent.currentStock)}`,
        `  détail : ${String(outcome.childStockBefore)} → ${String(child.currentStock)}`,
        `  lot du détail ${BATCH_NUMBER} : ${String(childBatches[0]?.quantity)}`,
        `  mouvements PACK_BREAKDOWN : ${String(movements.length)}`,
      ].join("\n"),
    );
  }, 30_000);
});
