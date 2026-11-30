import { MovementType, Prisma } from "@prisma/client";

import { BATCH_RECEIPT_REASON_CODE } from "@/lib/batch-reason";
import {
  buildOpeningBatchNumber,
  requiresOpeningExpirationDate,
} from "@/lib/batch-opening";
import type {
  BatchOutcomeView,
  BatchProductOption,
  LossOutcomeView,
  StockWriteType,
} from "@/lib/batch-types";
import type {
  BatchActionResult,
  LossActionResult,
} from "@/lib/batch-messages";
import { STOCK_ADJUST_AUDIT_ACTION } from "@/lib/batch-messages";
import { prisma } from "@/lib/db";

import { BatchOperationError } from "./batch-error";
import {
  allocateExpiredBatches,
  allocateFefoBatches,
  daysUntil,
  type FefoAllocation,
} from "./fefo";
import {
  appendStockInAuditEntry,
  buildStockInAuditDetails,
  STOCK_IN_AUDIT_ACTION,
} from "./stock-in-audit";

/**
 * Service des **lots** : réception, sorties par perte et ajustements —
 * `FCT-504`, `FCT-505`, `RG-004`, `RG-005`, `RG-006`, `RG-007`, `CTX-02`,
 * `SEC-01`, `RG-001`, `NFR-03`.
 *
 * ## Deux couches, une seule transaction
 *
 * | Couche | Rôle |
 * | :--- | :--- |
 * | `receiveBatch(tx, …)` / `recordStockWrite(tx, …)` | **cœur transactionnel** : écrit dans la transaction **fournie par l'appelant** |
 * | `receiveBatchStock(actor, …)` / `recordStockLoss(actor, …)` | **service** : ouvre sa **propre** transaction et renvoie un résultat applicatif |
 *
 * Le cœur transactionnel est **réutilisable** : la réception d'un bon de
 * commande (`P2.4`) et la vente (`P3`) pourront l'appeler dans **leur** transaction,
 * et garantir ainsi l'atomicité `RG-001` (vente + stock + lots + mouvements =
 * tout ou rien).
 *
 * ## Règles communes
 *
 * - **une** transaction par opération ;
 * - **décrémentations conditionnelles** (`currentStock >= x`) : le stock ne peut
 *   jamais devenir négatif, même sur deux caisses simultanées ;
 * - l'invariant « `Σ lots = currentStock` » (§14.5) est **préservé** : toute
 *   écriture qui le romprait est **refusée** ; la réception d'un lot sur un
 *   produit sans lot au stock non nul crée au contraire un **lot
 *   d'ouverture** qui préserve l'égalité **exactement** ;
 * - les **montants** sont manipulés en `Decimal` : **jamais** de `Float`
 *   (`RG-014`) ;
 * - les sorties par perte sont **tracées deux fois** : un `StockMovement`
 *   (grand livre du stock) **et** une entrée `AuditLog` `STOCK_ADJUST`
 *   (`SEC-01`) ;
 * - les **entrées** de stock sont **tracées deux fois** également : un
 *   `StockMovement` `PURCHASE_IN` **et** une entrée `AuditLog` `STOCK_IN`
 *   (`SEC-01`, `FCT-505`).
 *
 * ## Où la trace d'entrée est écrite
 *
 * La trace `STOCK_IN` est écrite par le **service** `receiveBatchStock` — donc
 * **dans la transaction qui écrit le lot, l'incrément de stock et le
 * mouvement** — et **pas** par le cœur `receiveBatch` :
 *
 * | Chemin | Entrées d'audit | Nombre |
 * | :--- | :--- | :---: |
 * | réception **manuelle** (`receiveBatchStock`) | `STOCK_IN` | **1** |
 * | réception d'un **bon de commande** (`receivePurchaseOrder`) | `PURCHASE_ORDER_RECEIVE` | **1** |
 *
 * La règle est **une réception = une entrée d'audit** : la réception d'un bon
 * de commande converge vers le même cœur transactionnel, mais elle écrit sa
 * **propre** trace, au niveau du bon — elle n'est donc **pas** tracée une
 * seconde fois, ligne par ligne.
 */

/**
 * Correspondance type d'écriture → type de mouvement — `FCT-504`.
 */
const MOVEMENT_BY_WRITE_TYPE: Readonly<Record<StockWriteType, MovementType>> = {
  LOSS_EXPIRED: MovementType.LOSS_EXPIRED,
  LOSS_DAMAGED: MovementType.LOSS_DAMAGED,
  LOSS_STOLEN: MovementType.LOSS_STOLEN,
  ADJUSTMENT: MovementType.ADJUSTMENT,
};

