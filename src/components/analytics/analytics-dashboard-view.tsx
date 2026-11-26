import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Printer } from "lucide-react";

import { AnalyticsChartsSection } from "@/components/analytics/charts-section";
import { BreakEvenCard } from "@/components/analytics/break-even-card";
import { CashDifferencesCard } from "@/components/analytics/cash-differences-card";
import { DashboardExportButton } from "@/components/analytics/dashboard-export-button";
import { DebtsCard } from "@/components/analytics/debts-card";
import { LossesCard } from "@/components/analytics/losses-card";
import { NetProfitCard } from "@/components/analytics/net-profit-card";
import { PaymentMethodsCard } from "@/components/analytics/payment-methods-card";
import { RevenuePeriodCard } from "@/components/analytics/revenue-period-card";
import { TopProductsCard } from "@/components/analytics/top-products-card";
import { Button } from "@/components/ui/button";
import type { AnalyticsDashboard } from "@/lib/analytics-types";
import { readOfflineSyncAnomalies } from "@/server/offline/anomalies";
import type { AnalyticsCharts } from "@/server/analytics/charts";

/**
 * **Tableau de bord Admin** — `FCT-802`, `FCT-803`, `RG-026`, `RG-027`,
 * `RG-028`, `RG-030`, décisions `D1`, `D4` et `D16` de l'architecte (sous-lot
 * `P4.3`) et `D2`, `D3`, `D9`, `D11`, `D15` du sous-lot `P4.4`
 * (**graphiques, exports & journal**).
 *
 * ## Le tableau de bord est **purement lecteur** (`D4`)
 *
 * Ce composant ne fait **aucune écriture** : il ne reçoit que le tableau de
 * bord déjà agrégé par le serveur. La consultation d'un tableau de bord ne
 * modifie **rien** en base — ni ligne, ni audit, ni log.
 *
 * ## Les **graphiques** sont des composants clients (`D2` de `P4.4`)
 *
 * Le tableau de bord reste **numérique** — cartes de chiffres et tableaux —
 * et gagne **trois** graphiques Recharts (`D3`) : évolution du chiffre
 * d'affaires, répartition des paiements, marges par catégorie. Leurs données
 * sont calculées **côté serveur** et transmises **en props** : aucun
 * composant client ne requête la base, ne `fetch` et n'écrit.
 *
 * ## L'information ne dépend **pas** de la couleur (`D19`, `D11`)
 *
 * Chaque chiffre porte son **libellé** et son **signe** : la couleur ne fait
 * que redoubler l'information, elle ne la porte jamais seule.
 */

/** Propriétés du tableau de bord. */
export interface AnalyticsDashboardViewProps {
  /** Tableau de bord agrégé par le serveur. */
  readonly dashboard: AnalyticsDashboard;
  /** Données des trois graphiques, calculées par le serveur. */
  readonly charts: AnalyticsCharts;
}

/**
 * Tableau de bord Admin.
 *
 * @param props Propriétés du tableau de bord.
 * @returns Le tableau de bord.
 */
export async function AnalyticsDashboardView({
  dashboard,
  charts,
}: AnalyticsDashboardViewProps) {
  const t = await getTranslations("analytics");

  /*
   * Les **anomalies de synchronisation hors-ligne** (`FCT-903`, `D5`) : le
   * tableau de bord reste **purement lecteur** — il n'ajoute ici qu'un
   * **badge**, aucune carte et aucune écriture.
   */
  const anomalies = await readOfflineSyncAnomalies();

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
        * Le **badge d'anomalie** (`FCT-903`, `D5`) : un écart de
        * synchronisation doit être **visible**, jamais absorbé en silence.
        * L'information est portée par le **texte** du badge, pas par la
        * seule couleur (`NFR-07`).
        */}
      {anomalies.length === 0 ? null : (
        <p
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium"
        >
          {t("offlineAnomalies", { count: anomalies.length })}
        </p>
      )}

      {/*
       * Les **exports** (`D9`, `D13`, `D15`) : le rapport du tableau de bord
       * en CSV, et la vue d'impression qui produit le PDF par la voie
       * d'impression du navigateur (`D10`).
       */}
      <div className="flex flex-wrap items-start gap-3">
        <DashboardExportButton />

        <Button variant="outline" asChild>
          <Link href="/analytics/print">
            <Printer aria-hidden="true" />
            {t("exports.print")}
          </Link>
        </Button>
      </div>

      {/*
       * Les trois périodes sont affichées **simultanément** (`D15`) : le
       * gérant compare l'horizon jour, semaine et mois sans changer d'écran.
       */}
      <div className="grid gap-4 lg:grid-cols-3">
        <RevenuePeriodCard summary={dashboard.day} />
        <RevenuePeriodCard summary={dashboard.week} />
        <RevenuePeriodCard summary={dashboard.month} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakEvenCard breakEven={dashboard.breakEven} />
        <NetProfitCard
          netProfit={dashboard.netProfit}
          expenses={dashboard.expenses}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <LossesCard losses={dashboard.losses} />
        <DebtsCard debts={dashboard.debts} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TopProductsCard products={dashboard.topProducts} />
        <PaymentMethodsCard methods={dashboard.paymentMethods} />
      </div>

      <CashDifferencesCard differences={dashboard.cashDifferences} />

      {/*
       * Les **graphiques** (`FCT-803`, `D3`) : trois graphiques, exactement
       * ceux du livrable 4.9.
       */}
      <AnalyticsChartsSection
        dailyRevenue={charts.dailyRevenue}
        paymentShares={charts.paymentShares}
        categoryMargins={charts.categoryMargins}
      />
    </section>
  );
}
