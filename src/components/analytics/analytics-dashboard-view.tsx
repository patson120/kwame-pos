import { getTranslations } from "next-intl/server";

import { BreakEvenCard } from "@/components/analytics/break-even-card";
import { CashDifferencesCard } from "@/components/analytics/cash-differences-card";
import { DebtsCard } from "@/components/analytics/debts-card";
import { LossesCard } from "@/components/analytics/losses-card";
import { NetProfitCard } from "@/components/analytics/net-profit-card";
import { PaymentMethodsCard } from "@/components/analytics/payment-methods-card";
import { RevenuePeriodCard } from "@/components/analytics/revenue-period-card";
import { TopProductsCard } from "@/components/analytics/top-products-card";
import type { AnalyticsDashboard } from "@/lib/analytics-types";

/**
 * **Tableau de bord Admin** — `FCT-802`, `RG-026`, `RG-027`, `RG-028`,
 * `RG-030`, décision `D1` de l'architecte (sous-lot `P4.3`).
 *
 * ## Le tableau de bord est **purement lecteur** (`D4`)
 *
 * Ce composant ne fait **aucune écriture** : il ne reçoit que le tableau de
 * bord déjà agrégé par le serveur. La consultation d'un tableau de bord ne
 * modifie **rien** en base — ni ligne, ni audit, ni log.
 *
 * ## Aucun graphique (`D16`)
 *
 * Le tableau de bord est **numérique** : cartes de chiffres et tableaux. Les
 * graphiques Recharts relèvent du sous-lot `P4.4` ; aucune dépendance npm
 * n'est ajoutée ici (`NFR-05`).
 *
 * ## L'information ne dépend **pas** de la couleur (`D19`)
 *
 * Chaque chiffre porte son **libellé** et son **signe** : la couleur ne fait
 * que redoubler l'information, elle ne la porte jamais seule.
 */

/** Propriétés du tableau de bord. */
export interface AnalyticsDashboardViewProps {
  /** Tableau de bord agrégé par le serveur. */
  readonly dashboard: AnalyticsDashboard;
}

/**
 * Tableau de bord Admin.
 *
 * @param props Propriétés du tableau de bord.
 * @returns Le tableau de bord.
 */
export async function AnalyticsDashboardView({
  dashboard,
}: AnalyticsDashboardViewProps) {
  const t = await getTranslations("analytics");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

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
    </section>
  );
}
