import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  SUPPLIER_AUDIT_ACTIONS,
  type PurchaseActionResult,
} from "@/lib/purchase-messages";
import type { SupplierListItem } from "@/lib/purchase-types";

import type { PurchaseActor } from "./actor";
import {
  computeSupplierDebtStatus,
  OPENING_DEBT_LABEL,
  readSupplierDebtSnapshot,
  readSupplierDebtSnapshots,
} from "./debts";
import { PurchaseError, toPurchaseFailure } from "./error";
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
 * - le **solde impayé** `Supplier.unpaidBalance` est l'**agrégat** de la dette
 *   du fournisseur : il est vérifiable contre le grand livre
 *   `SupplierDebt`, et il est modifié par les flux de bons de commande et de
 *   règlement.
 *
 * ## Le solde d'ouverture est la seule dette **modifiable** — `FCT-603`
 *
 * Le formulaire fournisseur saisit le **solde impayé total**. La variation
 * est **absorbée par la dette d'ouverture** (la dette du grand livre qui
 * n'est adossée à aucun bon de commande) : les dettes de bons de commande ne
 * sont **jamais** modifiées par ce formulaire. Un nouveau total d'ouverture
 * **inférieur** au montant déjà réglé est **refusé**
 * (`opening-below-paid`) : l'invariant du grand livre tient toujours.
 */

/** Réponse de succès. */
const SUCCESS = { ok: true, code: null } as const;

/**
 * Vérifie qu'un nom de fournisseur est libre — `FCT-601`.
 *
 * @param tx Client de transaction Prisma.
 * @param name Nom du fournisseur.
 * @param excludeId Identifiant du fournisseur en cours de modification
 *                   (exclu de la recherche).
 * @throws PurchaseError si le nom est déjà pris.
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
    throw new PurchaseError("duplicate-supplier");
  }
}

/**
 * Liste les fournisseurs et leur position — `FCT-601`, `FCT-603`.
 *
 * La position dans le grand livre (dettes de bons, dette d'ouverture) provient
 * du modèle `SupplierDebt` : elle n'est plus **reconstituée** à partir des
 * bons de commande.
 *
 * @returns Les fournisseurs, triés par nom.
 */
export async function listSuppliers(): Promise<readonly SupplierListItem[]> {
  const [rows, snapshots] = await Promise.all([
    prisma.supplier.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        company: true,
        address: true,
        unpaidBalance: true,
        _count: { select: { purchaseOrders: true } },
      },
    }),
    readSupplierDebtSnapshots(prisma),
  ]);

  return rows.map((row) => {
    const snapshot = snapshots.get(row.id);

    const unpaidOrderCount =
      snapshot?.debts.filter(
        (debt) => debt.purchaseOrderId !== null && debt.remainingAmount.gt(0),
      ).length ?? 0;

    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      company: row.company,
      address: row.address,
      balance: row.unpaidBalance.toDecimalPlaces(2).toString(),
      orderCount: row._count.purchaseOrders,
      unpaidOrderCount,
      unpaidOrderTotal: (snapshot?.orderDebtTotal ?? new Prisma.Decimal(0))
        .toString(),
      openingBalance: (snapshot?.openingDebtTotal ?? new Prisma.Decimal(0))
        .toString(),
    };
  });
}

/**
 * Crée un fournisseur — `FCT-601`, `FCT-603`, `SEC-01`.
 *
 * Le **solde d'ouverture** saisi est porté par une **dette d'ouverture** du
 * grand livre (`SupplierDebt` sans bon de commande) : l'agrégat
 * `Supplier.unpaidBalance` est donc **exactement** la somme des dettes
 * ouvertes du fournisseur, dès la création.
 *
 * @param actor Auteur de l'action.
 * @param input Données normalisées du fournisseur.
 * @returns Le résultat de l'opération.
 */
export async function createSupplier(
  actor: PurchaseActor,
  input: SupplierFormInput,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertSupplierNameIsFree(tx, input.name, null);

      const balance = new Prisma.Decimal(input.unpaidBalance).toDecimalPlaces(2);

      const created = await tx.supplier.create({
        data: {
          name: input.name,
          phone: input.phone,
          company: input.company,
          address: input.address,
          unpaidBalance: balance,
        },
        select: { id: true },
      });

      if (balance.gt(0)) {
        await tx.supplierDebt.create({
          data: {
            supplierId: created.id,
            purchaseOrderId: null,
            label: OPENING_DEBT_LABEL,
            totalAmount: balance,
            paidAmount: new Prisma.Decimal(0),
            status: "PENDING",
          },
        });
      }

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
            unpaidBalance: balance.toString(),
          }),
        },
      });

      return { ...SUCCESS, targetId: created.id };
    });
  } catch (error) {
    return toPurchaseFailure(error);
  }
}

/**
 * Modifie un fournisseur — `FCT-601`, `FCT-603`, `SEC-01`.
 *
 * ## Ce que fait la variation du solde impayé
 *
 * Le champ saisi est le **solde impayé total** du fournisseur : il est
 * l'**agrégat** de la dette. La variation est **absorbée par la dette
 * d'ouverture** du grand livre :
 *
 * - le **reste dû** de la dette d'ouverture devient la différence entre le
 *   nouveau solde impayé et le reste dû des dettes de bons de commande ;
 * - le **total** de la dette d'ouverture est ce reste dû **augmenté** du
 *   montant déjà réglé : les règlements enregistrés ne sont jamais effacés ;
 * - les dettes **adossées à un bon de commande** ne sont **jamais** modifiées ;
 * - un reste dû d'ouverture **inférieur** au montant déjà réglé est
 *   **refusé** (`opening-below-paid`) ;
 * - une dette d'ouverture **inexistante** est **créée** si le nouveau solde
 *   laisse un reste dû positif, et **supprimée** si ce reste dû est nul et
 *   qu'elle ne porte **aucun** règlement.
 *
 * L'agrégat et le grand livre restent donc **exactement** réconciliés après
 * chaque enregistrement (`FCT-603`).
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du fournisseur modifié.
 * @param input Données normalisées du fournisseur.
 * @returns Le résultat de l'opération.
 */
