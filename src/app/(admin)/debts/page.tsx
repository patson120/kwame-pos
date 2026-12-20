import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CustomerDebtsPanel } from "@/components/customers/customer-debts-panel";
import { KpiTile } from "@/components/analytics/pattern-kit";
import { Amount } from "@/components/ui/amount";
import { parseCustomersQuery, DEBTS_BASE_PATH } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import { auth } from "@/server/auth/config";
import { recordDebtPaymentAction } from "@/server/customers/debt-payment-actions";
import {
  canRecordDebtPayment,
  canViewCustomers,
} from "@/server/customers/guards";
import { listCustomerDebts } from "@/server/customers/service";
import { listDebtReminders } from "@/server/customers/whatsapp-reminder";

/**
 * **Écran des dettes clients** — `/debts` — `FCT-105`, `FCT-703`, `FCT-704`,
 * `RG-017`, `RG-018`, `RG-029`, `RG-014`, `UI-07`, `NFR-03`, `NFR-07`,
 * `SEC-05`, `I18N-03`, et les décisions `D1` à `D12` de l'architecte
 * (sous-lot `P6.2 bis`), et `CDC v2.32` § 4.3 (phase `P10.3`).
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
 *
 * ## La restructuration de l'écran (`P10.3`)
 *
 * - **en-tête collant** : le titre de l'écran reste lisible pendant le
 *   défilement du carnet ;
 * - **tuiles KPI** : encours total · dettes de **plus de 30 jours**
 *   (`RG-018`) · dettes **en cours** ;
 * - **jauge conservée** (`FCT-703`) : le plafond consommé reste lisible sur
 *   chaque dossier ;
 * - **action primaire par ligne** : « Encaisser un remboursement ».
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface DebtsPageProps {
  /** Paramètres de requête de la page. */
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
  const tDashboards = await getTranslations("dashboards");

  /*
   * Les compteurs des tuiles sont **calculés sur la liste affichée** : le
   * niveau de chaque dette est **calculé par le serveur** (`D7`) à la date
   * du jour d'affaires camerounais — l'interface ne le redérive jamais.
   */
  const urgentCount = debts.debts.filter((debt) => debt.isUrgent).length;
  const onTrackCount = debts.debts.filter((debt) => debt.level === "onTrack")
    .length;

  return (
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre de l'écran reste lisible
       * pendant le défilement du carnet.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-1 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h2 className="type-title text-foreground">{t("debts.title")}</h2>
        <p className="type-body text-muted-foreground">{t("debts.subtitle")}</p>
      </header>

      {/*
       * Les **tuiles KPI** (`P10.3`) : l'encours total, les dettes de **plus
       * de 30 jours** — qui remontent **en tête** de la liste (`RG-018`) — et
       * les dettes **en cours**.
       */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiTile
          label={tDashboards("debts.outstanding")}
          value={<Amount value={debts.totalOutstanding} />}
          hint={t("debts.summary", {
            count: debts.total,
            amount: formatAmount(debts.totalOutstanding),
          })}
        />

        <KpiTile
          label={tDashboards("debts.overdueDays", { days: 30 })}
          value={<span className="tabular-nums">{String(urgentCount)}</span>}
          hint={t("debts.urgent")}
          tone={urgentCount > 0 ? "destructive" : "primary"}
        />

        <KpiTile
          label={t("debts.level.onTrack")}
          value={<span className="tabular-nums">{String(onTrackCount)}</span>}
          hint={tDashboards("debts.title")}
        />
      </div>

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

/**
 * Formate un montant stocké en chaîne décimale pour l'affichage du
 * **montant** seul — `RG-029`.
 *
 * @param value Chaîne décimale exacte.
 * @returns Le montant formaté, sans suffixe de devise.
 */
function formatAmount(value: string): string {
  return formatFCFA(value, { withCurrency: false });
}
