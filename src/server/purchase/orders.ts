import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  SUPPLIER_AUDIT_ACTIONS,
  type PurchaseActionResult,
  type PurchaseErrorCode,
} from "@/lib/purchase-messages";
import {
  businessDayBounds,
  comparePurchaseOrderOrder,
  formatPurchaseOrderReference,
} from "@/lib/purchase-reference";
import { PURCHASE_ORDER_RECEIPT_REASON_CODE } from "@/lib/movement-types";
import type {
  PurchaseOrderLineView,
  PurchaseOrderListItem,
  PurchaseProductOption,
} from "@/lib/purchase-types";

import { BatchOperationError } from "../stock/batch-error";
import { receiveBatch } from "../stock/batches";

import type {
  PurchaseOrderFormInput,
  PurchaseOrderReceiptLineInput,
} from "./forms";

/**
 * Service des **bons de commande** — `FCT-602`, `FCT-603`, `RG-001`, `RG-030`,
 * `SEC-01`.
 *
 * ## Règles d'architecture
 *
 * - **une** transaction par opération : la création, la réception et le
 *   paiement sont **tout ou rien** (`RG-001`) ;
 * - la réception réutilise le **cœur transactionnel** de la réception de lot
 *   (`receiveBatch`) : l'invariant « `Σ lots = currentStock` » (§14.5) et le
 *   **lot d'ouverture** sont donc gérés **une seule fois**, dans un seul
 *   module ;
 * - les montants sont manipulés en `Decimal` : le `totalAmount` est la
 *   **somme exacte** des lignes (`RG-014`) ;
 * - le **solde du fournisseur** est mis à jour dans la **même** transaction que
 *   l'écriture métier : aucune trace ne subsiste si l'opération échoue.
 */

/**
 * Auteur d'une action sur les bons de commande.
 */
export interface PurchaseOrderActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Erreur métier du module achats.
 */
class PurchaseOrderError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: PurchaseErrorCode) {
    super(code);
    this.name = "PurchaseOrderError";
  }
}

/** Réponse de succès. */
const SUCCESS = { ok: true, code: null } as const;

/**
 * Construit la référence **affichée** d'un bon de commande.
 *
 * ## Une référence **dérivée**, pas un champ stocké — `FCT-602`
 *
 * Le modèle `PurchaseOrder` ne porte **aucun** champ de référence (§12 est
 * figé) : la référence est donc **dérivée** du jour d'affaires et du rang du
 * bon parmi ceux du jour (`src/lib/purchase-reference.ts`). Elle est
 * **déterministe** (mêmes données → même référence), **lisible**
 * (`CMD-20260119-003`) et **sans doublon** (le rang est un rang, pas un
 * tirage au sort).
 *
 * @param dayKey Jour d'affaires (format `AAAA-MM-JJ`).
 * @param sequence Rang du bon parmi ceux du jour (1-based).
 * @returns La référence affichée.
 */
export function buildPurchaseOrderReference(
  dayKey: string,
  sequence: number,
): string {
  return formatPurchaseOrderReference(dayKey, sequence);
}

/**
 * Calcule la référence d'un bon de commande **en base**.
 *
 * Le rang est le **nombre** de bons créés le même jour d'affaires et **avant**
 * lui (trié par `(createdAt, id)`) : il est donc unique et stable.
 *
 * @param tx Client de transaction Prisma.
 * @param order Bon de commande (identifiant et date de création).
 * @returns La référence affichée.
 */
async function resolvePurchaseOrderReference(
  tx: Prisma.TransactionClient,
  order: { readonly id: string; readonly createdAt: Date },
): Promise<string> {
  const day = businessDayBounds(order.createdAt);

  const preceding = await tx.purchaseOrder.count({
    where: {
      createdAt: { gte: day.start, lt: day.end },
      OR: [
        { createdAt: { lt: order.createdAt } },
        { createdAt: order.createdAt, id: { lt: order.id } },
      ],
    },
  });

  return buildPurchaseOrderReference(day.key, preceding + 1);
}

/**
 * Convertit une erreur du moteur de lots en erreur du module achats.
 *
 * @param error Erreur capturée.
 * @returns L'erreur achats correspondante.
 */
