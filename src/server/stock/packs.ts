import { prisma } from "@/lib/db";
import type { PackActionResult } from "@/lib/pack-messages";
import type { PackCandidate, PackBreakdownOutcomeView } from "@/lib/pack-types";

import {
  breakdownParentPacks,
  StockOperationError,
  type PackBreakdownOutcome,
} from "./pack-breakdown";

/**
 * Service des **cartons parents** et de leur décomposition — `FCT-503`,
 * `RG-002`.
 *
 * ## Deux responsabilités
 *
 * 1. **la lecture** de la liste des cartons parents proposés à la décomposition
 *    (écran `/inventory`) ;
 * 2. **l'opération manuelle** de décomposition, qui est une fine couche au
 *   -dessus du moteur transactionnel (`src/server/stock/pack-breakdown.ts`).
 *
 * L'opération manuelle est **autonome** : elle ouvre sa **propre**
 * transaction — ouverte par le moteur lui-même
 * (`breakdownParentPacks`, `src/server/stock/pack-breakdown.ts`), qui porte
 * aussi la **trace** de la décomposition (`SEC-01`). La caisse (`P3`)
 * n'utilisera pas cette fonction mais le **moteur**
 * (`src/server/stock/availability.ts`), appelé à l'intérieur de la transaction
 * de vente — c'est ce qui permet à la décomposition et à la vente d'être
 * atomiques (`RG-001`).
 */

/**
 * Auteur d'une opération sur les cartons.
 */
export interface PackActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Liste les cartons parents exploits — `FCT-503`.
 *
 * Un carton est proposé s'il est marqué `isParentPack`, s'il pointe vers un
 * produit détail et si sa taille de pack est strictement positive. Pour
 * chacun, le lot **le plus proche de la péremption** est indiqué (FEFO
 * minimal) : l'interface montre ainsi le lot qui sera prélevé.
 *
 * @returns Les cartons parents, triés par nom.
 */
export async function listPackCandidates(): Promise<readonly PackCandidate[]> {
  const parents = await prisma.product.findMany({
    where: {
      isParentPack: true,
      childProductId: { not: null },
      packSize: { gt: 0 },
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      unit: true,
      packSize: true,
      trackStock: true,
      currentStock: true,
      childProduct: {
        select: { id: true, name: true, unit: true, currentStock: true },
      },
    },
  });

  if (parents.length === 0) {
    return [];
  }

  const batches = await prisma.productBatch.findMany({
    where: { productId: { in: parents.map((parent) => parent.id) } },
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: {
      productId: true,
      batchNumber: true,
      quantity: true,
      expirationDate: true,
    },
  });

  const closestBatchByProduct = new Map<
    string,
    (typeof batches)[number] | undefined
  >();

  for (const batch of batches) {
    if (closestBatchByProduct.get(batch.productId) === undefined) {
      closestBatchByProduct.set(batch.productId, batch);
    }
  }

  return parents.flatMap((parent) => {
    const child = parent.childProduct;

    if (child === null || parent.packSize === null) {
      return [];
    }

    const batch = closestBatchByProduct.get(parent.id);

    return [
      {
        id: parent.id,
        name: parent.name,
        unit: parent.unit,
        childId: child.id,
        childName: child.name,
        childUnit: child.unit,
        packSize: parent.packSize,
        parentStock: parent.currentStock,
        childStock: child.currentStock,
        trackStock: parent.trackStock,
        batchNumber: batch?.batchNumber ?? null,
        batchQuantity: batch?.quantity ?? null,
        batchExpirationDate:
          batch === undefined ? null : batch.expirationDate.toISOString(),
      },
    ];
  });
}

/**
 * Agrège les bilans de décomposition en un bilan unique.
 *
 * @param outcomes Bilans successifs, dans l'ordre d'exécution.
 * @returns Le bilan agrégé.
 */
function toOutcomeView(
  outcomes: readonly PackBreakdownOutcome[],
): PackBreakdownOutcomeView {
  const first = outcomes[0];
  const last = outcomes[outcomes.length - 1];

  if (first === undefined || last === undefined) {
    throw new StockOperationError("invalid-quantity");
  }

  return {
    parentProductId: first.parentProductId,
    parentName: first.parentName,
    parentUnit: first.parentUnit,
    childProductId: first.childProductId,
    childName: first.childName,
    childUnit: first.childUnit,
    packSize: first.packSize,
    packCount: outcomes.length,
    parentStockBefore: first.parentStockBefore,
    parentStockAfter: last.parentStockAfter,
    childStockBefore: first.childStockBefore,
    childStockAfter: last.childStockAfter,
    batchNumber: first.batchNumber,
    batchQuantityBefore: first.batchQuantityBefore,
    batchQuantityAfter: last.batchQuantityAfter,
    childBatchNumber: last.childBatchNumber,
    parentUnitCost: first.parentUnitCost.toString(),
    childUnitCost: last.childUnitCost.toString(),
    movementCount: outcomes.length * 2,
    reason: first.reason,
  };
}

/**
 * Décompose **manuellement** un ou plusieurs cartons parents — `RG-002`.
 *
 * ## Transaction unique — `RG-001`
 *
 * La décomposition (stock du parent, lot du parent, stock du détail, lot du
 * détail, deux mouvements) est **atomique** : si une écriture échoue, la
 * transaction est annulée en entier et **aucune** trace ne subsiste. La
 * transaction est ouverte par le moteur lui-même
 * (`breakdownParentPacks`, `src/server/stock/pack-breakdown.ts`).
 *
 * ## Journalisation — `SEC-01`
 *
 * L'opération est **tracée** : une entrée `AuditLog`
 * `STOCK_PACK_BREAKDOWN` est écrite **dans la même transaction** que les
 * mouvements `PACK_BREAKDOWN`, avec un détail en **liste blanche** (carton
 * parent et son lot, détail et son lot, nombre de cartons, taille de pack,
 * unités créditées, stocks avant/après, motif, auteur, vente rattachée).
 * `StockMovement` reste la trace de référence **au niveau du mouvement** ;
 * `AuditLog` est la trace **au niveau de l'opération**.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param parentProductId Identifiant du carton parent.
 * @param packCount Nombre de cartons à décomposer (au moins 1).
 * @param reason Motif saisi par l'opérateur — conservé **tel quel** ; lorsqu'il
 *               est vide, le moteur applique l'**identifiant métier** stable
 *               `PACK_BREAKDOWN` (jamais une phrase traduite).
 * @returns Le résultat de l'opération.
 */
export async function breakdownParentPack(
  actor: PackActor,
  parentProductId: string,
  packCount: number,
  reason: string,
): Promise<PackActionResult> {
  try {
    const outcomes = await breakdownParentPacks(
      actor.id,
      parentProductId,
      packCount,
      reason,
    );

    return { ok: true, code: null, outcome: toOutcomeView(outcomes) };
  } catch (error) {
    if (error instanceof StockOperationError) {
      return { ok: false, code: error.code, outcome: null };
    }

    return { ok: false, code: "unknown", outcome: null };
  }
}
