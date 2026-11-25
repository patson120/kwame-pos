import { prisma } from "@/lib/db";
import { cameroonBusinessDate, toCameroonCivilDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";
import {
  centsToDecimalString,
  decimalToCents,
  toDecimalString,
} from "@/lib/analytics-money";
import {
  EXPENSE_AUDIT_ACTIONS,
  isExpenseCategory,
  isFixedExpenseCategory,
  type ExpenseActionResult,
  type ExpenseCategory,
  type ExpenseView,
} from "@/lib/expenses-types";
import {
  validateExpenseInput,
  type RawExpenseInput,
} from "@/lib/expenses-validation";
import type { ExpensesSummary } from "@/lib/analytics-types";

import { appendExpenseAuditEntry } from "./audit";
import type { ExpenseActor } from "./actor";
import { canManageExpenses } from "./guards";

/**
 * Service du module **dépenses** — `FCT-801`, `NFR-03`, `SEC-01`, `D3`,
 * `D4`, `D5` et `D6` de l'architecte (sous-lot `P4.3`).
 *
 * ## Règles d'architecture
 *
 * - **toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - l'écriture métier et son entrée de journal sont **atomiques** : elles
 *   partagent la même transaction Prisma (`SEC-01`, `D5`) ;
 * - les permissions sont revérifiées **ici**, côté serveur : l'interface ne
 *   fait que refléter ces règles (`D4`) ;
 * - les montants ne transitent **jamais** par un `Float` : ils sont écrits en
 *   `Decimal` (`RG-014`).
 *
 * ## La dépense se **crée**, elle ne se modifie ni ne se supprime (`D6`)
 *
 * Une dépense est une **pièce comptable** : elle s'ajoute au registre.
 * `FCT-801` exige la **saisie**, rien d'autre : aucune route d'édition ni de
 * suppression n'existe donc.
 *
 * ## La date est **civile** (`D15`)
 *
 * La date d'une dépense est un jour, pas un instant : elle est stockée au
 * **minuit camerounais** du jour choisi. C'est ce qui permet d'imputer une
 * dépense au bon mois, quelle que soit l'heure de la saisie.
 */

/** Nombre de dépenses listées dans le registre. */
export const EXPENSE_LIST_LIMIT = 30;

/**
 * Construit une réponse d'échec.
 *
 * @param code Code d'erreur applicatif.
 * @returns La réponse d'échec.
 */
function failure(code: ExpenseActionResult["code"]): ExpenseActionResult {
  return { ok: false, code, expenseId: null };
}

/**
 * Enregistre une dépense — `FCT-801`, `D4`, `D5`, `D6`.
 *
 * ## Ce que fait l'écriture
 *
 * 1. la permission `management` est revérifiée **côté serveur** (`D4`) ;
 * 2. la saisie est **validée** — catégorie dans la liste fermée, montant
 *    strictement positif (`D3`) ;
 * 3. la dépense et son entrée de journal sont écrites dans **une seule
 *    transaction** (`D5`, `SEC-01`).
 *
 * @param actor Auteur de l'action (session).
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function recordExpense(
  actor: ExpenseActor,
  input: RawExpenseInput,
): Promise<ExpenseActionResult> {
  if (!canManageExpenses(actor.capabilities)) {
    return failure("forbidden");
  }

  const validation = validateExpenseInput(input, {
    todayCivil: cameroonBusinessDate(),
  });

  if (!validation.ok) {
    return failure(validation.code);
  }

  const expense = validation.value;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.expense.create({
        data: {
          title: expense.title,
          category: expense.category,
          amount: expense.amount,
          description: expense.description,
          date: civilDateToInstant(expense.date),
        },
        select: { id: true },
      });

      await appendExpenseAuditEntry(
        tx,
        actor.id,
        EXPENSE_AUDIT_ACTIONS.record,
        {
          title: expense.title,
          category: expense.category,
          amount: expense.amount,
          date: expense.date,
        },
      );

      return row.id;
    });

    return { ok: true, code: null, expenseId: created };
  } catch {
    return failure("unknown");
  }
}

/**
 * Liste les **dernières dépenses** — registre en lecture seule (`D6`).
 *
 * ## Une catégorie inconnue reste **affichable** (`D3`)
 *
 * Une dépense enregistrée avant une correction de la liste peut porter une
 * catégorie qui n'est plus dans la liste fermée : elle est **conservée** et
 * affichée avec sa **valeur brute**, signalée comme inconnue. Le registre
 * ne perd jamais une pièce comptable.
 *
 * @param params Nombre de dépenses renvoyées et date de référence.
 * @returns Les dépenses, de la plus récente à la plus ancienne.
 */
export async function listExpenses(params?: {
  /** Nombre de dépenses renvoyées. */
  readonly limit?: number;
  /** Date de référence du jour d'affaires (injectée pour les tests). */
  readonly today?: string;
}): Promise<ExpenseView[]> {
  const limit = Math.max(1, Math.trunc(params?.limit ?? EXPENSE_LIST_LIMIT));

  const rows = await prisma.expense.findMany({
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      category: true,
      amount: true,
      description: true,
      date: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    isKnownCategory: isExpenseCategory(row.category),
    amount: toDecimalString(row.amount),
    description: row.description,
    date: toCameroonCivilDate(row.date),
  }));
}

