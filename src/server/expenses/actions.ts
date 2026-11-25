"use server";

import type { ExpenseActionResult } from "@/lib/expenses-types";

import { resolveExpenseActor } from "./actor";
import { recordExpense } from "./service";

/**
 * Server Actions du module **dépenses** — `FCT-801`, `NFR-03`, `SEC-01`,
 * décision `D4` de l'architecte (sous-lot `P4.3`).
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
