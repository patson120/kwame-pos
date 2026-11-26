import { prisma } from "@/lib/db";
import { cameroonBusinessDate, toCameroonCivilDate } from "@/lib/customers-debts";
import { computeAnalyticsPeriods } from "@/lib/analytics-periods";
import {
  accumulateCategoryMargins,
  rankCategoriesByMargin,
  toQuantityString,
  type CategoryMarginInput,
  type RankedCategoryLine,
} from "@/lib/analytics-margin";
import {
  centsToDecimalString,
  decimalToCents,
} from "@/lib/analytics-money";
import {
  buildDailyRevenueSeries,
  decimalStringToChartNumber,
  type CategorySharePoint,
  type DailyRevenuePoint,
  type PaymentSharePoint,
} from "@/lib/analytics-charts";
import { categoryLabel } from "@/lib/category";
import type { Locale } from "@/i18n/config";
import type { PaymentMethodSummary } from "@/lib/analytics-types";

/**
 * Lecture des **données des graphiques** du tableau de bord — `FCT-803`,
 * `RG-026`, `RG-029`, décisions `D2`, `D3` et `D11` de l'architecte
 * (sous-lot `P4.4`).
 *
 * ## Les graphiques sont **des composants clients**, les données sont **serveur**
 * (`D2`)
 *
 * Ce module ne produit que des **données sérialisées** : aucune
 * `Date`, aucun `Decimal`, aucun objet Prisma ne franchit la frontière vers
 * le client. Les graphiques ne font donc **ni `fetch`, ni requête, ni
 * écriture** : le tableau de bord reste **0 écriture** (`D4` de `P4.3`).
 *
 * ## Les trois graphiques du livrable 4.9 (`D3`)
 *
 * 1. l'**évolution du chiffre d'affaires** — série journalière ;
 * 2. la **répartition des paiements** — par mode de paiement ;
 * 3. les **marges par catégorie** — par catégorie de produit.
 *
 * Aucun autre graphique n'est produit (`D3`).
 *
 * ## Les marges par catégorie réutilisent le **moteur de marge** (`D3`)
 *
 * `accumulateCategoryMargins()` (dans `src/lib/analytics-margin.ts`)
 * applique la **même** répartition au prorata de la remise de ticket et la
 * **même** arithmétique en `Decimal` que le classement par produit : une
 * marge par catégorie n'est donc jamais fausse (`RG-026`).
 *
 * ## Seules les ventes **`PAID`** entrent dans les agrégats (`D7` de `P4.3`)
 *
 * Un ticket `OPEN` n'est pas encaissé, une vente `REFUNDED` est sortie du
 * chiffre d'affaires : la règle est **inchangée**.
 */

/** Données des trois graphiques du tableau de bord. */
export interface AnalyticsCharts {
  /** Série journalière du chiffre d'affaires du mois. */
  readonly dailyRevenue: readonly DailyRevenuePoint[];
  /** Répartition des paiements du mois. */
  readonly paymentShares: readonly PaymentSharePoint[];
  /** Marges par catégorie de produit (mois). */
  readonly categoryMargins: readonly CategorySharePoint[];
}

/**
 * Construit les **données des graphiques** — `FCT-803`, `D2`, `D3`.
 *
 * @param params Paiements du mois, langue active et date de référence.
 * @returns Les données des trois graphiques.
 */
export async function buildAnalyticsCharts(params: {
  /** Ventes par mode de paiement du mois (agrégat du tableau de bord). */
  readonly paymentMethods: readonly PaymentMethodSummary[];
  /** Langue active — le libellé de catégorie en dépend (`I18N-04`). */
  readonly locale: Locale;
  /** Date de référence (`AAAA-MM-JJ`) — par défaut, le jour d'affaires. */
  readonly today?: string;
}): Promise<AnalyticsCharts> {
  const today = params.today ?? cameroonBusinessDate();
  const periods = computeAnalyticsPeriods(today);

  const [dailyRevenue, categoryMargins] = await Promise.all([
    readDailyRevenueSeries(periods.month, today, periods.day.end),
    readCategoryMargins(periods.month, params.locale),
  ]);

  const paymentShares: PaymentSharePoint[] = params.paymentMethods.map(
    (entry) => ({
      method: entry.method,
      value: decimalStringToChartNumber(entry.amount),
      count: entry.count,
    }),
  );

  return { dailyRevenue, paymentShares, categoryMargins };
}

