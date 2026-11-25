import { getTranslations } from "next-intl/server";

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
 * (**contre-passation**, CDC v2.25).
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
      <Card>
        <CardHeader>
          <CardTitle>{t("totals.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">
                {t("totals.fixed")}
              </dt>
              <dd>
                <Amount value={totals.fixed} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">
                {t("totals.variable")}
              </dt>
              <dd>
                <Amount value={totals.variable} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">
                {t("totals.other")}
              </dt>
              <dd>
                <Amount value={totals.other} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">
                {t("totals.total")}
              </dt>
              <dd>
                <Amount value={totals.total} />
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-xs text-muted-foreground">
            {t("totals.fixedHint")}
          </p>

          {byCategory.length === 0 ? null : (
            <ul className="mt-4 flex flex-col gap-2">
              {byCategory.map((entry) => (
                <li
                  key={entry.category}
                  className="flex items-center justify-between gap-4 text-sm"
                >
                  <span>{t(EXPENSE_CATEGORY_LABEL_KEYS[entry.category])}</span>
                  <Amount value={entry.amount} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("ledger.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {expenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("ledger.empty")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {expenses.map((expense) => (
                <li key={expense.id} className="flex flex-col gap-2 py-3">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium">{expense.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {expense.date}
                        {" · "}
                        {isExpenseCategory(expense.category)
                          ? t(EXPENSE_CATEGORY_LABEL_KEYS[expense.category])
                          : expense.category}
                        {expense.description === null
                          ? ""
                          : ` · ${expense.description}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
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
                      <Amount value={expense.amount} />
                      {canCounterpass && expense.counterpass === null ? (
                        <ExpenseCounterpass
                          expenseId={expense.id}
                          expenseTitle={expense.title}
                          amount={expense.amount}
                        />
                      ) : null}
                    </div>
                  </div>

                  {expense.counterpass === null ? null : (
                    <div className="flex flex-col gap-1 rounded-2xl border border-border bg-secondary px-4 py-3 text-xs">
                      <p className="font-semibold">
                        {t("counterpass.entryLabel")}
                      </p>
                      <p>
                        {t("counterpass.entryAmount")}
                        {" : "}
                        <Amount value={expense.amount} />
                      </p>
                      <p>
                        {t("counterpass.entryReason")}
                        {" : "}
                        {expense.counterpass.reason}
                      </p>
                      <p>
                        {t("counterpass.entryAuthor")}
                        {" : "}
                        {expense.counterpass.authorName}
                      </p>
                      <p>
                        {t("counterpass.entryDate")}
                        {" : "}
                        {expense.counterpass.date}
                      </p>
                      <p className="text-muted-foreground">
                        {t("counterpass.excluded")}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
