import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  SUPPLIER_AUDIT_ACTIONS,
  type PurchaseActionResult,
} from "@/lib/purchase-messages";
import type {
  SupplierDebtsResult,
  SupplierDebtTotals,
} from "@/lib/purchase-types";
import {
  isSupplierPaymentMethod,
  type SupplierDebtDetail,
  type SupplierDebtPaymentView,
  type SupplierDebtStatusValue,
  type SupplierPaymentMethodValue,
} from "@/lib/supplier-debt-types";

import type { PurchaseActor } from "./actor";
import { PurchaseError, purchaseFailure, toPurchaseFailure } from "./error";

/**
 * Grand livre des **dettes fournisseurs** — `FCT-603`, `RG-030`, `SEC-01`.
 *
 * ## Le journal d'audit n'est plus un support métier
 *
 * Depuis l'amendement CDC v2.7 (schéma Prisma v2.5), le support des dettes
 * et des règlements fournisseurs est le **modèle dédié**
 * `SupplierDebt` / `SupplierDebtPayment` :
 *
 * - `SupplierDebt` est une **dette** : son montant, son montant réglé, son
 *   statut et son **rattachement** au bon de commande (ou son caractère de
 *   dette d'ouverture) ;
 * - `SupplierDebtPayment` est un **règlement** : son montant, son **mode** et
 *   sa **référence** ;
 * - `Supplier.unpaidBalance` reste l'**agrégat** affiché : il est **exactement**
 *   la somme des restes dus des dettes ouvertes du fournisseur.
 *
 * Le journal `AuditLog` conserve la **trace** de l'action `SUPPLIER_PAYMENT`
 * (`SEC-01`) : il n'est **plus** lu pour reconstituer l'historique des
 * paiements, et aucune entrée n'y est modifiée ni supprimée.
 *
 * ## La séparation avec les dettes **clients** est **stricte** — `RG-030`
 *
 * Cette vue ne lit que les modèles `Supplier`, `PurchaseOrder`,
 * `SupplierDebt` et `SupplierDebtPayment`. **Aucune** donnée du modèle
 * `Debt` — qui porte les dettes **clients** — n'est lue, affichée ni agrégée
 * ici : les deux dettes sont distinctes par construction, et pas seulement
 * par le libellé affiché.
 */

/**
 * Libellé de la **dette d'ouverture** d'un fournisseur.
 *
 * Une dette d'ouverture est une dette **sans bon de commande**
 * (`purchaseOrderId` nul) : elle porte la dette déjà acquise à l'ouverture,
 * et le seul montant que l'opérateur peut modifier (formulaire fournisseur).
 */
export const OPENING_DEBT_LABEL = "Solde d'ouverture";

/**
 * Lecteur minimal du grand livre — il accepte aussi bien une transaction que
 * le client Prisma global.
 */
export type SupplierDebtReader = Pick<
  Prisma.TransactionClient,
  "supplierDebt" | "supplierDebtPayment"
>;

/**
 * Dette d'un fournisseur, lue dans le grand livre.
 */
export interface SupplierDebtSnapshotEntry {
  /** Identifiant de la dette (`SupplierDebt.id`). */
  readonly id: string;
  /** Identifiant du bon de commande (`null` pour une dette d'ouverture). */
  readonly purchaseOrderId: string | null;
  /** Libellé de la dette. */
  readonly label: string;
  /** Montant total de la dette. */
  readonly totalAmount: Prisma.Decimal;
  /** Montant déjà réglé. */
  readonly paidAmount: Prisma.Decimal;
  /** Reste dû (`totalAmount − paidAmount`). */
  readonly remainingAmount: Prisma.Decimal;
  /** Statut de la dette. */
  readonly status: SupplierDebtStatusValue;
}

/**
 * Situation d'un fournisseur dans le grand livre — `FCT-603`.
 */
export interface SupplierDebtSnapshot {
  /** Toutes les dettes du fournisseur (ouvertes et soldées). */
  readonly debts: readonly SupplierDebtSnapshotEntry[];
  /** Dette d'ouverture (`null` si le fournisseur n'en porte pas). */
  readonly openingDebt: SupplierDebtSnapshotEntry | null;
  /** Somme des restes dus des dettes **adossées à un bon de commande**. */
  readonly orderDebtTotal: Prisma.Decimal;
  /** Somme des restes dus des dettes **d'ouverture**. */
  readonly openingDebtTotal: Prisma.Decimal;
}

