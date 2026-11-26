import { prisma } from "@/lib/db";
import { cameroonBusinessDate, toCameroonCivilDate } from "@/lib/customers-debts";
import { centsToDecimalString, decimalToCents } from "@/lib/analytics-money";
import {
  ANOMALY_FREQUENCY_THRESHOLD,
  CANCELLATION_AUDIT_ACTIONS,
  EXCESSIVE_DISCOUNT_AUDIT_ACTIONS,
  computeAnomalyWindow,
  summarizeUserAnomalies,
} from "@/lib/audit-anomalies";
import type {
  AuditAnomalyReport,
  CashDifferenceAnomaly,
} from "@/lib/audit-types";

/**
 * Lecture du **rapport hebdomadaire des anomalies** — `SEC-04`, `FCT-805`,
 * décision `D8` de l'architecte (sous-lot `P4.4`).
 *
 * ## Les trois familles (`D8`)
 *
 * 1. les **écarts de caisse** — les sessions dont l'écart n'est pas nul sur
 *    la fenêtre ;
 * 2. les **annulations fréquentes par caissier** ;
 * 3. les **remises excessives** — validées au-delà du seuil par le PIN
 *    Manager (`RG-009`).
 *
 * ## La fenêtre est **glissante** (`D8`)
 *
 * Sept jours, terminés par le jour d'affaires courant. La date de référence
 * est **injectée** : les tests ne dépendent donc pas d'« aujourd'hui ».
 *
 * ## La lecture est **pure** (`D5`)
 *
 * Ce module n'écrit **rien** : ni ligne, ni entrée de journal, ni log. Le
 * rapport se contente de **relire** le journal et les sessions de caisse.
 */

/**
 * Lit le rapport hebdomadaire des anomalies — `SEC-04`, `D8`.
 *
 * @param params Date de référence de la fenêtre.
 * @returns Le rapport.
 */
export async function readWeeklyAnomalyReport(params?: {
  /** Jour d'affaires de référence (`AAAA-MM-JJ`). */
  readonly today?: string;
}): Promise<AuditAnomalyReport> {
  const today = params?.today ?? cameroonBusinessDate();
  const window = computeAnomalyWindow(today);

  const [shifts, cancellations, discounts] = await Promise.all([
    prisma.shift.findMany({
      where: {
        OR: [
          { closedAt: { gte: window.start, lt: window.end } },
          { closedAt: null, openedAt: { gte: window.start, lt: window.end } },
        ],
      },
      orderBy: [{ closedAt: "desc" }, { openedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        openedAt: true,
        closedAt: true,
        expectedCash: true,
        actualCash: true,
        cashDifference: true,
        register: { select: { name: true } },
        cashier: { select: { name: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: {
        action: { in: [...CANCELLATION_AUDIT_ACTIONS] },
        createdAt: { gte: window.start, lt: window.end },
      },
      select: { userId: true, user: { select: { name: true } } },
    }),
    prisma.auditLog.findMany({
      where: {
        action: { in: [...EXCESSIVE_DISCOUNT_AUDIT_ACTIONS] },
        createdAt: { gte: window.start, lt: window.end },
      },
      select: { userId: true, user: { select: { name: true } } },
    }),
  ]);

  const cashDifferences: CashDifferenceAnomaly[] = shifts.flatMap((shift) => {
    if (shift.cashDifference === null) {
      return [];
    }

    const differenceCents = decimalToCents(shift.cashDifference);

    /*
     * Un écart **nul** n'est pas un écart : la session est comptée juste.
     * Seuls les écarts réels sont signalés (`D8`).
     */
    if (differenceCents === 0) {
      return [];
    }

    return [
      {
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
        difference: centsToDecimalString(differenceCents),
      },
    ];
  });

  return {
    startCivil: window.startCivil,
    endCivil: window.endCivil,
    threshold: ANOMALY_FREQUENCY_THRESHOLD,
    cashDifferences,
    cancellations: summarizeUserAnomalies(
      cancellations.map((entry) => ({
        userId: entry.userId,
        userName: entry.user.name,
      })),
    ),
    excessiveDiscounts: summarizeUserAnomalies(
      discounts.map((entry) => ({
        userId: entry.userId,
        userName: entry.user.name,
      })),
    ),
  };
}
