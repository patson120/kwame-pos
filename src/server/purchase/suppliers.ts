import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  SUPPLIER_AUDIT_ACTIONS,
  type PurchaseActionResult,
  type PurchaseErrorCode,
} from "@/lib/purchase-messages";
import type { SupplierListItem } from "@/lib/purchase-types";

import { computeSupplierDebtLedgers, computeUnpaidOrderTotal } from "./debts";
import type { SupplierFormInput } from "./forms";

/**
 * Service des **fournisseurs** — `FCT-601`, `FCT-602`, `FCT-603`, `RG-030`,
 * `SEC-01`.
 *
 * ## Règles d'architecture
 *
 * - **Toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - chaque écriture métier et son entrée de journal sont **atomiques** : elles
 *   partagent la même transaction Prisma (`SEC-01`) ;
 * - les montants sont manipulés en `Decimal` : **jamais** de `Float`
 *   (`RG-014`) ;
 * - le **solde impayé** est la **source de vérité** de la dette du
 *   fournisseur (`RG-030`) : il est mis à jour par les flux de bons de commande
 *   et de paiement, et toute **variation manuelle** est tracée par une entrée
 *   `SUPPLIER_BALANCE_UPDATE` dédiée.
 */

/**
 * Auteur d'une action sur les fournisseurs.
 */
export interface SupplierActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Erreur métier du module fournisseurs.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération.
 */
class PurchaseOperationError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: PurchaseErrorCode) {
    super(code);
    this.name = "PurchaseOperationError";
  }
}

/** Réponse de succès. */
const SUCCESS = { ok: true, code: null } as const;

/**
 * Vérifie qu'un nom de fournisseur est libre — `FCT-601`.
 *
 * @param tx Client de transaction Prisma.
 * @param name Nom du fournisseur.
 * @param excludeId Identifiant du fournisseur en cours de modification
 *                   (exclu de la recherche).
 * @throws PurchaseOperationError si le nom est déjà pris.
 */
async function assertSupplierNameIsFree(
  tx: Prisma.TransactionClient,
  name: string,
  excludeId: string | null,
): Promise<void> {
  const existing = await tx.supplier.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(excludeId === null ? {} : { id: { not: excludeId } }),
    },
    select: { id: true },
  });

  if (existing !== null) {
    throw new PurchaseOperationError("duplicate-supplier");
  }
}

/**
 * Liste les fournisseurs et leur position — `FCT-601`, `FCT-603`.
 *
 * @returns Les fournisseurs, triés par nom.
 */
export async function listSuppliers(): Promise<readonly SupplierListItem[]> {
  const [rows, ledgers] = await Promise.all([
    prisma.supplier.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        company: true,
        address: true,
        unpaidBalance: true,
        purchaseOrders: {
          where: { batches: { some: {} } },
          select: { totalAmount: true, paidAmount: true },
        },
        _count: { select: { purchaseOrders: true } },
      },
    }),
    computeSupplierDebtLedgers(prisma),
  ]);

  const ledgerBySupplier = new Map(
    ledgers.map((ledger) => [ledger.supplierId, ledger]),
  );

  return rows.map((row) => {
    const remaining = row.purchaseOrders.map(
      (order) => order.totalAmount.minus(order.paidAmount),
    );

    const unpaid = remaining.filter((amount) => amount.gt(0));

    const unpaidOrderTotal = unpaid
      .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
      .toDecimalPlaces(2);

    const ledger = ledgerBySupplier.get(row.id);

    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      company: row.company,
      address: row.address,
      balance: row.unpaidBalance.toDecimalPlaces(2).toString(),
      orderCount: row._count.purchaseOrders,
      unpaidOrderCount: unpaid.length,
      unpaidOrderTotal: unpaidOrderTotal.toString(),
      openingBalance: (ledger?.openingBalance ?? new Prisma.Decimal(0))
        .toString(),
    };
  });
}

/**
 * Crée un fournisseur — `FCT-601`, `SEC-01`.
 *
 * @param actor Auteur de l'action.
 * @param input Données normalisées du fournisseur.
 * @returns Le résultat de l'opération.
 */
