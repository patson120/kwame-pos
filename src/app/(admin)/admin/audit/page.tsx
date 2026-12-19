import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AnomalyReport } from "@/components/audit/anomaly-report";
import { AuditExportButtons } from "@/components/audit/audit-export-buttons";
import { AuditFilters } from "@/components/audit/audit-filters";
import { AuditLogTable } from "@/components/audit/audit-log-table";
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
 * `P4.4`).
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

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
      </header>

      <AuditFilters state={state} users={users} actions={actions} />

      <AuditExportButtons state={state} />

      <AuditLogTable page={page} state={state} />

      <AnomalyReport report={report} />
    </section>
  );
}
