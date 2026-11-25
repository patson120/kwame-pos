import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { cameroonBusinessDate, toCameroonCivilDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";
import {
  centsToDecimalString,
  toDecimalString,
} from "@/lib/analytics-money";
import {
  computeExpenseCategoryTotals,
  computeExpenseCharges,
} from "@/lib/expenses-charges";
import {
  EXPENSE_AUDIT_ACTIONS,
  isExpenseCategory,
  type ExpenseActionResult,
  type ExpenseCategory,
  type ExpenseCounterpassActionResult,
  type ExpenseView,
} from "@/lib/expenses-types";
import {
  isCounterpassable,
  validateCounterpassReason,
  validateExpenseInput,
  type RawExpenseInput,
} from "@/lib/expenses-validation";
import type { ExpensesSummary } from "@/lib/analytics-types";

import { appendExpenseAuditEntry } from "./audit";
import type { ExpenseActor } from "./actor";
import { canManageExpenses } from "./guards";

/**
 * Service du module **dépenses** — `FCT-801`, `NFR-03`, `SEC-01`, `D3`,
 * `D4`, `D5` et `D6` de l'architecte (sous-lot `P4.3`) et `D1` à `D16` du
 * sous-lot `P4.3 bis` (**contre-passation**, CDC v2.25).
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
 * suppression n'existe donc. La **contre-passation** (`P4.3 bis`) ne change
 * rien à ce principe : elle **ajoute** une écriture d'annulation, elle ne
 * réécrit pas la dépense (`D1`).
 *
 * ## La contre-passation est **append-only** (`D1`, `D2`, `D13`)
 *
 * `ExpenseCounterpass` n'est **jamais** modifié ni supprimé, et ne porte
 * **aucun montant** : le montant annulé est celui de la dépense d'origine,
 * figé. La contre-passation est **totale** : il n'existe pas de
 * contre-passation partielle.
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
 * Construit une réponse d'échec de **contre-passation**.
 *
 * @param code Code d'erreur applicatif.
 * @returns La réponse d'échec.
 */
function counterpassFailure(
  code: ExpenseCounterpassActionResult["code"],
): ExpenseCounterpassActionResult {
  return { ok: false, code, counterpassId: null };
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
 * Saisie d'une **contre-passation** de dépense — `P4.3 bis` (`D1` à `D14`).
 */
export interface CounterpassExpenseInput {
  /** Identifiant de la dépense à contre-passer. */
  readonly expenseId: string;
  /** Motif de l'annulation. */
  readonly reason: string;
}

/**
 * Contre-passe une dépense — `FCT-801` (CDC v2.25), `D1`, `D2`, `D3`,
 * `D6`, `D7`, `D8`, `D9`, `D10`, `D13`.
 *
 * ## Ce que fait l'écriture
 *
 * 1. la permission `management` est revérifiée **côté serveur** (`D9`) ;
 * 2. le **motif** est validé : obligatoire, ≥ 3 caractères (`D6`) ;
 * 3. la dépense est relue : elle doit exister (`unknown-expense`) et **ne pas
 *    porter** de contre-passation (`already-counterpassed`) — le refus est
 *    donc **typé** et **précède** toute écriture (`D3`) ;
 * 4. l'écriture d'annulation et son entrée de journal sont écrites dans
 *    **une seule** transaction (`D8`, `SEC-01`).
 *
 * ## Ce que l'écriture **ne fait pas** (`D1`, `D5`, `D12`, `D13`)
 *
 * - elle ne **modifie** ni ne **supprime** la dépense : l'historique reste
 *   complet et lisible ;
 * - elle ne touche **ni** la caisse, **ni** un shift, **ni** un mouvement de
 *   caisse, **ni** les flottants : une dépense n'a jamais touché l'argent ;
 * - elle ne porte **aucun montant** : le montant annulé est celui de la
 *   dépense d'origine, figé (`D2`).
 *
 * ## La période n'est pas bridée (`D10`)
 *
 * On peut contre-passer **toute** dépense, quelle que soit sa date : les
 * charges restent imputées à la **période de la dépense d'origine**. Corriger
 * en avril une dépense de mars corrige donc les chiffres de mars — c'est le
 * comportement comptable attendu.
 *
 * @param actor Auteur de l'action (session).
 * @param input Dépense visée et motif de l'annulation.
 * @returns Le résultat de l'opération.
 */
export async function counterpassExpense(
  actor: ExpenseActor,
  input: CounterpassExpenseInput,
): Promise<ExpenseCounterpassActionResult> {
  if (!canManageExpenses(actor.capabilities)) {
    return counterpassFailure("forbidden");
  }

  const expenseId = input.expenseId.trim();

  if (expenseId.length === 0) {
    return counterpassFailure("unknown-expense");
  }

  const reason = validateCounterpassReason(input.reason);

  if (!reason.ok) {
    return counterpassFailure(reason.code);
  }

  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: {
      id: true,
      title: true,
      amount: true,
      counterpass: { select: { id: true } },
    },
  });

  if (expense === null) {
    return counterpassFailure("unknown-expense");
  }

  if (!isCounterpassable(expense)) {
    return counterpassFailure("already-counterpassed");
  }

  const today = cameroonBusinessDate();

  try {
    const counterpassId = await prisma.$transaction(async (tx) => {
      const created = await tx.expenseCounterpass.create({
        data: {
          expenseId: expense.id,
          reason: reason.value,
          date: civilDateToInstant(today),
          userId: actor.id,
        },
        select: { id: true },
      });

      await appendExpenseAuditEntry(
        tx,
        actor.id,
        EXPENSE_AUDIT_ACTIONS.counterpass,
        {
          expenseId: expense.id,
          expenseTitle: expense.title,
          amount: toDecimalString(expense.amount),
          reason: reason.value,
          date: today,
        },
      );

      return created.id;
    });

    return { ok: true, code: null, counterpassId };
  } catch (error) {
    /*
     * L'index unique sur `expenseId` reste le **filet de sécurité** (`D3`) :
     * deux contre-passations concurrentes de la même dépense ne peuvent pas
     * aboutir, et le second appel est refusé avec le **même** code typé que
     * le refus applicatif.
     */
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return counterpassFailure("already-counterpassed");
    }

    return counterpassFailure("unknown");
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
 * ## La contre-passation est **incluse** (`D11`)
 *
 * Le registre affiche **tout** : une dépense contre-passée **reste
 * visible**, avec sa contre-passation (motif, date, auteur). L'auteur est
 * lu par la **relation** `user` — jamais par le journal d'audit (`D7`).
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
      counterpass: {
        select: {
          reason: true,
          date: true,
          user: { select: { name: true } },
        },
      },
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
    counterpass:
      row.counterpass === null
        ? null
        : {
            reason: row.counterpass.reason,
            date: toCameroonCivilDate(row.counterpass.date),
            authorName: row.counterpass.user.name,
          },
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
 * ## Les dépenses **contre-passées** sont **exclues** (`D4`)
 *
 * Le filtre Prisma `counterpass: null` — relation **nullable** — ne ramène
 * que les dépenses **sans** écriture d'annulation. La règle métier est
 * redoublée par l'agrégateur pur `computeExpenseCharges()` : les deux
 * garde-fous se complètent.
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
    where: {
      date: { gte: period.start, lt: period.end },
      counterpass: null,
    },
    select: {
      category: true,
      amount: true,
      counterpass: { select: { id: true } },
    },
  });

  const charges = computeExpenseCharges(
    rows.map((row) => ({
      category: row.category,
      amount: toDecimalString(row.amount),
      counterpassed: row.counterpass !== null,
    })),
  );

  const toString = (cents: number): string => centsToDecimalString(cents);

  return {
    fixed: toString(charges.fixed),
    variable: toString(charges.variable),
    other: toString(charges.other),
    total: toString(charges.total),
  };
}

/**
 * Regroupe les charges d'une période par **catégorie** — affichage du
 * registre (`D3`).
 *
 * ## Les dépenses **contre-passées** sont **exclues** (`D4`)
 *
 * Une dépense contre-passée n'est plus une charge : elle n'apparaît donc
 * dans aucun total par catégorie.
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
    where: {
      date: { gte: period.start, lt: period.end },
      counterpass: null,
    },
    select: {
      category: true,
      amount: true,
      counterpass: { select: { id: true } },
    },
  });

  const totals = computeExpenseCategoryTotals(
    rows.map((row) => ({
      category: row.category,
      amount: toDecimalString(row.amount),
      counterpassed: row.counterpass !== null,
    })),
  );

  return [...totals.entries()].map(([category, cents]) => ({
    category,
    amount: centsToDecimalString(cents),
  }));
}
