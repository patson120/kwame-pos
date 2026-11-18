import type { Prisma } from "@prisma/client";

/**
 * Marge unitaire d'un produit — `FCT-501` (tri par rentabilité).
 *
 * Module **pur** : il ne dépend que de `Prisma.Decimal` (aucune base, aucun
 * effet de bord).
 *
 * ## La marge est calculée en `Decimal`, jamais en `Float` — `RG-014`
 *
 * Les prix sont stockés en `Decimal @db.Decimal(12, 2)` : la marge est donc
 * obtenue par **soustraction décimale exacte** (`sellPrice − costPrice`), et
 * non par une conversion en `Float` (qui introduirait un artefact de
 * représentation binaire flottante dans le tri par rentabilité).
 *
 * ## Le taux de marge
 *
 * Le taux vaut `marge / prix de vente × 100`. Il **n'est pas défini** lorsque
 * le prix de vente est nul (division impossible) : le taux est alors `null`,
 * et l'interface n'affiche aucun taux plutôt qu'un `0 %` trompeur.
 */

/** Marge unitaire d'un produit. */
export interface UnitMargin {
  /** Marge unitaire (`prix de vente − prix d'achat`). */
  readonly amount: Prisma.Decimal;
  /**
   * Taux de marge en pourcentage (`null` si le prix de vente est nul).
   */
  readonly rate: Prisma.Decimal | null;
}

/**
 * Calcule la marge unitaire et le taux de marge d'un produit.
 *
 * @param costPrice Prix d'achat (`Decimal`).
 * @param sellPrice Prix de vente (`Decimal`).
 * @returns La marge unitaire et son taux.
 */
export function computeUnitMargin(
  costPrice: Prisma.Decimal,
  sellPrice: Prisma.Decimal,
): UnitMargin {
  const amount = sellPrice.minus(costPrice);

  if (sellPrice.isZero()) {
    return { amount, rate: null };
  }

  return {
    amount,
    rate: amount.div(sellPrice).mul(100).toDecimalPlaces(2),
  };
}

/**
 * Compare deux montants (`Decimal`) — l'un pouvant être absent.
 *
 * @param left Premier montant.
 * @param right Second montant.
 * @returns `true` si les deux montants sont identiques (absence comprise).
 */
export function sameAmount(
  left: Prisma.Decimal | null,
  right: Prisma.Decimal | null,
): boolean {
  if (left === null || right === null) {
    return left === null && right === null;
  }

  return left.equals(right);
}
