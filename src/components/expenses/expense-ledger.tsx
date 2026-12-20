import { getTranslations } from "next-intl/server";

import { IllustratedEmptyState } from "@/components/analytics/illustrated-empty-state";
import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ExpensesSummary } from "@/lib/analytics-types";
import {
  EXPENSE_CATEGORY_LABEL_KEYS,
  isExpenseCategory,
  type ExpenseCategory,
  type ExpenseView,
} from "@/lib/expenses-types";

import { ExpenseCounterpass } from "./expense-counterpass";

/**
 * Registre des **dépenses** — `FCT-801`, `D3` et `D6` de l'architecte
 * (sous-lot `P4.3`) et `D11`, `D16` du sous-lot `P4.3 bis`
 * (**contre-passation**, CDC v2.25), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## La dépense se **crée**, elle ne se modifie ni ne se supprime (`D6`)
 *
 * Le registre n'offre donc **ni** édition, **ni** suppression. La seule
 * action proposée est la **contre-passation** : une écriture d'annulation
 * append-only, qui laisse l'écriture d'origine **visible** et lisible.
 *
 * ## Une catégorie inconnue reste **affichable** (`D3`)
 *
 * Une dépense enregistrée avant une correction de la liste fermée peut
 * porter une catégorie qui n'y figure plus : elle est **conservée**, affichée
 * avec sa **valeur brute** et signalée par un badge. Le registre ne perd
 * jamais une pièce comptable, et l'écran ne se casse jamais.
 *
 * ## La contre-passation **reste visible** (`D11`)
 *
 * Une dépense contre-passée n'est **ni masquée, ni supprimée, ni seulement
 * grisée** : elle porte un **badge** « contre-passée » et son **écriture
 * d'annulation** (montant annulé, motif, auteur, date) est affichée sous
 * elle. Le sens est porté par le **libellé** et le **signe**, jamais par la
 * seule couleur (`D19`).
 *
 * ## L'action n'est proposée que sur les dépenses **contre-passables** (`D16`)
 *
 * Une dépense déjà contre-passée ne porte plus de bouton : la contre-passation
 * est **unique** par dépense (`D3`).
 *
 * ## La restructuration (`P10.3`)
 *
 * - **registre en table** : les dépenses passent de la pile à une **table** —
 *   la colonne des montants est alignée à droite et **tabulaire**
 *   (`UI-04`), et le titre de la dépense reste lisible ;
 * - **en-tête collant** et **densité compacte** (36 px) : le registre est une
 *   longue liste de consultation, sans cible tactile ;
 * - **contre-passation visible** : l'écriture d'annulation est affichée
 *   **sous** la ligne qu'elle annule, dans un bloc **`surface-2`** ;
 * - **état vide illustré** quand aucune dépense n'est enregistrée.
 */

/** Propriétés du registre des dépenses. */
export interface ExpenseLedgerProps {
  /** Dépenses, de la plus récente à la plus ancienne. */
  readonly expenses: readonly ExpenseView[];
  /** Charges du mois, par nature. */
  readonly totals: ExpensesSummary;
  /** Charges du mois, par catégorie connue. */
  readonly byCategory: readonly {
    readonly category: ExpenseCategory;
    readonly amount: string;
  }[];
  /**
   * `true` si la session porte la permission `management` — donc si la
   * contre-passation est proposée (`D9`).
   */
  readonly canCounterpass: boolean;
}

/**
 * Registre des dépenses.
 *
 * @param props Propriétés du registre.
 * @returns Le registre.
 */
