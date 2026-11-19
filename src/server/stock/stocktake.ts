import type { Prisma } from "@prisma/client";

import { buildUniqueOpeningBatchNumber } from "@/lib/batch-opening";
import { STOCK_ADJUST_AUDIT_ACTION } from "@/lib/batch-messages";
import { prisma } from "@/lib/db";
import type { StocktakeErrorCode } from "@/lib/stocktake-messages";
import type { StocktakeOutcomeView } from "@/lib/stocktake-types";

import { BatchOperationError } from "./batch-error";
import { allocateFefoBatches } from "./fefo";

/**
 * Service de l'**inventaire physique** — `FCT-507`, `RG-001`, `SEC-01`.
 *
 * ## Ce que fait l'opération — **une seule transaction**
 *
 * 1. l'opérateur saisit la **quantité comptée** d'un produit ;
 * 2. l'écart (`comptée − stock`) est **calculé côté serveur** ;
 * 3. l'écart est écrit en **un** mouvement `ADJUSTMENT` de quantité **signée**
 *    (`RG-001`), valorisé au prix d'achat ;
 * 4. le stock **et** les lots sont mis à jour **dans la même transaction** :
 *    - **écart négatif** (manque) : les lots sont consommés en **FEFO**
 *      (`RG-006`), comme une perte, mais le mouvement reste `ADJUSTMENT` ;
 *    - **écart positif** (surplus) : le surplus est versé dans un **lot
 *      d'ouverture** (`OUVERTURE-…`), dont la **date de péremption est
 *      fournie par l'opérateur** : l'application n'invente aucune date ;
 * 5. une entrée `AuditLog` `STOCK_ADJUST` accompagne le mouvement, avec un
 *    `details` en **liste blanche** (`SEC-01`).
 *
 * Si une seule écriture échoue, **tout** est annulé : le stock, les lots, le
 * mouvement et l'entrée de journal.
 *
 * ## L'invariant « `Σ lots = currentStock` » est préservé — §14.5
 *
 * | Situation | Lots | Stock |
 * | :--- | :--- | :--- |
 * | **manque**, le produit porte des lots | lots consommés en **FEFO** | `− écart` |
 * | **manque**, le produit ne porte aucun lot | aucun lot (rien à consommer) | `− écart` |
 * | **surplus**, le produit porte des lots | **1** lot créé (le surplus) | `+ écart` |
 * | **surplus**, le produit ne porte aucun lot | **1** lot créé couvrant **tout** le stock physique compté | `+ écart` |
 *
 * Dans le dernier cas, le lot d'ouverture couvre l'intégralité du stock
 * physique **compté** : le stock antérieur, qui n'était suivi par aucun lot,
 * et le surplus. C'est la seule façon de conserver l'égalité **exacte** sans
 * inventer une date de péremption que l'opérateur n'a pas fournie.
 */

/**
 * Erreur métier de l'inventaire physique.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération.
 */
class StocktakeOperationError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: StocktakeErrorCode) {
    super(code);
    this.name = "StocktakeOperationError";
  }
}

/**
 * Auteur d'une opération d'inventaire physique.
 */
export interface StocktakeActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Données d'un inventaire physique — `FCT-507`.
 */
export interface StocktakeInput {
  /** Identifiant du produit inventorié. */
  readonly productId: string;
  /** Quantité **comptée** par l'opérateur (strictement positive ou nulle). */
  readonly countedQuantity: number;
  /** Motif — **obligatoire**. */
  readonly reason: string;
  /**
   * Date de péremption du **surplus** (`null` si l'écart n'est pas positif).
   *
   * Elle est **obligatoire** dès que le compté dépasse le stock en base : le
   * surplus doit être versé dans un lot, et l'application n'invente aucune
   * date.
   */
  readonly surplusExpirationDate: Date | null;
  /** Auteur de l'opération (auteur de la session). */
  readonly actorId: string;
}

/**
 * Convertit une erreur du moteur de lots en erreur d'inventaire physique.
 *
 * @param error Erreur capturée.
 * @returns L'erreur d'inventaire correspondante.
 */
