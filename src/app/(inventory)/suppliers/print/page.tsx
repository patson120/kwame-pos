import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { PurchaseOrderListItem } from "@/lib/purchase-types";
import { auth } from "@/server/auth/config";
import { listSupplierDebts } from "@/server/purchase/debts";
import { listPurchaseOrders } from "@/server/purchase/orders";
import { listSuppliers } from "@/server/purchase/suppliers";

/**
 * **Vue d'impression** des **fournisseurs**, des **bons de commande** et des
 * **dettes fournisseurs** — `FCT-604`, `FCT-601`, `FCT-602`, `FCT-603`,
 * `RG-030`, décisions `D1` à `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche les trois tables **mises en page pour l'impression**, et le
 * bouton « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire.
 *
 * ## Les dettes fournisseurs sont **distinctes** des dettes clients (`RG-030`)
 *
 * La page ne lit **aucune** donnée du modèle `Debt` : les deux dettes sont
 * donc séparées **par construction**, et pas seulement par le libellé
 * affiché.
 *
 * ## La permission est **revérifiée** (`FCT-116`, `SEC-05`)
 *
 * La route `/suppliers/print` est sous le préfixe `/suppliers`, déjà
 * rattaché à la permission **`purchases`** par le middleware (`FCT-105`) :
 * le contrôle ci-dessous est une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression des achats.
 *
 * @returns La vue d'impression.
 */
export default async function SuppliersPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/suppliers/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `purchases` sur `/suppliers` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("purchases")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("suppliers");
  const locale = await getLocale();

  const [suppliers, orders, debts] = await Promise.all([
    listSuppliers(),
    listPurchaseOrders(),
    listSupplierDebts(),
  ]);

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  /**
   * Traduit le **statut** stable d'un bon de commande.
   *
   * @param order Bon de commande.
   * @returns Le libellé traduit.
   */
  function orderStatusLabel(order: PurchaseOrderListItem): string {
    if (order.isFullyPaid) {
      return t("print.statusPaid");
    }

    return order.isReceived
      ? t("print.statusUnpaid")
      : t("print.statusPendingReceipt");
  }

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
          {t("print.generatedAt", { date: cameroonBusinessDate() })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.suppliersTitle")}
        </h3>

        {suppliers.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.suppliersTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.name")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.phone")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.company")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.orders")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.balance")}
                </th>
              </tr>
            </thead>

            <tbody>
              {suppliers.map((supplier) => (
                <tr
                  key={supplier.id}
                  className="border-b border-border-subtle"
                >
                  <th
                    scope="row"
                    className="py-2 pr-3 text-left type-body font-medium"
                  >
                    {supplier.name}
                  </th>

                  <td className="py-2 pr-3 type-body">{supplier.phone}</td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {supplier.company ?? "—"}
                  </td>

                  <td className="py-2 pr-3 text-right type-body tabular-nums">
                    {supplier.orderCount}
                  </td>

                  <td className="py-2 text-right">
                    <Amount value={supplier.balance} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.ordersTitle")}
        </h3>

        {orders.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.ordersTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.reference")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.name")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.product")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.quantity")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.lineTotal")}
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
                  {t("print.columns.remaining")}
                </th>
                <th scope="col" className="py-2 type-label text-muted-foreground">
                  {t("print.columns.status")}
                </th>
              </tr>
            </thead>

            <tbody>
              {orders.flatMap((order) =>
                order.lines.map((line) => (
                  <tr
                    key={`${order.reference}-${line.id}`}
                    className="border-b border-border-subtle"
                  >
                    <td className="py-2 pr-3 type-body">{order.reference}</td>

                    <td className="py-2 pr-3 type-body">
                      {order.supplierName}
                    </td>

                    <td className="whitespace-nowrap py-2 pr-3 type-body text-muted-foreground">
                      {dateFormat.format(new Date(order.createdAt))}
                    </td>

                    <td className="py-2 pr-3 type-body">{line.productName}</td>

                    <td className="whitespace-nowrap py-2 pr-3 text-right type-body tabular-nums">
                      {line.quantity} {line.unit}
                    </td>

                    <td className="whitespace-nowrap py-2 pr-3 text-right">
                      <Amount value={line.lineTotal} />
                    </td>

                    <td className="whitespace-nowrap py-2 pr-3 text-right">
                      <Amount value={order.totalAmount} />
                    </td>

                    <td className="whitespace-nowrap py-2 pr-3 text-right">
                      <Amount value={order.remainingAmount} />
                    </td>

                    <td className="py-2 type-body">
                      {orderStatusLabel(order)}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.debtsTitle")}
        </h3>

        {debts.suppliers.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <>
            <table className="w-full border-collapse">
              <caption className="sr-only">{t("print.debtsTitle")}</caption>

              <thead>
                <tr className="border-b border-border-subtle text-left">
                  <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                    {t("print.columns.name")}
                  </th>
                  <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                    {t("print.columns.debt")}
                  </th>
                  <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                    {t("print.columns.type")}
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
                {debts.suppliers.flatMap((supplier) =>
                  supplier.debts.map((debt) => (
                    <tr
                      key={debt.id}
                      className="border-b border-border-subtle"
                    >
                      <th
                        scope="row"
                        className="py-2 pr-3 text-left type-body font-medium"
                      >
                        {supplier.supplierName}
                      </th>

                      <td className="py-2 pr-3 type-body">
                        {debt.purchaseOrderReference ?? debt.label}
                      </td>

                      <td className="py-2 pr-3 type-body text-muted-foreground">
                        {debt.isOpening
                          ? t("print.debtTypeOpening")
                          : t("print.debtTypeOrder")}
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
                  )),
                )}
              </tbody>
            </table>

            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
              <dt className="type-body font-medium text-foreground">
                {t("print.totalGlobal")}
              </dt>
              <dd className="text-right">
                <Amount value={debts.totalGlobal} size="title" />
              </dd>
            </dl>
          </>
        )}
      </section>
    </PrintSheet>
  );
}
