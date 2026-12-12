import type { Prisma } from "@prisma/client";

import {
  breakdownPacks,
  findAvailableParent,
  StockOperationError,
  type PackBreakdownOutcome,
  type StockOperationContext,
} from "./pack-breakdown";

/**
 * Moteur de disponibilité du stock — `RG-002`, `CTX-06`, `RG-001`.
 *
 * ## Rôle
 *
 * Ce module est le **cœur réutilisable** du stock : il garantit qu'une
 * quantité demandée est **disponible**, et la **consomme**. Il est conçu pour
 * être appelé **à l'intérieur** de la transaction de vente du sous-lot `P3` :
 *
 * ```ts
 * await prisma.$transaction(async (tx) => {
 *   const outcome = await ensureAvailableStock(tx, productId, quantity, {
 *     actorId: cashierId,
 *     saleId: sale.id,
 *   });
 *   // puis : écriture de la vente, de ses lignes et du mouvement SALE_OUT
 * });
 * ```
 *
 * Ce n'est **pas** une Server Action : il ne connaît ni la session, ni le
 * formulaire, ni l'interface. Il reçoit un **client de transaction** et un
 * **contexte d'appel explicite** (auteur, vente, motif).
 *
 * ## Comportement — `RG-002`, `CTX-06`
 *
 * 1. le stock disponible du **détail** est lu ;
 * 2. s'il est **suffisant**, la quantité demandée est consommée ;
 * 3. s'il est **insuffisant**, le **carton parent** disponible est cherché
 *    (`isParentPack = true` + `childProductId = productId` + `packSize > 0` +
 *    stock positif) et **décomposé** autant de fois que nécessaire ;
 * 4. la consommation est ensuite effectuée, par **décrémentation
 *    conditionnelle** : le stock ne peut jamais devenir négatif.
 *
 * ## Qui écrit le mouvement de sortie
 *
 * Le moteur ne crée **que** les mouvements `PACK_BREAKDOWN` de la
 * décomposition, qui relèvent de `RG-002`. Le mouvement de **sortie** de la
 * vente (`SALE_OUT`) appartient à l'appelant (`P3`) : il est écrit dans la
 * **même transaction**, ce qui satisfait `RG-001` (vente + stock + mouvement =
 * tout ou rien). Le moteur renvoie le **coût unitaire** relevé au moment de
 * la consommation, que l'appelant fige sur sa ligne de vente (`RG-026`).
 *
 * ## La décomposition est **tracée** — `SEC-01`, `FCT-503`
 *
 * La décomposition déclencheuse écrit **une** entrée `AuditLog`
 * `STOCK_PACK_BREAKDOWN` **dans la transaction de la vente** : le détail est
 * une **liste blanche** et porte le `saleId` de la vente qui l'a provoquée
 * (`src/server/stock/pack-breakdown-audit.ts`). La trace est donc
 * **atomique** avec la vente, ses lignes et ses mouvements (`RG-001`,
 * `NFR-03`) : une vente annulée ne laisse **ni** trace de décomposition
 * **ni** mouvement.
 *
 * Le moteur n'écrit **aucun** autre `AuditLog` : sa trace de vente appartient
 * à l'appelant (`P3`).
 */

/**
 * Contexte d'appel du moteur de disponibilité — auteur, vente et motif.
 *
 * Il est **explicite** : l'appelant fournit lui-même la transaction et
 * l'auteur, de sorte que le moteur ne puisse jamais écrire un mouvement
 * orphelin.
 */
export type StockEngineContext = StockOperationContext;

/**
 * Consommation de stock effectuée par le moteur.
 */
export interface StockConsumption {
  /** Identifiant du produit consommé. */
  readonly productId: string;
  /** Quantité consommée (toujours strictement positive). */
  readonly quantity: number;
  /**
   * Coût unitaire relevé **au moment** de la consommation (`Decimal`).
   *
   * L'appelant le fige sur sa ligne de vente (`RG-026`) : aucun aller-retour
   * par un `Float` n'intervient (`RG-014`).
   */
  readonly unitCost: Prisma.Decimal;
}