/**
 * Calcule le statut d'une dette à partir de son montant total et de son
 * montant réglé — `FCT-603`.
 *
 * @param totalAmount Montant total de la dette.
 * @param paidAmount Montant déjà réglé.
 * @returns Le statut recalculé (`PENDING`, `PARTIAL` ou `PAID`).
 */
export function computeSupplierDebtStatus(
  totalAmount: Prisma.Decimal,
  paidAmount: Prisma.Decimal,
): SupplierDebtStatusValue {
  if (paidAmount.gte(totalAmount)) {
    return "PAID";
  }

  if (paidAmount.gt(0)) {
    return "PARTIAL";
  }

  return "PENDING";
}

/**
 * Regroupe les dettes lues dans le grand livre par fournisseur.
 *
 * @param debts Dettes lues (tous fournisseurs confondus).
 * @returns La situation de chaque fournisseur.
 */
function groupSnapshots(
  debts: readonly {
    readonly id: string;
    readonly supplierId: string;
    readonly purchaseOrderId: string | null;
    readonly label: string;
    readonly totalAmount: Prisma.Decimal;
    readonly paidAmount: Prisma.Decimal;
    readonly status: SupplierDebtStatusValue;
  }[],
): Map<string, SupplierDebtSnapshot> {
  const bySupplier = new Map<
    string,
    {
      readonly id: string;
      readonly purchaseOrderId: string | null;
      readonly label: string;
      readonly totalAmount: Prisma.Decimal;
      readonly paidAmount: Prisma.Decimal;
      readonly status: SupplierDebtStatusValue;
    }[]
  >();

  for (const debt of debts) {
    const existing = bySupplier.get(debt.supplierId) ?? [];
    existing.push(debt);
    bySupplier.set(debt.supplierId, existing);
  }

  const snapshots = new Map<string, SupplierDebtSnapshot>();

  for (const [supplierId, rows] of bySupplier) {
    snapshots.set(supplierId, buildSnapshot(rows));
  }

  return snapshots;
}

/**
 * Construit la situation d'un fournisseur à partir de ses dettes.
 *
 * @param rows Dettes du fournisseur.
 * @returns La situation du fournisseur dans le grand livre.
 */
function buildSnapshot(
  rows: readonly {
    readonly id: string;
    readonly purchaseOrderId: string | null;
    readonly label: string;
    readonly totalAmount: Prisma.Decimal;
    readonly paidAmount: Prisma.Decimal;
    readonly status: SupplierDebtStatusValue;
  }[],
): SupplierDebtSnapshot {
  const debts: SupplierDebtSnapshotEntry[] = rows.map((row) => {
    const totalAmount = row.totalAmount.toDecimalPlaces(2);
    const paidAmount = row.paidAmount.toDecimalPlaces(2);

    return {
      id: row.id,
      purchaseOrderId: row.purchaseOrderId,
      label: row.label,
      totalAmount,
      paidAmount,
      remainingAmount: totalAmount.minus(paidAmount).toDecimalPlaces(2),
      status: row.status,
    };
  });

  const openDebts = debts.filter((debt) => debt.remainingAmount.gt(0));

  const orderDebtTotal = openDebts
    .filter((debt) => debt.purchaseOrderId !== null)
    .reduce(
      (total, debt) => total.plus(debt.remainingAmount),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const openingDebtTotal = openDebts
    .filter((debt) => debt.purchaseOrderId === null)
    .reduce(
      (total, debt) => total.plus(debt.remainingAmount),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const openingDebt = debts.find((debt) => debt.purchaseOrderId === null) ?? null;

  return {
    debts,
    openingDebt,
    orderDebtTotal,
    openingDebtTotal,
  };
}

/**
 * Lit le grand livre des dettes d'un fournisseur.
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @param supplierId Identifiant du fournisseur.
 * @returns La situation du fournisseur dans le grand livre.
 */
export async function readSupplierDebtSnapshot(
  reader: SupplierDebtReader,
  supplierId: string,
): Promise<SupplierDebtSnapshot> {
  const rows = await reader.supplierDebt.findMany({
    where: { supplierId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      supplierId: true,
      purchaseOrderId: true,
      label: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
    },
  });

  return buildSnapshot(rows);
}

/**
 * Lit le grand livre des dettes de **tous** les fournisseurs.
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @returns La situation de chaque fournisseur, indexée par identifiant.
 */
export async function readSupplierDebtSnapshots(
  reader: SupplierDebtReader,
): Promise<Map<string, SupplierDebtSnapshot>> {
  const rows = await reader.supplierDebt.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      supplierId: true,
      purchaseOrderId: true,
      label: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
    },
  });

  return groupSnapshots(rows);
}

