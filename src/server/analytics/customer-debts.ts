import { prisma } from "@/lib/db";
import {
  computeCustomerOutstandingCents,
  type OutstandingDebtSnapshot,
} from "@/lib/customers-debts";
import {
  centsToDecimalString,
  decimalToCents,
} from "@/lib/analytics-money";

/**
 * Lecture des **dettes clients** du tableau de bord — `RG-030`, `FCT-802`,
 * décision `D13` de l'architecte (sous-lot `P4.3`).
 *
 * ## Ce module ne lit **que** le modèle `Debt`
 *
 * Les dettes **clients** et les dettes **fournisseurs** sont deux grandeurs
 * **distinctes** (`RG-030`) : elles sont donc lues par **deux fichiers
 * distincts**, et **aucun** des deux ne lit le modèle de l'autre. Cette
 * séparation est un **invariant de conception**, vérifié par un test
 * (`src/lib/__tests__/p43-service.test.ts`) : elle empêche qu'un jour une
 * des deux sommes n'englobe l'autre, et que le « total des dettes » affiché
 * au gérant ne soit plus vérifiable.
 *
 * Ce module ne lit donc **jamais** `SupplierDebt`, `SupplierDebtPayment` ni
 * `Supplier.unpaidBalance`.
 *
 * ## L'encours est **recalculé** (`P4.1`, `D6`)
 *
 * Le total affiché est celui des dettes **non soldées** (`PENDING`,
 * `PARTIAL`, `OVERDUE`), calculé par le domaine du carnet
 * (`computeCustomerOutstandingCents`) : il ne dépend d'aucun champ agrégé
 * stocké, donc il ne peut pas être faux.
 */

/** Totaux des dettes clients. */
export interface CustomerDebtTotals {
  /** Encours total des dettes clients (chaîne décimale exacte). */
  readonly total: string;
  /** Nombre de dettes clients non soldées. */
  readonly debtCount: number;
}

/**
 * Lit le **total des dettes clients** — `RG-030`.
 *
 * @returns L'encours total et le nombre de dettes non soldées.
 */
export async function readCustomerDebtTotals(): Promise<CustomerDebtTotals> {
  const rows = await prisma.debt.findMany({
    where: { status: { not: "PAID" } },
    select: { totalAmount: true, paidAmount: true, status: true },
  });

  const snapshots: OutstandingDebtSnapshot[] = rows.map((row) => ({
    totalAmountCents: decimalToCents(row.totalAmount),
    paidAmountCents: decimalToCents(row.paidAmount),
    status: row.status,
  }));

  return {
    total: centsToDecimalString(computeCustomerOutstandingCents(snapshots)),
    debtCount: snapshots.length,
  };
}