export async function createSupplier(
  actor: SupplierActor,
  input: SupplierFormInput,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertSupplierNameIsFree(tx, input.name, null);

      const created = await tx.supplier.create({
        data: {
          name: input.name,
          phone: input.phone,
          company: input.company,
          address: input.address,
          unpaidBalance: new Prisma.Decimal(input.unpaidBalance),
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.create,
          details: JSON.stringify({
            supplierId: created.id,
            supplierName: input.name,
            phone: input.phone,
            company: input.company,
            address: input.address,
            unpaidBalance: input.unpaidBalance,
          }),
        },
      });

      return { ...SUCCESS, targetId: created.id };
    });
  } catch (error) {
    if (error instanceof PurchaseOperationError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}

/**
 * Modifie un fournisseur — `FCT-601`, `SEC-01`.
 *
 * - les **coordonnées** modifiées sont tracées par une entrée
 *   `SUPPLIER_UPDATE` ;
 * - une **variation manuelle du solde** est tracée par une entrée
 *   `SUPPLIER_BALANCE_UPDATE` **distincte**, qui porte l'ancien et le
 *   nouveau solde.
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du fournisseur modifié.
 * @param input Données normalisées du fournisseur.
 * @returns Le résultat de l'opération.
 */
export async function updateSupplier(
  actor: SupplierActor,
  id: string,
  input: SupplierFormInput,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.supplier.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          phone: true,
          company: true,
          address: true,
          unpaidBalance: true,
        },
      });

      if (existing === null) {
        throw new PurchaseOperationError("not-found");
      }

      await assertSupplierNameIsFree(tx, input.name, id);

      const nextBalance = new Prisma.Decimal(input.unpaidBalance);

      // **Invariant de cohérence de la dette** (`FCT-603`) : le solde du
      // fournisseur ne peut pas être inférieur au reste dû porté par ses bons
      // de commande **reçus** — sinon la dette affichée serait incohérente
      // avec le détail des commandes.
      const unpaidOrderTotal = await computeUnpaidOrderTotal(tx, id);

      if (nextBalance.lt(unpaidOrderTotal)) {
        throw new PurchaseOperationError("balance-below-orders");
      }

      await tx.supplier.update({
        where: { id },
        data: {
          name: input.name,
          phone: input.phone,
          company: input.company,
          address: input.address,
          unpaidBalance: nextBalance,
        },
      });

      const changedFields: string[] = [];

      if (existing.name !== input.name) {
        changedFields.push("name");
      }

      if (existing.phone !== input.phone) {
        changedFields.push("phone");
      }

      if (existing.company !== input.company) {
        changedFields.push("company");
      }

      if (existing.address !== input.address) {
        changedFields.push("address");
      }

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.update,
          details: JSON.stringify({
            supplierId: id,
            supplierName: input.name,
            changedFields,
          }),
        },
      });

      if (!existing.unpaidBalance.equals(nextBalance)) {
        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: SUPPLIER_AUDIT_ACTIONS.balanceUpdate,
            details: JSON.stringify({
              supplierId: id,
              supplierName: input.name,
              from: existing.unpaidBalance.toString(),
              to: nextBalance.toString(),
              source: "MANUAL",
            }),
          },
        });
      }

      return { ...SUCCESS, targetId: id };
    });
  } catch (error) {
    if (error instanceof PurchaseOperationError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}

/**
 * Supprime un fournisseur — `FCT-601`, `SEC-01`.
 *
 * ## Suppression refusée dès qu'un historique existe
 *
 * La suppression est **physique** : elle est refusée si le fournisseur porte
 * des **bons de commande** (la traçabilité des achats et des dettes serait
 * rompue — `FCT-602`, `FCT-603`) ou s'il est rattaché à des **produits** (le
 * lien produit → fournisseur serait rompu — `FCT-502`).
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du fournisseur supprimé.
 * @returns Le résultat de l'opération.
 */
export async function deleteSupplier(
  actor: SupplierActor,
  id: string,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.supplier.findUnique({
        where: { id },
        select: { id: true, name: true, unpaidBalance: true },
      });

      if (existing === null) {
        throw new PurchaseOperationError("not-found");
      }

      const [orderCount, productCount] = await Promise.all([
        tx.purchaseOrder.count({ where: { supplierId: id } }),
        tx.product.count({ where: { supplierId: id } }),
      ]);

      if (orderCount > 0) {
        throw new PurchaseOperationError("has-purchase-orders");
      }

      if (productCount > 0) {
        throw new PurchaseOperationError("has-products");
      }

      // Une dette non soldée ne peut pas disparaître avec le fournisseur
      // (`FCT-603`, `RG-030`).
      if (existing.unpaidBalance.gt(0)) {
        throw new PurchaseOperationError("has-outstanding-debt");
      }

      await tx.supplier.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: SUPPLIER_AUDIT_ACTIONS.delete,
          details: JSON.stringify({
            supplierId: existing.id,
            supplierName: existing.name,
          }),
        },
      });

      return { ...SUCCESS, targetId: id };
    });
  } catch (error) {
    if (error instanceof PurchaseOperationError) {
      return { ok: false, code: error.code, targetId: null };
    }

    return { ok: false, code: "unknown", targetId: null };
  }
}
