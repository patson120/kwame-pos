"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { SubmitEvent } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatFCFA } from "@/lib/format";
import { buildCsv } from "@/lib/pos-shift";
import type {
  RegisterView,
  ShiftHistoryFilters,
  ShiftSummaryView,
} from "@/lib/pos-shift";
import { formatShiftDateTime } from "@/lib/pos-shift";

import { downloadCsvFile } from "./csv-download";
import { PosEmptyState } from "./pos-empty-state";
import { PosKpiTile } from "./pos-kpi-tile";
import { sumDecimalStrings } from "./pos-decimal-sum";
import { usePosToast } from "./pos-toast";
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
 *
 * ## L'écran se lit en trois temps
 *
 * 1. les **indicateurs** de la sélection (ventes, chiffre d'affaires, écart
 *    cumulé) ;
 * 2. les **filtres** — l'action primaire de l'écran ;
 * 3. le **tableau**, à en-tête collant, montants alignés à droite en chiffres
 *    tabulaires, première colonne collante.
 *
 * ## Le filtre ne **masque** aucune caisse (`FCT-205`, `FCT-207`, `R5`)
 *
 * La liste des caisses du filtre vient de `listRegisters()` : elle porte
 * **toutes** les caisses de la boutique, **désactivées comprises** — une
 * caisse qui a servi ne disparaît jamais de l'historique, elle n'est pas
 * réécrite. Le marqueur « désactivée » est **ajouté au libellé** de l'option
 * (clé **réutilisée** `registers.state.disabled`) : il informe le
 * auditeur, il ne le prive d'aucun filtre.
 */

