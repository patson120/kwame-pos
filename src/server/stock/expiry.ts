import { Prisma } from "@prisma/client";

import type {
  DiscountSuggestionView,
  ExpiryAlertView,
  ExpiryBadgeView,
  ExpiryStatus,
} from "@/lib/batch-types";
import {
  discountRateForDays,
  EXPIRY_ALERT_THRESHOLD_DAYS,
  isWithinExpiryAlertWindow,
} from "@/lib/expiry-discount";
import { prisma } from "@/lib/db";

import { daysUntil } from "./fefo";

/**
 * Service des **alertes de péremption** et des **suggestions de remise** —
 * `RG-007`, `FCT-505`.
 *
 * ## Règles
 *
 * 1. l'alerte porte sur les lots **non soldés** (`quantity > 0`) dont la
 *    péremption tombe dans les **30 jours** (inclus) ;
 * 2. les lots **déjà périmés** sont signalés **à part** (statut « périmé ») :
 *    ils ne relèvent pas de la remise, mais de la sortie par perte
 *    (`LOSS_EXPIRED`, `RG-004`) ;
 * 3. la suggestion de remise est un **prix de vente conseillé** : elle n'est
 *    **jamais appliquée automatiquement** (application en caisse = `P3.4` +
 *    validation PIN Manager, `RG-008` / `RG-009`) ;
 * 4. le prix conseillé ne descend **jamais sous le prix d'achat** : sinon la
 *    suggestion indique « remise non rentable » au lieu d'un pourcentage ;
 * 5. **tout** le calcul est effectué **côté serveur** : l'interface reçoit un
 *    délai, un statut et une suggestion déjà calculés, et ne les redérive
 *    jamais (`I18N-03`).
 */

/**
 * Calcule la suggestion de remise d'un lot — `RG-007`.
 *
 * ## Le plancher — le prix d'achat
 *
 * Le prix conseillé est le prix de vente **réduit** du taux de l'échelle
 * (`≤ 7 j` → 30 %, `≤ 15 j` → 20 %, `≤ 30 j` → 10 %). Si ce prix conseillé
 * descend **sous le prix d'achat** (`costPrice`), la remise n'est pas
 * rentable : la suggestion porte alors `rate = null` et
 * `isProfitable = false`, et l'interface affiche « remise non rentable ».
 *
 * Les montants sont manipulés en `Decimal` : **jamais** de `Float`
 * (`RG-014`).
 *
 * @param daysRemaining Jours restants avant péremption.
 * @param sellPrice Prix de vente courant (`Decimal`).
 * @param costPrice Prix d'achat — plancher de la suggestion (`Decimal`).
 * @returns La suggestion de remise.
 */
export function suggestExpiryDiscount(
  daysRemaining: number,
  sellPrice: Prisma.Decimal,
  costPrice: Prisma.Decimal,
): DiscountSuggestionView {
  const rate = discountRateForDays(daysRemaining);

  if (rate === null) {
    return {
      rate: null,
      isProfitable: false,
      suggestedPrice: null,
      sellPrice: sellPrice.toString(),
      costPrice: costPrice.toString(),
    };
  }

  const suggested = sellPrice
    .mul(new Prisma.Decimal(100 - rate))
    .div(new Prisma.Decimal(100))
    .toDecimalPlaces(2);

  if (suggested.lt(costPrice)) {
    return {
      rate: null,
      isProfitable: false,
      suggestedPrice: null,
      sellPrice: sellPrice.toString(),
      costPrice: costPrice.toString(),
    };
  }

  return {
    rate,
    isProfitable: true,
    suggestedPrice: suggested.toString(),
    sellPrice: sellPrice.toString(),
    costPrice: costPrice.toString(),
  };
}

/**
 * Détermine le statut de péremption d'un lot — `RG-007`.
 *
 * @param daysRemaining Jours restants avant péremption.
 * @returns Le statut correspondant.
 */