function toPurchaseOrderError(error: unknown): PurchaseOrderError {
  if (error instanceof BatchOperationError) {
    switch (error.code) {
      case "not-found":
        return new PurchaseOrderError("not-found");
      case "stock-not-tracked":
        return new PurchaseOrderError("stock-not-tracked");
      case "invalid-quantity":
        return new PurchaseOrderError("invalid-line");
      case "invalid-batch-number":
        return new PurchaseOrderError("invalid-batch-number");
      case "invalid-expiration-date":
        return new PurchaseOrderError("invalid-expiration-date");
      case "duplicate-batch":
        return new PurchaseOrderError("duplicate-batch");
      case "missing-opening-expiration-date":
        return new PurchaseOrderError("missing-opening-expiration-date");
      case "invalid-opening-expiration-date":
        return new PurchaseOrderError("invalid-expiration-date");
      default:
        return new PurchaseOrderError("unknown");
    }
  }

  return new PurchaseOrderError("unknown");
}

/**
 * Liste les bons de commande — `FCT-602`.
 *
 * @returns Les bons de commande, du plus récent au plus ancien.
 */
export async function listPurchaseOrders(): Promise<
  readonly PurchaseOrderListItem[]
> {
  const rows = await prisma.purchaseOrder.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      totalAmount: true,
      paidAmount: true,
      isFullyPaid: true,
      createdAt: true,
      supplier: { select: { id: true, name: true } },
      items: {
        select: {
          id: true,
          productId: true,
          quantity: true,
          unitCost: true,
          product: { select: { name: true, unit: true } },
        },
      },
      batches: { select: { id: true } },
    },
  });

  // Le rang du bon parmi ceux de son jour d'affaires est calculé **en
  // mémoire** : l'ordre des lignes est déjà celui de la lecture
  // (`createdAt`, `id`), le même ordre que celui du calcul en base.
  const sequences = new Map<string, number>();
  const dayCounters = new Map<string, number>();

  for (const row of rows) {
    const day = businessDayBounds(row.createdAt).key;
    const next = (dayCounters.get(day) ?? 0) + 1;

    dayCounters.set(day, next);
    sequences.set(row.id, next);
  }

  return rows
    .slice()
    .sort((left, right) => comparePurchaseOrderOrder(left, right))
    .reverse()
    .map((row) => {
      const lines: readonly PurchaseOrderLineView[] = row.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        unit: item.product.unit,
        quantity: item.quantity,
        unitCost: item.unitCost.toString(),
        lineTotal: item.unitCost
          .mul(new Prisma.Decimal(item.quantity))
          .toDecimalPlaces(2)
          .toString(),
      }));

      const day = businessDayBounds(row.createdAt).key;

      return {
        id: row.id,
        reference: buildPurchaseOrderReference(day, sequences.get(row.id) ?? 1),
        supplierId: row.supplier.id,
        supplierName: row.supplier.name,
        totalAmount: row.totalAmount.toString(),
        paidAmount: row.paidAmount.toString(),
        remainingAmount: row.totalAmount
          .minus(row.paidAmount)
          .toDecimalPlaces(2)
          .toString(),
        isFullyPaid: row.isFullyPaid,
        isReceived: row.batches.length > 0,
        lines,
        createdAt: row.createdAt.toISOString(),
      };
    });
}

/**
 * Liste les produits proposés dans un bon de commande — `FCT-602`.
 *
 * Seuls les produits **suivis en stock** sont proposés : un bon de commande
 * porte du stock, donc son produit est nécessairement suivi (`trackStock`).
 *
 * @returns Les produits, triés par nom.
 */
export async function listPurchaseProductOptions(): Promise<
  readonly PurchaseProductOption[]
