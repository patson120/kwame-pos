import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  SUPPLIER_AUDIT_ACTIONS,
  type PurchaseActionResult,
} from "@/lib/purchase-messages";
import { PURCHASE_ORDER_RECEIPT_REASON_CODE } from "@/lib/movement-types";
import type {
  PurchaseOrderLineView,
  PurchaseOrderListItem,
  PurchaseProductOption,
} from "@/lib/purchase-types";
import type { SupplierPaymentMethodValue } from "@/lib/supplier-debt-types";

import { BatchOperationError } from "../stock/batch-error";
import { receiveBatch } from "../stock/batches";

import type { PurchaseActor } from "./actor";
import { settleSupplierDebt } from "./debts";
import { PurchaseError, purchaseFailure, toPurchaseFailure } from "./error";
import type {
  PurchaseOrderFormInput,
  PurchaseOrderReceiptLineInput,
} from "./forms";
import {
  allocatePurchaseOrderReference,
  isPurchaseOrderReferenceConflict,
  MAX_REFERENCE_ALLOCATION_ATTEMPTS,
} from "./order-reference";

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
 * - la **réception ouvre la dette** du bon dans le grand livre
 *   (`SupplierDebt`), et le **règlement** passe par la primitive de règlement
 *   d'une dette (`FCT-603`) : le journal d'audit n'est plus qu'une **trace**
 *   (`SEC-01`).
 */

/** Réponse de succès. */
const SUCCESS = { ok: true, code: null } as const;

/**
 * Convertit une erreur du moteur de lots en erreur du module achats.
 *
 * @param error Erreur capturée.
 * @returns L'erreur achats correspondante.
 */
function toPurchaseOrderError(error: unknown): PurchaseError {
  if (error instanceof BatchOperationError) {
    switch (error.code) {
      case "not-found":
        return new PurchaseError("not-found");
      case "stock-not-tracked":
        return new PurchaseError("stock-not-tracked");
      case "invalid-quantity":
        return new PurchaseError("invalid-line");
      case "invalid-batch-number":
        return new PurchaseError("invalid-batch-number");
      case "invalid-expiration-date":
        return new PurchaseError("invalid-expiration-date");
      case "duplicate-batch":
        return new PurchaseError("duplicate-batch");
      case "missing-opening-expiration-date":
        return new PurchaseError("missing-opening-expiration-date");
      case "invalid-opening-expiration-date":
        return new PurchaseError("invalid-expiration-date");
      default:
        return new PurchaseError("unknown");
    }
  }

  return new PurchaseError("unknown");
}

/**
 * Liste les bons de commande — `FCT-602`.
 *
 * La référence affichée est **celle écrite à la création**
 * (`PurchaseOrder.reference`) : elle est **gelée** et ne peut plus diverger
 * du libellé d'une dette rattachée au bon.
 *
 * @returns Les bons de commande, du plus récent au plus ancien.
 */
export async function listPurchaseOrders(): Promise<
  readonly PurchaseOrderListItem[]