export async function updateSupplier(
  actor: PurchaseActor,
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
        throw new PurchaseError("not-found");
      }

      await assertSupplierNameIsFree(tx, input.name, id);

      const nextBalance = new Prisma.Decimal(input.unpaidBalance).toDecimalPlaces(2);
      const snapshot = await readSupplierDebtSnapshot(tx, id);

      // **Invariant de cohérence de la dette** (`FCT-603`) : le solde du
      // fournisseur ne peut pas être inférieur au reste dû porté par les
      // dettes adossées aux bons de commande **reçus** — sinon la dette
      // affichée serait incohérente avec le détail des commandes.
      if (nextBalance.lt(snapshot.orderDebtTotal)) {
        throw new PurchaseError("balance-below-orders");
      }

      // La dette d'ouverture **absorbe la variation** : elle porte la part du
      // solde impayé qui n'est adossée à aucun bon de commande. Le reste dû
      // de la dette d'ouverture devient donc la différence entre le nouveau
      // solde impayé et le reste dû des dettes de bons.
      const nextOpeningRemaining = nextBalance
        .minus(snapshot.orderDebtTotal)
        .toDecimalPlaces(2);

      const openingPaidAmount =
        snapshot.openingDebt?.paidAmount ?? new Prisma.Decimal(0);

      // Le reste dû de la dette d'ouverture ne peut pas devenir **inférieur
      // au montant déjà réglé** sur cette dette : le grand livre resterait
      // incohérent (`opening-below-paid`).
      if (nextOpeningRemaining.lt(openingPaidAmount)) {
        throw new PurchaseError("opening-below-paid");
      }

      // Le **total** de la dette d'ouverture = reste dû + montant déjà réglé :
      // les règlements déjà enregistrés ne sont jamais effacés.
      const nextOpeningTotal = nextOpeningRemaining
        .plus(openingPaidAmount)
        .toDecimalPlaces(2);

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

      const openingDebtBefore = snapshot.openingDebt?.totalAmount ?? null;

      if (snapshot.openingDebt !== null) {
        if (nextOpeningTotal.lte(0) && openingPaidAmount.lte(0)) {
          // La dette d'ouverture ne porte **aucun** règlement : elle
          // disparaît avec le solde qu'elle portait.
          await tx.supplierDebt.delete({ where: { id: snapshot.openingDebt.id } });
        } else {
          await tx.supplierDebt.update({
            where: { id: snapshot.openingDebt.id },
            data: {
              totalAmount: nextOpeningTotal,
              status: computeSupplierDebtStatus(
                nextOpeningTotal,
                openingPaidAmount,
              ),
            },
          });
        }
      } else if (nextOpeningRemaining.gt(0)) {
        await tx.supplierDebt.create({
          data: {
            supplierId: id,
            purchaseOrderId: null,
            label: OPENING_DEBT_LABEL,
            totalAmount: nextOpeningRemaining,
            paidAmount: new Prisma.Decimal(0),
            status: "PENDING",
          },
        });
      }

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
              openingDebtBefore:
                openingDebtBefore === null ? null : openingDebtBefore.toString(),
              openingDebtAfter: nextOpeningTotal.toString(),
            }),
          },
        });
      }

      return { ...SUCCESS, targetId: id };
    });
  } catch (error) {
    return toPurchaseFailure(error);
  }
}

/**
 * Supprime un fournisseur — `FCT-601`, `FCT-603`, `SEC-01`.
 *
 * ## Suppression refusée dès qu'un historique existe
 *
 * La suppression est **physique** : elle est refusée si le fournisseur porte
 * des **bons de commande** (la traçabilité des achats et des dettes serait
 * rompue — `FCT-602`, `FCT-603`), s'il est rattaché à des **produits** (le
 * lien produit → fournisseur serait rompu — `FCT-502`), s'il porte une
 * **dette non soldée** (`FCT-603`, `RG-030`) ou s'il porte un **historique
 * de dettes** (même soldées : la traçabilité des règlements serait rompue).
 *
 * @param actor Auteur de l'action.
 * @param id Identifiant du fournisseur supprimé.
 * @returns Le résultat de l'opération.
 */
export async function deleteSupplier(
  actor: PurchaseActor,
  id: string,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.supplier.findUnique({
        where: { id },
        select: { id: true, name: true, unpaidBalance: true },
      });

      if (existing === null) {
        throw new PurchaseError("not-found");
      }

      const [orderCount, productCount, debtCount] = await Promise.all([
        tx.purchaseOrder.count({ where: { supplierId: id } }),
        tx.product.count({ where: { supplierId: id } }),
        tx.supplierDebt.count({ where: { supplierId: id } }),
      ]);

      if (orderCount > 0) {
        throw new PurchaseError("has-purchase-orders");
      }

      if (productCount > 0) {
        throw new PurchaseError("has-products");
      }

      // Une dette non soldée ne peut pas disparaître avec le fournisseur
      // (`FCT-603`, `RG-030`).
      if (existing.unpaidBalance.gt(0)) {
        throw new PurchaseError("has-outstanding-debt");
      }

      // Même soldée, une dette est un **historique** : elle porte la
      // traçabilité des règlements et interdit la suppression.
      if (debtCount > 0) {
        throw new PurchaseError("has-debt-history");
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
    return toPurchaseFailure(error);
  }
}
