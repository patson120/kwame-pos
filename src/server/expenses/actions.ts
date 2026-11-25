"use server";

import { revalidatePath } from "next/cache";

import type {
  ExpenseActionResult,
  ExpenseCounterpassActionResult,
} from "@/lib/expenses-types";

import { resolveExpenseActor } from "./actor";
import { counterpassExpense, recordExpense } from "./service";

/**
 * Server Actions du module **dépenses** — `FCT-801`, `NFR-03`, `SEC-01`,
 * décision `D4` de l'architecte (sous-lot `P4.3`) et `D7`, `D9`, `D16` du
 * sous-lot `P4.3 bis` (**contre-passation**, CDC v2.25).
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
