import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PosToastProvider } from "@/components/pos/pos-toast";
import { SalesJournalFilters } from "@/components/pos/sales-journal-filters";
import { SalesJournalTable } from "@/components/pos/sales-journal-table";
import { auth } from "@/server/auth/config";
import { listCashiers, listRegisters } from "@/server/cash/shifts";
import { listSalesJournalCustomerOptions } from "@/server/sales/sales-journal";
import {
  buildSalesJournalHref,
  parseSalesJournalQuery,
} from "@/server/sales/sales-journal-domain";
import { listSalesJournal } from "@/server/sales/sales-journal";

/**
 * **Journal des ventes** — `FCT-312`, `RG-029`, `I18N-03`, `NFR-03`,
 * décisions `D4` à `D10` de l'architecte.
 *
 * ## Ce que porte l'écran
 *
 * - la **consultation** des ventes **une par une**, filtrable par
 *   **période**, **caisse**, **caissier**, **mode de paiement**, **client**
 *   et **statut**, paginée **côté serveur** (`D6`, `D7`) ;
 * - l'**export CSV** du journal filtré complet (`D4`, `D6`) ;
 * - la **vue d'impression** du journal filtré (`D1`→`D3`) ;
 * - le **détail** d'une vente (`/reports/sales/<id>`), en lecture seule.
 *
 * ## La route `/reports/sales` exige la permission `reports`
 *
 * Le contrôle ci-dessous est une **défense en profondeur** (`FCT-105`,
 * `FCT-116`) : la session est relue **côté serveur**, et un profil sans la
 * permission `reports` reçoit une page 403 (`/unauthorized`).
 *
 * ## L'écran est **purement lecteur** (`D5`)
 *
 * Aucune Server Action d'écriture, aucun `update`, aucun `delete` sur
 * `Sale` : le journal se consulte, il ne se modifie pas. Les seules actions
 * de la page sont des **exports** et des **impressions**, qui ne produisent
 * qu'un **fichier**.
 */

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface SalesJournalPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Rendu dynamique : l'écran dépend de la session et de l'état des ventes.
 */
export const dynamic = "force-dynamic";

/**
 * Écran du journal des ventes.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function SalesJournalPage({
  searchParams,
}: SalesJournalPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/sales");
  }

  // Défense en profondeur : la permission `reports` protège les rapports.
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.report.sales");
  const resolvedSearchParams = await searchParams;
  const state = parseSalesJournalQuery(resolvedSearchParams);

  const [page, registers, cashiers, customers] = await Promise.all([
    listSalesJournal({ filters: state, page: state.page }),
    listRegisters(),
    listCashiers(),
    listSalesJournalCustomerOptions(),
  ]);

  return (
    <PosToastProvider>
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 className="type-title text-foreground">{t("title")}</h2>
          <p className="type-body text-muted-foreground">{t("subtitle")}</p>
          <p className="type-caption text-muted-foreground">{t("readOnly")}</p>
        </header>

        {/*
          * Les filtres portent l'état de consultation : la clé force le
          * remontage du formulaire à chaque navigation, pour que les champs
          * affichés soient **exactement** ceux de l'URL.
        */}
        <SalesJournalFilters
          key={buildSalesJournalHref(state)}
          state={state}
          registers={registers.map((register) => ({
            id: register.id,
            name: register.name,
            isActive: register.isActive,
          }))}
          cashiers={cashiers}
          customers={customers}
        />

        <SalesJournalTable page={page} state={state} />
      </section>
    </PosToastProvider>
  );
}
