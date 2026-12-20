import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { AnalyticsDashboardView } from "@/components/analytics/analytics-dashboard-view";
import { defaultLocale, isLocale } from "@/i18n/config";
import { auth } from "@/server/auth/config";
import { buildAnalyticsCharts } from "@/server/analytics/charts";
import { buildAnalyticsDashboard } from "@/server/analytics/service";

/**
 * Écran du **tableau de bord Admin** — `FCT-802`, `RG-026`, `RG-027`,
 * `RG-028`, `RG-030`, décisions `D1` et `D4` de l'architecte (sous-lot
 * `P4.3`) et `FCT-803`, `D2`, `D3` du sous-lot `P4.4` (**graphiques**).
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
 * - les **écarts de caisse** récents ;
 * - les **trois graphiques** Recharts (`FCT-803`, `D3` de `P4.4`) et les
 *   **exports** CSV / PDF (`FCT-804`).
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
 *
 * ## La restructuration (`P10.3`) est portée par le **composant**
 *
 * L'**en-tête collant**, l'**action primaire** (« Exporter en CSV »), les
 * **tuiles KPI avec sparkline** et les **graphiques thémés** sont portés par
 * `AnalyticsDashboardView` (`src/components/analytics/**`, dépôt `p4-client`),
 * dont l'**API publique est inchangée** : la présente page ne fait que
 * **brancher** les données du serveur sur ce composant. Elle n'en modifie ni
 * la structure ni le rendu — le composant n'est donc pas cassé.
 *
 * ## Le **sélecteur de période** n'est pas porté par cette page
 *
 * Les trois périodes (jour · semaine · mois) sont affichées **simultanément**
 * par le composant. Un **sélecteur** de période supposerait de faire varier
 * l'agrégat lui-même : la page et les **services d'agrégats**
 * (`src/server/analytics/**`) sont **hors du périmètre** de ce lot, et la
 * période n'est donc pas un paramètre de l'URL. Le point est **ouvert** :
 * il appartient à un lot ultérieur.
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

  /*
   * Les **données des graphiques** sont calculées **côté serveur** (`D2` de
   * `P4.4`) : les composants clients ne reçoivent que des props
   * sérialisées. Les ventes par mode de paiement sont **réutilisées**
   * telles quelles : le graphique et la carte affichent donc exactement les
   * mêmes chiffres (`D16`).
   */
  const activeLocale = await getLocale();
  const locale = isLocale(activeLocale) ? activeLocale : defaultLocale;

  const charts = await buildAnalyticsCharts({
    paymentMethods: dashboard.paymentMethods,
    locale,
  });

  return <AnalyticsDashboardView dashboard={dashboard} charts={charts} />;
}