> {
  const rows = await prisma.purchaseOrder.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      reference: true,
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

  return rows.map((row) => {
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

    return {
      id: row.id,
      reference: row.reference,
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
 * Crée un bon de commande — `FCT-602`, `SEC-01`, `RG-001`.
 *
 * Le `totalAmount` est la **somme exacte** des lignes, calculée en `Decimal` :
 * aucune ligne ne transite par un `Float` (`RG-014`). Le `paidAmount` démarre
 * à **zéro** et le bon est marqué **impayé** : le solde du fournisseur n'est
 * modifié qu'à la **réception** (stock reçu, non payé).
 *
 * ## La référence est **écrite** dans la transaction
 *
 * La référence (`CMD-AAAA-MM-JJ-NNN`) est allouée **au moment de la
 * création**, dans la **même transaction** que le bon, ses lignes et la trace
 * d'audit (`RG-001`) : elle est donc **gelée** dès la création et ne peut
 * plus diverger du libellé d'une dette rattachée au bon.
 *
 * ## La concurrence est arbitrée par la **base**
 *
 * Deux créations simultanées peuvent calculer le **même** rang : l'index
 * unique tranche, et l'opération est **reprise** avec le rang suivant (borné
 * par {@link MAX_REFERENCE_ALLOCATION_ATTEMPTS}). Au-delà de cette borne, la
 * création est refusée par un **code d'erreur applicatif** — jamais par une
 * exception brute.
 *
 * @param actor Auteur de l'action.
 * @param input Données normalisées du bon de commande.
 * @returns Le résultat de l'opération.
 */
export async function createPurchaseOrder(
  actor: PurchaseActor,
  input: PurchaseOrderFormInput,
): Promise<PurchaseActionResult> {
  if (input.lines.length === 0) {
    return purchaseFailure("empty-lines");
  }

  // Instant de création : il détermine le **jour d'affaires** de la
  // référence. Il est **écrit** avec le bon, pour que la date de création et
  // la référence portent **le même jour**.
  const createdAt = new Date();

  // Rang minimal acceptable pour le jour : il est porté au rang suivant
  // après chaque conflit d'unicité, pour que la reprise prenne le **plus
  // petit rang libre** (aucun saut de valeur inutile).
  let minimumSequence = 1;

  // Rang effectivement tenté : il permet de reprendre au rang suivant après
  // un conflit d'unicité.
  let attemptedSequence = 1;

  for (
    let attempt = 0;
    attempt < MAX_REFERENCE_ALLOCATION_ATTEMPTS;
    attempt += 1
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.findUnique({
          where: { id: input.supplierId },
          select: { id: true, name: true },
        });

        if (supplier === null) {
          throw new PurchaseError("not-found");
        }

        let total = new Prisma.Decimal(0);

        for (const line of input.lines) {
          const product = await tx.product.findUnique({
            where: { id: line.productId },
            select: { id: true, name: true, trackStock: true },
          });

          if (product === null) {
            throw new PurchaseError("unknown-product");
          }

          if (!product.trackStock) {
            throw new PurchaseError("stock-not-tracked");
          }

          // Somme **exacte** : le coût unitaire est un `Decimal`, la quantité
          // un `Float` de quantité (`RG-014`).
          total = total.plus(
            new Prisma.Decimal(line.unitCost).mul(
              new Prisma.Decimal(line.quantity),
            ),
          );
        }

        const totalAmount = total.toDecimalPlaces(2);

        // La référence est **allouée** dans la transaction du bon : elle
        // est donc écrite avec lui, et gelée dès la création.
        const allocation = await allocatePurchaseOrderReference(
          tx,
          createdAt,
          minimumSequence,
        );

        attemptedSequence = allocation.sequence;

        const created = await tx.purchaseOrder.create({
          data: {
            supplierId: supplier.id,
            reference: allocation.reference,
            createdAt,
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
          select: { id: true, reference: true },
        });

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: SUPPLIER_AUDIT_ACTIONS.orderCreate,
            details: JSON.stringify({
              purchaseOrderId: created.id,
              purchaseOrderReference: created.reference,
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
      if (isPurchaseOrderReferenceConflict(error)) {
        // Conflit d'unicité sur la référence : la transaction est annulée
        // (le bon n'existe donc pas), et l'opération est **reprise** avec le
        // rang suivant.
        minimumSequence = attemptedSequence + 1;
        continue;
      }

      return toPurchaseFailure(error);
    }
  }

  // La contention sur le rang du jour n'a pas pu être levée : la création
  // est refusée par un **code applicatif** traduit, jamais par une
  // exception brute.
  return purchaseFailure("reference-unavailable");
}

/**
 * Reçoit un bon de commande — `FCT-602`, `FCT-603`, `RG-001`, `RG-030`.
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
 * - une **dette** `SupplierDebt` est **ouverte** pour le bon (`FCT-603`) :
 *   elle porte le montant du bon, son libellé est la **référence** du bon et
 *   son statut est `PENDING` ;
 * - le **solde du fournisseur** (agrégat) est **augmenté** du montant du bon
 *   (`RG-030`) ;
 * - une entrée `AuditLog` `PURCHASE_ORDER_RECEIVE` est écrite.
 *
 * ## La réception est **idempotente**
 *
 * Une réception est refusée si le bon porte déjà des lots **ou** si une
 * dette existe déjà pour ce bon : le grand livre ne peut donc jamais porter
 * deux dettes pour un même bon.
 *
 * @param actor Auteur de l'action.
 * @param purchaseOrderId Identifiant du bon reçu.
 * @param lines Lot saisi pour chaque ligne du bon.
 * @returns Le résultat de l'opération.
 */
export async function receivePurchaseOrder(
  actor: PurchaseActor,
  purchaseOrderId: string,
  lines: readonly PurchaseOrderReceiptLineInput[],
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        select: {
          id: true,
          reference: true,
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
        throw new PurchaseError("not-found");
      }

      if (order.batches.length > 0) {
        throw new PurchaseError("already-received");
      }

      if (lines.length !== order.items.length) {
        throw new PurchaseError("invalid-line");
      }

      for (const [index, item] of order.items.entries()) {
        const line = lines[index];

        if (line === undefined) {
          throw new PurchaseError("invalid-line");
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

      // **Garde-fou d'idempotence** : un bon ne porte qu'une dette.
      const existingDebt = await tx.supplierDebt.findUnique({
        where: { purchaseOrderId: order.id },
        select: { id: true },
      });

      if (existingDebt !== null) {
        throw new PurchaseError("already-received");
      }

      // La réception **ouvre la dette** du bon dans le grand livre : son
      // libellé est la **reference ecrite** du bon (`PurchaseOrder.reference`),
      // jamais une valeur recalculee.
      await tx.supplierDebt.create({
        data: {
          supplierId: order.supplier.id,
          purchaseOrderId: order.id,
          label: order.reference,
          totalAmount: order.totalAmount,
          paidAmount: new Prisma.Decimal(0),
          status: "PENDING",
        },
      });

      // Le stock est reçu, mais **non payé** : la dette du fournisseur
      // augmente du montant du bon (`RG-030`).
      await tx.supplier.update({
        where: { id: order.supplier.id },
        data: { unpaidBalance: { increment: order.totalAmount } },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.orderReceive,
          details: JSON.stringify({
            purchaseOrderId: order.id,
            purchaseOrderReference: order.reference,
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
    return toPurchaseFailure(error);
  }
}

/**
 * Paie un bon de commande — `FCT-603`, `RG-030`, `SEC-01`.
 *
 * ## Le paiement d'un bon est un **cas particulier** du règlement d'une dette
 *
 * Le flux « payer un bon de commande » **continue de fonctionner** : il
 * résout la dette du bon dans le grand livre, puis appelle la **primitive**
 * de règlement (`settleSupplierDebt`). Les paiements restent **échelonnés** :
 * le montant est libre, mais borné au reste dû de la dette.
 *
 * @param actor Auteur de l'action.
 * @param purchaseOrderId Identifiant du bon payé.
 * @param amount Montant payé (chaîne décimale exacte).
 * @param method Mode de règlement (liste blanche fournisseurs).
 * @param reference Référence de la transaction (`null` pour un règlement en
 *                  espèces).
 * @returns Le résultat de l'opération.
 */
export async function payPurchaseOrder(
  actor: PurchaseActor,
  purchaseOrderId: string,
  amount: string,
  method: SupplierPaymentMethodValue = "CASH",
  reference: string | null = null,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          batches: { select: { id: true } },
        },
      });

      if (order === null) {
        throw new PurchaseError("not-found");
      }

      // Seule une **réception** crée une dette : un bon non reçu n'a pas
      // de stock livré, donc rien à payer (`RG-030`).
      if (order.batches.length === 0) {
        throw new PurchaseError("not-received");
      }

      if (order.paidAmount.gte(order.totalAmount)) {
        throw new PurchaseError("already-paid");
      }

      const debt = await tx.supplierDebt.findUnique({
        where: { purchaseOrderId: order.id },
        select: { id: true },
      });

      if (debt === null) {
        throw new PurchaseError("debt-not-found");
      }

      const settlement = await settleSupplierDebt(tx, actor, {
        debtId: debt.id,
        amount,
        method,
        reference,
      });

      // La cible du résultat reste le **bon de commande** : c'est lui que
      // l'opérateur a réglé.
      return settlement.ok ? { ...settlement, targetId: order.id } : settlement;
    });
  } catch (error) {
    return toPurchaseFailure(error);
  }
}
