import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ExpenseCsvActions } from "@/components/expenses/expense-csv-actions";
import { ExpenseLedger } from "@/components/expenses/expense-ledger";
import { ExpenseSection } from "@/components/expenses/expense-section";
import { KpiTile } from "@/components/analytics/pattern-kit";
import { Amount } from "@/components/ui/amount";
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
 * (**contre-passation**, CDC v2.25), et `CDC v2.32` § 4.3 (phase `P10.3`).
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
 *
 * ## La restructuration de l'écran (`P10.3`)
 *
 * - **en-tête collant** : le titre de l'écran reste lisible pendant le
 *   défilement du registre ;
 * - **tuiles KPI** : charges du mois · charges fixes · charges variables ·
 *   autres catégories ;
 * - **grappes** : la saisie et le registre sont deux `card` distinctes ;
 * - **registre en table** : en-tête collant, densité compacte, montants
 *   alignés à droite et tabulaires (`UI-04`) ;
 * - **contre-passation visible** : l'écriture d'annulation reste affichée
 *   sous le registre (`D11`).
 *
 * ## Les gestes **CSV** et l'**impression** (`FCT-806`)
 *
 * L'écran porte les gestes d'**export CSV** du registre, d'**import CSV** des
 * dépenses (parcours en **deux temps** : analyse **sans écriture**, puis
 * application confirmée en **une seule transaction**) et le lien vers la
 * **vue d'impression** du registre (`/admin/expenses/print`).
 *
 * L'import **n'écrit aucun mouvement de stock** et **n'annule jamais** une
 * dépense : la contre-passation reste le **seul** chemin de correction
 * (`FCT-801`).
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
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre de l'écran reste lisible
       * pendant le défilement du registre.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-1 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
       * Les **tuiles KPI** (`P10.3`) : les quatre natures de charges du mois.
       * Elles sont **calculées par le serveur** (`sumExpensesInPeriod`) et
       * affichées **tabulaires** (`UI-04`).
       */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label={t("totals.title")}
          value={<Amount value={totals.total} />}
          hint={t("totals.fixedHint")}
        />

        <KpiTile
          label={t("totals.fixed")}
          value={<Amount value={totals.fixed} />}
        />

        <KpiTile
          label={t("totals.variable")}
          value={<Amount value={totals.variable} />}
        />

        <KpiTile
          label={t("totals.other")}
          value={<Amount value={totals.other} />}
        />
      </div>

      {/*
       * Les **gestes CSV** et l'**impression** du registre (`FCT-806`) : ils
       * sont posés **au-dessus** de la grappe de saisie et de registre — le
       * formulaire garde la seule action primaire de l'écran (« Enregistrer la
       * dépense », `CDC v2.32` § 4.3).
       */}
      <ExpenseCsvActions />

      {/*
       * La **grappe de saisie et de registre** : le formulaire (client) et
       * le registre (serveur) partagent la même section — c'est elle qui
       * affiche le **squelette** pendant le rechargement du registre
       * (`P10.3`).
       */}
      <ExpenseSection today={today}>
        <ExpenseLedger
          expenses={expenses}
          totals={totals}
          byCategory={byCategory}
          canCounterpass={user.capabilities.includes("management")}
        />
      </ExpenseSection>
    </section>
  );
}
