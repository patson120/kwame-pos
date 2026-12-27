"use server";

import { getTranslations } from "next-intl/server";

import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { CsvExportResult } from "@/lib/audit-types";
import type { CsvTranslator } from "@/lib/audit-csv";
import { resolveSessionUser } from "@/server/users/actor";

import { buildDashboardReportCsv } from "./csv";
import { buildAnalyticsDashboard } from "./service";

/**
 * Server Action d'**export** du rapport du tableau de bord — `FCT-804`,
 * `RG-029`, décisions `D9`, `D13` et `D15` de l'architecte (sous-lot
 * `P4.4`).
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * L'action produit un **fichier** : elle n'écrit rien en base — ni ligne, ni
 * entrée de journal, ni log. Le tableau de bord reste **0 écriture**
 * (`D4` de `P4.3`).
 *
 * ## Le rapport exporté est celui **affiché** (`D15`)
 *
 * L'action relit le tableau de bord par le **même** service que l'écran :
 * les chiffres exportés sont donc exactement ceux affichés.
 */

/**
 * Exporte le **rapport du tableau de bord** en CSV — `FCT-804`, `D9`, `D15`.
 *
 * @param _formData Données du formulaire (inutilisées : le rapport porte sur
 *                  les périodes du tableau de bord).
 * @returns Le fichier CSV produit.
 */
export async function exportDashboardReportCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  /*
   * L'auteur vient du **résolveur commun** : la session est lue **et** le
   * compte vérifié comme existant — une session périmée ne produit donc pas
   * une action à moitié identifiée (`FCT-101`, `SEC-05`).
   */
  const user = await resolveSessionUser();

  if (!user) {
    return { ok: false, code: "unauthenticated", filename: null, content: null };
  }

  /*
   * Défense en profondeur : le middleware protège déjà `/analytics` (permission
   * `reports`, §16.11), l'action revérifie la permission **côté serveur**
   * (`FCT-116`).
   */
  if (!user.capabilities.includes("reports")) {
    return { ok: false, code: "forbidden", filename: null, content: null };
  }

  const dashboard = await buildAnalyticsDashboard();

  const t = await getTranslations("analytics");

  const file = buildDashboardReportCsv({
    dashboard,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}
