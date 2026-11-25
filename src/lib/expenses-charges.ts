import { parseMoneyToCents } from "@/lib/analytics-money";
import {
  isExpenseCategory,
  isFixedExpenseCategory,
  type ExpenseCategory,
} from "@/lib/expenses-types";

/**
 * Agrégation **pure** des charges de dépense — sous-lot `P4.3 bis`
 * (contre-passation, CDC v2.25), décision `D4` de l'architecte.
 *
 * ## Pourquoi un module dédié
 *
 * La règle « une dépense contre-passée est **exclue** des charges, du seuil
 * et du bénéfice net » est une règle **métier**. Elle doit être lisible — et
 * prouvable — sans base de données : c'est donc ici, dans un module **pur**,
 * qu'elle est écrite, et non dans une requête SQL que l'on ne pourrait
 * vérifier que par ses effets.
 *
 * Le serveur applique **en outre** le filtre Prisma `counterpass: null`
 * (`src/server/expenses/service.ts`) : la base **ne ramène** jamais une
 * dépense contre-passée dans un agrégat. Les deux garde-fous se complètent —
 * la règle métier est testable sans base, la requête est vérifiée en base.
 *
 * ## Les trois natures (`D9` de `P4.3`)
 *
 * - **fixes** : Loyer, ENEO, Camwater — les seules qui alimentent le seuil de
 *   rentabilité (`RG-027`) ;
 * - **variables** : Transport, Ration, Salaires, Divers — exclues du seuil,
 *   mais déduites du bénéfice net (`RG-028`) ;
 * - **autres** : dépenses déjà enregistrées dont la catégorie n'est plus dans
 *   la liste fermée — elles comptent dans le total, jamais dans les charges
 *   fixes.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/**
 * Ligne de charge lue en base, réduite à ce qui compte pour un agrégat.
 */
export interface ExpenseChargeRow {
  /** Catégorie **brute** telle qu'elle est stockée. */
  readonly category: string;
  /** Montant (chaîne décimale exacte). */
  readonly amount: string;
  /**
   * `true` si la dépense est **contre-passée**.
   *
   * Une dépense contre-passée est **exclue** de tous les agrégats : elle
   * n'est plus une charge (`D4`).
   */
  readonly counterpassed: boolean;
}

/**
 * Répartition des charges d'une période, en **centimes entiers**.
 */
export interface ExpenseChargesBreakdown {
  /** Charges fixes (Loyer, ENEO, Camwater). */
  readonly fixed: number;
  /** Charges variables (Transport, Ration, Salaires, Divers). */
  readonly variable: number;
  /** Charges de catégorie hors liste fermée. */
  readonly other: number;
  /** Total des charges (fixes + variables + autres). */
  readonly total: number;
}

/**
 * Convertit un montant décimal en centimes, **sans** approximation.
 *
 * @param amount Montant (chaîne décimale exacte).
 * @returns Le montant en centimes (`0` si la valeur est illisible).
 */
function toCents(amount: string): number {
  return parseMoneyToCents(amount) ?? 0;
}

/**
 * Répartit les charges d'une période par nature — `D4`, `D9`.
 *
 * ## La contre-passation **exclut** la dépense (`D4`)
 *
 * Une dépense contre-passée est **ignorée** : elle n'entre ni dans les
 * charges fixes, ni dans les charges variables, ni dans les autres
 * catégories, ni dans le total. La contre-passation **n'est jamais comptée
 * comme une charge** : c'est une annulation, pas une dépense — elle ne porte
 * d'ailleurs aucun montant.
 *
 * @param rows Dépenses de la période.
 * @returns La répartition des charges, en centimes.
 */
export function computeExpenseCharges(
  rows: readonly ExpenseChargeRow[],
): ExpenseChargesBreakdown {
  let fixed = 0;
  let variable = 0;
  let other = 0;

  for (const row of rows) {
    if (row.counterpassed) {
      continue;
    }

    const cents = toCents(row.amount);

    if (!isExpenseCategory(row.category)) {
      other += cents;
      continue;
    }

    if (isFixedExpenseCategory(row.category)) {
      fixed += cents;
      continue;
    }

    variable += cents;
  }

  return { fixed, variable, other, total: fixed + variable + other };
}

/**
 * Regroupe les charges d'une période par **catégorie connue** — `D3`.
 *
 * Les catégories hors liste fermée sont ignorées : elles ne portent pas de
 * libellé traduit. Les dépenses contre-passées sont **exclues**, comme de
 * toute charge (`D4`).
 *
 * @param rows Dépenses de la période.
 * @returns Les totaux par catégorie, en centimes.
 */
export function computeExpenseCategoryTotals(
  rows: readonly ExpenseChargeRow[],
): ReadonlyMap<ExpenseCategory, number> {
  const totals = new Map<ExpenseCategory, number>();

  for (const row of rows) {
    if (row.counterpassed) {
      continue;
    }

    if (!isExpenseCategory(row.category)) {
      continue;
    }

    const cents = toCents(row.amount);

    totals.set(row.category, (totals.get(row.category) ?? 0) + cents);
  }

  return totals;
}
