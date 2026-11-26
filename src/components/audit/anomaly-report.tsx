import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/ui/amount";
import type { AuditAnomalyReport } from "@/lib/audit-types";

/**
 * **Rapport hebdomadaire des anomalies** — `SEC-04`, `FCT-805`, décision `D8`
 * de l'architecte (sous-lot `P4.4`).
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
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">
          {t("anomalies.period", {
            start: report.startCivil,
            end: report.endCivil,
          })}
        </p>

        <p className="text-sm font-medium">
          {t("anomalies.threshold", { count: report.threshold })}
        </p>

        <section className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-semibold">
            {t("anomalies.cashTitle")}
          </h3>

          {report.cashDifferences.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("anomalies.cashEmpty")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">
                  {t("anomalies.cashTitle")}
                </caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      {t("anomalies.date")}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      {t("anomalies.register")}
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      {t("anomalies.cashier")}
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      {t("anomalies.expected")}
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">
                      {t("anomalies.actual")}
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      {t("anomalies.difference")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.cashDifferences.map((difference) => (
                    <tr key={difference.shiftId} className="border-b border-border">
                      <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                        {difference.date}
                      </td>
                      <td className="py-2 pr-3">{difference.registerName}</td>
                      <td className="py-2 pr-3">{difference.cashierName}</td>
                      <td className="py-2 pr-3 text-right">
                        <Amount value={difference.expectedCash} />
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <Amount value={difference.actualCash} />
                      </td>
                      <td className="py-2 text-right font-medium">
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
          <h3 className="font-display text-lg font-semibold">
            {t("anomalies.cancellationsTitle")}
          </h3>

          {report.cancellations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("anomalies.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.cancellations.map((entry) => (
                <li
                  key={entry.userId}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="font-medium">{entry.userName}</span>
                  <span className="text-muted-foreground">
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
          <h3 className="font-display text-lg font-semibold">
            {t("anomalies.discountsTitle")}
          </h3>

          {report.excessiveDiscounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("anomalies.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.excessiveDiscounts.map((entry) => (
                <li
                  key={entry.userId}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="font-medium">{entry.userName}</span>
                  <span className="text-muted-foreground">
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
