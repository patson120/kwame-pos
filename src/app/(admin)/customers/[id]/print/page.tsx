import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { CUSTOMER_HISTORY_SALE_STATUS_LABEL_KEYS } from "@/lib/customers-history";
import { CUSTOMER_DEBT_LEVEL_LABEL_KEYS } from "@/lib/customers-types";
import { auth } from "@/server/auth/config";
import { canViewCustomers } from "@/server/customers/guards";
import { getCustomerHistory } from "@/server/customers/history-service";

/**
 * **Vue d'impression** de la **fiche client** — `FCT-707`, `FCT-706`,
 * `RG-017`, `RG-018`, `RG-029`, décisions `D1` à `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche la fiche **mise en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire.
 *
 * ## La feuille est **noir sur blanc** (`D2`) et le bouton est **masqué** (`D3`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. La feuille porte donc sa propre règle
 * d'impression — `.print-sheet` force le **noir sur blanc** — et le bouton
 * d'impression porte `print:hidden` : il est un outil, pas une donnée du
 * document.
 *
 * ## La permission est **héritée**
 *
 * La route `/customers/<id>/print` est sous le préfixe `/customers`, déjà
 * rattaché à la permission **`debts`** (§16.11) : le contrôle ci-dessous est
 * une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Nombre maximal d'écritures rendues dans la fiche imprimée — garde-fou
 * mémoire.
 *
 * La fiche imprimée est un **document de remise** : elle porte l'historique
 * du client, pas son intégralité. La borne est très largement supérieure au
 * volume d'un client d'une boutique de quartier.
 */
const CUSTOMER_HISTORY_PRINT_LIMIT = 1000;

/**
 * Forme **autorisée** d'un identifiant de client.
 *
 * L'identifiant est un `cuid` (`[a-z0-9]`) : toute autre forme ne peut pas
 * désigner un client, et la page rend donc directement le « client
 * introuvable » — sans requête inutile.
 */
const CUSTOMER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Paramètres de route de la page.
 */
interface CustomerHistoryPrintPageProps {
  /** Paramètres de route. */
  readonly params: Promise<{
    /** Identifiant du client (`Customer.id`). */
    readonly id: string;
  }>;
}

/**
 * Vue d'impression de la fiche client.
 *
 * @param props Propriétés de la page.
 * @returns La vue d'impression.
 */
export default async function CustomerHistoryPrintPage({
  params,
}: CustomerHistoryPrintPageProps) {
  const resolvedParams = await params;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect(`/login?callbackUrl=/customers/${resolvedParams.id}/print`);
  }

  // Défense en profondeur : le middleware exige déjà la permission `debts`
  // sur `/customers` et ses sous-routes (§16.11 — `FCT-105`, `FCT-116`).
  if (!canViewCustomers(user.capabilities)) {
    redirect("/unauthorized");
  }

  if (!CUSTOMER_ID_PATTERN.test(resolvedParams.id)) {
    notFound();
  }

  const t = await getTranslations("customers");
  const today = cameroonBusinessDate();

  const history = await getCustomerHistory({
    customerId: resolvedParams.id,
    salesPage: 1,
    debtsPage: 1,
    pageSize: CUSTOMER_HISTORY_PRINT_LIMIT,
  });

  if (history === null) {
    notFound();
  }

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">
            {t("print.historyTitle", { name: history.customer.name })}
          </h2>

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
          {t("print.identityTitle")}
        </h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">
            {t("print.columns.phone")}
          </dt>
          <dd className="text-right type-body">{history.customer.phone}</dd>

          <dt className="type-body text-muted-foreground">
            {t("print.columns.district")}
          </dt>
          <dd className="text-right type-body">
            {history.customer.address ?? "—"}
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("print.columns.language")}
          </dt>
          <dd className="text-right type-body">
            {history.customer.preferredLang}
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("print.columns.limit")}
          </dt>
          <dd className="text-right">
            <Amount value={history.customer.creditLimit} />
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("history.summary.title")}
        </h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">
            {t("history.summary.purchases")}
          </dt>
          <dd className="text-right">
            <Amount value={history.aggregates.totalPurchases} />
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("history.summary.refunded")}
          </dt>
          <dd className="text-right">
            <Amount value={history.aggregates.totalRefunded} />
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("history.summary.debtPayments")}
          </dt>
          <dd className="text-right">
            <Amount value={history.aggregates.totalDebtPayments} />
          </dd>

          <dt className="type-body font-medium text-foreground">
            {t("history.summary.outstanding")}
          </dt>
          <dd className="text-right type-body font-medium">
            <Amount value={history.aggregates.outstanding} />
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("history.summary.pointsBalance")}
          </dt>
          <dd className="text-right type-body tabular-nums">
            {history.aggregates.pointsBalance}
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("history.sales.title")}
        </h3>

        {history.sales.items.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("history.sales.empty")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("history.sales.title")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.invoice")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.status")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.payment")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.cashier")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.total")}
                </th>
              </tr>
            </thead>

            <tbody>
              {history.sales.items.map((sale) => (
                <tr key={sale.id} className="border-b border-border-subtle">
                  <th
                    scope="row"
                    className="py-2 pr-3 text-left type-body font-medium"
                  >
                    {sale.invoiceNo}
                  </th>

                  <td className="whitespace-nowrap py-2 pr-3 type-body">
                    {sale.soldAt.slice(0, 10)}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {t(CUSTOMER_HISTORY_SALE_STATUS_LABEL_KEYS[sale.status])}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {sale.paymentMethod ?? "—"}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {sale.cashierName}
                  </td>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={sale.totalAmount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("history.debts.title")}
        </h3>

        {history.debts.items.length === 0 ? (
          <p className="type-body text-muted-foreground">
            {t("history.debts.empty")}
          </p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("history.debts.title")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.dueDate")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.status")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.invoice")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.total")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.paid")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.remaining")}
                </th>
              </tr>
            </thead>

            <tbody>
              {history.debts.items.map((debt) => (
                <tr key={debt.id} className="border-b border-border-subtle">
                  <th
                    scope="row"
                    className="whitespace-nowrap py-2 pr-3 text-left type-body font-medium"
                  >
                    {debt.dueDate}
                  </th>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {t(CUSTOMER_DEBT_LEVEL_LABEL_KEYS[debt.level])}
                    {debt.daysLate > 0
                      ? ` — ${t("history.debts.daysLate", {
                          count: debt.daysLate,
                        })}`
                      : ""}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {debt.saleInvoiceNo ?? "—"}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    <Amount value={debt.totalAmount} />
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    <Amount value={debt.paidAmount} />
                  </td>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={debt.remainingAmount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </PrintSheet>
  );
}
