import { getTranslations } from "next-intl/server";

import { CategoryMarginChart } from "@/components/analytics/category-margin-chart";
import { ChartFrame } from "@/components/analytics/chart-frame";
import { PaymentChart } from "@/components/analytics/payment-chart";
import { RevenueChart } from "@/components/analytics/revenue-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  findPeakRevenuePoint,
  sumShareValues,
  type CategorySharePoint,
  type DailyRevenuePoint,
  type PaymentSharePoint,
} from "@/lib/analytics-charts";
import { ANALYTICS_PAYMENT_METHOD_LABEL_KEYS } from "@/lib/analytics-types";
import { formatFCFA } from "@/lib/format";

/**
 * Section des **graphiques** du tableau de bord — `FCT-803`, décisions `D2`,
 * `D3` et `D11` de l'architecte (sous-lot `P4.4`), et `CDC v2.32` § 4.3
 * (phase `P10.3`).
 *
 * ## Trois graphiques, **exactement** ceux du livrable 4.9 (`D3`)
 *
 * 1. l'**évolution du chiffre d'affaires** (courbe, série journalière) ;
 * 2. la **répartition des paiements** (par mode de paiement) ;
 * 3. les **marges par catégorie** (par catégorie de produit).
 *
 * Aucun autre graphique n'est produit (`D3`).
 *
 * ## Les graphiques sont **des composants clients** (`D2`)
 *
 * Ce composant est un **composant serveur** : il ne fait que transmettre
 * aux graphiques clients des données **déjà calculées et sérialisées**. Il
 * ne `fetch` pas et n'écrit rien : le tableau de bord reste **0 écriture**
 * (`D4` de `P4.3`).
 *
 * ## Chaque graphique porte un **résumé textuel** (`D11`)
 *
 * Le résumé est rendu **ici**, côté serveur : il est donc toujours présent
 * dans le HTML, y compris avant l'hydratation. Les chiffres sont déjà dans
 * les cartes numériques — le graphique n'est jamais la seule voie d'accès à
 * l'information (`NFR-07`).
 *
 * ## Le **squelette** couvre le temps de l'hydratation (`P10.3`)
 *
 * Le tracé des graphiques Recharts est produit **après** l'hydratation :
 * le `ChartFrame` pose un **squelette** à la place exacte du graphique
 * jusqu'à ce que le tracé soit disponible.
 */

/** Propriétés de la section des graphiques. */
export interface AnalyticsChartsSectionProps {
  /** Série journalière du chiffre d'affaires. */
  readonly dailyRevenue: readonly DailyRevenuePoint[];
  /** Répartition des paiements du mois. */
  readonly paymentShares: readonly PaymentSharePoint[];
  /** Marges par catégorie de produit. */
  readonly categoryMargins: readonly CategorySharePoint[];
}

/**
 * Section des graphiques du tableau de bord.
 *
 * @param props Propriétés de la section.
 * @returns La section.
 */
export async function AnalyticsChartsSection({
  dailyRevenue,
  paymentShares,
  categoryMargins,
}: AnalyticsChartsSectionProps) {
  const t = await getTranslations("analytics");

  const peak = findPeakRevenuePoint(dailyRevenue);
  const paymentTotal = sumShareValues(paymentShares);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("charts.revenueTitle")}</CardTitle>
          <p className="type-body text-muted-foreground">
            {t("charts.revenueSubtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <ChartFrame>
            <RevenueChart points={dailyRevenue} />
          </ChartFrame>

          {dailyRevenue.length === 0 || peak === null ? (
            <p className="type-body text-muted-foreground">
              {t("charts.revenueEmpty")}
            </p>
          ) : (
            <p className="type-body text-muted-foreground">
              {t("charts.revenueSummary", {
                count: dailyRevenue.length,
                start: dailyRevenue[0]?.date ?? "",
                end: dailyRevenue[dailyRevenue.length - 1]?.date ?? "",
                day: peak.date,
                amount: formatFCFA(peak.value),
              })}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("charts.paymentTitle")}</CardTitle>
          <p className="type-body text-muted-foreground">
            {t("charts.paymentSubtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <ChartFrame>
            <PaymentChart shares={paymentShares} />
          </ChartFrame>

          {paymentShares.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("charts.paymentEmpty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1 type-body text-muted-foreground">
              {paymentShares.map((share) => (
                <li key={share.method}>
                  {t("charts.paymentSummary", {
                    label: t(ANALYTICS_PAYMENT_METHOD_LABEL_KEYS[share.method]),
                    amount: formatFCFA(share.value),
                    count: share.count,
                    share:
                      paymentTotal > 0
                        ? Math.round((share.value / paymentTotal) * 100)
                        : 0,
                  })}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("charts.categoryTitle")}</CardTitle>
          <p className="type-body text-muted-foreground">
            {t("charts.categorySubtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <ChartFrame>
            <CategoryMarginChart categories={categoryMargins} />
          </ChartFrame>

          {categoryMargins.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("charts.categoryEmpty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1 type-body text-muted-foreground">
              {categoryMargins.map((category) => (
                <li key={category.categoryId}>
                  {t("charts.categorySummary", {
                    label: category.label,
                    amount: formatFCFA(category.value),
                  })}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
