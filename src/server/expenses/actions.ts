"use server";

import { revalidatePath } from "next/cache";

import type {
  ExpenseActionResult,
  ExpenseCounterpassActionResult,
} from "@/lib/expenses-types";
import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";

import { resolveExpenseActor } from "./actor";
import { counterpassExpense, recordExpense } from "./service";
import { canManageExpenses } from "./guards";
import type { ExpenseCsvImportActionResult } from "./expense-csv";
import { exportExpenseCsv } from "./expense-csv-export";
import {
  analyseExpenseCsvFile,
  applyExpenseCsv,
} from "./expense-csv-import";

/**
 * Server Actions du module **dépenses** — `FCT-801`, `NFR-03`, `SEC-01`,
 * décision `D4` de l'architecte (sous-lot `P4.3`) et `D7`, `D9`, `D16` du
 * sous-lot `P4.3 bis` (**contre-passation**, CDC v2.25), et `FCT-806`
 * (**export / import CSV** du registre).
 *
 * ## Règles
 *
 * - **toutes** les écritures passent par ces Server Actions (`NFR-03`) :
 *   aucun composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - les permissions sont **revérifiées côté serveur** (`management`) :
 *   l'interface ne fait que refléter ces règles, elle ne les applique pas ;
 * - aucune réponse ne contient de donnée sensible : uniquement un **code
 *   d'erreur** applicatif, traduit par l'interface (`I18N-03`).
 *
 * ## L'**export CSV** est une **lecture** (`D5`)
 *
 * Il ne produit qu'un **fichier** : aucune écriture, donc **aucune** trace
 * d'audit.
 *
 * ## L'**import CSV** suit le parcours en **deux temps** (`D7`)
 *
 * Analyse **sans écriture** (rapport ligne par ligne + motif du refus), puis
 * application confirmée en **une seule transaction** (`RG-001`) avec **une**
 * trace `AuditLog` **dans la même transaction** (`SEC-01`). L'import
 * **n'écrit aucun mouvement de stock** et **n'annule jamais** une dépense :
 * la contre-passation reste le **seul** chemin de correction (`FCT-801`).
 */

/**
 * Lit un champ texte du formulaire.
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
 * Enregistre une **dépense** — `FCT-801`.
 *
 * ## Ce que fait l'action
 *
 * 1. l'auteur est résolu **depuis la session** — il ne peut pas être choisi
 *    par l'appelant (`NFR-03`) ;
 * 2. le service revérifie la permission `management`, valide la saisie et
 *    écrit la dépense **et** son entrée de journal dans **une seule**
 *    transaction (`D4`, `D5`, `SEC-01`).
 *
 * @param formData Données du formulaire de dépense.
 * @returns Le résultat de l'opération.
 */
export async function recordExpenseAction(
  formData: FormData,
): Promise<ExpenseActionResult> {
  const actor = await resolveExpenseActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", expenseId: null };
  }

  return recordExpense(actor, {
    title: readField(formData, "title"),
    category: readField(formData, "category"),
    amount: readField(formData, "amount"),
    description: readField(formData, "description"),
    date: readField(formData, "date"),
  });
}

/**
 * Contre-passe une **dépense** — `FCT-801` (CDC v2.25), `D7`, `D8`, `D16`.
 *
 * ## Ce que fait l'action
 *
 * 1. l'auteur est résolu **depuis la session** — il ne peut pas être choisi
 *    par l'appelant (`D7`) ;
 * 2. le service revérifie la permission `management`, valide le **motif** et
 *    écrit l'écriture d'annulation **et** son entrée de journal dans
 *    **une seule** transaction (`D8`, `SEC-01`) ;
 * 3. le registre est révalidé : la ligne affiche son badge « contre-passée »,
 *    son motif et sa date **sans rechargement de page** (`D16`).
 *
 * @param formData Données du formulaire de contre-passation.
 * @returns Le résultat de l'opération.
 */