/** Nombre de lignes de squelette rendues pendant le filtrage. */
const SKELETON_ROWS = 6;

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
  /*
   * L'état **actif / désactivé** d'une caisse est déjà traduit dans le
   * namespace `registers` (`registers.state.disabled`) : la clé est
   * **réutilisée**, jamais recopiée (parité stricte FR/EN).
   */
  const tRegisters = useTranslations("registers");
  const locale = useLocale();
  const router = useRouter();
  const { notify } = usePosToast();
  const [isFiltering, startFiltering] = useTransition();

  const language = locale === "en" ? "en" : "fr";

  /*
   * Les **indicateurs** de la sélection sont agrégés **exactement** : les
   * montants sont des chaînes décimales, leur somme est donc calculée en
   * arithmétique entière (`RG-014`, `AD-13`) — jamais en `Float`.
   */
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

  /**
   * Applique les filtres courants.
   *
   * La navigation est marquée comme **transition** : pendant sa durée, le
   * tableau affiche un **squelette** (`CDC v2.32` § 4.3, pattern
   * « squelette »).
   *
   * @param event Événement de soumission du formulaire.
   */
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

    startFiltering(() => {
      router.push(
        query.length === 0 ? "/reports/shifts" : `/reports/shifts?${query}`,
      );
    });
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
      formatShiftDateTime(shift.openedAt, language),
      shift.closedAt === null
        ? t("history.statusOpen")
        : formatShiftDateTime(shift.closedAt, language),
      String(shift.salesCount),
      shift.revenue,
      shift.difference ?? "",
      shift.closedAt === null ? t("history.statusOpen") : t("history.statusClosed"),
    ]);

    downloadCsvFile("shifts-historique.csv", buildCsv([header, ...rows]));

    /*
     * L'export est produit : la confirmation est **éphémère** (toast)
     * (`CDC v2.32` § 4.3, pattern « toast »).
     */
    notify("info", t("history.export"));
  }

  return (
    <div className="flex flex-col gap-4">
      {/*
        Les **indicateurs** de la sélection courante : ils résument la
        liste **avant** de la lire, et sont alignés en chiffres tabulaires.
      */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <PosKpiTile
          label={t("history.columns.sales")}
          value={String(totalSales)}
        />

        <PosKpiTile
          label={t("history.columns.revenue")}
          value={formatFCFA(totalRevenue)}
        />

        <PosKpiTile
          label={t("history.columns.difference")}
          value={formatFCFA(totalDifference)}
          tone={totalDifference === "0.00" ? "default" : "warning"}
          className="col-span-2 sm:col-span-1"
        />
      </div>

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
                className="min-h-touch w-full rounded-control border border-input bg-surface-1 px-4 py-3 type-body"
              >
                <option value="">{t("history.allRegisters")}</option>
                {registers.map((register) => (
                  <option key={register.id} value={register.id}>
                    {register.isActive
                      ? register.name
                      : `${register.name} — ${tRegisters("state.disabled")}`}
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
                className="min-h-touch w-full rounded-control border border-input bg-surface-1 px-4 py-3 type-body"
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
              {/*
                L'action **primaire** de l'écran : appliquer les filtres. Les
                deux autres actions sont **secondaires**.
              */}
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
          {isFiltering ? (
            /*
              Pendant l'application des filtres, le tableau affiche un
              **squelette** : la forme de la future donnée est déjà là
              (`CDC v2.32` § 4.3, pattern « squelette »).
            */
            <div aria-hidden="true" className="flex flex-col gap-2">
              {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : shifts.length === 0 ? (
            <PosEmptyState variant="list" title={t("history.empty")} />
          ) : (
            /*
              Le **tableau** des shifts : l'en-tête est **collant** (il reste
              lisible au défilement), la première colonne est **collante** à
              gauche (la caisse reste lisible quand les colonnes défilent),
              et les montants sont alignés à droite en chiffres **tabulaires**.
            */
            <div className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle">
              <table className="w-full min-w-[56rem] border-collapse">
                <thead className="sticky top-0 z-10 bg-surface-2">
                  <tr className="border-b border-border-subtle">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-surface-2 px-3 py-2 text-left type-label text-foreground"
                    >
                      {t("history.columns.register")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left type-label text-foreground"
                    >
                      {t("history.columns.cashier")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left type-label text-foreground"
                    >
                      {t("history.columns.openedAt")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left type-label text-foreground"
                    >
                      {t("history.columns.closedAt")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-foreground"
                    >
                      {t("history.columns.sales")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-foreground"
                    >
                      {t("history.columns.revenue")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-foreground"
                    >
                      {t("history.columns.difference")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left type-label text-foreground"
                    >
                      {t("history.columns.status")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-foreground"
                    >
                      {t("history.columns.actions")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {shifts.map((shift) => (
                    <tr
                      key={shift.id}
                      className="border-b border-border-subtle last:border-b-0"
                    >
                      <td className="sticky left-0 bg-surface-1 px-3 py-2 type-body text-foreground">
                        {shift.registerName}
                      </td>
                      <td className="px-3 py-2 type-body text-foreground">
                        {shift.cashierName}
                      </td>
                      <td className="px-3 py-2 type-body text-muted-foreground">
                        {formatShiftDateTime(shift.openedAt, language)}
                      </td>
                      <td className="px-3 py-2 type-body text-muted-foreground">
                        {shift.closedAt === null
                          ? t("history.statusOpen")
                          : formatShiftDateTime(shift.closedAt, language)}
                      </td>
                      <td className="px-3 py-2 text-right type-body text-amount tabular-nums text-foreground">
                        {shift.salesCount}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={shift.revenue} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        {shift.difference === null ? (
                          <span className="type-body text-muted-foreground">
                            {t("history.noValue")}
                          </span>
                        ) : (
                          <Amount value={shift.difference} />
                        )}
                      </td>
                      <td className="px-3 py-2">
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
                      <td className="px-3 py-2 text-right">
                        <Link
                          href={`/reports/shifts/${shift.id}`}
                          className="inline-flex min-h-touch items-center justify-center rounded-control border border-border bg-surface-1 px-4 py-2 type-body font-medium"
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
