import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { toCameroonCivilDate } from "@/lib/customers-debts";
import {
  centsToDecimalString,
  decimalToCents,
} from "@/lib/analytics-money";
import type { CashDifferenceSummary } from "@/lib/analytics-types";

/**
 * Lecture des **écarts de caisse** récents — `FCT-802`, `D14` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## Ce qu'est un écart de caisse
 *
 * À la clôture d'une session, le montant **compté** par le caissier est
 * comparé au montant **attendu** (`Shift.expectedCash`). L'écart
 * (`Shift.cashDifference`) est la différence : un écart **non nul** signale
 * un tiroir qui ne tombe pas juste.
 *
 * ## La liste est **bornée** (`D14`)
 *
 * Dix écarts au maximum, du **plus récent** au plus ancien : l'écran est un
 * tableau de bord, pas un registre exhaustif. La lecture est **stricte** :
 * aucune écriture, aucune mise à jour du statut d'une session.
 *
 * Le tri se fait sur l'instant de **clôture** — la session encore ouverte
 * n'a pas d'écart, mais si elle en avait un, elle serait datée de son
 * ouverture.
 */

/** Nombre maximal d'écarts de caisse affichés — `D14`. */
export const CASH_DIFFERENCE_LIMIT = 10;

/**
 * Lit les **écarts de caisse** récents — `D14`.
 *
 * @param limit Nombre maximal d'écarts renvoyés.
 * @returns Les écarts, du plus récent au plus ancien.
 */
export async function readRecentCashDifferences(
  limit: number = CASH_DIFFERENCE_LIMIT,
): Promise<CashDifferenceSummary[]> {
  const bounded = Math.max(1, Math.trunc(limit));

  const shifts = await prisma.shift.findMany({
    where: { cashDifference: { not: null } },
    select: {
      id: true,
      openedAt: true,
      closedAt: true,
      expectedCash: true,
      actualCash: true,
      cashDifference: true,
      notes: true,
      register: { select: { name: true } },
      cashier: { select: { name: true } },
    },
  });

  const differences = shifts
    .filter((shift) => shift.cashDifference !== null)
    .map((shift) => ({
      shift,
      instant: (shift.closedAt ?? shift.openedAt).getTime(),
    }))
    .filter((entry) => {
      const difference = entry.shift.cashDifference;

      return difference !== null && decimalToCents(difference) !== 0;
    })
    .sort((left, right) => right.instant - left.instant)
    .slice(0, bounded);

  return differences.map(({ shift }) => ({
    shiftId: shift.id,
    date: toCameroonCivilDate(shift.closedAt ?? shift.openedAt),
    registerName: shift.register.name,
    cashierName: shift.cashier.name,
    expectedCash:
      shift.expectedCash === null
        ? null
        : centsToDecimalString(decimalToCents(shift.expectedCash)),
    actualCash:
      shift.actualCash === null
        ? null
        : centsToDecimalString(decimalToCents(shift.actualCash)),
    difference: centsToDecimalString(
      decimalToCents(
        shift.cashDifference === null
          ? new Prisma.Decimal(0)
          : shift.cashDifference,
      ),
    ),
    notes: shift.notes,
  }));
}
