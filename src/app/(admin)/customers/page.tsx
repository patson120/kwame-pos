import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CustomerDebtsPanel } from "@/components/customers/customer-debts-panel";
import { CustomersManager } from "@/components/customers/customers-manager";
import { parseCustomersQuery } from "@/lib/customers-query";
import { auth } from "@/server/auth/config";
import {
  createCustomerAction,
  deleteCustomerAction,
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
 * (sous-lot `P4.1`).
 *
 * ## Ce que porte l'écran
 *
 * - la **liste des clients** : recherche (nom ou téléphone), **CRUD**, points
 *   de fidélité (en lecture seule) et **jauge** du plafond consommé ;
 * - le **carnet de dettes** : liste **triable** 🟢 en cours · 🟡 échéance
 *   proche · 🔴 en retard, les dettes de **plus de 30 jours** de retard
 *   remontées **en tête** (`RG-018`).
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
 * liste complète, mais **une page** de clients.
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

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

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
