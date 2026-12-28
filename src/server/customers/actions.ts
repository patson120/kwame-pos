"use server";

import type { CustomerActionResult } from "@/lib/customers-messages";
import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";

import { resolveCustomerActor } from "./actor";
import { readCustomerForm, readTargetId } from "./form";
import {
  createCustomer,
  deleteCustomer,
  listCustomerDebts,
  updateCustomer,
} from "./service";
import { canManageCustomers, canViewCustomers } from "./guards";
import type { CustomerCsvImportActionResult } from "./customer-csv";
import {
  analyseCustomerCsvFile,
  applyCustomerCsv,
} from "./customer-csv-import";
import {
  buildCustomerDebtCsv,
  exportCustomerCsv,
  toCustomerDebtCsvRow,
} from "./customer-csv-export";

/**
 * Server Actions du **carnet clients** — `FCT-701`, `FCT-702`, `FCT-703`,
 * `NFR-03`, `SEC-01`, décisions `D9` et `D10` de l'architecte (sous-lot
 * `P4.1`).
 *
 * ## Règles
 *
 * - **toutes** les écritures passent par ces Server Actions (`NFR-03`) :
 *   aucun composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - les permissions sont **revérifiées côté serveur** (`debts` **et**
 *   `management` pour les écritures) : l'interface ne fait que refléter
 *   ces règles, elle ne les applique pas ;
 * - aucune réponse ne contient de donnée sensible : uniquement un **code
 *   d'erreur** applicatif, traduit par l'interface (`I18N-03`).
 *
 * ## Aucune action pour la **relance WhatsApp** (`C1`)
 *
 * La relance est une **lecture** : elle est composée **au rendu** de
 * l'écran `/customers`, côté serveur (`src/server/customers/whatsapp-reminder.ts`).
 * Une Server Action serait un **aller-retour inutile** et du **code mort**
 * (`NFR-05`) : il n'y en a donc pas.
 *
 * ## L'encaissement d'un remboursement n'est **pas ici** (`AN-P6.2BIS-1`)
 *
 * L'action d'encaissement d'un remboursement de dette vit dans le module
 * `"use server"` **dédié** `src/server/customers/debt-payment-actions.ts` :
 * elle est **injectée** par les **pages** `/customers` et `/debts`, et
 * **aucun composant client du module clients** n'importe un module
 * `"use server"`. Voir ce module pour le fond du découpage.
 *
 * ## Les **exports CSV** et l'**import CSV** du carnet (`FCT-707`)
 *
 * Le présent module porte aussi les actions du livrable `FCT-707` :
 *
 * - les **exports** (`exportCustomerCsvAction`, `exportCustomerDebtsCsvAction`)
 *   sont des **lectures** (`D5`) : ils n'écrivent rien et ne produisent donc
 *   **aucune** trace d'audit ;
 * - l'**import** (`analyseCustomerCsvAction`, `applyCustomerCsvAction`)
 *   suit le parcours en **deux temps** (`D7`) : analyse **sans écriture**,
 *   puis application confirmée en **une seule transaction** (`RG-001`) avec
 *   **une** trace `AuditLog` **dans la même transaction** (`SEC-01`).
 *
 * Ces actions sont **injectées** par la page `/customers` dans le composant
 * client qui les porte : la discipline d'`AN-P6.2BIS-1` est donc respectée —
 * aucun composant client du module clients n'importe un module
 * `"use server"`.
 */

