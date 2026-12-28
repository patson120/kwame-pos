import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { formatCameroonDateTime } from "@/lib/audit-types";
import { parseAuditQuery, toAuditFilters } from "@/lib/audit-query";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { auth } from "@/server/auth/config";
import { readWeeklyAnomalyReport } from "@/server/audit/anomalies";
import {
  listAuditEntriesForExport,
  listAuditUserOptions,
} from "@/server/audit/service";

/**
 * **Vue d'impression** du **journal d'audit** et du **rapport d'anomalies** —
 * `FCT-807`, `FCT-805`, `SEC-04`, `RG-029`, décisions `D1` à `D3` de
 * l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche le journal **filtré** et le rapport d'anomalies **mis en
 * page pour l'impression**, et le bouton « Imprimer / Enregistrer en PDF »
 * appelle `window.print()`. Aucun générateur PDF côté serveur, aucune police
 * embarquée, aucune dépendance supplémentaire.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. Imprimer cette feuille telle quelle
 * produirait un document **illisible** (texte blanc sur papier blanc). La
 * feuille porte donc sa propre règle d'impression — `.print-sheet` force le
 * **noir sur blanc** et annule les fonds de surface.
 *
 * ## Le bouton d'impression n'est **pas** imprimé (`D3`)
 *
 * Il est un outil, pas une donnée du document : il porte `print:hidden`.
 *
 * ## Le journal imprimé est le journal **filtré** (`D9`)
 *
 * Les filtres de l'écran sont **rejoués côté serveur** : le document
 * imprimé porte exactement les entrées que l'écran montrait. Le journal
 * d'audit reste **append-only** (`SEC-01`) : la page ne fait que lire.
 *
 * ## La permission est **héritée**
 *
 * La route `/admin/audit/print` est sous le préfixe `/admin/*`, déjà
 * rattaché à la permission **`management`** (§16.11) : le contrôle
 * ci-dessous est une **défense en profondeur**.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface AdminAuditPrintPageProps {
  /** Paramètres de la requête. */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}

/**
 * Vue d'impression du journal d'audit.
 *
 * @param props Propriétés de la page.
 * @returns La vue d'impression.
 */
export default async function AdminAuditPrintPage({
  searchParams,
}: AdminAuditPrintPageProps) {
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/audit/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `management` sur `/admin/*` (§16.11 — `FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("management")) {
    redirect("/unauthorized");
  }

  const state = parseAuditQuery(resolvedSearchParams);
  const today = cameroonBusinessDate();
  const t = await getTranslations("audit");

  const [entries, report, users] = await Promise.all([
    listAuditEntriesForExport({ filters: toAuditFilters(state) }),
    readWeeklyAnomalyReport(),
    listAuditUserOptions(),
  ]);

  /*
   * Le filtre « utilisateur » porte un **identifiant** : le document imprimé
   * montre le **nom** de l'utilisateur — l'identifiant n'est pas un
   * contenu lisible (`D6`).
   */
  const filteredUserName =
    state.userId === null
      ? null
      : (users.find((user) => user.id === state.userId)?.name ?? null);

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">{t("print.title")}</h2>

          {/*
           * Le bouton d'impression **n'est pas imprimé** : il est un outil,
           * pas une donnée du document (`D3`).
           */}
          <div className="print:hidden">
            <PrintButton label={t("print.printButton")} />
          </div>
        </div>

        <p className="type-body text-muted-foreground">
          {t("print.generatedAt", { date: today })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.filtersTitle")}
        </h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">
            {t("filters.user")}
          </dt>
          <dd className="text-right type-body">
            {filteredUserName ?? "—"}
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("filters.action")}
          </dt>
          <dd className="text-right type-body">{state.action ?? "—"}</dd>

          <dt className="type-body text-muted-foreground">{t("filters.from")}</dt>
          <dd className="text-right type-body">{state.from ?? "—"}</dd>

          <dt className="type-body text-muted-foreground">{t("filters.to")}</dt>
          <dd className="text-right type-body">{state.to ?? "—"}</dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("table.title")}
        </h3>

        {entries.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("table.empty")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("table.title")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("table.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("table.user")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("table.action")}
                </th>
                <th scope="col" className="py-2 type-label text-muted-foreground">
                  {t("table.details")}
                </th>
              </tr>
            </thead>

            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-b border-border-subtle">
                  <th
                    scope="row"
                    className="whitespace-nowrap py-2 pr-3 text-left type-body font-medium"
                  >
                    {formatCameroonDateTime(new Date(entry.createdAt))}
                  </th>

                  <td className="py-2 pr-3 type-body">{entry.userName}</td>

                  <td className="py-2 pr-3 type-body">{entry.action}</td>

                  <td className="py-2 type-body text-muted-foreground">
                    {entry.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("anomalies.title")}
        </h3>

        <p className="type-body text-muted-foreground">
          {t("anomalies.period", {
            start: report.startCivil,
            end: report.endCivil,
          })}
        </p>

        <p className="type-body text-muted-foreground">
          {t("anomalies.threshold", { count: report.threshold })}
        </p>

        <h4 className="type-label text-foreground">
          {t("anomalies.cashTitle")}
        </h4>

        {report.cashDifferences.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("anomalies.cashEmpty")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("anomalies.cashTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("anomalies.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("anomalies.register")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("anomalies.cashier")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("anomalies.expected")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("anomalies.actual")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("anomalies.difference")}
                </th>
              </tr>
            </thead>

            <tbody>
              {report.cashDifferences.map((difference) => (
                <tr
                  key={difference.shiftId}
                  className="border-b border-border-subtle"
                >
                  <th
                    scope="row"
                    className="whitespace-nowrap py-2 pr-3 text-left type-body font-medium"
                  >
                    {difference.date}
                  </th>

                  <td className="py-2 pr-3 type-body">
                    {difference.registerName}
                  </td>

                  <td className="py-2 pr-3 type-body">
                    {difference.cashierName}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    {difference.expectedCash === null ? (
                      <span>—</span>
                    ) : (
                      <Amount value={difference.expectedCash} />
                    )}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    {difference.actualCash === null ? (
                      <span>—</span>
                    ) : (
                      <Amount value={difference.actualCash} />
                    )}
                  </td>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={difference.difference} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h4 className="type-label text-foreground">
          {t("anomalies.cancellationsTitle")}
        </h4>

        {report.cancellations.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("anomalies.empty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {report.cancellations.map((entry) => (
              <li
                key={entry.userId}
                className="grid grid-cols-[1fr_auto] gap-x-6 type-body"
              >
                <span>{entry.userName}</span>
                <span className="text-right tabular-nums">
                  {t("anomalies.occurrences", { count: entry.count })}
                  {entry.isFrequent
                    ? ` — ${t("anomalies.frequent")}`
                    : ` — ${t("anomalies.belowThreshold")}`}
                </span>
              </li>
            ))}
          </ul>
        )}

        <h4 className="type-label text-foreground">
          {t("anomalies.discountsTitle")}
        </h4>

        {report.excessiveDiscounts.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("anomalies.empty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {report.excessiveDiscounts.map((entry) => (
              <li
                key={entry.userId}
                className="grid grid-cols-[1fr_auto] gap-x-6 type-body"
              >
                <span>{entry.userName}</span>
                <span className="text-right tabular-nums">
                  {t("anomalies.occurrences", { count: entry.count })}
                  {entry.isFrequent
                    ? ` — ${t("anomalies.frequent")}`
                    : ` — ${t("anomalies.belowThreshold")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PrintSheet>
  );
}