/**
 * Auteur d'une opération sur les lots.
 */
export interface BatchActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Données d'une réception de lot — `RG-005`, `FCT-505`.
 */
export interface BatchReceiptInput {
  /** Identifiant du produit reçu. */
  readonly productId: string;
  /** Quantité reçue (strictement positive). */
  readonly quantity: number;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Date de péremption du lot. */
  readonly expirationDate: Date;
  /**
   * Date de péremption du **stock existant** du produit.
   *
   * Elle est **obligatoire** — et **fournie par l'opérateur** — lorsque la
   * réception crée un **lot d'ouverture** (produit sans lot et stock non
   * nul). L'application **n'invente aucune date** : à défaut, la réception
   * est refusée (`missing-opening-expiration-date`).
   *
   * Elle peut être **déjà dépassée** : elle décrit un stock **déjà en place**,
   * que le commerçant déclare tel quel (le lot d'ouverture est alors signalé
   * « périmé » par le panneau d'alertes).
   *
   * Elle est **ignorée** dans les autres cas (produit déjà suivi en lots, ou
   * stock nul) : le service décide seul de son caractère obligatoire.
   */
  readonly openingExpirationDate?: Date | null;
  /** Motif saisi par l'opérateur (facultatif). */
  readonly reason?: string | null;
  /**
   * Coût unitaire de valorisation du mouvement `PURCHASE_IN`.
   *
   * Il vaut par défaut le **prix d'achat du produit** (`costPrice`). La
   * réception d'un **bon de commande** (`FCT-602`) le remplace par le **coût
   * unitaire de la ligne** : le stock entré est alors valorisé au prix
   * **convenu** avec le fournisseur, et non au prix du catalogue.
   *
   * Le montant reste un `Decimal` : il ne transite jamais par un `Float`
   * (`RG-014`).
   */
  readonly unitCost?: Prisma.Decimal | null;
  /**
   * Bon de commande auquel le lot reçu est rattaché — `FCT-602`.
   *
   * Le **lot d'ouverture** (stock déjà en place) n'est **jamais** rattaché :
   * il ne provient pas de la commande.
   */
  readonly purchaseOrderId?: string | null;
  /** Auteur de l'opération (auteur de la session). */
  readonly actorId?: string | null;
}

/**
 * Données d'une sortie par perte ou d'un ajustement — `RG-004`, `FCT-504`.
 */
export interface StockWriteInput {
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /**
   * Quantité sortie.
   *
   * Pour une perte, c'est une **magnitude** strictement positive. Pour un
   * ajustement (`ADJUSTMENT`), c'est une quantité **signée** : seule la
   * diminution est supportée à ce stade (voir le refus
   * `unsupported-adjustment`).
   */
  readonly quantity: number;
  /** Type d'écriture appliqué. */
  readonly type: StockWriteType;
  /** Motif — **obligatoire** (`RG-004`). */
  readonly reason: string;
  /** Auteur de l'opération — **obligatoire** : une perte sans auteur n'est pas traçable. */
  readonly actorId: string;
}

