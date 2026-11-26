"use server";

import { getTranslations } from "next-intl/server";

import { cameroonBusinessDate } from "@/lib/customers-debts";
import { parseAuditQuery, toAuditFilters } from "@/lib/audit-query";
import type { CsvExportResult } from "@/lib/audit-types";
import type { CsvTranslator } from "@/lib/audit-csv";

import { resolveAuditActor } from "./actor";
import { readWeeklyAnomalyReport } from "./anomalies";
import { buildAnomalyReportCsv, buildAuditJournalCsv } from "./csv";
import { listAuditEntriesForExport } from "./service";

/**
 * Server Actions d'**export** du journal d'audit — `FCT-804`, `FCT-805`,
 * `SEC-04`, `RG-029`, décisions `D5`, `D9` et `D13` de l'architecte
 * (sous-lot `P4.4`).
 *
 * ## Ces actions sont des **lectures** (`D5`)
 *
 * Elles **produisent un fichier** : elles n'écrivent **rien** en base — ni
 * ligne, ni entrée de journal, ni log. Le journal d'audit reste
 * **append-only** (`SEC-01`).
 *
 * ## Le fichier est produit **côté serveur** (`D9`)
 *
 * L'action renvoie le **contenu** du fichier ; le client se contente de le
 * télécharger. Aucun composant client ne connaît le format CSV, et aucun
 * composant client ne lit la base.
 *
 * ## Les filtres actifs sont **rejoués côté serveur** (`D9`)
 *
 * Les filtres sont transmis par le formulaire, puis **rejoués** par le
 * serveur : le fichier contient exactement les entrées que l'écran
 * montrait. Le client ne peut donc pas élargir ni rétrécir l'export.
 */

/**
 * Lit un champ texte d'un `FormData`.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur brute (chaîne vide si le champ est absent).
 */
function readField(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Construit un résultat d'**échec** d'export.
 *
 * @param code Code d'erreur applicatif.
 * @returns Le résultat d'échec.
 */
function failure(code: CsvExportResult["code"]): CsvExportResult {
  return { ok: false, code, filename: null, content: null };
}

/**
 * Exporte le **journal d'audit filtré** en CSV — `FCT-804`, `FCT-805`, `D9`.
 *
 * @param formData Filtres actifs (utilisateur, action, période).
 * @returns Le fichier CSV produit.
 */
export async function exportAuditJournalCsvAction(
  formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveAuditActor();

  if (actor === null) {
    return failure("unauthenticated");
  }

  /*
   * Défense en profondeur : le middleware protège déjà `/admin/*` (permission
   * `management`, §16.11), l'action revérifie la permission **côté serveur**
   * (`FCT-116`).
   */
  if (!actor.capabilities.includes("management")) {
    return failure("forbidden");
  }

  const state = parseAuditQuery({
    user: readField(formData, "user"),
    action: readField(formData, "action"),
    from: readField(formData, "from"),
    to: readField(formData, "to"),
  });

  const entries = await listAuditEntriesForExport({
    filters: toAuditFilters(state),
  });

  const t = await getTranslations("audit");

  const file = buildAuditJournalCsv({
    entries,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte le **rapport d'anomalies** en CSV — `SEC-04`, `D9`, `D13`.
 *
 * @param formData Données du formulaire (inutilisées : le rapport porte sur
 *                  la fenêtre glissante de sept jours).
 * @returns Le fichier CSV produit.
 */
export async function exportAnomalyReportCsvAction(
  formData: FormData,
): Promise<CsvExportResult> {
  void formData;

  const actor = await resolveAuditActor();

  if (actor === null) {
    return failure("unauthenticated");
  }

  if (!actor.capabilities.includes("management")) {
    return failure("forbidden");
  }

  const report = await readWeeklyAnomalyReport();

  const t = await getTranslations("audit");

  const file = buildAnomalyReportCsv({
    report,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}
