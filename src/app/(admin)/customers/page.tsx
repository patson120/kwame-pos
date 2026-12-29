import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CustomerBookActions } from "@/components/customers/customer-book-actions";
import { CustomerDebtsPanel } from "@/components/customers/customer-debts-panel";
import { CustomersManager } from "@/components/customers/customers-manager";
import { KpiTile } from "@/components/analytics/pattern-kit";
import { Amount } from "@/components/ui/amount";
import { parseCustomersQuery } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import { auth } from "@/server/auth/config";
import {
  analyseCustomerCsvAction,
  applyCustomerCsvAction,
  createCustomerAction,
  deleteCustomerAction,
  exportCustomerCsvAction,
  exportCustomerDebtsCsvAction,
  updateCustomerAction,
} from "@/server/customers/actions";
import { recordDebtPaymentAction } from "@/server/customers/debt-payment-actions";
import {
  canManageCustomers,
  canRecordDebtPayment,
  canViewCustomers,
} from "@/server/customers/guards";
import { listCustomerDebts, listCustomers } from "@/server/customers/service";
import { listDebtReminders } from "@/server/customers/whatsapp-reminder";

/**
 * Écran du **carnet clients** — `FCT-701`, `FCT-702`, `FCT-703`, `RG-018`,
 * `RG-029`, décisions `D1`, `D7`, `D8`, `D9` et `D12` de l'architecte
 * (sous-lot `P4.1`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Ce que porte l'écran
 *
 * - la **liste des clients** : recherche (nom ou téléphone), **CRUD**, points
 *   de fidélité (en lecture seule) et **jauge** du plafond consommé ;
 * - le **carnet de dettes** : liste **triable** 🟢 en cours · 🟡 échéance
 *   proche · 🔴 en retard, les dettes de **plus de 30 jours** de retard
 *   remontées **en tête** (`RG-018`).
 *
 * ## La restructuration de l'écran (`P10.3`)
 *
 * | Règle | Application |
 * | :--- | :--- |
 * | **hiérarchie en trois temps** | `type-title` (titre de l'écran) → `type-heading` (sections) → `type-body` / `type-caption` (contenu) |
 * | **action primaire unique** | « Nouveau client » — seul bouton de marque de l'écran |
 * | **grappes de contenu** | chaque section est une `card` (plan 1, bordure 1 px, `elev-1`) avec en-tête |
 * | **tuiles KPI** | clients · encours total · dettes échues |
 * | **en-tête collant** | le titre de l'écran reste lisible pendant le défilement de la liste |
 * | **état vide illustré** | la liste vide est **illustrée** (SVG inline), pas un texte nu |
 * | **squelette** | la liste affiche un **squelette** pendant la navigation (recherche, pagination) |
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base
 * (quels clients, quelles dettes ?) : le rendu est donc **dynamique**.
 *
 * ## La protection de la route
 *
 * La route `/customers` est rattachée à la permission **`debts`** (§16.11,
 * CDC v2.20) : c'est le **middleware** (`src/middleware.ts`) qui l'applique,
 * et un profil sans cette permission reçoit une **page 403**
 * (`/unauthorized`). Le contrôle ci-dessous est une **défense en
 * profondeur** : il ne remplace pas le middleware et ne le contourne pas.
 *
 * Les **écritures** (création, modification, suppression) exigent en outre
 * la permission `management` (`D9`) : le `CASHIER` consulte donc le carnet,
 * mais ne modifie pas le fichier client.
 *
 * ## Les écritures passent par des Server Actions
 *
 * La page ne fait **que lire**. Toute écriture passe par une Server Action
 * (`NFR-03`), dont les permissions sont revérifiées **côté serveur**.
 *
 * L'encaissement d'un remboursement de dette est **injecté** ici : la page
 * est un **composant serveur**, elle importe le module `"use server"` dédié
 * (`src/server/customers/debt-payment-actions.ts`) et passe l'action au
 * carnet par la prop `onRefund`. **Aucun composant client n'importe un
 * module `"use server"`** (sous-lot `P7.2`, `AN-P6.2BIS-1`).
 *
 * ## Le filtrage et le tri sont faits par le serveur (`D12`)
 *
 * L'état de recherche vit dans l'**URL** (`?q=…&sort=…&page=…`) : il est
 * interprété ici, puis appliqué **en base**. Le client ne reçoit jamais la
 * liste complète, mais **une** page de clients.
 *
 * ## Les gestes **CSV** et l'**impression** (`FCT-707`)
 *
 * L'écran porte les gestes d'**export CSV** du carnet et du carnet de
 * dettes, d'**import CSV** des clients (parcours en **deux temps** : analyse
 * **sans écriture**, puis application confirmée en **une seule transaction**)
 * et le lien vers la **vue d'impression** du carnet (`/customers/print`).
 *
 * Les Server Actions sont **injectées** dans le composant client : aucun
 * composant client du module clients n'importe un module `"use server"`
 * (`AN-P6.2BIS-1`).
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface CustomersPageProps {
  /** Paramètres de la requête. */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}

