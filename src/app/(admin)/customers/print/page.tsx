import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { CUSTOMER_DEBT_LEVEL_LABEL_KEYS } from "@/lib/customers-types";
import { auth } from "@/server/auth/config";
import { listCustomerCsvRows } from "@/server/customers/customer-csv-export";
import { canViewCustomers } from "@/server/customers/guards";
import { listCustomerDebts } from "@/server/customers/service";

/**
 * **Vue d'impression** du **carnet clients** et du **carnet de dettes** —
 * `FCT-707`, `FCT-701`, `FCT-703`, `RG-018`, `RG-029`, décisions `D1` à `D3`
 * de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche le carnet **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. Imprimer cette feuille telle quelle
 * produirait un document **illisible** (texte blanc sur papier blanc). La
 * feuille porte donc sa propre règle d'impression — `.print-sheet` force le
 * **noir sur blanc** et annule les fonds de surface.
 *
 * ## Le bouton d'impression n'est **pas** imprimé (`D3`)
 *
 * Il est un outil, pas une donnée du document : il porte `print:hidden`.
 *
 * ## La permission est **héritée**
 *
 * La route `/customers/print` est sous le préfixe `/customers`, déjà
 * rattaché à la permission **`debts`** (§16.11) : le contrôle ci-dessous est
 * une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression du carnet clients.
 *
 * @returns La vue d'impression.
 */
export default async function CustomersPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/customers/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission `debts`
  // sur `/customers` et ses sous-routes (§16.11 — `FCT-105`, `FCT-116`).
  if (!canViewCustomers(user.capabilities)) {
    redirect("/unauthorized");
  }

  const today = cameroonBusinessDate();
  const t = await getTranslations("customers");

  const [customers, debts] = await Promise.all([
    listCustomerCsvRows(today),
    listCustomerDebts({ sort: "default" }),
  ]);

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
          {t("print.generatedAt", { date: today })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.customersTitle")}
        </h3>

        {customers.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.customersTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.name")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.phone")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.district")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.language")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.points")}
                </th>
                <th
                  scope="col"
                  className="py-2 pr-3 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.limit")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.outstanding")}
                </th>
              </tr>
            </thead>

            <tbody>
              {customers.map((customer) => (
                <tr
                  key={customer.phone}
                  className="border-b border-border-subtle"
                >
                  <th
                    scope="row"
                    className="py-2 pr-3 text-left type-body font-medium"
                  >
                    {customer.name}
                  </th>

                  <td className="py-2 pr-3 type-body">{customer.phone}</td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {customer.address ?? "—"}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {customer.preferredLang}
                  </td>

                  <td className="py-2 pr-3 type-body tabular-nums">
                    {customer.loyaltyPoints}
                  </td>

                  <td className="whitespace-nowrap py-2 pr-3 text-right">
                    <Amount value={customer.creditLimit} />
                  </td>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={customer.outstanding} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.debtsTitle")}
        </h3>

        {debts.debts.length === 0 ? (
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
                    {t("print.columns.phone")}
                  </th>
                  <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                    {t("print.columns.dueDate")}
                  </th>
                  <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                    {t("print.columns.status")}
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
                {debts.debts.map((debt) => (
                  <tr key={debt.id} className="border-b border-border-subtle">
                    <th
                      scope="row"
                      className="py-2 pr-3 text-left type-body font-medium"
                    >
                      {debt.customerName}
                    </th>

                    <td className="py-2 pr-3 type-body">{debt.customerPhone}</td>

                    <td className="whitespace-nowrap py-2 pr-3 type-body">
                      {debt.dueDate}
                    </td>

                    <td className="py-2 pr-3 type-body text-muted-foreground">
                      {t(CUSTOMER_DEBT_LEVEL_LABEL_KEYS[debt.level])}
                      {debt.daysLate > 0
                        ? ` — ${t("print.daysLate", {
                            count: debt.daysLate,
                          })}`
                        : ""}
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

            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
              <dt className="type-body font-medium text-foreground">
                {t("print.totalOutstanding")}
              </dt>
              <dd className="text-right">
                <Amount value={debts.totalOutstanding} size="title" />
              </dd>
            </dl>
          </>
        )}
      </section>
    </PrintSheet>
  );
}