/**
 * Règlement d'une dette fournisseur — `FCT-603`.
 */
export interface SupplierDebtSettlement {
  /** Identifiant de la dette réglée (`SupplierDebt.id`). */
  readonly debtId: string;
  /** Montant réglé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode de règlement (liste blanche : `CASH`, `MOMO`, `ORANGE_MONEY`). */
  readonly method: SupplierPaymentMethodValue;
  /** Référence de la transaction (`null` pour un règlement en espèces). */
  readonly reference: string | null;
}

/**
 * Règle une dette fournisseur — `FCT-603`, `RG-001`, `RG-014`, `SEC-01`.
 *
 * ## Les bornes du règlement
 *
 * - le montant est **libre** (paiement partiel autorisé) mais **borné** :
 *   `0 < montant ≤ reste dû` de la dette ;
 * - le mode est **borné** : `CASH`, `MOMO`, `ORANGE_MONEY`. `CREDIT` (le
 *   fournisseur accorde un délai) et `SPLIT` (paiement fractionné d'une
 *   **vente**) appartiennent à la caisse : ils sont **refusés par le
 *   serveur** ;
 * - la **référence** est **obligatoire** pour `MOMO` et `ORANGE_MONEY` (une
 *   transaction Mobile Money porte une référence) et facultative pour
 *   `CASH`.
 *
 * ## Ce que fait l'opération — **une seule transaction**
 *
 * - un règlement `SupplierDebtPayment` est **créé** (montant, mode,
 *   référence) ;
 * - le montant réglé de la dette est **cumulé** et le statut **recalculé**
 *   (`PENDING` → `PARTIAL` → `PAID`) ;
 * - le bon de commande lié est **mis à jour** (montant payé cumulé, état
 *   « entièrement payé » **calculé**) ;
 * - l'**agrégat** `Supplier.unpaidBalance` est **décrémenté** de façon
 *   **conditionnelle** : le solde ne peut pas devenir négatif ;
 * - une **trace** `AuditLog` `SUPPLIER_PAYMENT` est écrite (`SEC-01`).
 *
 * @param tx Client de transaction Prisma.
 * @param actor Auteur de l'action.
 * @param settlement Règlement demandé.
 * @returns Le résultat de l'opération.
 */
