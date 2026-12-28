import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AnomalyReport } from "@/components/audit/anomaly-report";
import { AuditExportButtons } from "@/components/audit/audit-export-buttons";
import { AuditLogSection } from "@/components/audit/audit-log-section";
import { AuditLogTable } from "@/components/audit/audit-log-table";
import { AuditPrintLink } from "@/components/audit/audit-print-link";
import { KpiTile } from "@/components/analytics/pattern-kit";
import { parseAuditQuery, toAuditFilters } from "@/lib/audit-query";
import { auth } from "@/server/auth/config";
import { readWeeklyAnomalyReport } from "@/server/audit/anomalies";
import {
  listAuditActionOptions,
  listAuditEntries,
  listAuditUserOptions,
} from "@/server/audit/service";

/**
 * Écran du **journal d'audit** — `FCT-805`, `SEC-01`, `SEC-04`, `RG-029`,
 * `I18N-03`, `NFR-03`, décisions `D4` à `D11` de l'architecte (sous-lot
 * `P4.4`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Ce que porte l'écran
 *
 * - la **consultation** du journal, filtrable par **utilisateur**, **action**
 *   et **période**, paginée **côté serveur** (`D6`, `D7`) ;
 * - le **rapport hebdomadaire des anomalies** (`SEC-04`, `D8`) : écarts de
 *   caisse, annulations fréquentes par caissier, remises excessives.
 *
 * ## La route `/admin/audit` est rattachée à `management` (`D4`)
 *
 * Le préfixe `/admin/*` exige déjà la permission **`management`** (§16.11) :
 * aucun amendement de routage n'est nécessaire. Le §12 réserve la lecture du
 * journal à l'`ADMIN` et au `MANAGER` — ce que `management` exprime
 * exactement. Le contrôle ci-dessous est une **défense en profondeur** : il
 * ne remplace pas le middleware.
 *
 * ## L'écran est **purement lecteur** (`D5`)
 *
 * Aucune Server Action d'écriture, aucun `update`, aucun `delete` sur
 * `AuditLog` : le journal est **append-only** (`SEC-01`). Les seules actions
 * de la page sont des **exports**, qui ne produisent qu'un **fichier**
 * (`D9`).
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session et de l'état de la base : le rendu est donc
 * **dynamique**.
 *
 * ## La restructuration de l'écran (`P10.3`)
 *
 * - **en-tête collant** : le titre et la mention « lecture seule » restent
 *   lisibles pendant le défilement du journal ;
 * - **tuiles KPI** : entrées du journal · anomalies de la période ;
 * - **grappe des filtres** : les filtres et les exports partagent la même
 *   carte — ils portent le même état ;
 * - **table à en-tête collant** et **densité compacte** (36 px) : le journal
 *   est une **liste longue** de consultation, et aucune de ses lignes n'est
 *   une cible tactile ;
 * - **squelette** pendant le rechargement du journal.
 *
 * ## La **vue d'impression** (`FCT-807`)
 *
 * L'écran porte le lien vers `/admin/audit/print` : la vue d'impression
 * rejoue **les filtres actifs côté serveur** et présente le journal filtré
 * et le rapport d'anomalies **mis en page pour l'impression** (`print-sheet`,
 * noir sur blanc, bouton `print:hidden`). Les exports **CSV** du journal et
 * des anomalies existent déjà : ils ne sont pas refaits ici.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 */
interface AdminAuditPageProps {
  /** Paramètres de la requête. */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}

/**
 * Écran du journal d'audit.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function AdminAuditPage({
  searchParams,
}: AdminAuditPageProps) {
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/audit");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `management` sur `/admin/*` (§16.11 — `FCT-116`).
  if (!user.capabilities.includes("management")) {
    redirect("/unauthorized");
  }

  const state = parseAuditQuery(resolvedSearchParams);

  const [page, users, actions, report] = await Promise.all([
    listAuditEntries({ filters: toAuditFilters(state), page: state.page }),
    listAuditUserOptions(),
    listAuditActionOptions(),
    readWeeklyAnomalyReport(),
  ]);

  const t = await getTranslations("audit");

  /*
   * Les **anomalies** de la période sont comptées **à partir du rapport**
   * relu par le serveur : les écarts de caisse et les dépassements de seuil.
   * L'interface ne redérive aucun seuil (`SEC-04`, `D8`).
   */
  const anomalyCount =
    report.cashDifferences.length +
    report.cancellations.filter((entry) => entry.isFrequent).length +
    report.excessiveDiscounts.filter((entry) => entry.isFrequent).length;

  return (
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre et la mention « lecture
       * seule » restent lisibles pendant le défilement du journal.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-1 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
        <p className="type-caption text-muted-foreground">{t("readOnly")}</p>
      </header>

      {/*
       * Les **tuiles KPI** (`P10.3`) : le volume des entrées consultées et
       * le nombre d'anomalies relevées sur la période.
       */}
      <div className="grid gap-4 sm:grid-cols-2">
        <KpiTile
          label={t("table.title")}
          value={<span className="tabular-nums">{String(page.total)}</span>}
          hint={t("readOnly")}
        />

        <KpiTile
          label={t("anomalies.title")}
          value={<span className="tabular-nums">{String(anomalyCount)}</span>}
          hint={t("anomalies.period", {
            start: report.startCivil,
            end: report.endCivil,
          })}
          tone={anomalyCount > 0 ? "warning" : "primary"}
        />
      </div>

      {/*
       * La **grappe de consultation** : les filtres, les exports et le
       * journal. Le tableau est rendu par le serveur ; le composant client
       * qui l'encadre affiche le **squelette** pendant le rechargement.
       */}
      <AuditLogSection
        state={state}
        users={users}
        actions={actions}
        exports={<AuditExportButtons state={state} />}
      >
        <AuditLogTable page={page} state={state} />
      </AuditLogSection>

      {/*
       * La **vue d'impression** du journal filtré et du rapport d'anomalies
       * (`FCT-807`) : le lien porte les **mêmes filtres** que l'écran, et la
       * vue les **rejoue côté serveur** — le document imprimé porte donc
       * exactement les entrées affichées.
       */}
      <AuditPrintLink state={state} />

      <AnomalyReport report={report} />
    </section>
  );
}
