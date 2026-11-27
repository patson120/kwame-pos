import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CustomerDebtsPanel } from "@/components/customers/customer-debts-panel";
import { parseCustomersQuery, DEBTS_BASE_PATH } from "@/lib/customers-query";
import { auth } from "@/server/auth/config";
import { canViewCustomers } from "@/server/customers/guards";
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
 * ## Le métier est **composé**, pas réécrit (`D1`)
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
 * ## La page ne fait que **lire** (`NFR-03`, `D5`)
 *
 * Aucune Server Action n'est créée par cet écran : l'encaissement d'un
 * remboursement reste porté par l'action **existante**
 * `recordDebtPaymentAction` (`P4.2a`), injectée par le carnet `/customers`,
 * et dont les permissions sont revérifiées côté serveur. L'écran `/debts`
 * est donc un **écran de lecture** — le CDC (`FCT-703`) n'exige de la vue
 * dettes que la **liste triable** et la **jauge**.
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
  readonly searchParams: {
    readonly [key: string]: string | string[] | undefined;
  };
}

/**
 * Écran des dettes clients.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function DebtsPage({ searchParams }: DebtsPageProps) {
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
   * L'état de tri est interprété **par le module déjà livré** (`P4.1`) : la
   * vue dettes ne réécrit **pas** la lecture de l'URL. Seule la clé de tri
   * est retenue : la recherche et la pagination appartiennent au carnet
   * `/customers`.
   *
   * L'écran est un **écran de lecture** (`D5`) : il ne propose pas
   * d'encaissement de remboursement. L'écriture reste possible depuis le
   * carnet `/customers`, qui injecte la Server Action existante
   * `recordDebtPaymentAction` (`P4.2a`) — dont les permissions sont
   * revérifiées côté serveur (`NFR-03`).
   */
  const state = parseCustomersQuery(searchParams);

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
        basePath={DEBTS_BASE_PATH}
        showHeading={false}
        showGauge
      />
    </section>
  );
}