export async function settleSupplierDebt(
  tx: Prisma.TransactionClient,
  actor: PurchaseActor,
  settlement: SupplierDebtSettlement,
): Promise<PurchaseActionResult> {
  const amount = new Prisma.Decimal(settlement.amount).toDecimalPlaces(2);

  if (!amount.gt(0)) {
    return purchaseFailure("invalid-amount");
  }

  if (!isSupplierPaymentMethod(settlement.method)) {
    return purchaseFailure("invalid-payment-method");
  }

  const reference = settlement.reference?.trim() ?? "";

  if (settlement.method !== "CASH" && reference.length === 0) {
    return purchaseFailure("missing-payment-reference");
  }

  const debt = await tx.supplierDebt.findUnique({
    where: { id: settlement.debtId },
    select: {
      id: true,
      supplierId: true,
      purchaseOrderId: true,
      label: true,
      totalAmount: true,
      paidAmount: true,
      supplier: { select: { id: true, name: true, unpaidBalance: true } },
    },
  });

  if (debt === null) {
    return purchaseFailure("debt-not-found");
  }

  const totalAmount = debt.totalAmount.toDecimalPlaces(2);
  const paidAmount = debt.paidAmount.toDecimalPlaces(2);
  const remaining = totalAmount.minus(paidAmount).toDecimalPlaces(2);

  if (remaining.lte(0)) {
    return purchaseFailure("debt-already-settled");
  }

  if (amount.gt(remaining)) {
    return purchaseFailure("amount-exceeds-balance");
  }

  if (amount.gt(debt.supplier.unpaidBalance)) {
    return purchaseFailure("insufficient-supplier-balance");
  }

  await tx.supplierDebtPayment.create({
    data: {
      debtId: debt.id,
      amount,
      method: settlement.method,
      reference: reference.length > 0 ? reference : null,
    },
  });

  const nextPaidAmount = paidAmount.plus(amount).toDecimalPlaces(2);

  await tx.supplierDebt.update({
    where: { id: debt.id },
    data: {
      paidAmount: nextPaidAmount,
      status: computeSupplierDebtStatus(totalAmount, nextPaidAmount),
    },
  });

  // Le bon de commande lié porte la **part adossée au bon** : son montant payé
  // est cumulé et son état « entièrement payé » est **calculé**, jamais saisi.
  // Sa **référence** (écrite à la création) est la seule source de vérité.
  let purchaseOrderReference: string | null = null;

  if (debt.purchaseOrderId !== null) {
    const order = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: debt.purchaseOrderId },
      select: {
        id: true,
        reference: true,
        totalAmount: true,
        paidAmount: true,
      },
    });

    purchaseOrderReference = order.reference;

    const orderPaidAmount = order.paidAmount.plus(amount).toDecimalPlaces(2);

    await tx.purchaseOrder.update({
      where: { id: order.id },
      data: {
        paidAmount: orderPaidAmount,
        isFullyPaid: orderPaidAmount.gte(order.totalAmount),
      },
    });
  }

  // Décrémentation **conditionnelle** : le solde du fournisseur ne peut pas
  // devenir négatif.
  const balanceUpdate = await tx.supplier.updateMany({
    where: { id: debt.supplier.id, unpaidBalance: { gte: amount } },
    data: { unpaidBalance: { decrement: amount } },
  });

  if (balanceUpdate.count === 0) {
    throw new PurchaseError("insufficient-supplier-balance");
  }

  const balanceAfter = await tx.supplier.findUniqueOrThrow({
    where: { id: debt.supplier.id },
    select: { unpaidBalance: true },
  });

  await tx.auditLog.create({
    data: {
      userId: actor.id,
      action: SUPPLIER_AUDIT_ACTIONS.payment,
      details: JSON.stringify({
        supplierId: debt.supplier.id,
        supplierName: debt.supplier.name,
        debtId: debt.id,
        purchaseOrderId: debt.purchaseOrderId,
        purchaseOrderReference,
        amount: amount.toString(),
        method: settlement.method,
        reference: reference.length > 0 ? reference : null,
        paidAmountAfter: nextPaidAmount.toString(),
        remainingAmount: totalAmount.minus(nextPaidAmount).toString(),
        supplierBalanceAfter: balanceAfter.unpaidBalance.toString(),
      }),
    },
  });

  return { ok: true, code: null, targetId: debt.id };
}

/**
 * Règle une dette fournisseur — `FCT-603`, `NFR-03`.
 *
 * Point d'entrée public du règlement : l'opération est **atomique**
 * (`RG-001`) et l'auteur est résolu **depuis la session** par l'appelant.
 *
 * @param actor Auteur de l'action.
 * @param settlement Règlement demandé.
 * @returns Le résultat de l'opération.
 */
export async function paySupplierDebt(
  actor: PurchaseActor,
  settlement: SupplierDebtSettlement,
): Promise<PurchaseActionResult> {
  try {
    return await prisma.$transaction((tx) => settleSupplierDebt(tx, actor, settlement));
  } catch (error) {
    return toPurchaseFailure(error);
  }
}

/**
 * Groupe les règlements par dette.
 *
 * @param payments Règlements lus dans le grand livre.
 * @returns Les règlements indexés par identifiant de dette.
 */
function groupPaymentsByDebt(
  payments: readonly {
    readonly id: string;
    readonly debtId: string;
    readonly amount: Prisma.Decimal;
    readonly method: string;
    readonly reference: string | null;
    readonly createdAt: Date;
  }[],
): Map<string, SupplierDebtPaymentView[]> {
  const grouped = new Map<string, SupplierDebtPaymentView[]>();

  for (const payment of payments) {
    // Liste blanche : le serveur refuse d'écrire un règlement dont le mode
    // n'est pas autorisé (`invalid-payment-method`). Un mode hors liste est
    // donc une anomalie de données : il est écarté plutôt que présenté à
    // l'interface comme un mode valide.
    if (!isSupplierPaymentMethod(payment.method)) {
      continue;
    }

    const view: SupplierDebtPaymentView = {
      id: payment.id,
      debtId: payment.debtId,
      amount: payment.amount.toDecimalPlaces(2).toString(),
      method: payment.method,
      reference: payment.reference,
      createdAt: payment.createdAt.toISOString(),
    };

    const existing = grouped.get(payment.debtId) ?? [];
    existing.push(view);
    grouped.set(payment.debtId, existing);
  }

  return grouped;
}

