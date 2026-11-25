import { prisma } from "@/lib/db";
import {
  centsToDecimalString,
  decimalToCents,
} from "@/lib/analytics-money";

/**
 * Lecture des **dettes fournisseurs** du tableau de bord — `RG-030`,
 * `FCT-603`, décision `D13` de l'architecte (sous-lot `P4.3`).
 *
 * ## Ce module ne lit **que** le grand livre `SupplierDebt`
 *
 * Les dettes **fournisseurs** et les dettes **clients** sont deux grandeurs
 * **distinctes** (`RG-030`) : elles sont lues par **deux fichiers
 * distincts**, et **aucun** des deux ne lit le modèle de l'autre. Cette
 * séparation est un **invariant de conception**, vérifié par un test
 * (`src/lib/__tests__/p43-service.test.ts`).
 *
 * Ce module ne lit donc **jamais** `Debt`, `DebtPayment` ni
 * `Supplier.unpaidBalance` : ce dernier est l'**agrégat** à réconcilier
 * (CDC v2.7), pas la source du total affiché.
 *
 * ## Le total vient du **grand livre** (CDC v2.7)
 *
 * Le solde restant dû d'une dette fournisseur est
 * `totalAmount − paidAmount`. Les dettes **soldées** (reste dû nul ou
 * négatif) sont exclues : elles ne sont plus dues.
 */

/** Totaux des dettes fournisseurs. */
export interface SupplierDebtTotals {
  /** Total des dettes fournisseurs (chaîne décimale exacte). */
  readonly total: string;
  /** Nombre de dettes fournisseurs non soldées. */
  readonly debtCount: number;
}

/**
 * Lit le **total des dettes fournisseurs** — `RG-030`.
 *
 * @returns Le total des dettes et le nombre de dettes non soldées.
 */
export async function readSupplierDebtTotals(): Promise<SupplierDebtTotals> {
  const rows = await prisma.supplierDebt.findMany({
    select: { totalAmount: true, paidAmount: true },
  });

  let totalCents = 0;
  let debtCount = 0;

  for (const row of rows) {
    const remainingCents =
      decimalToCents(row.totalAmount) - decimalToCents(row.paidAmount);

    if (remainingCents <= 0) {
      continue;
    }

    totalCents += remainingCents;
    debtCount += 1;
  }

  return {
    total: centsToDecimalString(totalCents),
    debtCount,
  };
}