> {
  const rows = await prisma.product.findMany({
    where: { trackStock: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      unit: true,
      costPrice: true,
      currentStock: true,
      _count: { select: { batches: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    costPrice: row.costPrice.toString(),
    currentStock: row.currentStock,
    hasBatches: row._count.batches > 0,
  }));
}

/**
 * Crée un bon de commande — `FCT-602`, `SEC-01`.
 *
 * Le `totalAmount` est la **somme exacte** des lignes, calculée en `Decimal` :
 * aucune ligne ne transite par un `Float` (`RG-014`). Le `paidAmount` démarre
 * à **zéro** et le bon est marqué **impayé** : le solde du fournisseur n'est
 * modifié qu'à la **réception** (stock reçu, non payé).
 *
 * @param actor Auteur de l'action.
 * @param input Données normalisées du bon de commande.
 * @returns Le résultat de l'opération.
 */
export async function createPurchaseOrder(
  actor: PurchaseOrderActor,
  input: PurchaseOrderFormInput,
): Promise<PurchaseActionResult> {
  if (input.lines.length === 0) {
    return { ok: false, code: "empty-lines", targetId: null };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({
        where: { id: input.supplierId },
        select: { id: true, name: true },
      });

      if (supplier === null) {
        throw new PurchaseOrderError("not-found");
      }

      let total = new Prisma.Decimal(0);

      for (const line of input.lines) {
        const product = await tx.product.findUnique({
          where: { id: line.productId },
          select: { id: true, name: true, trackStock: true },
        });

        if (product === null) {
          throw new PurchaseOrderError("unknown-product");
        }

        if (!product.trackStock) {
          throw new PurchaseOrderError("stock-not-tracked");
        }

        // Somme **exacte** : le coût unitaire est un `Decimal`, la quantité
        // un `Float` de quantité (`RG-014`).
        total = total.plus(
          new Prisma.Decimal(line.unitCost).mul(new Prisma.Decimal(line.quantity)),
        );
      }

      const totalAmount = total.toDecimalPlaces(2);

      const created = await tx.purchaseOrder.create({
        data: {
          supplierId: supplier.id,
          totalAmount,
          paidAmount: new Prisma.Decimal(0),
          isFullyPaid: false,
          items: {
            create: input.lines.map((line) => ({
              productId: line.productId,
              quantity: line.quantity,
              unitCost: new Prisma.Decimal(line.unitCost),
            })),
          },
        },
        select: { id: true, createdAt: true },
      });

      const reference = await resolvePurchaseOrderReference(tx, created);

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.orderCreate,
          details: JSON.stringify({
            purchaseOrderId: created.id,
            purchaseOrderReference: reference,
            supplierId: supplier.id,
            supplierName: supplier.name,
            totalAmount: totalAmount.toString(),
            lineCount: input.lines.length,
          }),
        },
      });

      return { ...SUCCESS, targetId: created.id };
    });
  } catch (error) {
    if (error instanceof PurchaseOrderError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}

/**
 * Reçoit un bon de commande — `FCT-602`, `RG-001`, `RG-030`.
 *
 * ## La réception porte sur **l'intégralité** des lignes
 *
 * Le modèle `PurchaseOrderItem` ne porte **aucun** état de réception (§12 est
 * figé) : la réception est donc **globale**. Une réception **partielle** n'est
 * **pas supportée** — le bon est reçu en une seule fois, lot par lot.
 *
 * ## Ce que fait l'opération — **une seule transaction**
 *
 * - **un lot par ligne** est créé (numéro de lot + date de péremption fournis
 *   par l'opérateur), et **rattaché** au bon de commande
 *   (`ProductBatch.purchaseOrderId`) ;
 * - le stock de chaque produit est **incrémenté**, et les lots sont mis à
 *   jour : l'invariant « `Σ lots = currentStock` » (§14.5) est préservé par le
 *   cœur transactionnel de la réception de lot (lot d'ouverture compris) ;
 * - un mouvement `PURCHASE_IN` est écrit par ligne, **valorisé au coût
 *   unitaire de la ligne** ;
 * - le **solde du fournisseur** est **augmenté** du montant impayé du bon
 *   (`RG-030`) ;
 * - une entrée `AuditLog` `PURCHASE_ORDER_RECEIVE` est écrite.
 *
 * @param actor Auteur de l'action.
 * @param purchaseOrderId Identifiant du bon reçu.
 * @param lines Lot saisi pour chaque ligne du bon.
 * @returns Le résultat de l'opération.
 */
export async function receivePurchaseOrder(
  actor: PurchaseOrderActor,
  purchaseOrderId: string,
  lines: readonly PurchaseOrderReceiptLineInput[],
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        select: {
          id: true,
          createdAt: true,
          totalAmount: true,
          supplier: { select: { id: true, name: true } },
          items: {
            select: {
              id: true,
              productId: true,
              quantity: true,
              unitCost: true,
            },
          },
          batches: { select: { id: true } },
        },
      });

      if (order === null) {
        throw new PurchaseOrderError("not-found");
      }

      if (order.batches.length > 0) {
        throw new PurchaseOrderError("already-received");
      }

      if (lines.length !== order.items.length) {
        throw new PurchaseOrderError("invalid-line");
      }

      for (const [index, item] of order.items.entries()) {
        const line = lines[index];

        if (line === undefined) {
          throw new PurchaseOrderError("invalid-line");
        }

        try {
          await receiveBatch(tx, {
            productId: item.productId,
            quantity: item.quantity,
            batchNumber: line.batchNumber,
            expirationDate: line.expirationDate,
            openingExpirationDate: line.openingExpirationDate,
            reason: PURCHASE_ORDER_RECEIPT_REASON_CODE,
            actorId: actor.id,
            unitCost: item.unitCost,
            purchaseOrderId: order.id,
          });
        } catch (error) {
          throw toPurchaseOrderError(error);
        }
      }

      // Le stock est reçu, mais **non payé** : la dette du fournisseur
      // augmente du montant du bon (`RG-030`).
      await tx.supplier.update({
        where: { id: order.supplier.id },
        data: { unpaidBalance: { increment: order.totalAmount } },
      });

      const reference = await resolvePurchaseOrderReference(tx, order);

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.orderReceive,
          details: JSON.stringify({
            purchaseOrderId: order.id,
            purchaseOrderReference: reference,
            supplierId: order.supplier.id,
            supplierName: order.supplier.name,
            totalAmount: order.totalAmount.toString(),
            lineCount: order.items.length,
          }),
        },
      });

      return { ...SUCCESS, targetId: order.id };
    });
  } catch (error) {
    if (error instanceof PurchaseOrderError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}

/**
 * Paie un bon de commande — `FCT-603`, `RG-030`, `SEC-01`.
 *
 * ## Les paiements sont **échelonnés** — `FCT-603`
 *
 * Le montant est **libre** : il peut être inférieur au reste dû. Le
 * `paidAmount` est **cumulé**, `isFullyPaid` est **calculé** (jamais saisi à
 * la main), et le **solde du fournisseur** est **diminué** du montant payé.
 *
 * @param actor Auteur de l'action.
 * @param purchaseOrderId Identifiant du bon payé.
 * @param amount Montant payé (chaîne décimale exacte).
 * @returns Le résultat de l'opération.
 */
export async function payPurchaseOrder(
  actor: PurchaseOrderActor,
  purchaseOrderId: string,
  amount: string,
): Promise<PurchaseActionResult> {
  const payment = new Prisma.Decimal(amount);

  if (!payment.gt(0)) {
    return { ok: false, code: "invalid-amount", targetId: null };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        select: {
          id: true,
          createdAt: true,
          totalAmount: true,
          paidAmount: true,
          supplier: { select: { id: true, name: true, unpaidBalance: true } },
          batches: { select: { id: true } },
        },
      });

      if (order === null) {
        throw new PurchaseOrderError("not-found");
      }

      // Seule une **réception** crée une dette : un bon non reçu n'a pas
      // de stock livré, donc rien à payer (`RG-030`).
      if (order.batches.length === 0) {
        throw new PurchaseOrderError("not-received");
      }

      const remaining = order.totalAmount.minus(order.paidAmount);

      if (remaining.lte(0)) {
        throw new PurchaseOrderError("already-paid");
      }

      if (payment.gt(remaining)) {
        throw new PurchaseOrderError("amount-exceeds-balance");
      }

      if (payment.gt(order.supplier.unpaidBalance)) {
        throw new PurchaseOrderError("insufficient-supplier-balance");
      }

      const paidAmount = order.paidAmount.plus(payment).toDecimalPlaces(2);
      const isFullyPaid = paidAmount.gte(order.totalAmount);

      await tx.purchaseOrder.update({
        where: { id: order.id },
        data: { paidAmount, isFullyPaid },
      });

      // Décrémentation **conditionnelle** : le solde du fournisseur ne peut
      // pas devenir négatif.
      const balanceUpdate = await tx.supplier.updateMany({
        where: { id: order.supplier.id, unpaidBalance: { gte: payment } },
        data: { unpaidBalance: { decrement: payment } },
      });

      if (balanceUpdate.count === 0) {
        throw new PurchaseOrderError("insufficient-supplier-balance");
      }

      const balanceAfter = await tx.supplier.findUniqueOrThrow({
        where: { id: order.supplier.id },
        select: { unpaidBalance: true },
      });

      const reference = await resolvePurchaseOrderReference(tx, order);

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.payment,
          details: JSON.stringify({
            supplierId: order.supplier.id,
            supplierName: order.supplier.name,
            purchaseOrderId: order.id,
            purchaseOrderReference: reference,
            amount: payment.toDecimalPlaces(2).toString(),
            paidAmountAfter: paidAmount.toString(),
            remainingAmount: order.totalAmount
              .minus(paidAmount)
              .toDecimalPlaces(2)
              .toString(),
            supplierBalanceAfter: balanceAfter.unpaidBalance.toString(),
          }),
        },
      });

      return { ...SUCCESS, targetId: order.id };
    });
  } catch (error) {
    if (error instanceof PurchaseOrderError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}