/**
 * Lecteur du **grand livre** et des fournisseurs — il accepte aussi bien une
 * transaction que le client Prisma global.
 */
export type SupplierDebtsReader = Pick<
  Prisma.TransactionClient,
  "supplier" | "supplierDebt" | "supplierDebtPayment" | "purchaseOrder"
>;

/**
 * Lecteur des **totaux** des dettes fournisseurs.
 */
export type SupplierDebtTotalsReader = Pick<
  Prisma.TransactionClient,
  "supplier" | "supplierDebt"
>;

/**
 * Construit la vue des dettes fournisseurs — `FCT-603`, `RG-030`.
 *
 * ## La source est le **grand livre**
 *
 * Le total, la part adossée aux bons de commande, la part d'ouverture, le
 * détail des dettes et le détail des règlements proviennent **exclusivement**
 * des modèles `SupplierDebt` et `SupplierDebtPayment` : **aucun** parsing du
 * journal d'audit n'est nécessaire.
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @returns La dette de chaque fournisseur et le **total global**.
 */
export async function listSupplierDebts(
  reader: SupplierDebtsReader = prisma,
): Promise<SupplierDebtsResult> {
  const [suppliers, debts, payments, orders] = await Promise.all([
    reader.supplier.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        company: true,
        unpaidBalance: true,
      },
    }),
    reader.supplierDebt.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        supplierId: true,
        purchaseOrderId: true,
        label: true,
        totalAmount: true,
        paidAmount: true,
        status: true,
      },
    }),
    reader.supplierDebtPayment.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        debtId: true,
        amount: true,
        method: true,
        reference: true,
        createdAt: true,
      },
    }),
    reader.purchaseOrder.findMany({
      select: { id: true, reference: true },
    }),
  ]);

  // La référence d'un bon est **écrite** à sa création
  // (`PurchaseOrder.reference`) : elle est donc **gelée** et constitue la
  // seule source de vérité — le libellé de la dette et l'affichage ne
  // peuvent pas diverger.
  const referenceByOrderId = new Map<string, string>();

  for (const order of orders) {
    referenceByOrderId.set(order.id, order.reference);
  }
  const paymentsByDebt = groupPaymentsByDebt(payments);

  const debtsBySupplier = new Map<string, typeof debts>();

  for (const debt of debts) {
    const existing = debtsBySupplier.get(debt.supplierId) ?? [];
    existing.push(debt);
    debtsBySupplier.set(debt.supplierId, existing);
  }

  let totalGlobal = new Prisma.Decimal(0);
  let totalUnpaidOrders = new Prisma.Decimal(0);
  let totalOpening = new Prisma.Decimal(0);

  const views = suppliers.map((supplier) => {
    const supplierDebts = debtsBySupplier.get(supplier.id) ?? [];

    const details: SupplierDebtDetail[] = supplierDebts.map((debt) => {
      const totalAmount = debt.totalAmount.toDecimalPlaces(2);
      const paidAmount = debt.paidAmount.toDecimalPlaces(2);
      const remainingAmount = totalAmount.minus(paidAmount).toDecimalPlaces(2);

      return {
        id: debt.id,
        label: debt.label,
        purchaseOrderId: debt.purchaseOrderId,
        purchaseOrderReference:
          debt.purchaseOrderId === null
            ? null
            : (referenceByOrderId.get(debt.purchaseOrderId) ?? debt.label),
        totalAmount: totalAmount.toString(),
        paidAmount: paidAmount.toString(),
        remainingAmount: remainingAmount.toString(),
        status: debt.status,
        isOpening: debt.purchaseOrderId === null,
        isOpen: remainingAmount.gt(0),
        payments: paymentsByDebt.get(debt.id) ?? [],
      };
    });

    const openDebts = details.filter((debt) =>
      new Prisma.Decimal(debt.remainingAmount).gt(0),
    );

    const openOrderDebts = openDebts.filter(
      (debt) => debt.purchaseOrderId !== null,
    );

    const unpaidOrderTotal = openOrderDebts
      .reduce(
        (total, debt) => total.plus(new Prisma.Decimal(debt.remainingAmount)),
        new Prisma.Decimal(0),
      )
      .toDecimalPlaces(2);

    const openingDebtTotal = openDebts
      .filter((debt) => debt.purchaseOrderId === null)
      .reduce(
        (total, debt) => total.plus(new Prisma.Decimal(debt.remainingAmount)),
        new Prisma.Decimal(0),
      )
      .toDecimalPlaces(2);

    const balance = supplier.unpaidBalance.toDecimalPlaces(2);

    totalGlobal = totalGlobal.plus(balance);
    totalUnpaidOrders = totalUnpaidOrders.plus(unpaidOrderTotal);
    totalOpening = totalOpening.plus(openingDebtTotal);

    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      phone: supplier.phone,
      company: supplier.company,
      balance: balance.toString(),
      unpaidOrderCount: openOrderDebts.length,
      unpaidOrderTotal: unpaidOrderTotal.toString(),
      openingBalance: openingDebtTotal.toString(),
      hasDebt: balance.gt(0),
      isReconciled: balance.equals(
        unpaidOrderTotal.plus(openingDebtTotal).toDecimalPlaces(2),
      ),
      debts: details,
    };
  });

  return {
    suppliers: views,
    totalGlobal: totalGlobal.toDecimalPlaces(2).toString(),
    totalUnpaidOrders: totalUnpaidOrders.toDecimalPlaces(2).toString(),
    totalOpeningBalance: totalOpening.toDecimalPlaces(2).toString(),
  };
}