/**
 * Crée un client — `FCT-701`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  return createCustomer(actor, readCustomerForm(formData));
}

/**
 * Modifie un client — `FCT-701`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return updateCustomer(actor, targetId, readCustomerForm(formData));
}

/**
 * Supprime un client — `FCT-701`, `D2`.
 *
 * La suppression est **refusée** si le client porte un historique (ventes ou
 * dettes) : le refus est **tracé** avec son motif (`D10`).
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteCustomerAction(
  formData: FormData,
): Promise<CustomerActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return deleteCustomer(actor, targetId);
}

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
function exportFailure(code: CsvExportResult["code"]): CsvExportResult {
  return { ok: false, code, filename: null, content: null };
}

/**
 * Exporte le **carnet clients** en CSV — `FCT-707`, `RG-014`, `RG-029`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit le **carnet entier** (pas seulement la page affichée), dans
 *   un fichier **CSV** au format du projet : séparateur point-virgule,
 *   BOM UTF-8, fins de ligne `CRLF` ;
 * - le fichier est **daté** et slugifié (`buildCsvFileName`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`), donc
 *   **aucune** trace d'audit n'est produite.
 *
 * ## Permission
 *
 * L'action exige la permission **`debts`**, revérifiée **côté serveur** depuis
 * la session : un profil sans cette permission est **refusé** (`forbidden`)
 * et ne reçoit aucun fichier (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur le
 *                  carnet entier).
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportCustomerCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return exportFailure("unauthenticated");
  }

  if (!canViewCustomers(actor.capabilities)) {
    return exportFailure("forbidden");
  }

  const file = await exportCustomerCsv(cameroonBusinessDate());

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * Exporte le **carnet de dettes** en CSV — `FCT-707`, `RG-014`, `RG-029`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit le **carnet de dettes entier**, dans le **même ordre** que
 *   l'écran (urgentes en tête, puis échéance croissante — `RG-018`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`), donc
 *   **aucune** trace d'audit n'est produite.
 *
 * ## Les dettes **fournisseurs** sont **absentes**
 *
 * Le fichier ne porte que les dettes **clients** : les deux dettes sont
 * séparées **par construction** (`RG-030`).
 *
 * ## Permission
 *
 * L'action exige la permission **`debts`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur le
 *                  carnet de dettes entier).
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportCustomerDebtsCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return exportFailure("unauthenticated");
  }

  if (!canViewCustomers(actor.capabilities)) {
    return exportFailure("forbidden");
  }

  const debts = await listCustomerDebts({ sort: "default" });
  const file = buildCustomerDebtCsv(
    debts.debts.map((debt) => toCustomerDebtCsvRow(debt)),
    cameroonBusinessDate(),
  );

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * **Analyse** un fichier CSV de clients — **sans rien écrire** (`FCT-707`).
 *
 * ## Le parcours est en **deux temps**
 *
 * Cette action est le **premier** temps : elle lit le fichier et rend un
 * **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 * jour) ou son **motif de refus**. **Aucune** écriture n'est produite : ni
 * client, ni dette, ni trace de journal.
 *
 * L'application (second temps) est portée par `applyCustomerCsvAction` : elle
 * **relit** et **revalide** le fichier, l'analyse n'est donc jamais une
 * autorisation.
 *
 * ## Permission
 *
 * L'action exige les permissions **`debts`** et **`management`**, revérifiées
 * **côté serveur** (`FCT-105`, `FCT-116`, `SEC-05`) : l'import écrit dans le
 * fichier client, il relève donc de la gestion.
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseCustomerCsvAction(
  formData: FormData,
): Promise<CustomerCsvImportActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      report: null,
      missingColumns: [],
    };
  }

  if (!canManageCustomers(actor.capabilities)) {
    return {
      ok: false,
      code: "forbidden",
      report: null,
      missingColumns: [],
    };
  }

  const text = readField(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const analysis = await analyseCustomerCsvFile(text);

  if (!analysis.ok) {
    return {
      ok: false,
      code: analysis.code,
      report: null,
      missingColumns: analysis.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: analysis.report,
    missingColumns: [],
  };
}

/**
 * **Applique** un fichier CSV de clients — en **une seule transaction**
 * (`FCT-707`, `RG-001`, `SEC-01`).
 *
 * ## Ce que fait l'action
 *
 * - elle relit et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle crée ou met à jour chaque ligne acceptée, **par téléphone** ;
 * - elle ne crée **aucune dette** et ne modifie **aucun encours** : les
 *   points de fidélité et l'encours restent **dérivés** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction** :
 *   si une seule écriture échoue, **tout** est annulé (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige les permissions **`debts`** et **`management`**, revérifiées
 * **côté serveur** (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyCustomerCsvAction(
  formData: FormData,
): Promise<CustomerCsvImportActionResult> {
  const actor = await resolveCustomerActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      report: null,
      missingColumns: [],
    };
  }

  if (!canManageCustomers(actor.capabilities)) {
    return {
      ok: false,
      code: "forbidden",
      report: null,
      missingColumns: [],
    };
  }

  const text = readField(formData, "csv");

  if (text.trim().length === 0) {
    return {
      ok: false,
      code: "empty-file",
      report: null,
      missingColumns: [],
    };
  }

  const fileName = readField(formData, "fileName").trim();
  const result = await applyCustomerCsv(
    actor,
    text,
    fileName.length > 0 ? fileName : "carnet-clients.csv",
  );

  if (!result.ok) {
    return {
      ok: false,
      code: result.code,
      report: null,
      missingColumns: result.missingColumns,
    };
  }

  return {
    ok: true,
    code: null,
    report: result.report,
    missingColumns: [],
  };
}
