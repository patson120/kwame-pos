import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CustomerDebtsPanel } from "@/components/customers/customer-debts-panel";
import { parseCustomersQuery, DEBTS_BASE_PATH } from "@/lib/customers-query";
import { auth } from "@/server/auth/config";
import { recordDebtPaymentAction } from "@/server/customers/debt-payment-actions";
import {
  canRecordDebtPayment,
  canViewCustomers,
} from "@/server/customers/guards";
import { listCustomerDebts } from "@/server/customers/service";
import { listDebtReminders } from "@/server/customers/whatsapp-reminder";

/**
 * **Écran des dettes clients** — `/debts` — `FCT-105`, `FCT-703`, `RG-018`,
 * `RG-029`, `RG-014`, `UI-07`, `NFR-03`, `NFR-07`, `SEC-05`, `I18N-03`, et
 * les décisions `D1` à `D12` de l'architecte (sous-lot `P6.2 bis`).
 *
 * ## La route **contractuelle** qui n'existait pas (`AN-P6.2-3`)
 *
 * `/debts` est une route **contractuelle** : `FCT-105` (« routes protégées
 * par middleware : `/pos`, `/debts` ») et le tableau de rattachement `§16.11`
 * l'associent à la permission **`debts`**. La barre basse mobile (`UI-07`)
 * pointe déjà dessus. Aucune page ne portait cette route : `GET /debts`
 * répondait **404**. Cet écran est donc la **page** qui rend la route
 * existante — il ne crée **aucune** permission, **aucune** route nouvelle et
 * **aucune** Server Action.
 *
 * ## La page **compose** le métier, sans le réécrire (`D1`)
 *
 * L'écran **réutilise** le métier déjà livré et prouvé par `P4.1`/`P4.2` :
 * `listCustomerDebts` (statuts 🟢🟡🔴, tri, total des restes dus), la
 * jauge `CreditGaugeView` (calculée par `computeCreditGauge`, arithmétique
 * entière — `RG-014`) et la relance WhatsApp (`listDebtReminders`).
 * **Aucune** logique existante n'est dupliquée ici.
 *
 * ## La protection de la route (`D6`)
 *
 * Le **middleware** (`src/middleware.ts`) applique déjà la permission
 * `debts` sur `/debts` : un profil sans cette permission reçoit la page
 * **403** (`/unauthorized`). Le contrôle ci-dessous est une **défense en
 * profondeur** : il ne remplace pas le middleware et ne le contourne pas.
 *
 * ## L'encaissement d'un remboursement est **proposé ici** (`P7.2`)
 *
 * L'écran `/debts` n'est plus un **écran de lecture** : le carnet propose
 * l'encaissement d'un remboursement (`FCT-704`), par la **même** action que
 * `/customers` — le module `"use server"` **dédié**
 * `src/server/customers/debt-payment-actions.ts`, importé **par la page**
 * (composant serveur) et **injecté** dans le carnet par la prop `onRefund`.
 * **Aucun composant client n'importe un module `"use server"`** : c'est ce
 * qui évite le chunk d'actions commun qui avait cassé les preuves `P41` et
 * `P42A` (`AN-P6.2BIS-1`).
 *
 * ## L'accès n'est **pas élargi** (`D3`)
 *
 * La permission requise pour encaisser reste **`debts`** — exactement celle
 * qui garde déjà `/debts` : l'interface ne fait que refléter la règle, que le
 * service `recordDebtPayment` revérifie **avant** toute écriture
 * (`NFR-03`). Aucune nouvelle capability, aucune nouvelle permission.
 *
 * ## Le tri vit dans l'**URL** (`D1`, `D12`)
 *
 * L'état de tri est porté par `?sort=…` : il est interprété ici, puis
 * appliqué **en base** — le serveur renvoie la liste **ordonnée**. Le
 * panneau reçoit `basePath="/debts"` : le tri revient donc sur cet écran,
 * et non sur `/customers`.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface DebtsPageProps {
  /** Paramètres de la requête. */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}

/**
 * Écran des dettes clients.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function DebtsPage({ searchParams }: DebtsPageProps) {
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/debts");
  }

  // Défense en profondeur : le middleware exige déjà la permission `debts`
  // sur `/debts` (§16.11, CDC v2.20 — `FCT-105`, `FCT-116`).
  if (!canViewCustomers(user.capabilities)) {
    redirect("/unauthorized");
  }

  /*
   * L'encaissement d'un remboursement exige la permission `debts` (`D3`) :
   * c'est **exactement** celle qui garde `/debts` — l'accès n'est donc
   * **pas élargi**. Le serveur la revérifie de toute façon, avant toute
   * écriture (`NFR-03`).
   */
  const canRefund = canRecordDebtPayment(user.capabilities);

  /*
   * L'état de tri est interprété **par le module déjà livré** (`P4.1`) : la
   * vue dettes ne réécrit **pas** la lecture de l'URL. Seule la clé de tri
   * est retenue : la recherche et la pagination appartiennent au carnet
   * `/customers`.
   */
  const state = parseCustomersQuery(resolvedSearchParams);

  const debts = await listCustomerDebts({ sort: state.sort });

  /*
   * La relance WhatsApp est composée **au rendu**, côté serveur (`FCT-705`) :
   * le lien `wa.me` pré-rempli est l'**action** elle-même — un clic suffit.
   */
  const reminders = await listDebtReminders(debts.debts);

  const t = await getTranslations("customers");

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("debts.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("debts.subtitle")}</p>
      </header>

      <CustomerDebtsPanel
        debts={debts.debts}
        total={debts.total}
        totalOutstanding={debts.totalOutstanding}
        state={{ ...state, search: "", page: 1 }}
        reminders={reminders}
        canRefund={canRefund}
        onRefund={recordDebtPaymentAction}
        basePath={DEBTS_BASE_PATH}
        showHeading={false}
        showGauge
      />
    </section>
  );
}
