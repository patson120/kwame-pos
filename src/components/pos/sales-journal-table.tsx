import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCameroonDateTime } from "@/lib/audit-types";
import {
  buildSalesJournalHref,
  salesJournalPaymentMethodLabelKey,
  salesJournalStatusLabelKey,
  type SalesJournalPage,
  type SalesJournalQueryState,
} from "@/server/sales/sales-journal-domain";

import { PosEmptyState } from "./pos-empty-state";

/**
 * Table du **journal des ventes** — `FCT-312`, `RG-029`, `I18N-03`,
 * décisions `D5`, `D6` et `D7` de l'architecte.
 *
 * ## La lecture est **pure** (`D5`)
 *
 * Le composant n'affiche que des données lues en base : aucune écriture,
 * aucun audit, aucun log.
 *
 * ## La pagination est **serveur** (`D7`)
 *
 * Le composant affiche **une page** de ventes ; les liens de pagination
 * réécrivent l'URL (l'état des filtres est conservé).
 *
 * ## Les montants sont ceux de la **base** (`RG-029`)
 *
 * Le montant affiché est `Sale.totalAmount` — la **même** valeur qui entre
 * dans le chiffre d'affaires du tableau de bord et du Rapport Z. Le journal
 * ne recalcule rien.
 *
 * ## La ligne est **lisible**, la cible est **tactile**
 *
 * Le tableau est **dense** (en-tête collant, montants alignés à droite en
 * chiffres tabulaires) mais **la ligne n'est pas compacte** : elle porte le
 * lien « Voir le détail », qui est une primitive `Button` de 48 px. La
 * garantie tactile de 48 px reste donc intacte (`NFR-07`).
 */

/** Propriétés de la table du journal. */
export interface SalesJournalTableProps {
  /** Page du journal à afficher. */
  readonly page: SalesJournalPage;
  /** État de filtration courant (issu de l'URL). */
  readonly state: SalesJournalQueryState;
}

/**
 * Table du journal des ventes.
 *
 * @param props Propriétés de la table.
 * @returns La table.
 */
export async function SalesJournalTable({ page, state }: SalesJournalTableProps) {
  const t = await getTranslations("pos.report.sales");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("table.title")}</CardTitle>
        <p className="type-body text-muted-foreground" aria-live="polite">
          {t("table.total", { count: page.total })}
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {page.items.length === 0 ? (
          <PosEmptyState variant="list" title={t("table.empty")} />
        ) : (
          <div className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle">
            <table className="w-full min-w-[64rem] border-collapse">
              <caption className="sr-only">{t("table.title")}</caption>
              <thead className="sticky top-0 z-10 bg-surface-1">
                <tr className="border-b border-border-subtle text-left">
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.invoiceNo")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.occurredAt")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.register")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.cashier")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.customer")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-right type-label text-muted-foreground"
                  >
                    {t("columns.total")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.payment")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.status")}
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-right type-label text-muted-foreground"
                  >
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-border-subtle align-top last:border-b-0"
                  >
                    <td className="px-3 py-2 whitespace-nowrap type-body font-medium text-foreground">
                      {row.invoiceNo}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap type-body text-muted-foreground">
                      {formatCameroonDateTime(new Date(row.occurredAt))}
                    </td>
                    <td className="px-3 py-2 type-body text-foreground">
                      {row.registerName}
                    </td>
                    <td className="px-3 py-2 type-body text-foreground">
                      {row.cashierName}
                    </td>
                    <td className="px-3 py-2 type-body text-foreground">
                      {row.customerName ?? t("methods.none")}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Amount value={row.totalAmount} />
                    </td>
                    <td className="px-3 py-2 type-body text-foreground">
                      {t(salesJournalPaymentMethodLabelKey(row.paymentMethod))}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          row.status === "PAID"
                            ? "success"
                            : row.status === "REFUNDED"
                              ? "warning"
                              : row.status === "CANCELLED"
                                ? "destructive"
                                : "secondary"
                        }
                      >
                        {t(salesJournalStatusLabelKey(row.status))}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="outline" asChild>
                        <Link href={`/reports/sales/${row.id}`}>
                          {t("table.view")}
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <nav
          aria-label={t("pagination.info", {
            page: page.page,
            count: page.pageCount,
          })}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          {page.page > 1 ? (
            <Button variant="outline" asChild>
              <Link
                href={buildSalesJournalHref({ ...state, page: page.page - 1 })}
              >
                <ChevronLeft aria-hidden="true" />
                {t("pagination.previous")}
              </Link>
            </Button>
          ) : (
            <span />
          )}

          <span className="type-body text-muted-foreground">
            {t("pagination.info", {
              page: page.page,
              count: page.pageCount,
            })}
          </span>

          {page.page < page.pageCount ? (
            <Button variant="outline" asChild>
              <Link
                href={buildSalesJournalHref({ ...state, page: page.page + 1 })}
              >
                {t("pagination.next")}
                <ChevronRight aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      </CardContent>
    </Card>
  );
}
