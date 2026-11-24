"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import { buildCsv } from "@/lib/pos-shift";
import type { ZAlert, ZReportView } from "@/lib/pos-shift";
import { formatShiftDate, formatShiftDateTime } from "@/lib/pos-shift";

import { downloadCsvFile } from "./csv-download";

/**
 * Rapport Z — `FCT-204`, `§13.3`, `AD-14`.
 *
 * ## Les 7 blocs du CDC
 *
 * Identité · Chiffre d'affaires · Encaissements par mode · Caisse ·
 * Mouvements de caisse · Dettes du shift · Alertes. Ils sont rendus dans cet
 * ordre, et **tous** sont présents : un bloc manquant serait un rapport
 * incomplet.
 *
 * ## Exportable et imprimable (`AD-14`)
 *
 * - **CSV** : assemblé **côté client**, sans dépendance supplémentaire, avec
 *   le séparateur point-virgule attendu par Excel en français ;
 * - **impression** : `window.print()` et une feuille de style d'impression
 *   qui n'imprime que le rapport — la navigation du shell est masquée.
 *
 * ## Réservé à l'`Admin`
 *
 * La page qui porte ce rapport exige la permission `reports` (`AD-09`) : les
 * montants attendus et les écarts — masqués au caissier pendant la clôture
 * (`RG-021`) — n'y sont lisibles que par les porteurs de cette permission.
 */

/** Feuille de style d'impression — `AD-14`. */
const PRINT_STYLES = `
@media print {
  body * {
    visibility: hidden !important;
  }

  .kwame-z-report,
  .kwame-z-report * {
    visibility: visible !important;
  }

  .kwame-z-report {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    width: 100% !important;
    padding: 0 !important;
  }

  .kwame-z-report-actions {
    display: none !important;
  }
}
`;

/** Propriétés du {@link ZReportView}. */
export interface ZReportViewProps {
  /** Rapport assemblé par le serveur. */
  readonly report: ZReportView;
}

/**
 * Affiche le Rapport Z.
 *
 * @param props Propriétés du rapport.
 * @returns Le rapport.
 */