/**
 * Écran du carnet clients.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function CustomersPage({
  searchParams,
}: CustomersPageProps) {
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/customers");
  }

  // Défense en profondeur : le middleware exige déjà la permission `debts`
  // sur `/customers` (§16.11, CDC v2.20 — `FCT-116`).
  if (!canViewCustomers(user.capabilities)) {
    redirect("/unauthorized");
  }

  const canManage = canManageCustomers(user.capabilities);
  /*
   * L'encaissement d'un remboursement de dette exige la permission `debts`
   * (`D3`) : l'interface ne fait que refléter la règle, que le serveur
   * revérifie de toute façon (`NFR-03`).
   */
  const canRefund = canRecordDebtPayment(user.capabilities);
  const state = parseCustomersQuery(resolvedSearchParams);

  const [customers, debts] = await Promise.all([
    listCustomers({ search: state.search, page: state.page }),
    listCustomerDebts({ sort: state.sort }),
  ]);

  /*
   * La relance WhatsApp est composée **au rendu**, côté serveur (`FCT-705`,
   * `C1`) : le lien `wa.me` pré-rempli est **l'action** elle-même — un clic
   * suffit. Les jours de retard retenus sont ceux **affichés** : l'état
   * connu au moment de l'affichage, qu'un rafraîchissement de la page
   * corrigerait.
   */
  const reminders = await listDebtReminders(debts.debts);

  const t = await getTranslations("customers");
  const tTables = await getTranslations("tables");
  const tDashboards = await getTranslations("dashboards");

  /*
   * Les **dettes échues** sont comptées **sur la liste affichée** : le
   * niveau est **calculé par le serveur** (`D7`) à la date du jour
   * d'affaires camerounais — l'interface ne le redérive jamais.
   */
  const overdueCount = debts.debts.filter((debt) => debt.level === "overdue")
    .length;

  return (
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre de l'écran reste lisible
       * pendant le défilement de la liste. Il est posé **sous** l'en-tête du
       * shell (`top-16` = 64 px) et lézarde jusqu'aux bords du contenu, pour
       * qu'aucun texte ne transparaisse dessous.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-1 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
       * Les **tuiles KPI** (`P10.3`) : trois indicateurs de tête, lisibles
       * sans défiler. Les montants sont **tabulaires** (`UI-04`) et les
       * totaux sont ceux **calculés par le serveur** — l'interface ne
       * recompose aucun encours.
       */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiTile
          label={tTables("customers.title")}
          value={<span className="tabular-nums">{String(customers.total)}</span>}
          hint={t("search.resultCount", { count: customers.total })}
        />

        <KpiTile
          label={tDashboards("debts.outstanding")}
          value={<Amount value={debts.totalOutstanding} />}
          hint={t("debts.summary", {
            count: debts.total,
            amount: formatAmount(debts.totalOutstanding),
          })}
        />

        <KpiTile
          label={tDashboards("debts.overdue")}
          value={<span className="tabular-nums">{String(overdueCount)}</span>}
          hint={tDashboards("debts.title")}
          tone={overdueCount > 0 ? "destructive" : "primary"}
        />
      </div>

      {/*
       * Les **gestes CSV** et l'**impression** du carnet (`FCT-707`) : ils
       * sont posés **au-dessus** de la liste, hors du panneau — l'action
       * primaire unique de l'écran reste « Nouveau client » (`CDC v2.32`
       * § 4.3).
       *
       * Les Server Actions sont **injectées par référence** dans le
       * composant client : il n'importe ainsi **aucun** module
       * `"use server"` (`AN-P6.2BIS-1`). Les props sont les **références**
       * des actions — une fonction ordinaire ne franchirait pas la frontière
       * serveur → client (React la refuse : *Event handlers cannot be passed
       * to Client Component props*).
       */}
      <CustomerBookActions
        canImport={canManage}
        onExportBook={exportCustomerCsvAction}
        onExportDebts={exportCustomerDebtsCsvAction}
        onAnalyse={analyseCustomerCsvAction}
        onApply={applyCustomerCsvAction}
      />

      <CustomersManager
        customers={customers.items}
        total={customers.total}
        page={customers.page}
        pageCount={customers.pageCount}
        state={state}
        canManage={canManage}
        onCreate={createCustomerAction}
        onUpdate={updateCustomerAction}
        onDelete={deleteCustomerAction}
      />

      {/*
       * Le carnet propose l'encaissement d'un remboursement : la Server
       * Action est **injectée par la page** (sous-lot `P7.2`) — le carnet
       * lui-même reste **partagé** avec la vue `/debts`, et **aucun
       * composant client n'importe un module `"use server"`.
       */}
      <CustomerDebtsPanel
        debts={debts.debts}
        total={debts.total}
        totalOutstanding={debts.totalOutstanding}
        state={state}
        canRefund={canRefund}
        reminders={reminders}
        onRefund={recordDebtPaymentAction}
      />
    </section>
  );
}

/**
 * Formate un montant stocké en chaîne décimale pour l'affichage du
 * **montant** seul — `RG-029`.
 *
 * La conversion passe par la **représentation décimale textuelle** : aucun
 * `Float` n'est traversé (`RG-014`).
 *
 * @param value Chaîne décimale exacte.
 * @returns Le montant formaté, sans suffixe de devise.
 */
function formatAmount(value: string): string {
  return formatFCFA(value, { withCurrency: false });
}
