import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import {
  buildCustomerHistoryHref,
  type CustomerHistoryQueryState,
} from "@/lib/customers-history-query";
import {
  CUSTOMER_HISTORY_DEBT_STATUS_LABEL_KEYS,
  CUSTOMER_HISTORY_SALE_STATUS_LABEL_KEYS,
  customerHistoryMethodLabelKey,
  formatHistoryCivilDate,
  formatHistoryInstant,
  formatHistoryQuantity,
  type CustomerHistoryDebt,
  type CustomerHistoryLocale,
} from "@/lib/customers-history";
import { CUSTOMER_LANGUAGE_LABEL_KEYS } from "@/lib/customers-types";
import type { CustomerHistoryResult } from "@/server/customers/history-service";

/**
 * **Fiche client complète** — `FCT-706`, `RG-018`, `RG-019`, `RG-029`,
 * `I18N-03`, `I18N-04`, décisions `D1` à `D18` de l'architecte (sous-lot
 * `P4.2c`).
 *
 * ## L'écran ne **dérive** rien
 *
 * Les statuts, l'encours, les points et les soldes sont **calculés par le
 * serveur** : le composant ne les recalcule pas, il les affiche. Un statut
 * n'est donc **jamais** écrit en base par la simple consultation (`RG-018`).
 *
 * ## Les points sont **figés**
 *
 * Les points affichés sur une vente sont ceux **figés** sur la vente
 * (`loyaltyPointsEarned`, `loyaltyPointsRedeemed`, `loyaltyPointsBalanceAfter`)
 * : ils ne sont jamais reconstitués (`D8`).
 *
 * ## L'information ne dépend **jamais** de la seule couleur (`D12`)
 *
 * Chaque statut est porté par un **libellé** : les badges ne font que
 * redoubler l'information, jamais la porter seuls.
 *
 * ## La pagination est **côté serveur** (`D9`)
 *
 * Le client ne reçoit jamais l'historique complet : il reçoit **une page** de
 * ventes et **une page** de dettes. Les liens de pagination reconstruisent
 * l'URL à partir de l'état courant : la page affichée reste partageable.
 */

/** Propriétés de la fiche client. */
export interface CustomerHistoryViewProps {
  /** Fiche complète, lue par le serveur. */
  readonly result: CustomerHistoryResult;
  /** État de pagination courant (issu de l'URL). */
  readonly state: CustomerHistoryQueryState;
}

/**
 * Détermine la **variante** du badge d'une dette — `D12`.
 *
 * @param debt Dette affichée.
 * @returns La variante du badge.
 */
function debtBadgeVariant(
  debt: CustomerHistoryDebt,
): "success" | "warning" | "destructive" | "outline" {
  if (debt.level === "overdue") {
    return "destructive";
  }

  if (debt.status === "PARTIAL") {
    return "warning";
  }

  if (debt.status === "PAID") {
    return "outline";
  }

  return "success";
}

/**
 * Fiche client complète.
 *
 * @param props Propriétés de la fiche.
 * @returns La fiche.
 */