/**
 * Reçoit un lot — `RG-005`, `FCT-505`.
 *
 * ## Ce que fait l'opération
 *
 * 1. crée le `ProductBatch` (**numéro de lot** + **date de péremption**) ;
 * 2. **incrémente** le stock du produit ;
 * 3. écrit un mouvement `PURCHASE_IN` **valorisé au prix d'achat** (`costPrice`
 *    figé au moment du mouvement, `RG-026`).
 *
 * ## Le cœur n'écrit **pas** la trace d'audit
 *
 * Ce cœur est **réutilisable** : la réception d'un bon de commande l'appelle
 * dans **sa** transaction. La trace d'entrée `STOCK_IN` (`SEC-01`) est donc
 * écrite par le **service** `receiveBatchStock`, **dans la transaction de la
 * réception** : une réception = **une** entrée d'audit, jamais deux.
 *
 * ## Le lot d'ouverture
 *
 * Un produit **sans lot** dont le stock est **non nul** ne peut pas recevoir
 * de lot sans rompre l'invariant « `Σ lots = currentStock` » (§14.5) — sauf à
 * créer, dans **la même transaction**, un **lot d'ouverture** couvrant
 * **exactement** le stock déjà en place :
 *
 * | Cas | Lots créés | Stock |
 * | :--- | :--- | :--- |
 * | le produit porte **déjà** des lots | **1** (le lot reçu) | `+ quantité reçue` |
 * | le produit **n'a aucun lot**, stock **nul** | **1** (le lot reçu) | `+ quantité reçue` |
 * | le produit **n'a aucun lot**, stock **non nul** | **2** (lot d'ouverture + lot reçu) | `+ quantité reçue` |
 *
 * La date de péremption du lot d'ouverture est **fournie par l'opérateur**
 * (`missing-opening-expiration-date` si elle manque) : l'application
 * **n'invente aucune date**. Elle décrit un stock **déjà en place** : elle
 * peut donc être **déjà dépassée** — le commerçant déclare ainsi un stock
 * périmé, que le panneau « Alertes de péremption » signale aussitôt pour
 * sortie en perte (`LOSS_EXPIRED`). Le stock n'est incrémenté que du **seul**
 * quantum reçu, et **un seul** mouvement `PURCHASE_IN` est écrit.
 *
 * ## Refus
 *
 * - produit inexistant (`not-found`) ;
 * - produit non suivi en stock (`stock-not-tracked`) ;
 * - quantité invalide (`invalid-quantity`) ;
 * - numéro de lot vide (`invalid-batch-number`) ;
 * - date de péremption invalide ou déjà dépassée (`invalid-expiration-date`) ;
 * - date de péremption du stock existant manquante (`missing-opening-expiration-date`)
 *   ou invalide (`invalid-opening-expiration-date`) ;
 * - numéro de lot déjà présent sur ce produit (`duplicate-batch`).
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param input Données de la réception.
 * @returns Le bilan de la réception.
 * @throws BatchOperationError si l'opération est refusée (rollback assuré).
 */
export async function receiveBatch(
  tx: Prisma.TransactionClient,
  input: BatchReceiptInput,
): Promise<BatchOutcomeView> {
  const quantity = input.quantity;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new BatchOperationError("invalid-quantity");
  }

  const batchNumber = input.batchNumber.trim();

  if (batchNumber.length === 0) {
    throw new BatchOperationError("invalid-batch-number");
  }

  if (Number.isNaN(input.expirationDate.getTime())) {
    throw new BatchOperationError("invalid-expiration-date");
  }

  if (daysUntil(input.expirationDate) < 0) {
    throw new BatchOperationError("invalid-expiration-date");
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
    throw new BatchOperationError("not-found");
  }

  if (!product.trackStock) {
    throw new BatchOperationError("stock-not-tracked");
  }

  // Coût unitaire de valorisation du mouvement : le prix d'achat du produit
  // par défaut, le coût convenu de la ligne de commande d'achat le cas
  // échéant (`FCT-602`). Le montant ne transite jamais par un `Float`.
  const movementUnitCost = input.unitCost ?? product.costPrice;

  const existing = await tx.productBatch.findFirst({
    where: { productId: product.id, batchNumber },
    select: { id: true },
  });

  if (existing !== null) {
    throw new BatchOperationError("duplicate-batch");
  }

  const batchCount = await tx.productBatch.count({
    where: { productId: product.id },
  });

  // Le lot d'ouverture : le produit porte du stock mais **aucun** lot. Le
  // stock existant est alors rattaché à un lot cree dans la **meme**
  // transaction, afin que l'invariant « somme des lots = currentStock »
  // (§14.5) tienne **exactement**.
  const requiresOpeningBatch = batchCount === 0 && product.currentStock > 0;

  let openingBatchNumber: string | null = null;
  let openingExpirationDate: Date | null = null;

  if (requiresOpeningBatch) {
    const declared = input.openingExpirationDate ?? null;

    if (declared === null) {
      throw new BatchOperationError("missing-opening-expiration-date");
    }

    if (Number.isNaN(declared.getTime())) {
      throw new BatchOperationError("invalid-opening-expiration-date");
    }

    const candidate = buildOpeningBatchNumber(product);

    // Le numero du lot d'ouverture ne doit pas entrer en collision avec le
    // numero du lot saisi par l'opérateur.
    if (candidate === batchNumber) {
      throw new BatchOperationError("duplicate-batch");
    }

    openingBatchNumber = candidate;
    openingExpirationDate = declared;
  }

  const reason =
    input.reason !== null &&
    input.reason !== undefined &&
    input.reason.trim().length > 0
      ? input.reason.trim()
      : BATCH_RECEIPT_REASON_CODE;

  // Lot d'ouverture : il couvre le stock deja en place, quantite exacte.
  if (openingBatchNumber !== null && openingExpirationDate !== null) {
    await tx.productBatch.create({
      data: {
        productId: product.id,
        batchNumber: openingBatchNumber,
        quantity: product.currentStock,
        expirationDate: openingExpirationDate,
      },
    });
  }

  await tx.productBatch.create({
    data: {
      productId: product.id,
      batchNumber,
      quantity,
      expirationDate: input.expirationDate,
      purchaseOrderId: input.purchaseOrderId ?? null,
    },
  });

  let stockAfter: number;

  if (requiresOpeningBatch) {
    // Increment **conditionnel** : le lot d'ouverture doit couvrir exactement
    // le stock lu. Si le stock a change entre-temps (operation concurrente),
    // l'operation est annulee plutot que de rompre l'invariant.
    const stockUpdate = await tx.product.updateMany({
      where: { id: product.id, currentStock: { equals: product.currentStock } },
      data: { currentStock: { increment: quantity } },
    });

    if (stockUpdate.count === 0) {
      throw new BatchOperationError("stock-changed");
    }

    const updated = await tx.product.findUniqueOrThrow({
      where: { id: product.id },
      select: { currentStock: true },
    });

    stockAfter = updated.currentStock;
  } else {
    const updated = await tx.product.update({
      where: { id: product.id },
      data: { currentStock: { increment: quantity } },
      select: { currentStock: true },
    });

    stockAfter = updated.currentStock;
  }

  const movement = await tx.stockMovement.create({
    data: {
      productId: product.id,
      type: MovementType.PURCHASE_IN,
      quantity,
      unitCost: movementUnitCost,
      reason,
      userId: input.actorId ?? null,
    },
    select: { id: true },
  });

  const totalCost = movementUnitCost
    .mul(new Prisma.Decimal(quantity))
    .toDecimalPlaces(2);

  return {
    productId: product.id,
    productName: product.name,
    unit: product.unit,
    batchNumber,
    quantity,
    expirationDate: input.expirationDate.toISOString(),
    stockBefore: product.currentStock,
    stockAfter,
    unitCost: movementUnitCost.toString(),
    totalCost: totalCost.toString(),
    reason,
    movementId: movement.id,
    openingBatchNumber,
    openingBatchQuantity:
      openingBatchNumber === null ? null : product.currentStock,
    openingBatchExpirationDate:
      openingExpirationDate === null ? null : openingExpirationDate.toISOString(),
  };
}