function toStocktakeError(error: unknown): StocktakeOperationError {
  if (error instanceof BatchOperationError) {
    switch (error.code) {
      case "not-found":
        return new StocktakeOperationError("not-found");
      case "invalid-quantity":
        return new StocktakeOperationError("invalid-quantity");
      case "insufficient-stock":
        return new StocktakeOperationError("insufficient-stock");
      case "stock-changed":
        return new StocktakeOperationError("stock-changed");
      default:
        return new StocktakeOperationError("unknown");
    }
  }

  return new StocktakeOperationError("unknown");
}

/**
 * Enregistre un inventaire physique — `FCT-507`, `RG-001`, `SEC-01`.
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param input Données de l'inventaire.
 * @returns Le bilan de l'inventaire.
 * @throws StocktakeOperationError si l'opération est refusée (rollback assuré).
 */
export async function recordStocktake(
  tx: Prisma.TransactionClient,
  input: StocktakeInput,
): Promise<StocktakeOutcomeView> {
  const reason = input.reason.trim();

  if (reason.length === 0) {
    throw new StocktakeOperationError("missing-reason");
  }

  if (
    !Number.isFinite(input.countedQuantity) ||
    input.countedQuantity < 0
  ) {
    throw new StocktakeOperationError("invalid-quantity");
  }

  if (input.actorId.trim().length === 0) {
    throw new StocktakeOperationError("unauthenticated");
  }

  const product = await tx.product.findUnique({
    where: { id: input.productId },
    select: {
      id: true,
      name: true,
      unit: true,
      costPrice: true,
      currentStock: true,
      trackStock: true,
      barcode: true,
    },
  });

  if (product === null) {
    throw new StocktakeOperationError("not-found");
  }

  if (!product.trackStock) {
    throw new StocktakeOperationError("stock-not-tracked");
  }

  // L'écart est calculé **côté serveur** : l'interface ne fait que saisir la
  // quantité comptée (`FCT-507`).
  const difference = input.countedQuantity - product.currentStock;
  const hasDifference = Math.abs(difference) > 1e-9;

  if (!hasDifference) {
    // Le stock est **déjà conforme** : aucune écriture n'est produite — ni
    // mouvement, ni lot, ni entrée de journal.
    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      countedQuantity: input.countedQuantity,
      stockBefore: product.currentStock,
      stockAfter: product.currentStock,
      difference: 0,
      unitCost: product.costPrice.toString(),
      batches: [],
      reason,
      movementId: null,
      audited: false,
    };
  }

  if (difference < 0) {
    return applyStocktakeDeficit(tx, product, difference, reason, input.actorId);
  }

  return applyStocktakeSurplus(tx, product, difference, reason, input);
}

/**
 * Produit lu par l'inventaire physique (projection interne).
 */
type StocktakeProduct = {
  readonly id: string;
  readonly name: string;
  readonly unit: string;
  readonly costPrice: Prisma.Decimal;
  readonly currentStock: number;
  readonly trackStock: boolean;
  readonly barcode: string | null;
};

/**
 * Applique un **manque** constaté par l'inventaire physique — `FCT-507`.
 *
 * Les lots sont consommés en **FEFO** (`RG-006`) ; le stock est
 * décrémenté de façon **conditionnelle** : il ne peut jamais devenir
 * négatif.
 *
 * @param tx Client de transaction.
 * @param product Produit inventorié.
 * @param difference Écart signé (négatif).
 * @param reason Motif saisi.
 * @param actorId Auteur de l'opération.
 * @returns Le bilan de l'inventaire.
 * @throws StocktakeOperationError si l'opération est refusée.
 */
