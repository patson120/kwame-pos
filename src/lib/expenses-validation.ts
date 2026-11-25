import { isValidCivilDate } from "@/lib/customers-debts";

import {
  centsToDecimalString,
  parseMoneyToCents,
} from "@/lib/analytics-money";
import {
  EXPENSE_COUNTERPASS_REASON_MIN_LENGTH,
  isExpenseCategory,
  type ExpenseCategory,
  type ExpenseErrorCode,
} from "@/lib/expenses-types";

/**
 * Validation **pure** de la saisie d'une dépense — `FCT-801`, `D3` de
 * l'architecte (sous-lot `P4.3`) et **contre-passation** — `D3`, `D6` du
 * sous-lot `P4.3 bis` (CDC v2.25).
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
 * | Motif de contre-passation | obligatoire, 3 à 200 caractères | `invalid-reason` |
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
 * ## Le **motif** de contre-passation est obligatoire (`D6`)
 *
 * La contre-passation est une **écriture d'annulation** : elle doit dire
 * pourquoi elle annule. Le motif est donc obligatoire et d'au moins **trois
 * caractères** — comme les motifs du PIN Manager (`NFR-06`).
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/** Longueur **minimale** du titre d'une dépense. */
export const EXPENSE_TITLE_MIN_LENGTH = 2;

/** Longueur **maximale** du titre d'une dépense. */
export const EXPENSE_TITLE_MAX_LENGTH = 120;

/** Longueur **maximale** de la description d'une dépense. */
export const EXPENSE_DESCRIPTION_MAX_LENGTH = 300;

/** Longueur **maximale** du motif d'une contre-passation — `D6`. */
export const EXPENSE_COUNTERPASS_REASON_MAX_LENGTH = 200;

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

/**
 * Contre-passation **lue** d'une dépense — forme minimale nécessaire à la
 * décision d'unicité (`D3`).
 */
export interface CounterpassCandidate {
  /** Identifiant de la dépense. */
  readonly id: string;
  /** Contre-passation portée par la dépense (`null` si elle n'en porte pas). */
  readonly counterpass: { readonly id: string } | null;
}

/**
 * Indique si une dépense peut encore être contre-passée — `D3`.
 *
 * La contre-passation est **unique** par dépense : au plus **une** écriture
 * d'annulation porte sur une dépense donnée. La décision est prise ici, dans
 * le domaine, pour être testable sans base de données ; la **base** reste le
 * filet de sécurité (index unique sur `expenseId`).
 *
 * @param expense Dépense visée (`null` si elle n'existe pas).
 * @returns `true` si la dépense existe et n'est pas encore contre-passée.
 */
export function isCounterpassable(
  expense: CounterpassCandidate | null,
): boolean {
  return expense !== null && expense.counterpass === null;
}

/**
 * Résultat de la validation du **motif** d'une contre-passation.
 */
export type CounterpassReasonValidation =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly code: ExpenseErrorCode };

/**
 * Normalise et valide le **motif** d'une contre-passation — `D6`.
 *
 * Le motif est **obligatoire** : il explique l'annulation. Il doit compter
 * au moins **trois caractères** (`NFR-06`) et au plus 200.
 *
 * @param reason Motif saisi.
 * @returns Le motif normalisé, ou le code d'erreur.
 */
export function validateCounterpassReason(
  reason: string,
): CounterpassReasonValidation {
  const normalized = reason.trim();

  if (
    normalized.length < EXPENSE_COUNTERPASS_REASON_MIN_LENGTH ||
    normalized.length > EXPENSE_COUNTERPASS_REASON_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-reason" };
  }

  return { ok: true, value: normalized };
}
