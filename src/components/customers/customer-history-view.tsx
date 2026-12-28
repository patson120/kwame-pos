import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Printer } from "lucide-react";

import { CustomerHistoryPagination } from "@/components/customers/customer-history-pagination";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFCFA } from "@/lib/format";
import type { CustomerHistoryQueryState } from "@/lib/customers-history-query";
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
 * `I18N-03`, `I18N-04`, `SEC-01`, `CTX-04`, décisions `D1` à `D18` de
 * l'architecte (sous-lot `P4.2c`), et `CDC v2.32` § 4.3 (phase `P10.3`).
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
 *
 * ## La restructuration de la fiche (`P10.3`)
 *
 * | Règle | Application |
 * | :--- | :--- |
 * | **en-tête collant** | le titre de la fiche et le retour au carnet restent lisible pendant le défilement |
 * | **fiche d'identité en tête** | la carte d'identité est la **première** surface de la fiche (`elev-1`) |
 * | **sections nettes** | synthèse · achats · dettes — trois blocs distincts, jamais un flux continu |
 * | **totaux alignés** | les montants sont **alignés à droite** et **tabulaires** (`UI-04`) |
 * | **hiérarchie** | `type-title` (titre) → `type-heading` (sections) → `type-body` / `type-caption` (contenu) |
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
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre de la fiche et le retour
       * au carnet restent lisible pendant le défilement de l'historique.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-3 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/customers">{t("history.back")}</Link>
          </Button>

          {/*
           * La **vue d'impression** de la fiche (`FCT-707`) : elle porte
           * l'historique complet du client, mis en page pour l'impression
           * (`print-sheet`, noir sur blanc, bouton `print:hidden`). Le PDF
           * passe par la **voie d'impression du navigateur** (`D1`) :
           * aucune bibliothèque PDF n'est introduite.
           */}
          <Button variant="outline" size="sm" asChild>
            <Link href={`/customers/${customer.id}/print`}>
              <Printer aria-hidden="true" />
              {t("csv.print")}
            </Link>
          </Button>
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="type-title text-foreground">{t("history.title")}</h2>
          <p className="type-body text-muted-foreground">
            {t("history.subtitle")}
          </p>
        </div>
      </header>

      {/*
       * La **fiche d'identité** ouvre la page (`P10.3`) : nom **tel que
       * stocké** (`I18N-04`), téléphone, quartier, langue préférée et plafond
       * de crédit. C'est la surface **la plus haute** de la fiche : elle
       * identifie le dossier avant tout agrégat.
       */}
      <Card>
        <CardHeader>
          <CardTitle className="type-title">{customer.name}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-1">
          <p className="type-body text-muted-foreground">
            {t("history.identity.phone", { phone: customer.phone })}
          </p>
          {customer.address === null ? null : (
            <p className="type-body text-muted-foreground">
              {t("history.identity.address", { address: customer.address })}
            </p>
          )}
          <p className="type-body text-muted-foreground">
            {t("history.identity.language", {
              language: t(CUSTOMER_LANGUAGE_LABEL_KEYS[customer.preferredLang]),
            })}
          </p>
          <p className="type-body tabular-nums text-muted-foreground">
            {t("history.identity.creditLimit", {
              amount: formatFCFA(customer.creditLimit, { withCurrency: false }),
            })}
          </p>
        </CardContent>
      </Card>

      {/*
       * Les agrégats : ils portent sur **toutes** les ventes et dettes du
       * client, et non sur la seule page affichée (`D4`). Les montants sont
       * **alignés à droite** et **tabulaires** (`UI-04`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{t("history.summary.title")}</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.purchases")}
              </dt>
              <dd className="text-right">
                <Amount value={aggregates.totalPurchases} size="title" />
              </dd>
              <dd className="type-caption text-right text-muted-foreground">
                {t("history.summary.purchasesCount", {
                  count: aggregates.paidSaleCount,
                })}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.refunded")}
              </dt>
              <dd className="text-right">
                <Amount value={aggregates.totalRefunded} size="title" />
              </dd>
              <dd className="type-caption text-right text-muted-foreground">
                {t("history.summary.refundedCount", {
                  count: aggregates.refundedSaleCount,
                })}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.outstanding")}
              </dt>
              <dd className="text-right">
                <Amount value={aggregates.outstanding} size="title" />
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.debtPayments")}
              </dt>
              <dd className="text-right">
                <Amount value={aggregates.totalDebtPayments} size="title" />
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.pointsEarned")}
              </dt>
              <dd className="type-title text-amount text-right text-foreground">
                {aggregates.pointsEarned}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.pointsRedeemed")}
              </dt>
              <dd className="type-title text-amount text-right text-foreground">
                {aggregates.pointsRedeemed}
              </dd>
            </div>

            <div className="flex flex-col gap-1">
              <dt className="type-label text-muted-foreground">
                {t("history.summary.pointsBalance")}
              </dt>
              <dd className="type-title text-amount text-right text-foreground">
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
            <p className="type-caption text-muted-foreground">
              {t("history.summary.excludedOpen", {
                count: aggregates.openSaleCount,
              })}
            </p>
          ) : null}

          {aggregates.cancelledSaleCount > 0 ? (
            <p className="type-caption text-muted-foreground">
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
          <p className="type-body text-muted-foreground">
            {t("history.sales.subtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {sales.items.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("history.sales.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {sales.items.map((sale) => {
                const methodKey = customerHistoryMethodLabelKey(
                  sale.paymentMethod,
                );

                return (
                  <li
                    key={sale.id}
                    className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-1 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className="type-heading truncate text-foreground">
                          {t("history.sales.invoice", {
                            invoice: sale.invoiceNo,
                          })}
                        </p>
                        <p className="type-body text-muted-foreground">
                          {t("history.sales.soldAt", {
                            date: formatHistoryInstant(sale.soldAt, locale),
                          })}
                        </p>
                        <p className="type-caption text-muted-foreground">
                          {t("history.sales.cashier", {
                            name: sale.cashierName,
                          })}
                        </p>
                        {methodKey === null ? null : (
                          <p className="type-caption text-muted-foreground">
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

                    {/*
                     * Le tableau des lignes : les **montants** sont alignés à
                     * droite et tabulaires (`UI-04`). Aucune largeur de colonne
                     * n'est figée : les libellés **anglais** sont plus longs
                     * (`I18N-03`).
                     */}
                    <div className="overflow-x-auto">
                      <p className="pb-2 type-label text-muted-foreground">
                        {t("history.sales.items")}
                      </p>

                      <table className="w-full min-w-[36rem] border-collapse">
                        <caption className="sr-only">
                          {t("history.sales.items")}
                        </caption>
                        <thead>
                          <tr className="border-b border-border-subtle text-left">
                            <th scope="col" className="px-2 py-2 type-label text-muted-foreground">
                              {t("history.sales.columns.product")}
                            </th>
                            <th scope="col" className="px-2 py-2 type-label text-muted-foreground">
                              {t("history.sales.columns.quantity")}
                            </th>
                            <th scope="col" className="px-2 py-2 text-right type-label text-muted-foreground">
                              {t("history.sales.columns.unitPrice")}
                            </th>
                            <th scope="col" className="px-2 py-2 text-right type-label text-muted-foreground">
                              {t("history.sales.columns.discount")}
                            </th>
                            <th scope="col" className="px-2 py-2 text-right type-label text-muted-foreground">
                              {t("history.sales.columns.total")}
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {sale.items.map((item) => (
                            <tr
                              key={item.id}
                              className="border-b border-border-subtle"
                            >
                              <td className="px-2 py-2 type-body">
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
                              <td className="px-2 py-2 type-body tabular-nums">
                                {formatHistoryQuantity(item.quantity, locale)}
                              </td>
                              <td className="px-2 py-2 text-right">
                                <Amount value={item.unitPrice} withCurrency={false} />
                              </td>
                              <td className="px-2 py-2 text-right">
                                <Amount value={item.discount} withCurrency={false} />
                              </td>
                              <td className="px-2 py-2 text-right">
                                <Amount value={item.totalPrice} withCurrency={false} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="type-body text-muted-foreground">
                          {t("history.sales.ticketDiscount")}
                        </span>
                        <Amount value={sale.discountAmount} />
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="type-body font-medium">
                          {t("history.sales.total")}
                        </span>
                        <Amount value={sale.totalAmount} size="title" />
                      </div>
                    </div>

                    {/*
                     * Les points sont **figés** sur la vente : ils sont lus,
                     * jamais recalculés (`D8`).
                     */}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 type-caption text-muted-foreground">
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

          <CustomerHistoryPagination
            customerId={customer.id}
            state={state}
            page={sales.page}
            pageCount={sales.pageCount}
            scope="sales"
          />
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
          <p className="type-body text-muted-foreground">
            {t("history.debts.subtitle")}
          </p>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {debts.items.length === 0 ? (
            <p className="type-body text-muted-foreground">
              {t("history.debts.empty")}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {debts.items.map((debt) => {
                const persistedKey =
                  CUSTOMER_HISTORY_DEBT_STATUS_LABEL_KEYS[debt.persistedStatus];

                return (
                  <li
                    key={debt.id}
                    className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-1 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className="type-label text-muted-foreground">
                          {t("history.debts.remaining")}
                        </p>
                        <p>
                          <Amount value={debt.remainingAmount} size="title" />
                        </p>
                        <p className="type-body text-muted-foreground">
                          {t("history.debts.dueDate", {
                            date: formatHistoryCivilDate(debt.dueDate, locale),
                          })}
                        </p>
                        {debt.saleInvoiceNo === null ? null : (
                          <p className="type-caption text-muted-foreground">
                            {t("history.debts.fromSale", {
                              invoice: debt.saleInvoiceNo,
                            })}
                          </p>
                        )}
                        <p className="type-caption text-muted-foreground">
                          {t("history.debts.persistedStatus", {
                            status: t(persistedKey),
                          })}
                        </p>
                        {debt.daysLate > 0 ? (
                          <p className="type-caption text-destructive-text">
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
                        <dt className="type-label text-muted-foreground">
                          {t("history.debts.total")}
                        </dt>
                        <dd className="text-right">
                          <Amount value={debt.totalAmount} />
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="type-label text-muted-foreground">
                          {t("history.debts.paid")}
                        </dt>
                        <dd className="text-right">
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
                      <p className="type-body font-medium">
                        {t("history.debts.payments.title")}
                      </p>

                      {debt.payments.length === 0 ? (
                        <p className="type-caption text-muted-foreground">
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
                                className="flex flex-col gap-1 rounded-field border border-border-subtle bg-surface-2 p-3"
                              >
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="type-body font-medium">
                                    <Amount value={payment.amount} />
                                  </span>
                                  <span className="type-caption text-muted-foreground">
                                    {formatHistoryInstant(
                                      payment.createdAt,
                                      locale,
                                    )}
                                  </span>
                                </div>

                                <p className="type-caption text-muted-foreground">
                                  {t("history.debts.payments.cashier", {
                                    name: payment.cashierName,
                                  })}
                                </p>

                                {methodKey === null ? null : (
                                  <p className="type-caption text-muted-foreground">
                                    {t("history.debts.payments.method", {
                                      method: t(methodKey),
                                    })}
                                  </p>
                                )}

                                {payment.reference === null ? null : (
                                  <p className="type-caption text-muted-foreground">
                                    {t("history.debts.payments.reference", {
                                      reference: payment.reference,
                                    })}
                                  </p>
                                )}

                                <p className="type-caption text-amount text-muted-foreground">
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

          <CustomerHistoryPagination
            customerId={customer.id}
            state={state}
            page={debts.page}
            pageCount={debts.pageCount}
            scope="debts"
          />
        </CardContent>
      </Card>
    </section>
  );
}