/**
 * Enregistre une sortie par perte ou un ajustement de stock — `RG-004`,
 * `FCT-504`, `CTX-02`, `SEC-01`.
 *
 * ## Ce que fait l'opération — **une seule transaction**
 *
 * 1. **motif obligatoire** : une chaîne vide (ou réduite à des espaces) est
 *    **refusée** (`missing-reason`) — `RG-004` ;
 * 2. **valorisation au prix d'achat** : le coût unitaire est celui du produit
 *    **au moment** de la perte (`costPrice`), figé sur le mouvement
 *    (`RG-026`) ; il n'est **jamais** un `Float` (`RG-014`) ;
 * 3. **consommation des lots** :
 *    - `LOSS_EXPIRED` consomme le lot **périmé** ;
 *    - `LOSS_DAMAGED` et `LOSS_STOLEN` consomment les lots en **FEFO**
 *      (`RG-006`) ;
 *    - un produit **sans lot** ne consomme que son stock ;
 * 4. **décrémentations conditionnelles** du stock et des lots : le stock ne
 *    peut jamais devenir négatif ;
 * 5. **double trace** : un `StockMovement` de type `LOSS_*` (le grand livre du
 *    stock) **et** une entrée `AuditLog` `STOCK_ADJUST` dont le contenu est
 *    une **liste blanche** (`productId`, `productName`, `type`, `quantity`,
 *    `unitCost`, `reason`) — aucune donnée sensible.
 *
 * ## L'impact sur la rentabilité
 *
 * La perte est valorisée au **prix d'achat** : le dashboard de marge nette
 * (`P4.3`, `RG-028`) pourra donc l'imputer au résultat de l'exercice.
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param input Données de la sortie.
 * @returns Le bilan de la sortie.
 * @throws BatchOperationError si l'opération est refusée (rollback assuré).
 */
