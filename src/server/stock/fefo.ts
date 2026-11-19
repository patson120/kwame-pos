import type { Prisma } from "@prisma/client";

import { BatchOperationError } from "./batch-error";

/**
 * Moteur FEFO (*First Expired, First Out*) — `RG-006`, `CTX-07`, `FCT-505`.
 *
 * ## Rôle
 *
 * Ce module est le **cœur réutilisable** de la consommation des lots. Il
 * calcule, pour une quantité demandée, ** quels lots doivent être prélevés et
 * dans quel ordre** : les lots sont retenus **par péremption la plus proche
 * d'abord** (premier périmé, premier sorti).
 *
 * Il est conçu pour être appelé **à l'intérieur** de la transaction de vente
 * du sous-lot `P3` :
 *
 * ```ts
 * await prisma.$transaction(async (tx) => {
 *   const allocations = await allocateFefoBatches(tx, productId, quantity);
 *   // puis : consommation des lots, vente, lignes et mouvement SALE_OUT
 * });
 * ```
 *
 * Ce n'est **pas** une Server Action : il ne connaît ni la session, ni le
 * formulaire, ni l'interface. Il reçoit un **client de transaction** et
 * s'exécute donc dans la transaction de l'appelant — ce qui rend la vente, la
 * consommation des lots et les mouvements **tout ou rien** (`RG-001`).
 *
 * ## Règles
 *
 * 1. seuls les lots **non soldés** (`quantity > 0`) sont retenus ;
 * 2. le tri est **stabilisé** (`expirationDate`, puis `createdAt`, puis `id`) :
 *    deux opérations concurrentes sur des lots de même péremption repartissent
 *    de manière déterministe ;
 * 3. l'allocation est **greedy** : le lot le plus proche est prélevé en
 *    premier, éventuellement pour partie, puis le suivant ;
 * 4. le **coût unitaire** de chaque lot est celui du **produit** au moment de
 *    l'allocation : il est figé par l'appelant sur le mouvement écrit
 *    (`RG-026`), et **jamais** transité par un `Float` (`RG-014`) ;
 * 5. l'allocation ne **décrémente rien** : c'est une **planification**. La
 *    consommation effective (décrémentation conditionnelle du lot et du
 *    stock) est du ressort de l'appelant.
 */

/**
 * Allocation d'un lot — `RG-006`.
 */
export interface FefoAllocation {
  /** Identifiant du lot (`ProductBatch.id`). */
  readonly batchId: string;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Date de péremption du lot. */
  readonly expirationDate: Date;
  /** Quantité **allouée** sur ce lot (toujours strictement positive). */
  readonly quantity: number;
  /** Quantité disponible sur le lot **avant** allocation. */
  readonly availableQuantity: number;
  /**
   * Coût unitaire relevé **au moment** de l'allocation (`Decimal`).
   *
   * L'appelant le fige sur le mouvement qu'il écrit (`RG-026`) : aucun
   * aller-retour par un `Float` n'intervient (`RG-014`).
   */
  readonly unitCost: Prisma.Decimal;
}

/**
 * Lot exploitable, lu en base.
 */
interface CandidateBatch {
  readonly id: string;
  readonly batchNumber: string;
  readonly quantity: number;
  readonly expirationDate: Date;
}

/**
 * Calcule le nombre de jours **entiers** entre aujourd'hui et une date.
 *
 * La comparaison se fait sur les **jours calendaires** (minuit local), et non
 * sur une durée en millisecondes : un lot expirant « dans 7 jours » est donc
 * compté 7, quel que soit l'heure courante et le changement d'heure.
 *
 * @param date Date cible.
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Le nombre de jours (négatif si la date est dépassée).
 */
export function daysUntil(date: Date, reference: Date = new Date()): number {
  const start = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
  ).getTime();

  const target = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();

  return Math.round((target - start) / 86_400_000);
}

/**
 * Liste les lots exploitables d'un produit, **du plus proche de la péremption
 * au plus lointain**.
 *
 * @param tx Client de transaction.
 * @param productId Identifiant du produit.
 * @returns Les lots non soldés, dans l'ordre FEFO.
 */
