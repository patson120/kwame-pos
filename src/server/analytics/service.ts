import { Prisma } from "@prisma/client";

import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  computeAnalyticsPeriods,
  type AnalyticsPeriods,
} from "@/lib/analytics-periods";
import {
  computeBreakEvenThreshold,
  computeNetProfit,
} from "@/lib/analytics-margin";
import { toDecimal } from "@/lib/analytics-money";
import type {
  AnalyticsDashboard,
  BreakEvenSummary,
  BreakEvenUndefinedReason,
  DebtsSummary,
  NetProfitSummary,
} from "@/lib/analytics-types";
import { sumExpensesInPeriod } from "@/server/expenses/service";

import { readRecentCashDifferences } from "./cash";
import { readCustomerDebtTotals } from "./customer-debts";
import { readLosses } from "./losses";
import { readSalesAggregate, toRevenuePeriodSummary } from "./sales";
import { readSupplierDebtTotals } from "./supplier-debts";

/**
 * Service du **tableau de bord** — `FCT-802`, `RG-026`, `RG-027`, `RG-028`,
 * `RG-030`, `D1`, `D4` de l'architecte (sous-lot `P4.3`).
 *
 * ## Le tableau de bord est **purement lecteur** (`D4`)
 *
 * Ce module ne fait **aucune écriture** : ni dépense, ni vente, ni audit, ni
 * log. La consultation d'un tableau de bord ne modifie **rien** dans la base
 * — un test le prouve (`src/lib/__tests__/p43-service.test.ts`).
 *
 * ## Les dettes clients et fournisseurs sont **séparées** (`D13`, `RG-030`)
 *
 * Le module appelle **deux** lecteurs distincts — l'un pour les dettes
 * clients, l'autre pour les dettes fournisseurs — et **n'écrit jamais**
 * l'un dans l'autre. Les deux chiffres affichés sont donc **structurellement**
 * distincts, et non seulement présentés côte à côte.
 *
 * ## La période de référence est **injectée** (`D15`)
 *
 * La date du jour est passée en paramètre : les tests ne dépendent donc pas
 * d'« aujourd'hui », et le même code peut rejouer un tableau de bord à une
 * date donnée. En production, la valeur par défaut est le **jour d'affaires
 * camerounais**.
 */

/**
 * Construit le **tableau de bord** complet — `FCT-802`.
 *
 * @param params Date de référence de la période.
 * @returns Le tableau de bord.
 */
export async function buildAnalyticsDashboard(
  params?: { readonly today?: string },
): Promise<AnalyticsDashboard> {
  const periods: AnalyticsPeriods = computeAnalyticsPeriods(
    params?.today ?? cameroonBusinessDate(),
  );

  const [dayAggregate, weekAggregate, monthAggregate] = await Promise.all([
    readSalesAggregate(periods.day),
    readSalesAggregate(periods.week),
    readSalesAggregate(periods.month),
  ]);

  const [losses, expenses, customerDebts, supplierDebts, cashDifferences] =
    await Promise.all([
      readLosses(periods.month),
      sumExpensesInPeriod(periods.month),
      readCustomerDebtTotals(),
      readSupplierDebtTotals(),
      readRecentCashDifferences(),
    ]);

  const revenue = toDecimal(monthAggregate.revenue);
  const grossMargin = toDecimal(monthAggregate.grossMargin);
  const fixedCosts = toDecimal(expenses.fixed);

  /*
   * Le taux de marge brute est arrondi à **six décimales** : il s'agit d'un
   * **ratio**, pas d'un montant (`RG-014` ne s'y applique pas), mais une
   * division de `Decimal` produit une suite de chiffres qu'il est illisible
   * d'afficher telle quelle. Six décimales suffisent à vérifier le seuil à
   * l'unité près.
   */
  const marginRate =
    revenue.gt(0)
      ? grossMargin.dividedBy(revenue).toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP)
      : null;

  const threshold = computeBreakEvenThreshold({
    fixedCosts,
    grossMargin,
    revenue,
  });

  /*
   * La raison de l'**indéfinissabilité** est explicite : « chiffre d'affaires
   * nul » et « marge brute non positive » sont deux situations différentes,
   * et l'interface doit les distinguer (`D9`).
   */
  const undefinedReason: BreakEvenUndefinedReason | null =
    threshold === null ? (revenue.lte(0) ? "noRevenue" : "noMargin") : null;

  const breakEven: BreakEvenSummary = {
    revenue: monthAggregate.revenue,
    grossMargin: monthAggregate.grossMargin,
    marginRate: marginRate === null ? null : marginRate.toString(),
    fixedCosts: expenses.fixed,
    /*
     * Le **total** des charges du mois — fixes, variables et autres
     * catégories. Le seuil ne retient que les charges **fixes** (`D9`) :
     * ce total est affiché **à côté** du seuil pour que le gérant voie
     * l'**ensemble** des charges supportées (les charges variables restant
     * déduites du bénéfice net, `RG-028`).
     */
    totalCharges: expenses.total,
    threshold: threshold === null ? null : threshold.toFixed(2),
    undefinedReason,
  };

  const profit = computeNetProfit({
    netMargin: toDecimal(monthAggregate.netMargin),
    losses: toDecimal(losses.total),
    expenses: toDecimal(expenses.total),
  });

  const netProfit: NetProfitSummary = {
    netMargin: profit.netMargin.toFixed(2),
    losses: profit.losses.toFixed(2),
    expenses: profit.expenses.toFixed(2),
    netProfit: profit.netProfit.toFixed(2),
  };

  const debts: DebtsSummary = {
    customerTotal: customerDebts.total,
    customerDebtCount: customerDebts.debtCount,
    supplierTotal: supplierDebts.total,
    supplierDebtCount: supplierDebts.debtCount,
  };

  return {
    day: toRevenuePeriodSummary(periods.day, dayAggregate),
    week: toRevenuePeriodSummary(periods.week, weekAggregate),
    month: toRevenuePeriodSummary(periods.month, monthAggregate),
    losses,
    expenses,
    breakEven,
    netProfit,
    topProducts: monthAggregate.topProducts,
    paymentMethods: monthAggregate.paymentMethods,
    debts,
    cashDifferences,
  };
}