export async function ExpenseLedger({
  expenses,
  totals,
  byCategory,
  canCounterpass,
}: ExpenseLedgerProps) {
  const t = await getTranslations("expenses");

  return (
    <div className="flex flex-col gap-6">
      {/*
       * La **répartition par catégorie** : elle complète les tuiles KPI de
       * l'écran (charges du mois, charges fixes, charges variables, autres
       * catégories) en donnant le détail **par poste** (`FCT-801`).
       */}
      <Card>
        <CardHeader>
          <CardTitle>{t("totals.title")}</CardTitle>
          <p className="type-caption text-muted-foreground">
            {t("totals.fixedHint")}
          </p>
        </CardHeader>

        <CardContent>
          {byCategory.length === 0 ? (
            <p className="type-body text-muted-foreground">{t("totals.other")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {byCategory.map((entry) => (
                <li
                  key={entry.category}
                  className="flex min-h-row items-center justify-between gap-4 border-b border-border-subtle pb-2 last:border-b-0 last:pb-0"
                >
                  <span className="type-body text-foreground">
                    {t(EXPENSE_CATEGORY_LABEL_KEYS[entry.category])}
                  </span>
                  <Amount value={entry.amount} />
                </li>
              ))}
            </ul>
          )}

          {/*
           * Le **total des charges** reste affiché : il est la somme des
           * postes ci-dessus, et la tuile KPI ne le porte pas seule.
           */}
          <p className="mt-4 flex items-baseline justify-between gap-4 border-t border-border pt-3">
            <span className="type-body font-medium text-foreground">
              {t("totals.total")}
            </span>
            <Amount value={totals.total} size="title" />
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("ledger.title")}</CardTitle>
        </CardHeader>

        <CardContent>
          {expenses.length === 0 ? (
            <IllustratedEmptyState
              variant="ledger"
              title={t("ledger.title")}
              description={t("ledger.empty")}
            />
          ) : (
            <div
              data-density="compact"
              className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle"
            >
              <table className="w-full border-collapse">
                <caption className="sr-only">{t("ledger.title")}</caption>
                <thead className="sticky top-0 z-10 bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("form.title")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("form.category")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right type-label text-muted-foreground">
                      {t("form.amount")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("counterpass.action")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((expense) => (
                    <tr
                      key={expense.id}
                      className="min-h-row border-b border-border-subtle align-top last:border-b-0"
                    >
                      <td className="px-3 py-2">
                        <span className="flex flex-col gap-1">
                          <span className="type-body font-medium text-foreground">
                            {expense.title}
                          </span>
                          <span className="type-caption text-muted-foreground">
                            {expense.date}
                            {expense.description === null
                              ? ""
                              : ` · ${expense.description}`}
                          </span>
                        </span>
                      </td>

                      <td className="px-3 py-2">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="type-body text-foreground">
                            {isExpenseCategory(expense.category)
                              ? t(EXPENSE_CATEGORY_LABEL_KEYS[expense.category])
                              : expense.category}
                          </span>
                          {isExpenseCategory(expense.category) ? null : (
                            <Badge variant="outline">
                              {t("ledger.unknownCategory")}
                            </Badge>
                          )}
                          {expense.counterpass === null ? null : (
                            <Badge variant="warning">
                              {t("counterpass.badge")}
                            </Badge>
                          )}
                        </span>
                      </td>

                      <td className="px-3 py-2 text-right">
                        <Amount value={expense.amount} />
                      </td>

                      <td className="px-3 py-2">
                        {canCounterpass && expense.counterpass === null ? (
                          <ExpenseCounterpass
                            expenseId={expense.id}
                            expenseTitle={expense.title}
                            amount={expense.amount}
                          />
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/*
           * Les **écritures d'annulation** sont affichées **sous** le
           * registre : elles ne sont jamais masquées, et le sens est porté
           * par le libellé et le signe (`D11`, `D19`).
           */}
          {expenses.some((expense) => expense.counterpass !== null) ? (
            <ul className="flex flex-col gap-2">
              {expenses
                .filter((expense) => expense.counterpass !== null)
                .map((expense) => (
                  <li
                    key={expense.id}
                    className="flex flex-col gap-1 rounded-field border border-border-subtle bg-surface-2 px-4 py-3"
                  >
                    <p className="type-body font-semibold text-foreground">
                      {t("counterpass.entryLabel")} — {expense.title}
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {t("counterpass.entryAmount")}
                      {" : "}
                      <Amount value={expense.amount} />
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {t("counterpass.entryReason")}
                      {" : "}
                      {expense.counterpass?.reason ?? ""}
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {t("counterpass.entryAuthor")}
                      {" : "}
                      {expense.counterpass?.authorName ?? ""}
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {t("counterpass.entryDate")}
                      {" : "}
                      {expense.counterpass?.date ?? ""}
                    </p>
                    <p className="type-caption text-muted-foreground">
                      {t("counterpass.excluded")}
                    </p>
                  </li>
                ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
