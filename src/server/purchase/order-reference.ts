import { Prisma } from "@prisma/client";

import {
  businessDayBounds,
  formatPurchaseOrderReference,
  type BusinessDay,
} from "@/lib/purchase-reference";

/**
 * Allocation de la **référence** d'un bon de commande — `FCT-602`.
 *
 * ## La référence est **écrite**, pas dérivée
 *
 * Le champ `PurchaseOrder.reference` est **unique** (amendement CDC v2.7,
 * schéma Prisma v2.5) : la référence est **écrite une fois** à la création du
 * bon, puis **gelée**. Elle ne peut donc plus **basculer** lorsqu'un autre bon
 * est créé le même jour — c'était la cause de la divergence entre le libellé
 * figé d'une dette et la référence recalculée à l'affichage.
 *
 * ## Le rang du jour est alloué **à l'écriture**
 *
 * Le rang d'un bon est le nombre de bons **déjà créés** le même jour
 * d'affaires, plus un. Il est donc **monotone** : deux bons créés le même jour
 * portent des rangs **distincts**, et le second porte toujours un rang
 * **supérieur** au premier.
 *
 * ## La concurrence est arbitrée par la **base**
 *
 * Deux créations **simultanées** peuvent calculer le même rang : la base
 * tranche alors, et la violation de l'index unique est renvoyée à l'appelant,
 * qui **retente** avec le rang suivant. La base est donc l'unique arbitre de
 * l'unicité — jamais un calcul applicatif.
 */

/**
 * Nombre maximal de tentatives d'allocation d'une référence.
 *
 * La borne protège le serveur d'une contention pathologique : au-delà, la
 * création est refusée par un **code d'erreur applicatif** (et non par une
 * exception brute).
 */
export const MAX_REFERENCE_ALLOCATION_ATTEMPTS = 50;

/**
 * Compte les bons de commande créés **pendant** le jour d'affaires donné.
 *
 * @param tx Client de transaction Prisma.
 * @param day Jour d'affaires (bornes UTC inclusives/exclusives).
 * @returns Le nombre de bons créés ce jour-là.
 */
async function countPurchaseOrdersOfBusinessDay(
  tx: Prisma.TransactionClient,
  day: BusinessDay,
): Promise<number> {
  return tx.purchaseOrder.count({
    where: { createdAt: { gte: day.start, lt: day.end } },
  });
}

/**
 * Référence allouée à un bon de commande, avec le rang qui l'a produite.
 */
export interface PurchaseOrderReferenceAllocation {
  /** La référence écrite (par exemple `CMD-20260119-003`). */
  readonly reference: string;
  /** Le rang du jour qui l'a produite (1-based). */
  readonly sequence: number;
}

/**
 * Alloue la référence du prochain bon de commande du jour d'affaires.
 *
 * Le rang proposé est le **nombre de bons du jour + 1** : il est donc
 * **consécutif** par rapport aux bons existants. L'appelant traite les
 * conflits d'unicité en **incrémentant** ce rang (cf.
 * {@link isPurchaseOrderReferenceConflict}) : le rang retenu est donc le
 * **plus petit rang libre**, sans saut de valeur inutile.
 *
 * @param tx Client de transaction Prisma.
 * @param createdAt Instant de création du bon (détermine le jour d'affaires).
 * @param minimumSequence Rang minimal acceptable (1 par défaut).
 * @returns La référence allouée et le rang qui l'a produite.
 */
export async function allocatePurchaseOrderReference(
  tx: Prisma.TransactionClient,
  createdAt: Date,
  minimumSequence = 1,
): Promise<PurchaseOrderReferenceAllocation> {
  const day = businessDayBounds(createdAt);
  const existing = await countPurchaseOrdersOfBusinessDay(tx, day);
  const sequence = Math.max(existing + 1, minimumSequence);

  return {
    reference: formatPurchaseOrderReference(day.key, sequence),
    sequence,
  };
}

/**
 * Détecte un **conflit d'unicité** sur la référence d'un bon de commande.
 *
 * Seule la contrainte `PurchaseOrder_reference_key` peut être violée par la
 * création d'un bon : un `P2002` sans cible identifiée est donc traité comme
 * un conflit de référence (l'identifiant du bon étant généré par le client,
 * il ne peut pas entrer en collision).
 *
 * @param error Exception capturée.
 * @returns `true` si l'exception signale un conflit de référence.
 */
export function isPurchaseOrderReferenceConflict(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.["target"];
  const haystack = Array.isArray(target)
    ? target.join("|")
    : typeof target === "string"
      ? target
      : "";

  if (haystack === "") {
    return true;
  }

  return haystack.toLowerCase().includes("reference");
}
