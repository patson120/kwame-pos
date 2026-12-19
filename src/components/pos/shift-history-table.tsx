"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SubmitEvent } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildCsv } from "@/lib/pos-shift";
import type {
  RegisterView,
  ShiftHistoryFilters,
  ShiftSummaryView,
} from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";

import { downloadCsvFile } from "./csv-download";

/**
 * Historique des **shifts** — `FCT-205`.
 *
 * ## Les filtres sont appliqués **côté serveur**
 *
 * Le formulaire est un formulaire `GET` vers `/reports/shifts` : les filtres
 * (caisse, caissier, période) sont lus par le serveur et appliqués **en
 * base**. Le client ne reçoit que les lignes demandées.
 *
 * ## L'export CSV est produit **côté client**
 *
 * Il n'y a **aucune dépendance** supplémentaire : le CSV est assemblé à
 * partir des lignes affichées (`AD-14`).
 */

/** Propriétés du {@link ShiftHistoryTable}. */
export interface ShiftHistoryTableProps {
  /** Shifts listés. */
  readonly shifts: readonly ShiftSummaryView[];
  /** Caisses disponibles (filtre). */
  readonly registers: readonly RegisterView[];
  /** Caissiers disponibles (filtre). */
  readonly cashiers: readonly { readonly id: string; readonly name: string }[];
  /** Filtres appliqués. */
  readonly filters: ShiftHistoryFilters;
}

/**
 * Tableau de l'historique des shifts.
 *
 * @param props Propriétés du tableau.
 * @returns Le tableau.
 */
export function ShiftHistoryTable({
  shifts,
  registers,
  cashiers,
  filters,
}: ShiftHistoryTableProps) {
  const t = useTranslations("pos.report");
  const locale = useLocale();
  const router = useRouter();

  function applyFilters(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();

    for (const [key, value] of data.entries()) {
      if (typeof value === "string" && value.trim().length > 0) {
        params.set(key, value.trim());
      }
    }

    const query = params.toString();

    router.push(
      query.length === 0 ? "/reports/shifts" : `/reports/shifts?${query}`,
    );
  }

  function exportCsv(): void {
    const header = [
      t("history.columns.register"),
      t("history.columns.cashier"),
      t("history.columns.openedAt"),
      t("history.columns.closedAt"),
      t("history.columns.sales"),
      t("history.columns.revenue"),
      t("history.columns.difference"),
      t("history.columns.status"),
    ];

    const rows = shifts.map((shift) => [
      shift.registerName,
      shift.cashierName,
      formatShiftDateTime(shift.openedAt, locale === "en" ? "en" : "fr"),
      shift.closedAt === null
        ? t("history.statusOpen")
        : formatShiftDateTime(shift.closedAt, locale === "en" ? "en" : "fr"),
      String(shift.salesCount),
      shift.revenue,
      shift.difference ?? "",
      shift.closedAt === null ? t("history.statusOpen") : t("history.statusClosed"),
    ]);

    downloadCsvFile("shifts-historique.csv", buildCsv([header, ...rows]));
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("history.filters")}</CardTitle>
        </CardHeader>

        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={applyFilters}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-register">
                {t("history.register")}
              </Label>
              <select
                id="filter-register"
                name="register"
                defaultValue={filters.registerId ?? ""}
                className="min-h-touch w-full rounded-2xl border border-input bg-card px-4 py-3 text-base shadow-clay-inset"
              >
                <option value="">{t("history.allRegisters")}</option>
                {registers.map((register) => (
                  <option key={register.id} value={register.id}>
                    {register.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-cashier">{t("history.cashier")}</Label>
              <select
                id="filter-cashier"
                name="cashier"
                defaultValue={filters.cashierId ?? ""}
                className="min-h-touch w-full rounded-2xl border border-input bg-card px-4 py-3 text-base shadow-clay-inset"
              >
                <option value="">{t("history.allCashiers")}</option>
                {cashiers.map((cashier) => (
                  <option key={cashier.id} value={cashier.id}>
                    {cashier.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-from">{t("history.from")}</Label>
              <Input
                id="filter-from"
                name="from"
                type="date"
                defaultValue={filters.from ?? ""}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-to">{t("history.to")}</Label>
              <Input
                id="filter-to"
                name="to"
                type="date"
                defaultValue={filters.to ?? ""}
              />
            </div>

            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit">{t("history.apply")}</Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  router.push("/reports/shifts");
                }}
              >
                {t("history.reset")}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={shifts.length === 0}
                onClick={exportCsv}
              >
                {t("history.export")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("history.title")}</CardTitle>
        </CardHeader>

        <CardContent>
          {shifts.length === 0 ? (
            <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
              {t("history.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.register")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.cashier")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.openedAt")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.closedAt")}
                    </th>
                    <th scope="col" className="p-2 text-right font-semibold">
                      {t("history.columns.sales")}
                    </th>
                    <th scope="col" className="p-2 text-right font-semibold">
                      {t("history.columns.revenue")}
                    </th>
                    <th scope="col" className="p-2 text-right font-semibold">
                      {t("history.columns.difference")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.status")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("history.columns.actions")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {shifts.map((shift) => (
                    <tr key={shift.id} className="border-b border-border/60">
                      <td className="p-2">{shift.registerName}</td>
                      <td className="p-2">{shift.cashierName}</td>
                      <td className="p-2">
                        {formatShiftDateTime(
                          shift.openedAt,
                          locale === "en" ? "en" : "fr",
                        )}
                      </td>
                      <td className="p-2">
                        {shift.closedAt === null
                          ? t("history.statusOpen")
                          : formatShiftDateTime(
                              shift.closedAt,
                              locale === "en" ? "en" : "fr",
                            )}
                      </td>
                      <td className="p-2 text-right tabular-nums">
                        {shift.salesCount}
                      </td>
                      <td className="p-2 text-right">
                        <Amount value={shift.revenue} />
                      </td>
                      <td className="p-2 text-right">
                        {shift.difference === null ? (
                          <span className="text-muted-foreground">
                            {t("history.noValue")}
                          </span>
                        ) : (
                          <Amount value={shift.difference} />
                        )}
                      </td>
                      <td className="p-2">
                        <Badge
                          variant={
                            shift.closedAt === null ? "success" : "secondary"
                          }
                        >
                          {shift.closedAt === null
                            ? t("history.statusOpen")
                            : t("history.statusClosed")}
                        </Badge>
                      </td>
                      <td className="p-2">
                        <Link
                          href={`/reports/shifts/${shift.id}`}
                          className="inline-flex min-h-touch items-center rounded-2xl border border-border bg-card px-4 py-2 font-medium shadow-clay-inset"
                        >
                          {t("history.view")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