async function applyStocktakeDeficit(
  tx: Prisma.TransactionClient,
  product: StocktakeProduct,
  difference: number,
  reason: string,
  actorId: string,
): Promise<StocktakeOutcomeView> {
  const magnitude = Math.abs(difference);

  const batchCount = await tx.productBatch.count({
    where: { productId: product.id },
  });

  let allocations: readonly {
    readonly batchId: string;
    readonly batchNumber: string;
    readonly expirationDate: Date;
    readonly quantity: number;
  }[] = [];

  if (batchCount > 0) {
    try {
      allocations = await allocateFefoBatches(tx, product.id, magnitude);
    } catch (error) {
      throw toStocktakeError(error);
    }
  }

  // Sortie du stock : **décrémentation conditionnelle**.
  const stockUpdate = await tx.product.updateMany({
    where: { id: product.id, currentStock: { gte: magnitude } },
    data: { currentStock: { decrement: magnitude } },
  });

  if (stockUpdate.count === 0) {
    throw new StocktakeOperationError("insufficient-stock");
  }

  // Sortie des lots : **décrémentation conditionnelle**, lot par lot.
  for (const allocation of allocations) {
    const batchUpdate = await tx.productBatch.updateMany({
      where: { id: allocation.batchId, quantity: { gte: allocation.quantity } },
      data: { quantity: { decrement: allocation.quantity } },
    });

    if (batchUpdate.count === 0) {
      throw new StocktakeOperationError("stock-changed");
    }
  }

  const movement = await tx.stockMovement.create({
    data: {
      productId: product.id,
      type: "ADJUSTMENT",
      quantity: difference,
      unitCost: product.costPrice,
      reason,
      userId: actorId,
    },
    select: { id: true },
  });

  const stockAfter = await tx.product.findUniqueOrThrow({
    where: { id: product.id },
    select: { currentStock: true },
  });

  await tx.auditLog.create({
    data: {
      userId: actorId,
      action: STOCK_ADJUST_AUDIT_ACTION,
      details: JSON.stringify({
        productId: product.id,
        productName: product.name,
        type: "ADJUSTMENT",
        quantity: difference,
        unitCost: product.costPrice.toString(),
        reason,
        countedQuantity: product.currentStock + difference,
        stockBefore: product.currentStock,
        stockAfter: stockAfter.currentStock,
        consumedBatches: allocations.map(
          (allocation) => allocation.batchNumber,
        ),
      }),
    },
  });

  return {
    productId: product.id,
    productName: product.name,
    unit: product.unit,
    countedQuantity: product.currentStock + difference,
    stockBefore: product.currentStock,
    stockAfter: stockAfter.currentStock,
    difference,
    unitCost: product.costPrice.toString(),
    batches: allocations.map((allocation) => ({
      batchNumber: allocation.batchNumber,
      quantity: allocation.quantity,
      expirationDate: allocation.expirationDate.toISOString(),
    })),
    reason,
    movementId: movement.id,
    audited: true,
  };
}

/**
 * Applique un **surplus** constaté par l'inventaire physique — `FCT-507`.
 *
 * Le surplus est versé dans un **lot d'ouverture** : sa date de péremption est
 * **fournie par l'opérateur** (`missing-surplus-expiration-date` si elle
 * manque), car l'application n'invente aucune date.
 *
 * @param tx Client de transaction.
 * @param product Produit inventorié.
 * @param difference Écart signé (positif).
 * @param reason Motif saisi.
 * @param input Données complètes de l'inventaire.
 * @returns Le bilan de l'inventaire.
 * @throws StocktakeOperationError si l'opération est refusée.
 */
