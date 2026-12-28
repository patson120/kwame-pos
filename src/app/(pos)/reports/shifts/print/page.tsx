import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { sumDecimalStrings } from "@/components/pos/pos-decimal-sum";
import { formatShiftDateTime, parseShiftHistoryFilters } from "@/lib/pos-shift";
import { auth } from "@/server/auth/config";
import { listCashiers, listRegisters, listShiftHistory } from "@/server/cash/shifts";

/**
 * **Vue d'impression** de l'historique des shifts — `FCT-311`, décisions
 * `D1`, `D2` et `D3` de l'architecte.
 *
 * ## Ce que le document porte
 *
 * La caisse, le caissier, l'ouverture, la clôture, le nombre de ventes, le
 * chiffre d'affaires et l'écart de caisse de chaque shift : les **mêmes**
 * colonnes que l'historique affiché à l'écran, et les **mêmes** montants —
 * ils sont lus par le même service (`listShiftHistory`), jamais recalculés.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * Aucun générateur PDF, aucune police embarquée, aucune dépendance : le
 * bouton appelle `window.print()` et le navigateur propose « Enregistrer en
 * PDF ».
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * Le Mode ENEO est un OLED pur : la feuille porte sa propre règle
 * d'impression, qui force le noir sur blanc et annule les fonds de surface.
 *
 * ## Le bouton est **masqué à l'impression** (`D3`)
 *
 * Il est un outil, pas une donnée du document.
 *
 * ## Le document porte **les filtres de l'écran** (`D6`)
 *
 * La vue d'impression lit les **mêmes** paramètres d'URL que l'historique :
 * le document montre donc exactement les shifts qui ont été consultés.
 *
 * ## La page est **purement lecteur** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface ShiftHistoryPrintPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Vue d'impression de l'historique des shifts.
 *
 * @param props Propriétés de la page.
 * @returns La vue d'impression.
 */
export default async function ShiftHistoryPrintPage({
  searchParams,
}: ShiftHistoryPrintPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/shifts/print");
  }

  // Défense en profondeur : la permission `reports` protège les rapports.
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.report");
  const tPrint = await getTranslations("pos.report.print");
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const resolvedSearchParams = await searchParams;
  const filters = parseShiftHistoryFilters(resolvedSearchParams);

  const shifts = await listShiftHistory(filters);
  const [registers, cashiers] = await Promise.all([
    listRegisters(),
    listCashiers(),
  ]);

  const registerName =
    registers.find((register) => register.id === filters.registerId)?.name ?? null;
  const cashierName =
    cashiers.find((cashier) => cashier.id === filters.cashierId)?.name ?? null;

  const filterLines: string[] = [];

  if (filters.from !== null || filters.to !== null) {
    filterLines.push(
      `${t("history.from")} ${filters.from ?? "…"} — ${t("history.to")} ${filters.to ?? "…"}`,
    );
  }

  if (registerName !== null) {
    filterLines.push(`${t("history.register")} : ${registerName}`);
  }

  if (cashierName !== null) {
    filterLines.push(`${t("history.cashier")} : ${cashierName}`);
  }

  const totalSales = shifts.reduce(
    (sum, shift) => sum + shift.salesCount,
    0,
  );
  const totalRevenue = sumDecimalStrings(shifts.map((shift) => shift.revenue));
  const totalDifference = sumDecimalStrings(
    shifts
      .map((shift) => shift.difference)
      .filter((difference): difference is string => difference !== null),
  );

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">
            {t("historyPrint.title")}
          </h2>

          <PrintButton label={tPrint("button")} />
        </div>

        <p className="type-body text-muted-foreground">
          {tPrint("filters")} :{" "}
          {filterLines.length === 0 ? tPrint("none") : filterLines.join(" · ")}
        </p>
      </div>

      {shifts.length === 0 ? (
        <p className="type-body text-muted-foreground">{t("historyPrint.empty")}</p>
      ) : (
        <>
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("historyPrint.title")}</caption>
            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("history.columns.register")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("history.columns.cashier")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("history.columns.openedAt")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("history.columns.closedAt")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("history.columns.sales")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("history.columns.revenue")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("history.columns.difference")}
                </th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((shift) => (
                <tr key={shift.id} className="border-b border-border-subtle">
                  <td className="py-2 pr-3 type-body">{shift.registerName}</td>
                  <td className="py-2 pr-3 type-body">{shift.cashierName}</td>
                  <td className="py-2 pr-3 type-body">
                    {formatShiftDateTime(shift.openedAt, locale)}
                  </td>
                  <td className="py-2 pr-3 type-body">
                    {shift.closedAt === null
                      ? t("history.statusOpen")
                      : formatShiftDateTime(shift.closedAt, locale)}
                  </td>
                  <td className="py-2 pr-3 text-right type-body tabular-nums">
                    {shift.salesCount}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={shift.revenue} />
                  </td>
                  <td className="py-2 text-right">
                    {shift.difference === null ? (
                      <span className="type-body text-muted-foreground">
                        {t("history.noValue")}
                      </span>
                    ) : (
                      <Amount value={shift.difference} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex flex-col gap-1">
            <h3 className="type-heading text-foreground">
              {t("historyPrint.totals")}
            </h3>

            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
              <dt className="type-body text-muted-foreground">
                {t("history.columns.sales")}
              </dt>
              <dd className="text-right type-body tabular-nums text-foreground">
                {totalSales}
              </dd>

              <dt className="type-body text-muted-foreground">
                {t("history.columns.revenue")}
              </dt>
              <dd className="text-right">
                <Amount value={totalRevenue} />
              </dd>

              <dt className="type-body text-muted-foreground">
                {t("history.columns.difference")}
              </dt>
              <dd className="text-right">
                <Amount value={totalDifference} />
              </dd>
            </dl>
          </div>
        </>
      )}

      <p className="type-caption text-muted-foreground">{tPrint("footer")}</p>
    </PrintSheet>
  );
}
