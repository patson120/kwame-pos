import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCameroonDateTime } from "@/lib/audit-types";
import {
  salesJournalPaymentMethodLabelKey,
  salesJournalStatusLabelKey,
  type SalesJournalDetail,
} from "@/server/sales/sales-journal-domain";

import { PosEmptyState } from "./pos-empty-state";

/**
 * Fiche d'une **vente** du journal des ventes — `FCT-312`, `RG-029`.
 *
 * ## La fiche est **en lecture seule** (`D5`)
 *
 * Elle affiche les lignes, les encaissements, les remises et les totaux :
 * elle ne propose **aucune** action d'écriture. Un remboursement ne se fait
 * que par `/pos/refunds`, et le reçu ESC/POS s'imprime à l'encaissement —
 * il n'est donc pas réimprimé ici.
 *
 * ## Les montants sont ceux de la **base** (`RG-029`)
 *
 * Les totaux affichés sont `Sale.subTotal`, `Sale.discountAmount` et
 * `Sale.totalAmount` — les **mêmes** valeurs qui entrent dans le chiffre
 * d'affaires du tableau de bord et du Rapport Z. La fiche ne recalcule rien.
 */

/** Propriétés de la fiche de vente. */
export interface SaleDetailViewProps {
  /** Fiche de la vente. */
  readonly detail: SalesJournalDetail;
}

/**
 * Fiche d'une vente du journal.
 *
 * @param props Propriétés de la fiche.
 * @returns La fiche.
 */
export async function SaleDetailView({ detail }: SaleDetailViewProps) {
  const t = await getTranslations("pos.report.sales");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="outline" asChild>
          <Link href="/reports/sales">
            <ArrowLeft aria-hidden="true" />
            {t("detail.back")}
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("detail.identity")}</CardTitle>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <dt className="type-body text-muted-foreground">
              {t("detail.invoiceNo")}
            </dt>
            <dd className="type-body font-medium text-foreground">
              {detail.invoiceNo}
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.occurredAt")}
            </dt>
            <dd className="type-body text-foreground">
              {formatCameroonDateTime(new Date(detail.occurredAt))}
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.register")}
            </dt>
            <dd className="type-body text-foreground">{detail.registerName}</dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.cashier")}
            </dt>
            <dd className="type-body text-foreground">{detail.cashierName}</dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.customer")}
            </dt>
            <dd className="type-body text-foreground">
              {detail.customerName ?? t("methods.none")}
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.phone")}
            </dt>
            <dd className="type-body text-foreground">
              {detail.customerPhone ?? t("methods.none")}
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.status")}
            </dt>
            <dd className="type-body text-foreground">
              <Badge
                variant={
                  detail.status === "PAID"
                    ? "success"
                    : detail.status === "REFUNDED"
                      ? "warning"
                      : detail.status === "CANCELLED"
                        ? "destructive"
                        : "secondary"
                }
              >
                {t(salesJournalStatusLabelKey(detail.status))}
              </Badge>
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.payment")}
            </dt>
            <dd className="type-body text-foreground">
              {t(salesJournalPaymentMethodLabelKey(detail.paymentMethod))}
            </dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("detail.items")}</CardTitle>
        </CardHeader>

        <CardContent>
          {detail.items.length === 0 ? (
            <PosEmptyState variant="list" title={t("detail.itemsEmpty")} />
          ) : (
            <div className="overflow-auto rounded-card border border-border-subtle">
              <table className="w-full min-w-[48rem] border-collapse">
                <caption className="sr-only">{t("detail.items")}</caption>
                <thead className="bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("detail.product")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("detail.quantity")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("detail.unitPrice")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("detail.discount")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("detail.lineTotal")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item, index) => (
                    <tr
                      key={`${item.name}-${String(index)}`}
                      className="border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-3 py-2 type-body text-foreground">
                        {item.name}

                        {item.isWholesale ? (
                          <Badge variant="accent" className="ml-2">
                            {t("detail.wholesale")}
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right type-body tabular-nums text-foreground">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={item.unitPrice} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={item.discount} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={item.totalPrice} />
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
          <CardTitle>{t("detail.payments")}</CardTitle>
        </CardHeader>

        <CardContent>
          {detail.payments.length === 0 ? (
            <PosEmptyState variant="list" title={t("detail.paymentsEmpty")} />
          ) : (
            <div className="overflow-auto rounded-card border border-border-subtle">
              <table className="w-full border-collapse">
                <caption className="sr-only">{t("detail.payments")}</caption>
                <thead className="bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("columns.payment")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("detail.reference")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("columns.total")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detail.payments.map((payment, index) => (
                    <tr
                      key={`${payment.method}-${String(index)}`}
                      className="border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-3 py-2 type-body text-foreground">
                        {t(salesJournalPaymentMethodLabelKey(payment.method))}
                      </td>
                      <td className="px-3 py-2 type-body text-muted-foreground">
                        {payment.reference ?? t("methods.none")}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Amount value={payment.amount} />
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
          <CardTitle>{t("detail.totals")}</CardTitle>
        </CardHeader>

        <CardContent>
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <dt className="type-body text-muted-foreground">
              {t("detail.subTotal")}
            </dt>
            <dd className="text-right">
              <Amount value={detail.subTotal} />
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.ticketDiscount")}
            </dt>
            <dd className="text-right">
              <Amount value={detail.discountAmount} />
            </dd>

            <dt className="type-body font-medium text-foreground">
              {t("detail.total")}
            </dt>
            <dd className="text-right">
              <Amount value={detail.totalAmount} size="title" />
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.tendered")}
            </dt>
            <dd className="text-right">
              <Amount value={detail.amountTendered} />
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.change")}
            </dt>
            <dd className="text-right">
              <Amount value={detail.changeGiven} />
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.loyaltyEarned")}
            </dt>
            <dd className="text-right type-body tabular-nums text-foreground">
              {detail.loyaltyPointsEarned}
            </dd>

            <dt className="type-body text-muted-foreground">
              {t("detail.loyaltyRedeemed")}
            </dt>
            <dd className="text-right type-body tabular-nums text-foreground">
              {detail.loyaltyPointsRedeemed}
            </dd>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