/**
 * Résultat du moteur de disponibilité.
 */
export interface StockAvailabilityOutcome {
  /** Décompositions éventuellement déclenchées (`RG-002`). */
  readonly breakdowns: readonly PackBreakdownOutcome[];
  /** Consommation effectuée sur le produit demandé. */
  readonly consumption: StockConsumption;
}

/**
 * Consomme une quantité de stock — **décrémentation conditionnelle**.
 *
 * La garde `currentStock >= quantity` est portée par la clause `where` de
 * l'`updateMany` : si elle n'est pas satisfaite, **zéro ligne** est mise à
 * jour et l'appelant doit **annuler** la transaction. Le stock ne peut donc
 * jamais devenir négatif, même lorsque deux caisses consomment le même
 * produit au même instant.
 *
 * @param tx Client de transaction.
 * @param productId Identifiant du produit consommé.
 * @param quantity Quantité consommée (strictement positive).
 * @returns Le nombre de lignes mises à jour (0 = opération refusée).
 */
export async function consumeStock(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
): Promise<number> {
  const updated = await tx.product.updateMany({
    where: { id: productId, currentStock: { gte: quantity } },
    data: { currentStock: { decrement: quantity } },
  });

  return updated.count;
}

/**
 * Garantit la disponibilité d'une quantité et la consomme — `RG-002`,
 * `CTX-06`.
 *
 * ## Déroulé
 *
 * 1. lecture du produit demandé (détail) ;
 * 2. si le stock disponible suffit : consommation directe ;
 * 3. sinon : recherche du carton parent **disponible**, puis décomposition
 *    automatique du nombre de cartons nécessaire (`ceil(décart / packSize)`) ;
 * 4. consommation par décrémentation conditionnelle.
 *
 * ## Refus
 *
 * L'opération est refusée — et la transaction **annulée** par l'appelant —
 * dans les cas suivants :
 *
 * - quantité invalide (`invalid-quantity`) ;
 * - produit inexistant (`not-found`) ;
 * - stock insuffisant et **aucun** carton parent disponible
 *   (`detail-unavailable`) ;
 * - stock modifié entre-temps par une opération concurrente
 *   (`stock-changed`).
 *
 * @param tx Client de transaction — l'appelant en est le propriétaire.
 * @param productId Identifiant du produit détail demandé.
 * @param quantity Quantité demandée (strictement positive).
 * @param ctx Auteur, vente rattachée et motif des mouvements.
 * @returns Les décompositions déclenchées et la consommation effectuée.
 * @throws StockOperationError si l'opération est refusée (rollback assuré).
 */
export async function ensureAvailableStock(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
  ctx: StockEngineContext,
): Promise<StockAvailabilityOutcome> {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new StockOperationError("invalid-quantity");
  }

  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { id: true, currentStock: true, costPrice: true },
  });

  if (product === null) {
    throw new StockOperationError("not-found");
  }

  const breakdowns: PackBreakdownOutcome[] = [];
  let available = product.currentStock;

  if (available < quantity) {
    const parent = await findAvailableParent(tx, productId);

    if (parent === null) {
      throw new StockOperationError("detail-unavailable");
    }

    const missing = quantity - available;
    const packCount = Math.ceil(missing / parent.packSize);

    const outcomes = await breakdownPacks(tx, parent.id, packCount, ctx);

    breakdowns.push(...outcomes);
    available += packCount * parent.packSize;
  }

  if (available < quantity) {
    throw new StockOperationError("detail-unavailable");
  }

  const consumed = await consumeStock(tx, productId, quantity);

  if (consumed === 0) {
    throw new StockOperationError("stock-changed");
  }

  return {
    breakdowns,
    consumption: {
      productId,
      quantity,
      unitCost: product.costPrice,
    },
  };
}