function toExpiryStatus(daysRemaining: number): ExpiryStatus {
  return daysRemaining < 0 ? "expired" : "expiring";
}

/**
 * Calcule les **alertes de péremption** — `RG-007`, `FCT-505`.
 *
 * ## Ce qui est remonté
 *
 * - les lots **non soldés** dont la péremption tombe dans les **30 jours**
 *   (inclus) : statut « J-XX » ;
 * - les lots **déjà périmés** : statut « périmé », **sans** suggestion de
 *   remise (un lot périmé se sort, il ne se vend plus).
 *
 * Le tri est **du plus urgent au moins urgent** : les lots périmés d'abord,
 * puis les plus proches de la péremption.
 *
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Les alertes, triées par urgence décroissante.
 */
export async function computeExpiryAlerts(
  reference: Date = new Date(),
): Promise<readonly ExpiryAlertView[]> {
  const batches = await prisma.productBatch.findMany({
    where: { quantity: { gt: 0 } },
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
      product: {
        select: {
          id: true,
          name: true,
          unit: true,
          sellPrice: true,
          costPrice: true,
        },
      },
    },
  });

  const alerts: ExpiryAlertView[] = [];

  for (const batch of batches) {
    const daysRemaining = daysUntil(batch.expirationDate, reference);
    const status = toExpiryStatus(daysRemaining);

    // Seuls sont signales les lots **non soldes** dont la peremption tombe
    // dans la fenetre J-30, et les lots **deja perimes** (statut « perime »),
    // signales a part.
    if (
      status !== "expired" &&
      !isWithinExpiryAlertWindow(daysRemaining)
    ) {
      continue;
    }

    alerts.push({
      productId: batch.product.id,
      productName: batch.product.name,
      unit: batch.product.unit,
      batchNumber: batch.batchNumber,
      quantity: batch.quantity,
      expirationDate: batch.expirationDate.toISOString(),
      daysRemaining,
      status,
      thresholdDays: EXPIRY_ALERT_THRESHOLD_DAYS,
      discount:
        status === "expired"
          ? null
          : suggestExpiryDiscount(
              daysRemaining,
              batch.product.sellPrice,
              batch.product.costPrice,
            ),
    });
  }

  return alerts;
}

/**
 * Calcule le **badge de péremption** des produits indiqués — `RG-007`.
 *
 * Le badge porte sur le lot **le plus proche de la péremption** du produit
 * (FEFO) : c'est ce lot qui sera prélevé en premier à la vente (`RG-006`).
 *
 * Le badge n'est produit que si le lot relève de la fenêtre d'alerte (30
 * jours) ou s'il est **périmé** : au-delà, il n'apporte rien à l'écran.
 *
 * @param productIds Identifiants des produits de la page courante.
 * @param reference Date de référence (par défaut, maintenant).
 * @returns Une correspondance produit → badge (absente si aucun badge).
 */
export async function computeExpiryBadges(
  productIds: readonly string[],
  reference: Date = new Date(),
): Promise<ReadonlyMap<string, ExpiryBadgeView>> {
  const badges = new Map<string, ExpiryBadgeView>();

  if (productIds.length === 0) {
    return badges;
  }

  const batches = await prisma.productBatch.findMany({
    where: { productId: { in: [...productIds] }, quantity: { gt: 0 } },
    orderBy: [
      { expirationDate: "asc" },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    select: {
      productId: true,
      batchNumber: true,
      expirationDate: true,
    },
  });

  for (const batch of batches) {
    if (badges.has(batch.productId)) {
      continue;
    }

    const daysRemaining = daysUntil(batch.expirationDate, reference);

    if (daysRemaining > EXPIRY_ALERT_THRESHOLD_DAYS) {
      continue;
    }

    badges.set(batch.productId, {
      daysRemaining,
      status: toExpiryStatus(daysRemaining),
      batchNumber: batch.batchNumber,
    });
  }

  return badges;
}
