import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/analytics/print-button";
import { Amount } from "@/components/ui/amount";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { LOSS_CAUSE_LABEL_KEYS } from "@/lib/analytics-types";
import { auth } from "@/server/auth/config";
import { buildAnalyticsDashboard } from "@/server/analytics/service";

/**
 * **Vue d'impression** du rapport du tableau de bord — `FCT-804`, décision
 * `D10` de l'architecte (sous-lot `P4.4`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D10`)
 *
 * La page affiche le rapport **mis en page pour l'impression**, et le bouton
 * « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## La permission est **héritée** (`D10`)
 *
 * La route `/analytics/print` est sous le préfixe `/analytics`, déjà
 * rattaché à la permission **`reports`** (§16.11) : aucun amendement de
 * routage n'est nécessaire. Le contrôle ci-dessous est une **défense en
 * profondeur**.
 *
 * ## La page est **purement lecteur** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression du rapport.
 *
 * @returns La vue d'impression.
 */
export default async function AnalyticsPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/analytics/print");
  }

  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const dashboard = await buildAnalyticsDashboard();
  const t = await getTranslations("analytics");
  const today = cameroonBusinessDate();

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-6 print:gap-4">
      {/*
       * La mise en page pour l'impression : la coquille applicative (barre
       * supérieure, barre latérale, barre basse, panneau de session) est
       * **masquée** à l'impression — le document ne contient que le
       * rapport. Le sélecteur `header` ne vise que la barre supérieure du
       * shell : le bloc de titre du rapport ci-dessous est un `div`.
       */}
      <style>{`
        @media print {
          header,
          aside,
          nav {
            display: none !important;
          }

          main {
            padding: 0 !important;
          }
        }
      `}</style>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            {t("print.title")}
          </h2>
          <PrintButton />
        </div>

        <p className="text-sm text-muted-foreground">
          {t("print.generatedAt", { date: today })}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("revenue.title")}
        </h3>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">
                {t("print.period")}
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                {t("revenue.grossMargin")}
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                {t("revenue.netMargin")}
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                {t("print.salesCount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                [t("revenue.day"), dashboard.day],
                [t("revenue.week"), dashboard.week],
                [t("revenue.month"), dashboard.month],
              ] as const
            ).map(([label, summary]) => (
              <tr key={label} className="border-b border-border">
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {label}
                </th>
                <td className="py-2 pr-3 text-right">
                  <Amount value={summary.grossMargin} />
                </td>
                <td className="py-2 pr-3 text-right">
                  <Amount value={summary.netMargin} />
                </td>
                <td className="py-2 text-right text-muted-foreground">
                  {summary.saleCount}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("breakEven.title")}
        </h3>

        <p className="text-sm">
          {t("expenses.fixed")} : <Amount value={dashboard.breakEven.fixedCosts} />
        </p>
        <p className="text-sm">
          {t("expenses.total")} : <Amount value={dashboard.breakEven.totalCharges} />
        </p>
        <p className="text-sm font-medium">
          {t("breakEven.threshold")} :{" "}
          {dashboard.breakEven.threshold === null ? (
            <span>{t("breakEven.undefined")}</span>
          ) : (
            <Amount value={dashboard.breakEven.threshold} />
          )}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("netProfit.title")}
        </h3>

        <p className="text-sm">
          {t("netProfit.netMargin")} :{" "}
          <Amount value={dashboard.netProfit.netMargin} />
        </p>
        <p className="text-sm">
          {t("netProfit.losses")} : <Amount value={dashboard.netProfit.losses} />
        </p>
        <p className="text-sm">
          {t("netProfit.expenses")} :{" "}
          <Amount value={dashboard.netProfit.expenses} />
        </p>
        <p className="text-sm font-medium">
          {t("netProfit.netProfit")} :{" "}
          <Amount value={dashboard.netProfit.netProfit} />
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("losses.title")}
        </h3>

        <p className="text-sm">
          {t("losses.total")} : <Amount value={dashboard.losses.total} />
        </p>

        <ul className="flex flex-col gap-1 text-sm">
          {dashboard.losses.byCause.map((cause) => (
            <li key={cause.cause}>
              {t(LOSS_CAUSE_LABEL_KEYS[cause.cause])} :{" "}
              <Amount value={cause.amount} /> ({cause.occurrences})
            </li>
          ))}
        </ul>

        <p className="text-sm">
          {t("losses.eneo")} : <Amount value={dashboard.losses.eneoAmount} />
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("topProducts.title")}
        </h3>

        {dashboard.topProducts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("topProducts.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {dashboard.topProducts.map((product) => (
              <li key={product.productId}>
                {product.name} — {product.quantity} —{" "}
                <Amount value={product.margin} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("debts.title")}
        </h3>

        <p className="text-sm">
          {t("debts.customers")} : <Amount value={dashboard.debts.customerTotal} /> (
          {dashboard.debts.customerDebtCount})
        </p>
        <p className="text-sm">
          {t("debts.suppliers")} : <Amount value={dashboard.debts.supplierTotal} /> (
          {dashboard.debts.supplierDebtCount})
        </p>
        <p className="text-xs text-muted-foreground">{t("debts.hint")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-semibold">
          {t("cash.title")}
        </h3>

        {dashboard.cashDifferences.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("cash.empty")}</p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t("cash.date")}
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t("cash.register")}
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t("cash.cashier")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  {t("cash.expected")}
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  {t("cash.actual")}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  {t("cash.difference")}
                </th>
              </tr>
            </thead>
            <tbody>
              {dashboard.cashDifferences.map((difference) => (
                <tr key={difference.shiftId} className="border-b border-border">
                  <td className="py-2 pr-3">{difference.date}</td>
                  <td className="py-2 pr-3">{difference.registerName}</td>
                  <td className="py-2 pr-3">{difference.cashierName}</td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={difference.expectedCash} />
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <Amount value={difference.actualCash} />
                  </td>
                  <td className="py-2 text-right">
                    <Amount value={difference.difference} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
