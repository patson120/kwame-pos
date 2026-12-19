import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { ZReportView } from "@/components/pos/z-report-view";
import { auth } from "@/server/auth/config";
import { buildZReport } from "@/server/cash/report-z";

/**
 * **Rapport Z** d'un shift — `FCT-204`, `§13.3`, `AD-09`, `AD-10`, `AD-14`.
 *
 * ## La route exige la permission `reports`
 *
 * Le **middleware** applique déjà la permission `reports` sur
 * `/reports/shifts` (`§16.11`) ; le contrôle ci-dessous est une défense en
 * profondeur (`FCT-105`, `FCT-116`).
 *
 * ## Seul l'`Admin` voit l'attendu et l'écart
 *
 * Le bloc 4 du Rapport Z (fond initial, attendu, compté, écart) n'est
 * lisible que par les porteurs de `reports` : pendant la clôture, le caissier
 * saisit son montant compté **sans voir** l'attendu (`RG-021`, `SEC-03`).
 *
 * ## Le rapport est complet
 *
 * Les **7 blocs** du CDC §13.3 sont rendus : identité, chiffre d'affaires,
 * encaissements par mode, caisse, mouvements de caisse, dettes du shift,
 * alertes.
 */

/**
 * Paramètres de la route.
 *
 * `params` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface ZReportPageProps {
  /** Paramètres de la route dynamique. */
  readonly params: Promise<{ readonly id: string }>;
}

/**
 * Rendu dynamique : le rapport dépend de l'état du shift en base.
 */
export const dynamic = "force-dynamic";

/**
 * Rapport Z d'un shift.
 *
 * @param props Propriétés de la page.
 * @returns Le rapport.
 */
export default async function ZReportPage({ params }: ZReportPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/shifts");
  }

  // Défense en profondeur : le middleware exige déjà la permission `reports`
  // sur `/reports/shifts` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const resolvedParams = await params;
  const report = await buildZReport(resolvedParams.id);

  if (report === null) {
    notFound();
  }

  return (
    <section className="flex flex-col gap-4">
      <ShiftReportHeading shopName={report.identity.shopName} />
      <ZReportView report={report} />
    </section>
  );
}

/**
 * En-tête de la page — boutique et identifiant du shift.
 *
 * @param props Propriétés de l'en-tête.
 * @returns L'en-tête.
 */
async function ShiftReportHeading({
  shopName,
}: {
  readonly shopName: string;
}) {
  const t = await getTranslations("pos.report");

  return (
    <header className="flex flex-col gap-1">
      <h2 className="font-display text-2xl font-semibold tracking-tight">
        {t("z.title")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t("z.subtitle", { shop: shopName })}
      </p>
    </header>
  );
}