export function ZReportView({ report }: ZReportViewProps) {
  const t = useTranslations("pos.report");
  const locale = useLocale();
  const language = locale === "en" ? "en" : "fr";

  function alertLabel(alert: ZAlert): string {
    switch (alert.kind) {
      case "cash-difference":
        return t("z.alerts.cash-difference");
      case "discount-over-limit":
        return t("z.alerts.discount-over-limit");
      case "cancelled-sale":
        return t("z.alerts.cancelled-sale");
      case "sensitive-action":
        return t("z.alerts.sensitive-action");
    }
  }

  function movementLabel(type: "PAY_IN" | "PAY_OUT" | "REFUND"): string {
    if (type === "PAY_IN") {
      return t("z.fields.payIn");
    }

    if (type === "REFUND") {
      return t("z.fields.refund");
    }

    return t("z.fields.payOut");
  }

  function exportCsv(): void {
    const rows: string[][] = [
      [t("z.title"), t("z.fields.shiftId"), report.identity.shiftId],
      [t("z.blocks.identity"), t("z.fields.shop"), report.identity.shopName],
      [
        t("z.blocks.identity"),
        t("z.fields.register"),
        report.identity.registerName,
      ],
      [
        t("z.blocks.identity"),
        t("z.fields.cashier"),
        report.identity.cashierName,
      ],
      [
        t("z.blocks.identity"),
        t("z.fields.openedAt"),
        formatShiftDateTime(report.identity.openedAt, language),
      ],
      [
        t("z.blocks.identity"),
        t("z.fields.closedAt"),
        report.identity.closedAt === null
          ? t("z.fields.openShift")
          : formatShiftDateTime(report.identity.closedAt, language),
      ],
      [t("z.blocks.revenue"), t("z.fields.revenue"), report.revenue.total],
      [
        t("z.blocks.revenue"),
        t("z.fields.salesCount"),
        String(report.revenue.salesCount),
      ],
      [
        t("z.blocks.revenue"),
        t("z.fields.averageBasket"),
        report.revenue.averageBasket,
      ],
      [
        t("z.blocks.revenue"),
        t("z.fields.refunds"),
        report.refunds.total,
      ],
      [
        t("z.blocks.revenue"),
        t("z.fields.refundsCount"),
        String(report.refunds.count),
      ],
      [t("z.blocks.payments"), t("z.fields.cash"), report.payments.cash],
      [t("z.blocks.payments"), t("z.fields.momo"), report.payments.momo],
      [
        t("z.blocks.payments"),
        t("z.fields.orangeMoney"),
        report.payments.orangeMoney,
      ],
      [t("z.blocks.payments"), t("z.fields.credit"), report.payments.credit],
      [t("z.blocks.payments"), t("z.fields.split"), report.payments.split],
      [
        t("z.blocks.payments"),
        t("z.fields.liquidSubtotal"),
        report.payments.liquidSubtotal,
      ],
      [
        t("z.blocks.cashbox"),
        t("z.fields.startingCash"),
        report.cashbox.startingCash,
      ],
      [
        t("z.blocks.cashbox"),
        t("z.fields.expectedAmount"),
        report.cashbox.expectedCash,
      ],
      [
        t("z.blocks.cashbox"),
        t("z.fields.countedAmount"),
        report.cashbox.actualCash ?? "",
      ],
      [
        t("z.blocks.cashbox"),
        t("z.fields.difference"),
        report.cashbox.cashDifference ?? "",
      ],
    ];

    for (const movement of report.movements.entries) {
      rows.push([
        t("z.blocks.movements"),
        movementLabel(movement.type),
        `${movement.amount} — ${movement.reason} — ${formatShiftDateTime(movement.createdAt, language)}`,
      ]);
    }

    for (const debt of report.debts.lines) {
      rows.push([
        t("z.blocks.debts"),
        `${debt.invoiceNo} — ${debt.customerName}`,
        `${debt.amount} — ${debt.outstanding} — ${formatShiftDate(debt.dueDate, language)}`,
      ]);
    }

    for (const alert of report.alerts.alerts) {
      rows.push([
        t("z.blocks.alerts"),
        alertLabel(alert),
        `${alert.amount ?? ""} ${alert.detail ?? ""} ${formatShiftDateTime(alert.occurredAt, language)}`.trim(),
      ]);
    }

    downloadCsvFile(`rapport-z-${report.identity.shiftId}.csv`, buildCsv(rows));
  }

  return (
    <article className="kwame-z-report flex flex-col gap-6">
      <style>{PRINT_STYLES}</style>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {t("z.title")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("z.subtitle", { shop: report.identity.shopName })}
            </p>
          </div>

          <div className="kwame-z-report-actions flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportCsv}>
              {t("z.export")}
            </Button>

            <Button
              variant="outline"
              onClick={() => {
                window.print();
              }}
            >
              {t("z.print")}
            </Button>

            <Link
              href="/reports/shifts"
              className="inline-flex min-h-touch items-center justify-center rounded-2xl border border-border bg-card px-6 py-3 font-medium shadow-clay-inset"
            >
              {t("z.back")}
            </Link>
          </div>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.identity")}</CardTitle>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("z.fields.shop")} value={report.identity.shopName} />
          <Field
            label={t("z.fields.register")}
            value={report.identity.registerName}
          />
          <Field
            label={t("z.fields.cashier")}
            value={report.identity.cashierName}
          />
          <Field
            label={t("z.fields.shiftId")}
            value={report.identity.shiftId}
            mono
          />
          <Field
            label={t("z.fields.openedAt")}
            value={formatShiftDateTime(report.identity.openedAt, language)}
          />
          <Field
            label={t("z.fields.closedAt")}
            value={
              report.identity.closedAt === null
                ? t("z.fields.openShift")
                : formatShiftDateTime(report.identity.closedAt, language)
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.revenue")}</CardTitle>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Field
            label={t("z.fields.revenue")}
            value={formatAmount(report.revenue.total)}
          />
          <Field
            label={t("z.fields.salesCount")}
            value={String(report.revenue.salesCount)}
          />
          <Field
            label={t("z.fields.averageBasket")}
            value={formatAmount(report.revenue.averageBasket)}
          />
        </CardContent>

        {/*
          Les **remboursements** sont **distincts** du chiffre d'affaires
          (`CDC v2.19`) : la vente remboursée en **sort**, mais l'argent
          sorti du tiroir reste **visible** pour l'expert.
        */}
        <CardContent className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <Field
            label={t("z.fields.refunds")}
            value={formatAmount(report.refunds.total)}
          />
          <Field
            label={t("z.fields.refundsCount")}
            value={String(report.refunds.count)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.payments")}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-2">
          <PaymentRow label={t("z.fields.cash")} value={report.payments.cash} />
          <PaymentRow label={t("z.fields.momo")} value={report.payments.momo} />
          <PaymentRow
            label={t("z.fields.orangeMoney")}
            value={report.payments.orangeMoney}
          />
          <PaymentRow
            label={t("z.fields.credit")}
            value={report.payments.credit}
          />
          <PaymentRow label={t("z.fields.split")} value={report.payments.split} />
          <PaymentRow
            label={t("z.fields.liquidSubtotal")}
            value={report.payments.liquidSubtotal}
            emphasis
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.cashbox")}</CardTitle>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field
            label={t("z.fields.startingCash")}
            value={formatAmount(report.cashbox.startingCash)}
          />
          <Field
            label={t("z.fields.expectedAmount")}
            value={formatAmount(report.cashbox.expectedCash)}
          />
          <Field
            label={t("z.fields.countedAmount")}
            value={
              report.cashbox.actualCash === null
                ? t("history.noValue")
                : formatAmount(report.cashbox.actualCash)
            }
          />
          <Field
            label={t("z.fields.difference")}
            value={
              report.cashbox.cashDifference === null
                ? t("history.noValue")
                : formatAmount(report.cashbox.cashDifference)
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.movements")}</CardTitle>
        </CardHeader>

        <CardContent>
          {report.movements.entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("z.fields.noMovements")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.movements.entries.map((movement) => (
                <li
                  key={movement.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3"
                >
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        movement.type === "PAY_IN"
                          ? "success"
                          : movement.type === "REFUND"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {movementLabel(movement.type)}
                    </Badge>
                    <span className="text-sm">{movement.reason}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {formatShiftDateTime(movement.createdAt, language)}
                    </span>
                    <Amount value={movement.amount} className="font-semibold" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.debts")}</CardTitle>
        </CardHeader>

        <CardContent>
          {report.debts.lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("z.fields.noDebts")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th scope="col" className="p-2 font-semibold">
                      {t("z.fields.invoiceNo")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("z.fields.customer")}
                    </th>
                    <th scope="col" className="p-2 font-semibold">
                      {t("z.fields.dueDate")}
                    </th>
                    <th scope="col" className="p-2 text-right font-semibold">
                      {t("z.fields.amount")}
                    </th>
                    <th scope="col" className="p-2 text-right font-semibold">
                      {t("z.fields.outstanding")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {report.debts.lines.map((debt) => (
                    <tr
                      key={`${debt.saleId}-${debt.invoiceNo}`}
                      className="border-b border-border/60"
                    >
                      <td className="p-2">{debt.invoiceNo}</td>
                      <td className="p-2">
                        {debt.customerName}
                        <span className="block text-xs text-muted-foreground">
                          {debt.customerPhone}
                        </span>
                      </td>
                      <td className="p-2">
                        {formatShiftDate(debt.dueDate, language)}
                      </td>
                      <td className="p-2 text-right">
                        <Amount value={debt.amount} />
                      </td>
                      <td className="p-2 text-right">
                        <Amount value={debt.outstanding} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("z.blocks.alerts")}</CardTitle>
        </CardHeader>

        <CardContent>
          {report.alerts.alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("z.fields.noAlerts")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {report.alerts.alerts.map((alert, index) => (
                <li
                  key={`${alert.kind}-${alert.occurredAt}-${String(index)}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold">
                      {alertLabel(alert)}
                    </span>

                    {alert.detail === null ? null : (
                      <span className="text-xs text-muted-foreground">
                        {alert.detail}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {formatShiftDateTime(alert.occurredAt, language)}
                    </span>

                    {alert.amount === null ? null : (
                      <Amount value={alert.amount} className="font-semibold" />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </article>
  );
}

/**
 * Formatte un montant pour un affichage textuel — `RG-029`.
 *
 * Le formatage passe par `formatFCFA()` : aucun montant n'est converti en
 * `Float` pour être affiché (`AD-13`).
 *
 * @param value Montant, en chaîne décimale exacte.
 * @returns Le montant formaté en FCFA.
 */
function formatAmount(value: string): string {
  return formatFCFA(value);
}

/** Propriétés du {@link Field}. */
interface FieldProps {
  /** Libellé du champ. */
  readonly label: string;
  /** Valeur affichée. */
  readonly value: string;
  /** Affiche la valeur en style « code » (identifiants). */
  readonly mono?: boolean;
}

/**
 * Champ libellé / valeur du Rapport Z.
 *
 * @param props Propriétés du champ.
 * @returns Le champ.
 */
function Field({ label, value, mono = false }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={mono ? "font-mono text-sm" : "font-medium"}>
        {value}
      </span>
    </div>
  );
}

/** Propriétés du {@link PaymentRow}. */
interface PaymentRowProps {
  /** Libellé du mode de paiement. */
  readonly label: string;
  /** Montant encaissé. */
  readonly value: string;
  /** Met la ligne en évidence (sous-total). */
  readonly emphasis?: boolean;
}

/**
 * Ligne « mode de paiement — montant » du Rapport Z.
 *
 * @param props Propriétés de la ligne.
 * @returns La ligne.
 */
function PaymentRow({ label, value, emphasis = false }: PaymentRowProps) {
  return (
    <div
      className={
        emphasis
          ? "flex items-center justify-between gap-3 border-t border-border pt-2 font-semibold"
          : "flex items-center justify-between gap-3"
      }
    >
      <span className={emphasis ? "font-semibold" : "text-sm"}>{label}</span>
      <Amount value={value} />
    </div>
  );
}