/**
 * Somme les **charges** d'une période, par nature — `D9`, `D8`.
 *
 * ## Les trois nature
 *
 * - **fixes** : Loyer, ENEO, Camwater — les seules qui alimentent le seuil
 *   de rentabilité (`RG-027`) ;
 * - **variables** : Transport, Ration, Salaires, Divers — exclues du seuil,
 *   mais déduites du bénéfice net (`D8`) ;
 * - **autres** : dépenses déjà enregistrées dont la catégorie n'est plus
 *   dans la liste fermée (`D3`) — elles comptent dans le total, jamais dans
 *   les charges fixes.
 *
 * @param period Période à couvrir.
 * @returns Les charges de la période.
 */
export async function sumExpensesInPeriod(period: {
  /** Instant de début (inclus). */
  readonly start: Date;
  /** Instant de fin (exclusif). */
  readonly end: Date;
}): Promise<ExpensesSummary> {
  const rows = await prisma.expense.findMany({
    where: { date: { gte: period.start, lt: period.end } },
    select: { category: true, amount: true },
  });

  let fixed = 0;
  let variable = 0;
  let other = 0;

  for (const row of rows) {
    const cents = decimalToCents(row.amount);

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

  const toString = (cents: number): string => centsToDecimalString(cents);

  return {
    fixed: toString(fixed),
    variable: toString(variable),
    other: toString(other),
    total: toString(fixed + variable + other),
  };
}

/**
 * Regroupe les charges d'une période par **catégorie** — affichage du
 * registre (`D3`).
 *
 * @param period Période à couvrir.
 * @returns Les charges, par catégorie, avec leur montant.
 */
export async function listExpensesByCategory(period: {
  /** Instant de début (inclus). */
  readonly start: Date;
  /** Instant de fin (exclusif). */
  readonly end: Date;
}): Promise<readonly { readonly category: ExpenseCategory; readonly amount: string }[]> {
  const rows = await prisma.expense.findMany({
    where: { date: { gte: period.start, lt: period.end } },
    select: { category: true, amount: true },
  });

  const totals = new Map<ExpenseCategory, number>();

  for (const row of rows) {
    if (!isExpenseCategory(row.category)) {
      continue;
    }

    const cents = decimalToCents(row.amount);
    totals.set(row.category, (totals.get(row.category) ?? 0) + cents);
  }

  return [...totals.entries()].map(([category, cents]) => ({
    category,
    amount: centsToDecimalString(cents),
  }));
}
