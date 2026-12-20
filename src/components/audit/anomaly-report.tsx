import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/ui/amount";
import type { AuditAnomalyReport } from "@/lib/audit-types";

/**
 * **Rapport hebdomadaire des anomalies** — `SEC-04`, `FCT-805`, décision `D8`
 * de l'architecte (sous-lot `P4.4`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Les trois familles (`D8`)
 *
 * 1. les **écarts de caisse** ;
 * 2. les **annulations fréquentes par caissier** ;
 * 3. les **remises excessives**.
 *
 * ## Jamais de **silence trompeur** (`D8`)
 *
 * Un caissier **en dessous** du seuil apparaît **quand même** dans la liste :
 * il n'est pas « sain », il est simplement **en dessous** du seuil d'alerte.
 * La distinction est **explicite** (un libellé, pas une couleur) et
 * lisible **sans la couleur** (`NFR-07`).
 *
 * ## La lecture est **pure** (`D5`)
 *
 * Aucune écriture, aucun audit, aucun log : le rapport se contente de
 * relire le journal et les sessions de caisse.
 *
 * ## La restructuration (`P10.3`)
 *
 * - **sections nettes** : les trois familles sont trois blocs titrés, jamais
 *   un flux continu ;
 * - **en-tête collant** : le tableau des écarts de caisse défile dans une
 *   zone **bornée**, et son `thead` reste lisible ;
 * - **densité compacte** : 36 px — le rapport est une **consultation**, il
 *   ne porte aucune cible tactile ;
 * - **montants alignés** à droite et **tabulaires** (`UI-04`).
 */

/** Propriétés du rapport d'anomalies. */
export interface AnomalyReportProps {
  /** Rapport hebdomadaire des anomalies. */
  readonly report: AuditAnomalyReport;
}

/**
 * Rapport hebdomadaire des anomalies.
 *
 * @param props Propriétés du rapport.
 * @returns Le rapport.
 */
export async function AnomalyReport({ report }: AnomalyReportProps) {
  const t = await getTranslations("audit");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("anomalies.title")}</CardTitle>
        <p className="type-body text-muted-foreground">
          {t("anomalies.period", {
            start: report.startCivil,
            end: report.endCivil,
          })}
        </p>
        <p className="type-caption text-muted-foreground">
          {t("anomalies.threshold", { count: report.threshold })}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className="type-heading text-foreground">
            {t("anomalies.cashTitle")}
          </h3>

          {report.cashDifferences.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("anomalies.cashEmpty")}
            </p>
          ) : (
            <div
              data-density="compact"
              className="max-h-[24rem] overflow-auto rounded-card border border-border-subtle"
            >
              <table className="w-full border-collapse">
                <caption className="sr-only">{t("anomalies.cashTitle")}</caption>
                <thead className="sticky top-0 z-10 bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("anomalies.date")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("anomalies.register")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("anomalies.cashier")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right type-label text-muted-foreground">
                      {t("anomalies.expected")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right type-label text-muted-foreground">
                      {t("anomalies.actual")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right type-label text-muted-foreground">
                      {t("anomalies.difference")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.cashDifferences.map((difference) => (
                    <tr
                      key={difference.shiftId}
                      className="min-h-row border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-3 py-2 whitespace-nowrap type-body text-muted-foreground">
                        {difference.date}
                      </td>
                      <td className="px-3 py-2 type-body text-foreground">
                        {difference.registerName}
                      </td>
                      <td className="px-3 py-2 type-body text-foreground">
                        {difference.cashierName}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={difference.expectedCash} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={difference.actualCash} />
                      </td>
                      <td className="px-3 py-2 text-right type-body font-medium text-foreground">
                        <Amount value={difference.difference} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="type-heading text-foreground">
            {t("anomalies.cancellationsTitle")}
          </h3>

          {report.cancellations.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("anomalies.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.cancellations.map((entry) => (
                <li
                  key={entry.userId}
                  className="flex min-h-row flex-wrap items-center justify-between gap-2 rounded-field border border-border-subtle px-3 py-2"
                >
                  <span className="type-body font-medium text-foreground">
                    {entry.userName}
                  </span>
                  <span className="type-body text-muted-foreground">
                    {t("anomalies.occurrences", { count: entry.count })}
                  </span>
                  <Badge variant={entry.isFrequent ? "destructive" : "outline"}>
                    {entry.isFrequent
                      ? t("anomalies.frequent")
                      : t("anomalies.belowThreshold")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="type-heading text-foreground">
            {t("anomalies.discountsTitle")}
          </h3>

          {report.excessiveDiscounts.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("anomalies.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.excessiveDiscounts.map((entry) => (
                <li
                  key={entry.userId}
                  className="flex min-h-row flex-wrap items-center justify-between gap-2 rounded-field border border-border-subtle px-3 py-2"
                >
                  <span className="type-body font-medium text-foreground">
                    {entry.userName}
                  </span>
                  <span className="type-body text-muted-foreground">
                    {t("anomalies.occurrences", { count: entry.count })}
                  </span>
                  <Badge variant={entry.isFrequent ? "destructive" : "outline"}>
                    {entry.isFrequent
                      ? t("anomalies.frequent")
                      : t("anomalies.belowThreshold")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
