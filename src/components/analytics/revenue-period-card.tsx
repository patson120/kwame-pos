import { getTranslations } from "next-intl/server";

import { Amount } from "@/components/ui/amount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ANALYTICS_PERIOD_LABEL_KEYS,
  type RevenuePeriodSummary,
} from "@/lib/analytics-types";

/**
 * Cartes **chiffre d'affaires / marges** du tableau de bord — `FCT-802`,
 * `RG-026`, décision `D15` de l'architecte (sous-lot `P4.3`), et
 * `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Les trois périodes sont **simultanées** (`D15`)
 *
 * « Aujourd'hui », « Cette semaine » et « Ce mois » sont affichés côte à
 * côte : le gérant compare les trois horizons **sans changer d'écran**. Les
 * périodes sont **civiles camerounaises** (`UTC+01:00`) : la semaine court du
 * **lundi** à aujourd'hui, le mois est le **mois civil complet**.
 *
 * ## Le calcul est **vérifiable à l'écran** (`RG-026`)
 *
 * Chaque carte affiche les **termes** du calcul — chiffre d'affaires, marge
 * brute, remises, coût de revient, marge nette — et non un seul résultat :
 * le gérant peut refaire l'addition sur le ticket. La marge nette est
 * `chiffre d'affaires − coût de revient`, les remises étant déjà déduites du
 * chiffre d'affaires.
 *
 * ## Le chiffre d'affaires **inclut** le crédit (`D7`)
 *
 * Une note le dit explicitement : le chiffre d'affaires est la **performance
 * commerciale** (ventes validées, crédit compris), l'**encaissement** est
 * suivi ailleurs (caisse, flottants, Rapport Z). Le gérant ne doit pas
 * confondre les deux (`RG-026`).
 *
 * ## La restructuration (`P10.3`)
 *
 * - **totaux alignés** : chaque terme est une **ligne** — libellé à gauche,
 *   montant **tabulaire** à droite (`UI-04`) ;
 * - **hiérarchie** : le titre de la période est en `type-heading`, les
 *   libellés en `type-body`, les notes en `type-caption`.
 */

/** Propriétés d'une carte de période. */
export interface RevenuePeriodCardProps {
  /** Synthèse de la période. */
  readonly summary: RevenuePeriodSummary;
}

/**
 * Carte d'une période (jour, semaine ou mois).
 *
 * @param props Propriétés de la carte.
 * @returns La carte.
 */
export async function RevenuePeriodCard({ summary }: RevenuePeriodCardProps) {
  const t = await getTranslations("analytics");
  const label = t(ANALYTICS_PERIOD_LABEL_KEYS[summary.period.key]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>

      <CardContent>
        <dl className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("revenue.title")}
            </dt>
            <dd>
              <Amount value={summary.revenue} size="title" />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("revenue.sales", { count: summary.saleCount })}
            </dt>
            <dd className="type-caption text-muted-foreground">
              {summary.period.startCivil} → {summary.period.endCivil}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2">
            <dt className="type-body text-muted-foreground">
              {t("revenue.grossMargin")}
            </dt>
            <dd>
              <Amount value={summary.grossMargin} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("revenue.discount")}
            </dt>
            <dd>
              <Amount value={summary.discount} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="type-body text-muted-foreground">
              {t("revenue.costOfGoods")}
            </dt>
            <dd>
              <Amount value={summary.costOfGoods} />
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2">
            <dt className="type-body font-medium text-foreground">
              {t("revenue.netMargin")}
            </dt>
            <dd>
              <Amount value={summary.netMargin} size="title" />
            </dd>
          </div>
        </dl>

        <p className="mt-4 type-caption text-muted-foreground">
          {t("revenue.marginHint")}
        </p>

        {/*
         * Le chiffre d'affaires **inclut** les ventes à crédit (`D7`) : la
         * note le dit explicitement, pour que le gérant distingue d'un coup
         * d'œil la **performance commerciale** de la **position de caisse**
         * (suivie ailleurs : caisse, flottants, Rapport Z).
         */}
        <p className="mt-1 type-caption text-muted-foreground">
          {t("revenue.creditNote")}
        </p>
      </CardContent>
    </Card>
  );
}