/**
 * Expose le **total global des dettes fournisseurs** au tableau de bord —
 * `FCT-603`, `RG-030`.
 *
 * ## Le contrat du tableau de bord est ici — affichage en `P4.3`
 *
 * Le tableau de bord graphique est livré par le sous-lot **P4.3** (agent
 * `p4-client`) : ce module lui fournit **la fonction serveur** qui expose le
 * total, et **rien d'autre**. Aucune donnée du modèle `Debt` (dettes
 * **clients**) n'est lue ici : les deux dettes restent **distinctes**, comme
 * l'exige `RG-030`.
 *
 * | Champ | Signification |
 * | :--- | :--- |
 * | `supplierDebtTotal` | **Total des dettes fournisseurs** (agrégat `Supplier.unpaidBalance`) |
 * | `unpaidOrderTotal` | Part adossée aux bons de commande **reçus** |
 * | `openingBalanceTotal` | Part **d'ouverture** (solde d'ouverture du seed, ajustements manuels tracés) |
 * | `supplierCount` | Nombre de fournisseurs **endettés** |
 * | `supplierCountWithOrders` | Nombre de fournisseurs portant au moins une dette de bon ouverte |
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @returns Les totaux des dettes fournisseurs.
 */
export async function getSupplierDebtTotals(
  reader: SupplierDebtTotalsReader = prisma,
): Promise<SupplierDebtTotals> {
  const [suppliers, debts] = await Promise.all([
    reader.supplier.findMany({
      select: { id: true, unpaidBalance: true },
    }),
    reader.supplierDebt.findMany({
      select: {
        supplierId: true,
        purchaseOrderId: true,
        totalAmount: true,
        paidAmount: true,
      },
    }),
  ]);

  const openDebts = debts
    .map((debt) => ({
      supplierId: debt.supplierId,
      isOpening: debt.purchaseOrderId === null,
      remaining: debt.totalAmount
        .minus(debt.paidAmount)
        .toDecimalPlaces(2),
    }))
    .filter((debt) => debt.remaining.gt(0));

  const supplierDebtTotal = suppliers
    .reduce(
      (total, supplier) => total.plus(supplier.unpaidBalance),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const unpaidOrderTotal = openDebts
    .filter((debt) => !debt.isOpening)
    .reduce(
      (total, debt) => total.plus(debt.remaining),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const openingBalanceTotal = openDebts
    .filter((debt) => debt.isOpening)
    .reduce(
      (total, debt) => total.plus(debt.remaining),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const orderDebtTotalBySupplier = new Map<string, Prisma.Decimal>();

  for (const debt of openDebts) {
    if (debt.isOpening) {
      continue;
    }

    const existing =
      orderDebtTotalBySupplier.get(debt.supplierId) ?? new Prisma.Decimal(0);

    orderDebtTotalBySupplier.set(
      debt.supplierId,
      existing.plus(debt.remaining).toDecimalPlaces(2),
    );
  }

  return {
    supplierDebtTotal: supplierDebtTotal.toString(),
    unpaidOrderTotal: unpaidOrderTotal.toString(),
    openingBalanceTotal: openingBalanceTotal.toString(),
    supplierCount: suppliers.filter((supplier) =>
      supplier.unpaidBalance.gt(0),
    ).length,
    supplierCountWithOrders: [...orderDebtTotalBySupplier.values()].filter(
      (total) => total.gt(0),
    ).length,
  };
}