export async function recordStockWrite(
  tx: Prisma.TransactionClient,
  input: StockWriteInput,
): Promise<LossOutcomeView> {
  const reason = input.reason.trim();

  if (reason.length === 0) {
    throw new BatchOperationError("missing-reason");
  }

  if (!Number.isFinite(input.quantity) || input.quantity === 0) {
    throw new BatchOperationError("invalid-quantity");
  }

  if (input.actorId.trim().length === 0) {
    throw new BatchOperationError("unauthenticated");
  }

  const product = await tx.product.findUnique({
    where: { id: input.productId },
    select: {
      id: true,
      name: true,
      unit: true,
      costPrice: true,
      currentStock: true,
    },
  });

  if (product === null) {
    throw new BatchOperationError("not-found");
  }

  // Quantité **signée** : une sortie est négative (convention du module).
  const signedQuantity =
    input.type === "ADJUSTMENT" ? input.quantity : -Math.abs(input.quantity);

  if (signedQuantity >= 0) {
    if (input.type === "ADJUSTMENT") {
      // Un ajustement **positif** (surplus d'inventaire) est traité par
      // l'**inventaire physique** (`FCT-507`, `src/server/stock/stocktake.ts`),
      // qui verse le surplus dans un **lot d'ouverture** et préserve
      // l'invariant « `Σ lots = currentStock` ». Ce moteur bas niveau reste
      // donc **décroissant** : accroître un stock « fantôme » y resterait
      // refusé.
      throw new BatchOperationError("unsupported-adjustment");
    }

    throw new BatchOperationError("invalid-quantity");
  }

  const magnitude = Math.abs(signedQuantity);

  const batchCount = await tx.productBatch.count({
    where: { productId: product.id },
  });

  let allocations: readonly FefoAllocation[] = [];

  if (batchCount > 0) {
    allocations =
      input.type === "LOSS_EXPIRED"
        ? await allocateExpiredBatches(tx, product.id, magnitude)
        : await allocateFefoBatches(tx, product.id, magnitude);
  }

  // Sortie du stock : **décrémentation conditionnelle**.
  const stockUpdate = await tx.product.updateMany({
    where: { id: product.id, currentStock: { gte: magnitude } },
    data: { currentStock: { decrement: magnitude } },
  });

  if (stockUpdate.count === 0) {
    throw new BatchOperationError("insufficient-stock");
  }

  // Sortie des lots : **décrémentation conditionnelle**, lot par lot.
  for (const allocation of allocations) {
    const batchUpdate = await tx.productBatch.updateMany({
      where: { id: allocation.batchId, quantity: { gte: allocation.quantity } },
      data: { quantity: { decrement: allocation.quantity } },
    });

    if (batchUpdate.count === 0) {
      throw new BatchOperationError("stock-changed");
    }
  }

  const movement = await tx.stockMovement.create({
    data: {
      productId: product.id,
      type: MOVEMENT_BY_WRITE_TYPE[input.type],
      quantity: signedQuantity,
      unitCost: product.costPrice,
      reason,
      userId: input.actorId,
    },
    select: { id: true },
  });

  await tx.auditLog.create({
    data: {
      userId: input.actorId,
      action: STOCK_ADJUST_AUDIT_ACTION,
      details: JSON.stringify({
        productId: product.id,
        productName: product.name,
        type: input.type,
        quantity: signedQuantity,
        unitCost: product.costPrice.toString(),
        reason,
      }),
    },
  });

  const stockAfter = await tx.product.findUniqueOrThrow({
    where: { id: product.id },
    select: { currentStock: true },
  });

  const lossAmount = product.costPrice
    .mul(new Prisma.Decimal(magnitude))
    .toDecimalPlaces(2);

  return {
    productId: product.id,
    productName: product.name,
    unit: product.unit,
    type: input.type,
    quantity: magnitude,
    stockBefore: product.currentStock,
    stockAfter: stockAfter.currentStock,
    unitCost: product.costPrice.toString(),
    lossAmount: lossAmount.toString(),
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
 * Reçoit un lot — **service** (transaction propre) — `RG-005`, `FCT-505`,
 * `SEC-01`.
 *
 * ## Ce que fait l'opération — **une seule transaction**
 *
 * 1. le lot est créé, le stock est incrémenté et le mouvement `PURCHASE_IN`
 *    est écrit (`receiveBatch`) ;
 * 2. une entrée `AuditLog` `STOCK_IN` est écrite, en **liste blanche**
 *    (`SEC-01`) : produit, n° de lot, quantité, coût unitaire, coût total,
 *    péremption, bon de commande le cas échéant, stock avant/après, motif et
 *    auteur.
 *
 * L'entrée d'audit et le mouvement de stock sont écrits dans **la même**
 * transaction : si l'une échoue, **les deux** sont annulées (`RG-001`,
 * `NFR-03`). Une réception refusée ne laisse **ni** mouvement **ni** trace.
 *
 * @param actor Auteur de l'action (résolu depuis la session).
 * @param input Données de la réception.
 * @returns Le résultat de l'opération.
 */
export async function receiveBatchStock(
  actor: BatchActor,
  input: Omit<BatchReceiptInput, "actorId">,
): Promise<BatchActionResult> {
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const received = await receiveBatch(tx, { ...input, actorId: actor.id });

      // La trace d'entrée est écrite dans **la même** transaction que le lot,
      // l'incrément de stock et le mouvement `PURCHASE_IN` : si l'une des
      // écritures échoue, **toutes** sont annulées (`RG-001`, `NFR-03`). Une
      // réception refusée ne laisse donc **ni** mouvement **ni** trace.
      //
      // Le détail reprend les **valeurs réelles** du bilan de la réception :
      // jamais de valeur inventée, jamais de montant passé par un `Float`
      // (`RG-014`).
      await appendStockInAuditEntry(
        tx,
        actor.id,
        STOCK_IN_AUDIT_ACTION,
        buildStockInAuditDetails({
          productId: received.productId,
          productName: received.productName,
          batchNumber: received.batchNumber,
          quantity: received.quantity,
          unitCost: received.unitCost,
          totalCost: received.totalCost,
          expirationDate: received.expirationDate,
          purchaseOrderId: input.purchaseOrderId ?? null,
          stockBefore: received.stockBefore,
          stockAfter: received.stockAfter,
          reason: received.reason,
          actorId: actor.id,
        }),
      );

      return received;
    });

    return { ok: true, code: null, outcome };
  } catch (error) {
    if (error instanceof BatchOperationError) {
      return { ok: false, code: error.code, outcome: null };
    }

    return { ok: false, code: "unknown", outcome: null };
  }
}