export async function CustomerHistoryView({
  result,
  state,
}: CustomerHistoryViewProps) {
  const t = await getTranslations("customers");
  const activeLocale = await getLocale();
  const locale: CustomerHistoryLocale = activeLocale === "en" ? "en" : "fr";

  const { customer, aggregates, sales, debts } = result;

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <div>
          <Button variant="outline" asChild>
            <Link href="/customers">{t("history.back")}</Link>
          </Button>
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            {t("history.title")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("history.subtitle")}
          </p>
        </div>
      </header>

      {/*
       * L'identité du client : nom **tel que stocké** (`I18N-04`), téléphone,
       * quartier, langue préférée et plafond de crédit.
       */}
      <Card>
        <CardHeader>
          <CardTitle>{customer.name}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            {t("history.identity.phone", { phone: customer.phone })}
          </p>
          {customer.address === null ? null : (
            <p className="text-sm text-muted-foreground">
              {t("history.identity.address", { address: customer.address })}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {t("history.identity.language", {
              language: t(CUSTOMER_LANGUAGE_LABEL_KEYS[customer.preferredLang]),
            })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("history.identity.creditLimit", {
              amount: formatFCFA(customer.creditLimit, { withCurrency: false }),
            })}
          </p>
        </CardContent>
      </Card>

      {/*
       * Les agrégats : ils portent sur **toutes** les ventes et dettes du
       * client, et non sur la seule page affichée (`D4`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{t("history.summary.title")}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.purchases")}
              </dt>
              <dd>
                <Amount value={aggregates.totalPurchases} className="text-lg font-semibold" />
              </dd>
              <dd className="text-xs text-muted-foreground">
                {t("history.summary.purchasesCount", {
                  count: aggregates.paidSaleCount,
                })}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.refunded")}
              </dt>
              <dd>
                <Amount value={aggregates.totalRefunded} className="text-lg font-semibold" />
              </dd>
              <dd className="text-xs text-muted-foreground">
                {t("history.summary.refundedCount", {
                  count: aggregates.refundedSaleCount,
                })}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.outstanding")}
              </dt>
              <dd>
                <Amount value={aggregates.outstanding} className="text-lg font-semibold" />
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.debtPayments")}
              </dt>
              <dd>
                <Amount value={aggregates.totalDebtPayments} className="text-lg font-semibold" />
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.pointsEarned")}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">
                {aggregates.pointsEarned}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.pointsRedeemed")}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">
                {aggregates.pointsRedeemed}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                {t("history.summary.pointsBalance")}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">
                {aggregates.pointsBalance}
              </dd>
            </div>
          </dl>

          {/*
           * Les exclusions sont **visibles** : un ticket suspendu ou une vente
           * annulée ne compte dans aucun agrégat, mais son **exclusion** est
           * annoncée — jamais de silence trompeur (`D3`).
           */}
          {aggregates.openSaleCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("history.summary.excludedOpen", {
                count: aggregates.openSaleCount,
              })}
            </p>
          ) : null}

          {aggregates.cancelledSaleCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("history.summary.excludedCancelled", {
                count: aggregates.cancelledSaleCount,
              })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/*
       * Les achats : les ventes les plus récentes d'abord. Les tickets
       * suspendus n'y figurent **pas** (`D3`) ; les ventes remboursées y
       * figurent, avec un **libellé distinct**, et ne comptent pas dans le
       * total des achats.
       */}
      <Card>
        <CardHeader>
          <CardTitle>{t("history.sales.title")}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("history.sales.subtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {sales.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("history.sales.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-4">
              {sales.items.map((sale) => {
                const methodKey = customerHistoryMethodLabelKey(
                  sale.paymentMethod,
                );

                return (
                  <li
                    key={sale.id}
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <p className="font-semibold">
                          {t("history.sales.invoice", {
                            invoice: sale.invoiceNo,
                          })}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {t("history.sales.soldAt", {
                            date: formatHistoryInstant(sale.soldAt, locale),
                          })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("history.sales.cashier", {
                            name: sale.cashierName,
                          })}
                        </p>
                        {methodKey === null ? null : (
                          <p className="text-xs text-muted-foreground">
                            {t("history.sales.paymentMethod", {
                              method: t(methodKey),
                            })}
                          </p>
                        )}
                      </div>

                      <Badge
                        variant={
                          sale.status === "PAID" ? "success" : "secondary"
                        }
                      >
                        {t(
                          CUSTOMER_HISTORY_SALE_STATUS_LABEL_KEYS[sale.status],
                        )}
                      </Badge>
                    </div>

                    <div className="overflow-x-auto">
                      <p className="pb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        {t("history.sales.items")}
                      </p>

                      <table className="w-full min-w-[36rem] border-collapse text-sm">
                        <caption className="sr-only">
                          {t("history.sales.items")}
                        </caption>
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                            <th scope="col" className="px-2 py-2">
                              {t("history.sales.columns.product")}
                            </th>
                            <th scope="col" className="px-2 py-2">
                              {t("history.sales.columns.quantity")}
                            </th>
                            <th scope="col" className="px-2 py-2">
                              {t("history.sales.columns.unitPrice")}
                            </th>
                            <th scope="col" className="px-2 py-2">
                              {t("history.sales.columns.discount")}
                            </th>
                            <th scope="col" className="px-2 py-2">
                              {t("history.sales.columns.total")}
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {sale.items.map((item) => (
                            <tr
                              key={item.id}
                              className="border-b border-border/60"
                            >
                              <td className="px-2 py-2">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">
                                    {item.productName}
                                  </span>
                                  {item.isWholesale ? (
                                    <Badge variant="outline">
                                      {t("history.sales.badgeWholesale")}
                                    </Badge>
                                  ) : null}
                                  {item.detailPriceAuthorized ? (
                                    <Badge variant="outline">
                                      {t("history.sales.badgeDetailPrice")}
                                    </Badge>
                                  ) : null}
                                </span>
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {formatHistoryQuantity(item.quantity, locale)}
                              </td>
                              <td className="px-2 py-2">
                                <Amount value={item.unitPrice} withCurrency={false} />
                              </td>
                              <td className="px-2 py-2">
                                <Amount value={item.discount} withCurrency={false} />
                              </td>
                              <td className="px-2 py-2">
                                <Amount value={item.totalPrice} withCurrency={false} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm text-muted-foreground">
                          {t("history.sales.ticketDiscount")}
                        </span>
                        <Amount value={sale.discountAmount} />
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-medium">
                          {t("history.sales.total")}
                        </span>
                        <Amount
                          value={sale.totalAmount}
                          className="text-base font-semibold"
                        />
                      </div>
                    </div>

                    {/*
                     * Les points sont **figés** sur la vente : ils sont lus,
                     * jamais recalculés (`D8`).
                     */}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {t("history.sales.pointsEarned", {
                          count: sale.loyaltyPointsEarned,
                        })}
                      </span>
                      <span>
                        {t("history.sales.pointsRedeemed", {
                          count: sale.loyaltyPointsRedeemed,
                        })}
                      </span>
                      {sale.loyaltyPointsBalanceAfter === null ? null : (
                        <span>
                          {t("history.sales.pointsBalanceAfter", {
                            count: sale.loyaltyPointsBalanceAfter,
                          })}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {sales.pageCount > 1 ? (
            <nav
              aria-label={t("history.pagination.sales", {
                page: sales.page,
                count: sales.pageCount,
              })}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              {sales.page > 1 ? (
                <Button variant="outline" asChild>
                  <Link
                    href={buildCustomerHistoryHref(customer.id, {
                      ...state,
                      salesPage: sales.page - 1,
                    })}
                  >
                    {t("history.pagination.previous")}
                  </Link>
                </Button>
              ) : (
                <span />
              )}

              <span className="text-sm text-muted-foreground">
                {t("history.pagination.sales", {
                  page: sales.page,
                  count: sales.pageCount,
                })}
              </span>

              {sales.page < sales.pageCount ? (
                <Button variant="outline" asChild>
                  <Link
                    href={buildCustomerHistoryHref(customer.id, {
                      ...state,
                      salesPage: sales.page + 1,
                    })}
                  >
                    {t("history.pagination.next")}
                  </Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </CardContent>
      </Card>

      {/*
       * Les dettes : par échéance croissante. Chaque dette porte son statut
       * **calculé**, son badge d'**urgence** (> 30 jours, `RG-018`) et la
       * liste de ses **remboursements** (`D6`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{t("history.debts.title")}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t("history.debts.subtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {debts.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("history.debts.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-4">
              {debts.items.map((debt) => {
                const persistedKey =
                  CUSTOMER_HISTORY_DEBT_STATUS_LABEL_KEYS[debt.persistedStatus];

                return (
                  <li
                    key={debt.id}
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t("history.debts.remaining")}
                        </p>
                        <p className="font-semibold">
                          <Amount value={debt.remainingAmount} />
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {t("history.debts.dueDate", {
                            date: formatHistoryCivilDate(debt.dueDate, locale),
                          })}
                        </p>
                        {debt.saleInvoiceNo === null ? null : (
                          <p className="text-xs text-muted-foreground">
                            {t("history.debts.fromSale", {
                              invoice: debt.saleInvoiceNo,
                            })}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {t("history.debts.persistedStatus", {
                            status: t(persistedKey),
                          })}
                        </p>
                        {debt.daysLate > 0 ? (
                          <p className="text-xs text-destructive">
                            {t("history.debts.daysLate", {
                              count: debt.daysLate,
                            })}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={debtBadgeVariant(debt)}>
                          {t(CUSTOMER_HISTORY_DEBT_STATUS_LABEL_KEYS[debt.status])}
                        </Badge>
                        {debt.isUrgent ? (
                          <Badge variant="destructive">
                            {t("history.debts.urgent")}
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t("history.debts.total")}
                        </dt>
                        <dd>
                          <Amount value={debt.totalAmount} />
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t("history.debts.paid")}
                        </dt>
                        <dd>
                          <Amount value={debt.paidAmount} />
                        </dd>
                      </div>
                    </dl>

                    {/*
                     * Les remboursements de la dette : montant, mode,
                     * référence, date, caissier et **solde restant dû figé**
                     * (`CDC v2.22`).
                     */}
                    <div className="flex flex-col gap-2">
                      <p className="text-sm font-medium">
                        {t("history.debts.payments.title")}
                      </p>

                      {debt.payments.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t("history.debts.payments.empty")}
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {debt.payments.map((payment) => {
                            const methodKey =
                              customerHistoryMethodLabelKey(payment.method);

                            return (
                              <li
                                key={payment.id}
                                className="flex flex-col gap-1 rounded-xl border border-border/60 p-3"
                              >
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="font-medium">
                                    <Amount value={payment.amount} />
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {formatHistoryInstant(
                                      payment.createdAt,
                                      locale,
                                    )}
                                  </span>
                                </div>

                                <p className="text-xs text-muted-foreground">
                                  {t("history.debts.payments.cashier", {
                                    name: payment.cashierName,
                                  })}
                                </p>

                                {methodKey === null ? null : (
                                  <p className="text-xs text-muted-foreground">
                                    {t("history.debts.payments.method", {
                                      method: t(methodKey),
                                    })}
                                  </p>
                                )}

                                {payment.reference === null ? null : (
                                  <p className="text-xs text-muted-foreground">
                                    {t("history.debts.payments.reference", {
                                      reference: payment.reference,
                                    })}
                                  </p>
                                )}

                                <p className="text-xs text-muted-foreground">
                                  {t("history.debts.payments.remainingAfter", {
                                    amount: formatFCFA(payment.remainingAfter, {
                                      withCurrency: false,
                                    }),
                                  })}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {debts.pageCount > 1 ? (
            <nav
              aria-label={t("history.pagination.debts", {
                page: debts.page,
                count: debts.pageCount,
              })}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              {debts.page > 1 ? (
                <Button variant="outline" asChild>
                  <Link
                    href={buildCustomerHistoryHref(customer.id, {
                      ...state,
                      debtsPage: debts.page - 1,
                    })}
                  >
                    {t("history.pagination.previous")}
                  </Link>
                </Button>
              ) : (
                <span />
              )}

              <span className="text-sm text-muted-foreground">
                {t("history.pagination.debts", {
                  page: debts.page,
                  count: debts.pageCount,
                })}
              </span>

              {debts.page < debts.pageCount ? (
                <Button variant="outline" asChild>
                  <Link
                    href={buildCustomerHistoryHref(customer.id, {
                      ...state,
                      debtsPage: debts.page + 1,
                    })}
                  >
                    {t("history.pagination.next")}
                  </Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
