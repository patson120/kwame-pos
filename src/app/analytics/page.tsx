import { redirect } from "next/navigation";

import { AnalyticsDashboardView } from "@/components/analytics/analytics-dashboard-view";
import { auth } from "@/server/auth/config";
import { buildAnalyticsDashboard } from "@/server/analytics/service";

/**
 * Écran du **tableau de bord Admin** — `FCT-802`, `RG-026`, `RG-027`,
 * `RG-028`, `RG-030`, décisions `D1` et `D4` de l'architecte (sous-lot
 * `P4.3`).
 *
 * ## Ce que porte l'écran
 *
 * - le **chiffre d'affaires** jour / semaine / mois et les **marges**
 *   (`RG-026`) ;
 * - les **pertes par cause**, dont la part « ENEO » (`RG-028`) ;
 * - le **seuil de rentabilité** mensuel (`RG-027`) ;
 * - le **bénéfice net** du mois, terme par terme (`RG-028`) ;
 * - les **ventes par mode de paiement** et le **top 5 produits** par marge ;
 * - les **dettes clients** et les **dettes fournisseurs**, **séparées**
 *   (`RG-030`) ;
 * - les **écarts de caisse** récents.
 *
 * ## La route `/analytics` est déjà **rattachée** (`D1`)
 *
 * Le §16.11 rattache `/analytics` à la permission **`reports`** : la carte
 * des routes (`src/server/auth/permissions.ts`) et le **middleware**
 * (`src/middleware.ts`) l'appliquent **déjà**. Aucune nouvelle permission,
 * aucune nouvelle route, aucun amendement n'est nécessaire : le contrôle
 * ci-dessous est une **défense en profondeur** (`D4`), pas le garde-fou
 * unique.
 *
 * Dans la matrice de référence (§14.4), `reports` est portée par l'`ADMIN`
 * **et** le `MANAGER` : un profil sans cette permission reçoit une **page
 * 403** (`/unauthorized`).
 *
 * ## L'écran est **purement lecteur** (`D4`)
 *
 * La page ne fait **que lire** : aucune écriture, aucun audit, aucun log.
 * Toutes les écritures de l'application passent par des Server Actions
 * (`NFR-03`) — le tableau de bord n'en a pas besoin.
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base
 * (quelles ventes, quelles charges ?) : le rendu est donc **dynamique**.
 */
export const dynamic = "force-dynamic";

/**
 * Écran du tableau de bord Admin.
 *
 * @returns L'écran.
 */
export default async function AnalyticsPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/analytics");
  }

  // Défense en profondeur : le middleware exige déjà la permission `reports`
  // sur `/analytics` (§16.11, `FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const dashboard = await buildAnalyticsDashboard();

  return <AnalyticsDashboardView dashboard={dashboard} />;
}
