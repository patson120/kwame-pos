import { isValidCivilDate } from "@/lib/customers-debts";

import {
  centsToDecimalString,
  parseMoneyToCents,
} from "@/lib/analytics-money";
import {
  isExpenseCategory,
  type ExpenseCategory,
  type ExpenseErrorCode,
} from "@/lib/expenses-types";

/**
 * Validation **pure** de la saisie d'une dépense — `FCT-801`, `D3` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## Les règles
 *
 * | Champ | Règle | Refus |
 * | :--- | :--- | :--- |
 * | Titre | obligatoire, 2 à 120 caractères | `invalid-title` |
 * | Catégorie | **liste fermée** de sept catégories | `invalid-category` |
 * | Montant | obligatoire, strictement positif, ≤ 10 chiffres entiers | `invalid-amount` |
 * | Description | facultative, 300 caractères au plus | `invalid-description` |
 * | Date | facultative ; vide ⇒ jour d'affaires ; sinon date civile valide | `invalid-date` |
 *
 * ## La catégorie est **fermée** (`D3`)
 *
 * Le serveur **refuse** une catégorie hors liste : la base peut porter une
 * catégorie plus ancienne (déjà enregistrée avant une correction), mais la
 * **saisie** n'en accepte pas de nouvelle.
 *
 * ## Le montant est **entier de centimes** (`RG-014`)
 *
 * Le montant saisi est converti en **centimes entiers** puis re-sérialisé en
 * chaîne décimale canonique : aucun `Float` ne traverse la validation.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/** Longueur **minimale** du titre d'une dépense. */
export const EXPENSE_TITLE_MIN_LENGTH = 2;

/** Longueur **maximale** du titre d'une dépense. */
export const EXPENSE_TITLE_MAX_LENGTH = 120;

/** Longueur **maximale** de la description d'une dépense. */
export const EXPENSE_DESCRIPTION_MAX_LENGTH = 300;

/** Saisie brute du formulaire de dépense. */
export interface RawExpenseInput {
  /** Titre de la dépense. */
  readonly title: string;
  /** Catégorie saisie (clé canonique). */
  readonly category: string;
  /** Montant saisi. */
  readonly amount: string;
  /** Description saisie. */
  readonly description: string;
  /** Date saisie (`AAAA-MM-JJ`), éventuellement vide. */
  readonly date: string;
}

/** Dépense **normalisée**, prête pour l'écriture. */
export interface NormalizedExpense {
  /** Titre normalisé. */
  readonly title: string;
  /** Catégorie (clé canonique). */
  readonly category: ExpenseCategory;
  /** Montant (chaîne décimale canonique, `"12500.00"`). */
  readonly amount: string;
  /** Description normalisée (`null` si absente). */
  readonly description: string | null;
  /** Date civile de la dépense (`AAAA-MM-JJ`). */
  readonly date: string;
}

/** Résultat de la validation d'une dépense. */
export type ExpenseValidationResult =
  | { readonly ok: true; readonly value: NormalizedExpense }
  | { readonly ok: false; readonly code: ExpenseErrorCode };

/**
 * Normalise et valide la saisie d'une dépense.
 *
 * @param input Saisie brute du formulaire.
 * @param options Référence de la saisie.
 * @returns La dépense normalisée, ou le code d'erreur.
 */
export function validateExpenseInput(
  input: RawExpenseInput,
  options: { readonly todayCivil: string },
): ExpenseValidationResult {
  const title = input.title.trim();

  if (
    title.length < EXPENSE_TITLE_MIN_LENGTH ||
    title.length > EXPENSE_TITLE_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-title" };
  }

  if (!isExpenseCategory(input.category)) {
    return { ok: false, code: "invalid-category" };
  }

  const cents = parseMoneyToCents(input.amount);

  if (cents === null || cents <= 0) {
    return { ok: false, code: "invalid-amount" };
  }

  const description = input.description.trim();

  if (description.length > EXPENSE_DESCRIPTION_MAX_LENGTH) {
    return { ok: false, code: "invalid-description" };
  }

  const date = input.date.trim();

  if (date.length === 0) {
    return {
      ok: true,
      value: {
        title,
        category: input.category,
        amount: centsToDecimalString(cents),
        description: description.length === 0 ? null : description,
        date: options.todayCivil,
      },
    };
  }

  if (!isValidCivilDate(date)) {
    return { ok: false, code: "invalid-date" };
  }

  return {
    ok: true,
    value: {
      title,
      category: input.category,
      amount: centsToDecimalString(cents),
      description: description.length === 0 ? null : description,
      date,
    },
  };
}
