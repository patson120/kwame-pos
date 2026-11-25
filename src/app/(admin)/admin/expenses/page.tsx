import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ExpenseForm } from "@/components/expenses/expense-form";
import { ExpenseLedger } from "@/components/expenses/expense-ledger";
import { computeAnalyticsPeriods } from "@/lib/analytics-periods";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { auth } from "@/server/auth/config";
import {
  listExpenses,
  listExpensesByCategory,
  sumExpensesInPeriod,
} from "@/server/expenses/service";

/**
 * Écran des **dépenses** — `FCT-801`, `RG-027`, `RG-029`, `I18N-03`,
 * `I18N-04`, `SEC-01`, `NFR-03`, `NFR-06`, décisions `D2` à `D6` de
 * l'architecte (sous-lot `P4.3`) et `D9`, `D11` du sous-lot `P4.3 bis`
 * (**contre-passation**, CDC v2.25).
 *
 * ## Ce que porte l'écran
 *
 * - le **formulaire de saisie** d'une dépense : titre, catégorie, montant,
 *   date, description ;
 * - le **registre** des dernières dépenses et les **charges du mois**,
 *   réparties par nature (fixes, variables, autres).
 *
 * ## La route `/admin/expenses` est rattachée à `management` (`D2`)
 *
 * La saisie des charges est une fonction de **gestion** : la route est sous
 * `/admin/*`, que le middleware rattache à la permission **`management`**
 * (§16.11). Dans la matrice de référence (§14.4), cette permission est portée
 * par l'`ADMIN` **et** le `MANAGER` : le `CASHIER` ne saisit donc pas de
 * dépense. Le contrôle ci-dessous est une **défense en profondeur** : la
 * **Server Action** revérifie encore la permission, côté serveur (`D4`).
 *
 * ## Les écritures passent par une **Server Action** (`NFR-03`, `D4`)
 *
 * La page ne fait **que lire**. L'enregistrement d'une dépense passe par la
 * Server Action des dépenses, dont l'auteur est résolu **depuis la session**
 * et dont l'entrée de journal (`EXPENSE_RECORDED`) est écrite dans la
 * **même transaction** que la dépense (`D5`, `SEC-01`). La
 * **contre-passation** suit la même règle : son écriture d'annulation et son
 * entrée de journal (`EXPENSE_COUNTERPASSED`) partagent **une seule**
 * transaction (`D8`).
 *
 * ## La dépense se **crée**, elle ne se modifie ni ne se supprime (`D6`)
 *
 * `FCT-801` exige la **saisie**, rien de plus : le registre n'offre donc
 * **ni** édition, **ni** suppression — seulement la **contre-passation**,
 * écriture d'annulation append-only qui laisse l'écriture d'origine visible
 * (`D11`).
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base
 * (quelles dépenses ?) : le rendu est donc **dynamique**.
 */
export const dynamic = "force-dynamic";

/**
 * Écran des dépenses.
 *
 * @returns L'écran.
 */
export default async function AdminExpensesPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/expenses");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `management` sur `/admin/*` (§16.11 — `FCT-116`).
  if (!user.capabilities.includes("management")) {
    redirect("/unauthorized");
  }

  const today = cameroonBusinessDate();
  const periods = computeAnalyticsPeriods(today);

  const [expenses, totals, byCategory] = await Promise.all([
    listExpenses(),
    sumExpensesInPeriod(periods.month),
    listExpensesByCategory(periods.month),
  ]);

  const t = await getTranslations("expenses");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <ExpenseForm today={today} />

      <ExpenseLedger
        expenses={expenses}
        totals={totals}
        byCategory={byCategory}
        canCounterpass={user.capabilities.includes("management")}
      />
    </section>
  );
}