async function listCandidateBatches(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<readonly CandidateBatch[]> {
  return tx.productBatch.findMany({
    where: { productId, quantity: { gt: 0 } },
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: {
      id: true,
      batchNumber: true,
      quantity: true,
      expirationDate: true,
    },
  });
}

/**
 * Répartit une quantité sur des lots, dans l'ordre FEFO.
 *
 * @param batches Lots retenus, **déjà triés** par péremption croissante.
 * @param quantity Quantité à répartir.
 * @param unitCost Coût unitaire du produit (figé sur le mouvement).
 * @returns Les allocations, dans l'ordre de prélèvement.
 */
function distribute(
  batches: readonly CandidateBatch[],
  quantity: number,
  unitCost: Prisma.Decimal,
): readonly FefoAllocation[] {
  const allocations: FefoAllocation[] = [];
  let remaining = quantity;

  for (const batch of batches) {
    if (remaining <= 0) {
      break;
    }

    const taken = Math.min(batch.quantity, remaining);

    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expirationDate: batch.expirationDate,
      quantity: taken,
      availableQuantity: batch.quantity,
      unitCost,
    });

    remaining -= taken;
  }

  return allocations;
}

/**
 * Alloue une quantité sur les lots d'un produit, **par péremption la plus
 * proche** — `RG-006`.
 *
 * ## Refus
 *
 * L'opération est refusée — et la transaction **annulée** par l'appelant —
 * dans les cas suivants :
 *
 * - quantité invalide (`invalid-quantity`) ;
 * - produit inexistant (`not-found`) ;
 * - stock de lots insuffisant (`insufficient-stock`).
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param productId Identifiant du produit dont les lots sont consommés.
 * @param quantity Quantité à allouer (strictement positive).
 * @returns Les allocations, dans l'ordre de prélèvement FEFO.
 * @throws BatchOperationError si l'opération est refusée (rollback assuré).
 */
export async function allocateFefoBatches(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
): Promise<readonly FefoAllocation[]> {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new BatchOperationError("invalid-quantity");
  }

  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { id: true, costPrice: true },
  });

  if (product === null) {
    throw new BatchOperationError("not-found");
  }

  const batches = await listCandidateBatches(tx, productId);
  const allocations = distribute(batches, quantity, product.costPrice);

  const allocated = allocations.reduce(
    (total, allocation) => total + allocation.quantity,
    0,
  );

  if (allocated + 1e-9 < quantity) {
    throw new BatchOperationError("insufficient-stock");
  }

  return allocations;
}

/**
 * Alloue une quantité sur les lots **déjà périmés** d'un produit — `RG-004`.
 *
 * Une perte pour péremption (`LOSS_EXPIRED`) ne peut consommer que du stock
 * **périmé** : consommer un lot encore vendable fausserait le FEFO et
 * perdrait de la marchandise. Un lot est considéré **périmé** lorsque son
 * **jour** de péremption est **dépassé** : un lot expirant aujourd'hui reste
 * donc vendable jusqu'au soir.
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param productId Identifiant du produit dont les lots sont consommés.
 * @param quantity Quantité à allouer (strictement positive).
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Les allocations, du lot le **plus** périmé au moins périmé.
 * @throws BatchOperationError si l'opération est refusée (rollback assuré).
 */
export async function allocateExpiredBatches(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
  reference: Date = new Date(),
): Promise<readonly FefoAllocation[]> {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new BatchOperationError("invalid-quantity");
  }

  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { id: true, costPrice: true },
  });

  if (product === null) {
    throw new BatchOperationError("not-found");
  }

  const batches = await listCandidateBatches(tx, productId);
  const expired = batches.filter(
    (batch) => daysUntil(batch.expirationDate, reference) < 0,
  );

  if (expired.length === 0) {
    throw new BatchOperationError("no-expired-batch");
  }

  const allocations = distribute(expired, quantity, product.costPrice);

  const allocated = allocations.reduce(
    (total, allocation) => total + allocation.quantity,
    0,
  );

  if (allocated + 1e-9 < quantity) {
    throw new BatchOperationError("insufficient-stock");
  }

  return allocations;
}