/**
 * Lit la **série journalière** du chiffre d'affaires du mois.
 *
 * ## La série couvre **tous** les jours écoulés du mois
 *
 * Un jour sans vente vaut **zéro** : la courbe montre une absence de vente,
 * et non un trou (`buildDailyRevenueSeries`).
 *
 * ## L'arithmétique est **exacte** (`RG-014`)
 *
 * Les totaux journaliers sont cumulés en **centimes entiers** : aucun
 * `Float` ne traverse l'agrégation.
 *
 * @param month Periode du mois (bornes du tableau de bord).
 * @param endCivil Date civile de fin (`AAAA-MM-JJ`, jour courant).
 * @param upperBound Instant **exclusif** de la borne haute.
 * @returns La série journalière.
 */
async function readDailyRevenueSeries(
  month: { readonly startCivil: string; readonly start: Date },
  endCivil: string,
  upperBound: Date,
): Promise<DailyRevenuePoint[]> {
  const sales = await prisma.sale.findMany({
    where: {
      status: "PAID",
      soldAt: { gte: month.start, lt: upperBound },
    },
    orderBy: [{ soldAt: "asc" }, { id: "asc" }],
    select: { soldAt: true, totalAmount: true },
  });

  const totals = new Map<string, number>();

  for (const sale of sales) {
    if (sale.soldAt === null) {
      continue;
    }

    const date = toCameroonCivilDate(sale.soldAt);
    const cents = decimalToCents(sale.totalAmount);

    totals.set(date, (totals.get(date) ?? 0) + cents);
  }

  const decimalTotals = new Map<string, string>();

  for (const [date, cents] of totals.entries()) {
    decimalTotals.set(date, centsToDecimalString(cents));
  }

  return buildDailyRevenueSeries({
    startCivil: month.startCivil,
    endCivil,
    totals: decimalTotals,
  });
}

/**
 * Lit les **marges par catégorie** de produit — `FCT-803`, `D3`.
 *
 * @param period Période du mois (bornes du tableau de bord).
 * @param locale Langue active — le libellé de catégorie en dépend.
 * @returns Les marges par catégorie, classées par marge décroissante.
 */
async function readCategoryMargins(
  period: { readonly start: Date; readonly end: Date },
  locale: Locale,
): Promise<CategorySharePoint[]> {
  const sales = await prisma.sale.findMany({
    where: {
      status: "PAID",
      soldAt: { gte: period.start, lt: period.end },
    },
    orderBy: [{ soldAt: "asc" }, { id: "asc" }],
    select: {
      discountAmount: true,
      items: {
        select: {
          quantity: true,
          unitPrice: true,
          unitCost: true,
          product: {
            select: {
              name: true,
              category: { select: { id: true, nameFr: true, nameEn: true } },
            },
          },
        },
      },
    },
  });

  const inputs: CategoryMarginInput[] = sales.map((sale) => {
    const lines: RankedCategoryLine[] = sale.items.map((item) => ({
      productId: item.product.name,
      productName: item.product.name,
      categoryId: item.product.category.id,
      categoryNameFr: item.product.category.nameFr,
      categoryNameEn: item.product.category.nameEn,
      unitPrice: item.unitPrice.toFixed(2),
      unitCost: item.unitCost.toFixed(2),
      quantity: toQuantityString(item.quantity),
    }));

    return {
      discount: sale.discountAmount.toFixed(2),
      lines,
    };
  });

  return rankCategoriesByMargin(accumulateCategoryMargins(inputs)).map(
    (category) => ({
      categoryId: category.categoryId,
      label: categoryLabel(
        { nameFr: category.nameFr, nameEn: category.nameEn },
        locale,
      ),
      value: decimalStringToChartNumber(category.margin.toFixed(2)),
    }),
  );
}