/**
 * Enregistre une sortie par perte ou un ajustement — **service** (transaction
 * propre) — `RG-004`, `FCT-504`, `CTX-02`, `SEC-01`.
 *
 * @param actor Auteur de l'action (résolu depuis la session).
 * @param input Données de la sortie.
 * @returns Le résultat de l'opération.
 */
export async function recordStockLoss(
  actor: BatchActor,
  input: Omit<StockWriteInput, "actorId">,
): Promise<LossActionResult> {
  try {
    const outcome = await prisma.$transaction((tx) =>
      recordStockWrite(tx, { ...input, actorId: actor.id }),
    );

    return { ok: true, code: null, outcome };
  } catch (error) {
    if (error instanceof BatchOperationError) {
      return { ok: false, code: error.code, outcome: null };
    }

    return { ok: false, code: "unknown", outcome: null };
  }
}

/**
 * Liste les produits proposés par les panneaux « Réception de lot » et
 * « Sorties par perte » — `FCT-504`, `FCT-505`.
 *
 * `canReceiveBatch` indique si une réception est possible : elle l'est pour
 * tout produit **suivi en stock**. Un produit **sans lot** mais au stock
 * **non nul** est donc recevable : la réception créera alors un **lot
 * d'ouverture** couvrant exactement son stock, et l'invariant « `Σ lots =
 * currentStock` » (§14.5) sera préservé.
 *
 * `requiresOpeningExpirationDate` indique que la réception exige la **date
 * de péremption du stock existant** : c'est le cas — et **seulement** ce cas —
 * d'un produit sans lot dont le stock est non nul.
 *
 * @returns Les produits, triés par nom.
 */
export async function listBatchProductOptions(): Promise<
  readonly BatchProductOption[]
> {
  const products = await prisma.product.findMany({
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

  return products.map((product) => {
    const hasBatches = product._count.batches > 0;

    return {
      id: product.id,
      name: product.name,
      unit: product.unit,
      currentStock: product.currentStock,
      hasBatches,
      canReceiveBatch: product.trackStock,
      requiresOpeningExpirationDate:
        product.trackStock &&
        requiresOpeningExpirationDate({
          hasBatches,
          currentStock: product.currentStock,
        }),
    };
  });
}
