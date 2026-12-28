"use server";

import { getTranslations } from "next-intl/server";

import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { CsvExportResult } from "@/lib/audit-types";
import type { CsvTranslator } from "@/lib/audit-csv";
import { resolveSessionUser } from "@/server/users/actor";

import { buildSalesJournalCsv } from "./sales-journal-csv";
import { listSalesJournalRows } from "./sales-journal";
import { parseSalesJournalQuery } from "./sales-journal-domain";

/**
 * Server Action d'**export** du journal des ventes — `FCT-312`, `RG-029`,
 * `SEC-05`, décisions `D4`, `D5` et `D6` de l'architecte.
 *
 * ## Cette action est une **lecture** (`D5`)
 *
 * Elle **produit un fichier** : elle n'écrit **rien** en base — ni ligne, ni
 * entrée de journal, ni log. Le journal des ventes se consulte ; il ne se
 * modifie pas. Un remboursement ne se fait que par `/pos/refunds`.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * L'action renvoie le **contenu** du fichier ; le client se contente de le
 * télécharger. Aucun composant client ne connaît le format CSV, et aucun
 * composant client ne lit la base.
 *
 * ## Les filtres actifs sont **rejoués côté serveur** (`D6`)
 *
 * Les filtres sont transmis par le formulaire, puis **rejoués** par le
 * serveur : le fichier contient exactement les ventes que l'écran montrait.
 * Le client ne peut donc ni élargir ni rétrécir l'export.
 *
 * ## La permission est **revérifiée côté serveur** (`SEC-05`, `FCT-116`)
 *
 * L'auteur et ses permissions sont lus **exclusivement** de la session
 * authentifiée : ils ne peuvent pas être choisis par l'appelant.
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
 * Exporte le **journal des ventes filtré** en CSV — `FCT-312`, `D4`, `D6`.
 *
 * @param formData Filtres actifs (période, caisse, caissier, mode de
 *                 paiement, client, statut).
 * @returns Le fichier CSV produit.
 */
export async function exportSalesJournalCsvAction(
  formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveSessionUser();

  if (actor === null) {
    return failure("unauthenticated");
  }

  /*
   * Défense en profondeur : la permission `reports` protège les routes
   * `/reports/*` (§16.11) ; l'action la revérifie **côté serveur**
   * (`FCT-116`).
   */
  if (!actor.capabilities.includes("reports")) {
    return failure("forbidden");
  }

  const state = parseSalesJournalQuery({
    from: readField(formData, "from"),
    to: readField(formData, "to"),
    register: readField(formData, "register"),
    cashier: readField(formData, "cashier"),
    payment: readField(formData, "payment"),
    customer: readField(formData, "customer"),
    status: readField(formData, "status"),
  });

  const rows = await listSalesJournalRows({ filters: state });

  const t = await getTranslations("pos.report.sales");

  const file = buildSalesJournalCsv({
    rows,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}