async function applyStocktakeSurplus(
  tx: Prisma.TransactionClient,
  product: StocktakeProduct,
  difference: number,
  reason: string,
  input: StocktakeInput,
): Promise<StocktakeOutcomeView> {
  const expirationDate = input.surplusExpirationDate;

  if (expirationDate === null) {
    throw new StocktakeOperationError("missing-surplus-expiration-date");
  }

  if (Number.isNaN(expirationDate.getTime())) {
    throw new StocktakeOperationError("invalid-surplus-expiration-date");
  }

  const existingBatches = await tx.productBatch.findMany({
    where: { productId: product.id },
    select: { batchNumber: true },
  });

  const batchNumber = buildUniqueOpeningBatchNumber(
    { id: product.id, barcode: product.barcode },
    existingBatches.map((batch) => batch.batchNumber),
  );

  // Un produit **sans lot** n'est suivi par aucune péremption : le lot
  // d'ouverture couvre alors **tout** le stock physique compté (stock
  // antérieur + surplus), ce qui préserve l'égalité « `Σ lots =
  // currentStock` » (§14.5) sans inventer de date.
  const lotQuantity =
    existingBatches.length === 0
      ? product.currentStock + difference
      : difference;

  // Entrée du stock : **incrémentation conditionnelle** — si le stock a
  // changé entre-temps (opération concurrente), l'inventaire est annulé.
  const stockUpdate = await tx.product.updateMany({
    where: { id: product.id, currentStock: { equals: product.currentStock } },
    data: { currentStock: { increment: difference } },
  });

  if (stockUpdate.count === 0) {
    throw new StocktakeOperationError("stock-changed");
  }

  const batch = await tx.productBatch.create({
    data: {
      productId: product.id,
      batchNumber,
      quantity: lotQuantity,
      expirationDate,
    },
    select: { id: true },
  });

  const movement = await tx.stockMovement.create({
    data: {
      productId: product.id,
      type: "ADJUSTMENT",
      quantity: difference,
      unitCost: product.costPrice,
      reason,
      userId: input.actorId,
    },
    select: { id: true },
  });

  const stockAfter = await tx.product.findUniqueOrThrow({
    where: { id: product.id },
    select: { currentStock: true },
  });

  await tx.auditLog.create({
    data: {
      userId: input.actorId,
      action: STOCK_ADJUST_AUDIT_ACTION,
      details: JSON.stringify({
        productId: product.id,
        productName: product.name,
        type: "ADJUSTMENT",
        quantity: difference,
        unitCost: product.costPrice.toString(),
        reason,
        countedQuantity: product.currentStock + difference,
        stockBefore: product.currentStock,
        stockAfter: stockAfter.currentStock,
        batchId: batch.id,
        batchNumber,
      }),
    },
  });

  return {
    productId: product.id,
    productName: product.name,
    unit: product.unit,
    countedQuantity: product.currentStock + difference,
    stockBefore: product.currentStock,
    stockAfter: stockAfter.currentStock,
    difference,
    unitCost: product.costPrice.toString(),
    batches: [
      {
        batchNumber,
        quantity: lotQuantity,
        expirationDate: expirationDate.toISOString(),
      },
    ],
    reason,
    movementId: movement.id,
    audited: true,
  };
}

/**
 * Enregistre un inventaire physique — **service** (transaction propre) —
 * `FCT-507`.
 *
 * @param actor Auteur de l'action (résolu depuis la session).
 * @param input Données de l'inventaire (hors auteur).
 * @returns Le résultat de l'opération.
 */
export async function recordStocktakeStock(
  actor: StocktakeActor,
  input: Omit<StocktakeInput, "actorId">,
): Promise<{
  ok: boolean;
  code: StocktakeErrorCode | null;
  outcome: StocktakeOutcomeView | null;
}> {
  try {
    const outcome = await prisma.$transaction((tx) =>
      recordStocktake(tx, { ...input, actorId: actor.id }),
    );

    return { ok: true, code: null, outcome };
  } catch (error) {
    if (error instanceof StocktakeOperationError) {
      return { ok: false, code: error.code, outcome: null };
    }

    return { ok: false, code: "unknown", outcome: null };
  }
}

/**
 * Liste les produits proposés par le panneau d'inventaire physique —
 * `FCT-507`.
 *
 * @returns Les produits, triés par nom.
 */
export async function listStocktakeProductOptions(): Promise<
  readonly {
    readonly id: string;
    readonly name: string;
    readonly unit: string;
    readonly currentStock: number;
    readonly hasBatches: boolean;
  }[]
> {
  const rows = await prisma.product.findMany({
    where: { trackStock: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      unit: true,
      currentStock: true,
      trackStock: true,
      _count: { select: { batches: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    currentStock: row.currentStock,
    hasBatches: row._count.batches > 0,
  }));
}