export async function counterpassExpenseAction(
  formData: FormData,
): Promise<ExpenseCounterpassActionResult> {
  const actor = await resolveExpenseActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", counterpassId: null };
  }

  const result = await counterpassExpense(actor, {
    expenseId: readField(formData, "expenseId"),
    reason: readField(formData, "reason"),
  });

  if (result.ok) {
    revalidatePath("/admin/expenses");
  }

  return result;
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
 * Exporte le **registre des dépenses** en CSV — `FCT-806`, `RG-014`,
 * `RG-029`.
 *
 * ## Ce que fait l'action
 *
 * - elle produit le **registre entier** (pas seulement les dépenses
 *   affichées), dans un fichier **CSV** au format du projet : séparateur
 *   point-virgule, BOM UTF-8, fins de ligne `CRLF` ;
 * - le fichier est **daté** et slugifié (`buildCsvFileName`) ;
 * - elle n'écrit **rien** en base : c'est une **lecture** (`D5`), donc
 *   **aucune** trace d'audit n'est produite.
 *
 * ## Permission
 *
 * L'action exige la permission **`management`**, revérifiée **côté serveur**
 * depuis la session : un profil `CASHIER` est **refusé** (`forbidden`) et ne
 * reçoit aucun fichier (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur le
 *                  registre entier).
 * @returns Le fichier CSV produit, ou le motif du refus.
 */
export async function exportExpenseRegisterCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveExpenseActor();

  if (actor === null) {
    return exportFailure("unauthenticated");
  }

  if (!canManageExpenses(actor.capabilities)) {
    return exportFailure("forbidden");
  }

  const file = await exportExpenseCsv();

  return { ok: true, code: null, filename: file.filename, content: file.content };
}

/**
 * **Analyse** un fichier CSV de dépenses — **sans rien écrire** (`FCT-806`).
 *
 * ## Le parcours est en **deux temps**
 *
 * Cette action est le **premier** temps : elle lit le fichier et rend un
 * **rapport ligne par ligne** — pour chaque ligne, son état (créée) ou son
 * **motif de refus**. **Aucune** écriture n'est produite : ni dépense, ni
 * contre-passation, ni trace de journal.
 *
 * L'application (second temps) est portée par `applyExpenseCsvAction` : elle
 * **relit** et **revalide** le fichier, l'analyse n'est donc jamais une
 * autorisation.
 *
 * ## Permission
 *
 * L'action exige la permission **`management`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseExpenseCsvAction(
  formData: FormData,
): Promise<ExpenseCsvImportActionResult> {
  const actor = await resolveExpenseActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      report: null,
      missingColumns: [],
    };
  }

  if (!canManageExpenses(actor.capabilities)) {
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

  const analysis = await analyseExpenseCsvFile(text, cameroonBusinessDate());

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
 * **Applique** un fichier CSV de dépenses — en **une seule transaction**
 * (`FCT-806`, `RG-001`, `SEC-01`).
 *
 * ## Ce que fait l'action
 *
 * - elle relit et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle **enregistre** les lignes acceptées, et **rien d'autre** : aucune
 *   dépense existante n'est modifiée, aucune n'est annulée, aucun mouvement
 *   de stock n'est écrit ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction** :
 *   si une seule écriture échoue, **tout** est annulé (`RG-001`).
 *
 * ## Permission
 *
 * L'action exige la permission **`management`**, revérifiée **côté serveur**
 * (`FCT-105`, `FCT-116`, `SEC-05`).
 *
 * @param formData Données du formulaire (`csv` : contenu du fichier,
 *                  `fileName` : nom du fichier).
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyExpenseCsvAction(
  formData: FormData,
): Promise<ExpenseCsvImportActionResult> {
  const actor = await resolveExpenseActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      report: null,
      missingColumns: [],
    };
  }

  if (!canManageExpenses(actor.capabilities)) {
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
  const result = await applyExpenseCsv(
    actor,
    text,
    fileName.length > 0 ? fileName : "registre-depenses.csv",
    cameroonBusinessDate(),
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
