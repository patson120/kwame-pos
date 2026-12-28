import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Amount } from "@/components/ui/amount";
import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { computeAnalyticsPeriods } from "@/lib/analytics-periods";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  EXPENSE_CATEGORY_LABEL_KEYS,
  isExpenseCategory,
} from "@/lib/expenses-types";
import { auth } from "@/server/auth/config";
import {
  listExpenses,
  listExpensesByCategory,
  sumExpensesInPeriod,
} from "@/server/expenses/service";

/**
 * **Vue d'impression** du **registre des dépenses** — `FCT-806`, `FCT-801`,
 * `RG-027`, `RG-029`, décisions `D1` à `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche le registre **mis en page pour l'impression**, et le bouton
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
 * La route `/admin/expenses/print` est sous le préfixe `/admin/*`, déjà
 * rattaché à la permission **`management`** (§16.11) : le contrôle
 * ci-dessous est une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log.
 */
export const dynamic = "force-dynamic";

/**
 * Nombre maximal de dépenses rendues dans le registre imprimable — garde-fou
 * mémoire.
 *
 * La borne est très largement supérieure au volume d'un registre de boutique
 * sur plusieurs exercices.
 */
const EXPENSE_PRINT_LIMIT = 1000;

/**
 * Vue d'impression du registre des dépenses.
 *
 * @returns La vue d'impression.
 */
export default async function ExpensesPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/expenses/print");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `management` sur `/admin/*` (§16.11 — `FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("management")) {
    redirect("/unauthorized");
  }

  const today = cameroonBusinessDate();
  const periods = computeAnalyticsPeriods(today);
  const t = await getTranslations("expenses");

  const [expenses, totals, byCategory] = await Promise.all([
    listExpenses({ limit: EXPENSE_PRINT_LIMIT }),
    sumExpensesInPeriod(periods.month),
    listExpensesByCategory(periods.month),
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
          {t("totals.title")}
        </h3>

        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="type-body text-muted-foreground">
            {t("totals.fixed")}
          </dt>
          <dd className="text-right">
            <Amount value={totals.fixed} />
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("totals.variable")}
          </dt>
          <dd className="text-right">
            <Amount value={totals.variable} />
          </dd>

          <dt className="type-body text-muted-foreground">
            {t("totals.other")}
          </dt>
          <dd className="text-right">
            <Amount value={totals.other} />
          </dd>

          <dt className="type-body font-medium text-foreground">
            {t("totals.total")}
          </dt>
          <dd className="text-right">
            <Amount value={totals.total} size="title" />
          </dd>
        </dl>

        {byCategory.length === 0 ? null : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("totals.title")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.category")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.amount")}
                </th>
              </tr>
            </thead>

            <tbody>
              {byCategory.map((entry) => (
                <tr key={entry.category} className="border-b border-border-subtle">
                  <th
                    scope="row"
                    className="py-2 pr-3 text-left type-body font-medium"
                  >
                    {isExpenseCategory(entry.category)
                      ? t(EXPENSE_CATEGORY_LABEL_KEYS[entry.category])
                      : entry.category}
                  </th>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={entry.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="type-heading text-foreground">
          {t("print.ledgerTitle")}
        </h3>

        {expenses.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("print.empty")}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">{t("print.ledgerTitle")}</caption>

            <thead>
              <tr className="border-b border-border-subtle text-left">
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.date")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.title")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.category")}
                </th>
                <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
                  {t("print.columns.status")}
                </th>
                <th
                  scope="col"
                  className="py-2 text-right type-label text-muted-foreground"
                >
                  {t("print.columns.amount")}
                </th>
              </tr>
            </thead>

            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id} className="border-b border-border-subtle">
                  <th
                    scope="row"
                    className="whitespace-nowrap py-2 pr-3 text-left type-body font-medium"
                  >
                    {expense.date}
                  </th>

                  <td className="py-2 pr-3 type-body">{expense.title}</td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {isExpenseCategory(expense.category)
                      ? t(EXPENSE_CATEGORY_LABEL_KEYS[expense.category])
                      : expense.category}
                  </td>

                  <td className="py-2 pr-3 type-body text-muted-foreground">
                    {expense.counterpass === null
                      ? "—"
                      : t("counterpass.badge")}
                  </td>

                  <td className="whitespace-nowrap py-2 text-right">
                    <Amount value={expense.amount} />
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
