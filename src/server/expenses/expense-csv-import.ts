import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";
import {
  validateExpenseInput,
  type NormalizedExpense,
} from "@/lib/expenses-validation";
import { parseMoneyToCents } from "@/lib/analytics-money";
import type { ExpenseErrorCode } from "@/lib/expenses-types";

import type { ExpenseActor } from "./actor";
import {
  EXPENSE_CSV_COLUMNS,
  EXPENSE_CSV_IGNORED_COLUMNS,
  EXPENSE_CSV_MAX_BYTES,
  EXPENSE_CSV_MAX_LINES,
  parseExpenseCsv,
  resolveExpenseCsvMapping,
  type ExpenseCsvColumnKey,
  type ExpenseCsvFileErrorCode,
  type ExpenseCsvLineErrorCode,
  type ExpenseImportLineReport,
  type ExpenseImportReport,
} from "./expense-csv";

/**
 * **Import CSV** du registre des dépenses — `FCT-806`, `FCT-801`, `RG-001`,
 * `SEC-01`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** (`analyseExpenseCsv`) : le fichier est lu et **rien** n'est
 *    écrit. Le rapport rendu ligne par ligne indique, pour chaque ligne, son
 *    état (créée) ou son **motif de refus** ;
 * 2. **Application** (`applyExpenseCsv`) : les lignes valides sont écrites
 *    **en une seule transaction** (`RG-001`, `NFR-03`), et **une** trace
 *    `AuditLog` est écrite **dans cette transaction** (`SEC-01`).
 *
 * L'application **relit** et **revalide** le fichier : l'analyse n'est jamais
 * une autorisation, seulement un rapport.
 *
 * ## La validation est **celle du formulaire de dépense** (`FCT-801`)
 *
 * Chaque ligne passe par `validateExpenseInput()` : l'import ne dispose
 * d'aucun chemin de validation plus laxiste. La catégorie est donc tenue à
 * la **liste fermée** de sept, et le montant doit être **strictement
 * positif**.
 *
 * ## La dépense est **créée**, jamais modifiée ni annulée (`FCT-801`)
 *
 * Une dépense est une **pièce comptable** : elle s'ajoute au registre et ne
 * se modifie ni ne se supprime. L'import ne peut donc **pas** se comporter
 * comme une mise à jour : il **enregistre** les lignes du fichier et **ne
 * touche à rien** d'autre. La **contre-passation** reste le **seul** chemin de
 * correction (`FCT-801`, CDC v2.25) — l'import ne produit **aucune** écriture
 * d'annulation.
 *
 * ## Le réimport du même fichier est un **no-op**
 *
 * Une dépense **strictement identique** (date, titre, catégorie, montant,
 * description) est refusée : le fichier est rejoué sans créer de doublon.
 * Corriger une charge passe donc par la **contre-passation** de l'ancienne
 * écriture, jamais par une réécriture.
 *
 * ## L'import n'écrit **aucun** mouvement de stock
 *
 * Une dépense n'a jamais touché le stock : le registre et l'état des articles
 * restent **strictement séparés** (`FCT-504`, `FCT-505`).
 */

/** Action d'audit tracée par l'import du registre des dépenses — `SEC-01`. */
export const EXPENSE_CSV_IMPORT_AUDIT_ACTION = "EXPENSE_CSV_IMPORT";

/** Dépense lue en base (référence de l'import). */
export interface ExpenseReference {
  /** Date de la dépense (date civile `AAAA-MM-JJ`). */
  readonly date: string;
  /** Titre de la dépense. */
  readonly title: string;
  /** Catégorie (clé canonique). */
  readonly category: string;
  /** Montant de la dépense (chaîne décimale exacte). */
  readonly amount: string;
  /** Description libre (`null` si non renseignée). */
  readonly description: string | null;
}

/**
 * Données d'une ligne acceptée, prêtes à être écrites.
 *
 * Ce type ne porte que des chaînes : il est donc **sérialisable** et
 * traversable par la frontière serveur → client sans conversion.
 */
export interface ExpenseImportPayload {
  /** Numéro de la ligne dans le fichier. */
  readonly line: number;
  /** Dépense validée par le formulaire de dépense. */
  readonly values: NormalizedExpense;
}

/** Résultat de l'analyse d'un fichier d'import. */
export type ExpenseAnalysisResult =
  | {
      readonly ok: true;
      /** Rapport ligne par ligne. */
      readonly report: ExpenseImportReport;
      /** Données prêtes à être écrites (une par ligne acceptée). */
      readonly payloads: readonly ExpenseImportPayload[];
    }
  | {
      readonly ok: false;
      /** Motif du refus du fichier entier. */
      readonly code: ExpenseCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/** Résultat de l'application d'un fichier d'import. */
export type ExpenseApplyResult =
  | {
      readonly ok: true;
      /** Rapport final (les lignes refusées y restent listées). */
      readonly report: ExpenseImportReport;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: ExpenseCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Charge les **références** du registre des dépenses (dépenses existantes).
 *
 * @param client Client Prisma (transaction ou client simple).
 * @returns Les références.
 */
export async function loadExpenseReferences(
  client: Prisma.TransactionClient,
): Promise<ExpenseReference[]> {
  const expenses = await client.expense.findMany({
    select: {
      title: true,
      category: true,
      amount: true,
      description: true,
      date: true,
    },
  });

  return expenses.map((expense) => ({
    date: cameroonBusinessDate(expense.date),
    title: expense.title,
    category: expense.category,
    amount: expense.amount.toFixed(2),
    description: expense.description,
  }));
}

/**
 * Construit la **clé d'identité** d'une dépense — date, titre, catégorie,
 * montant et description.
 *
 * La clé est **insensible à la casse** et **sans espace superflu** : deux
 * écritures identiques ne peuvent donc pas être confondues, et une écriture
 * réellement différente ne peut pas l'être non plus.
 *
 * @param expense Dépense normalisée.
 * @returns La clé d'identité.
 */
function buildExpenseIdentityKey(expense: {
  readonly date: string;
  readonly title: string;
  readonly category: string;
  readonly amount: string;
  readonly description: string | null;
}): string {
  const amountCents = parseMoneyToCents(expense.amount) ?? 0;

  return [
    expense.date,
    expense.title.trim().toLowerCase(),
    expense.category.trim().toLowerCase(),
    String(amountCents),
    (expense.description ?? "").trim().toLowerCase(),
  ].join("|");
}

/**
 * Lit la cellule d'une colonne dans une ligne.
 *
 * @param cells Ligne lue dans le fichier.
 * @param indexes Index des colonnes reconnues.
 * @param key Colonne recherchée.
 * @returns La cellule (chaîne vide si la colonne est absente).
 */
function readCell(
  cells: readonly string[],
  indexes: ReadonlyMap<ExpenseCsvColumnKey, number>,
  key: ExpenseCsvColumnKey,
): string {
  const index = indexes.get(key);

  if (index === undefined) {
    return "";
  }

  return cells[index] ?? "";
}

/**
 * Restreint un code d'erreur du formulaire à un code d'erreur **de ligne**.
 *
 * La validation d'une dépense ne peut produire que six motifs de refus
 * (`invalid-title`, `invalid-category`, `invalid-amount`,
 * `invalid-description`, `invalid-date`) : les autres codes du formulaire
 * concernent la **contre-passation** et l'**authentification**, qui ne
 * passent pas par cette voie. Le repli est donc un refus de format — un
 * motif **motivé**, jamais un silence.
 *
 * @param code Code d'erreur du formulaire de dépense.
 * @returns Le code d'erreur de ligne correspondant.
 */
function toExpenseCsvLineError(
  code: ExpenseErrorCode,
): ExpenseCsvLineErrorCode {
  switch (code) {
    case "invalid-title":
      return "invalid-title";
    case "invalid-category":
      return "invalid-category";
    case "invalid-amount":
      return "invalid-amount";
    case "invalid-description":
      return "invalid-description";
    case "invalid-date":
      return "invalid-date";
    default:
      return "invalid-format";
  }
}

/**
 * Analyse un fichier CSV de dépenses — **dry-run**, aucune écriture.
 *
 * @param text Contenu du fichier.
 * @param references Dépenses existantes, lues en base.
 * @param today Date de référence (jour d'affaires) des dates absentes.
 * @returns Le rapport ligne par ligne et les données à écrire, ou le motif du
 *          refus du fichier.
 */
export function analyseExpenseCsv(
  text: string,
  references: readonly ExpenseReference[],
  today: string,
): ExpenseAnalysisResult {
  if (new TextEncoder().encode(text).length > EXPENSE_CSV_MAX_BYTES) {
    return { ok: false, code: "file-too-large", missingColumns: [] };
  }

  const parsed = parseExpenseCsv(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code, missingColumns: [] };
  }

  if (parsed.rows.length > EXPENSE_CSV_MAX_LINES) {
    return { ok: false, code: "too-many-lines", missingColumns: [] };
  }

  const mapping = resolveExpenseCsvMapping(parsed.headers);

  if (!mapping.ok) {
    return {
      ok: false,
      code: "missing-column",
      missingColumns: mapping.missing,
    };
  }

  /*
   * Les colonnes **ignorées** sont nommées dans le rapport : une colonne lue
   * mais non appliquée ne doit jamais être silencieuse (`D8`).
   */
  const ignoredHeaders: string[] = [];

  for (const key of EXPENSE_CSV_IGNORED_COLUMNS) {
    if (!mapping.indexes.has(key)) {
      continue;
    }

    const column = EXPENSE_CSV_COLUMNS.find(
      (candidate) => candidate.key === key,
    );

    if (column !== undefined) {
      ignoredHeaders.push(column.header);
    }
  }

  /** Clés d'identité des dépenses déjà enregistrées. */
  const existingKeys = new Set(
    references.map((reference) => buildExpenseIdentityKey(reference)),
  );

  const lines: ExpenseImportLineReport[] = [];
  const payloads: ExpenseImportPayload[] = [];
  /** Clés d'identité déjà rencontrées dans le fichier. */
  const seenKeys = new Set<string>();

  parsed.rows.forEach((cells, position) => {
    const line = position + 2;
    const rawTitle = readCell(cells, mapping.indexes, "title");

    /**
     * Refuse la ligne et l'inscrit au rapport.
     *
     * @param reason Motif du refus.
     */
    const reject = (reason: ExpenseCsvLineErrorCode): void => {
      lines.push({
        line,
        title: rawTitle,
        status: "rejected",
        reason,
      });
    };

    if (cells.length !== parsed.headers.length) {
      reject("invalid-format");
      return;
    }

    const validation = validateExpenseInput(
      {
        title: rawTitle,
        category: readCell(cells, mapping.indexes, "category").trim(),
        amount: readCell(cells, mapping.indexes, "amount").trim(),
        description: readCell(cells, mapping.indexes, "description"),
        date: readCell(cells, mapping.indexes, "date").trim(),
      },
      { todayCivil: today },
    );

    if (!validation.ok) {
      reject(toExpenseCsvLineError(validation.code));
      return;
    }

    const key = buildExpenseIdentityKey(validation.value);

    /*
     * La dépense existe déjà à l'identique : elle ne doit pas être rejouée.
     * L'import **ne modifie** jamais une dépense — la contre-passation reste
     * le seul chemin de correction (`FCT-801`).
     */
    if (existingKeys.has(key) || seenKeys.has(key)) {
      reject("duplicate-expense");
      return;
    }

    seenKeys.add(key);

    lines.push({
      line,
      title: validation.value.title,
      status: "created",
      reason: null,
    });

    payloads.push({ line, values: validation.value });
  });

  const created = payloads.length;
  const rejected = lines.filter((line) => line.status === "rejected").length;

  return {
    ok: true,
    report: {
      summary: {
        total: lines.length,
        created,
        rejected,
        ignoredColumns: ignoredHeaders,
      },
      lines,
    },
    payloads,
  };
}

/**
 * Analyse un fichier CSV de dépenses **sans écrire** — dry-run.
 *
 * @param text Contenu du fichier.
 * @param today Date de référence (jour d'affaires) des dates absentes.
 * @returns Le rapport, ou le motif du refus.
 */
export async function analyseExpenseCsvFile(
  text: string,
  today: string,
): Promise<ExpenseAnalysisResult> {
  const references = await loadExpenseReferences(prisma);

  return analyseExpenseCsv(text, references, today);
}

/**
 * Construit le **détail** d'une trace d'audit d'import — **liste blanche**
 * (`SEC-01`).
 *
 * @param fileName Nom du fichier importé.
 * @param actor Auteur de l'import.
 * @param report Rapport final de l'import.
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildExpenseImportAuditDetails(
  fileName: string,
  actor: ExpenseActor,
  report: ExpenseImportReport,
): string {
  return JSON.stringify({
    fileName,
    lineCount: report.summary.total,
    createdCount: report.summary.created,
    rejectedCount: report.summary.rejected,
    ignoredColumns: [...report.summary.ignoredColumns],
    authorName: actor.name,
  });
}

/**
 * Refus **interne** d'un import : il est levé **dans** la transaction, de
 * sorte que son traitement provoque le **rollback** intégral (`RG-001`).
 */
class ExpenseImportRefused extends Error {
  /**
   * @param code Motif du refus.
   * @param missingColumns Colonnes obligatoires manquantes.
   */
  constructor(
    readonly code: ExpenseCsvFileErrorCode,
    readonly missingColumns: readonly string[] = [],
  ) {
    super(code);
    this.name = "ExpenseImportRefused";
  }
}

/**
 * Applique un fichier CSV de dépenses — **une seule transaction** (`RG-001`).
 *
 * ## Ce que fait l'application
 *
 * - elle **relit** et **revalide** le fichier (l'analyse n'est pas une
 *   autorisation) ;
 * - elle **enregistre** chaque ligne acceptée, et **rien d'autre** : aucune
 *   dépense existante n'est modifiée, aucune n'est annulée ;
 * - elle n'écrit **aucun mouvement de stock** ;
 * - elle écrit **une** trace `AuditLog` (`SEC-01`), **dans la transaction**.
 *
 * Si une seule écriture échoue, **tout** est annulé : aucune dépense
 * enregistrée, aucune trace de journal.
 *
 * @param actor Auteur de l'import.
 * @param text Contenu du fichier.
 * @param fileName Nom du fichier importé.
 * @param today Date de référence (jour d'affaires) des dates absentes.
 * @returns Le rapport final, ou le motif du refus.
 */
export async function applyExpenseCsv(
  actor: ExpenseActor,
  text: string,
  fileName: string,
  today: string,
): Promise<ExpenseApplyResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const references = await loadExpenseReferences(tx);
        const analysis = analyseExpenseCsv(text, references, today);

        if (!analysis.ok) {
          throw new ExpenseImportRefused(
            analysis.code,
            analysis.missingColumns,
          );
        }

        for (const payload of analysis.payloads) {
          await tx.expense.create({
            data: {
              title: payload.values.title,
              category: payload.values.category,
              amount: payload.values.amount,
              description: payload.values.description,
              date: civilDateToInstant(payload.values.date),
            },
            select: { id: true },
          });
        }

        await tx.auditLog.create({
          data: {
            userId: actor.id,
            action: EXPENSE_CSV_IMPORT_AUDIT_ACTION,
            details: buildExpenseImportAuditDetails(
              fileName,
              actor,
              analysis.report,
            ),
          },
        });

        return { ok: true, report: analysis.report };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (error instanceof ExpenseImportRefused) {
      return {
        ok: false,
        code: error.code,
        missingColumns:
          error.code === "missing-column" ? error.missingColumns : [],
      };
    }

    return { ok: false, code: "unknown", missingColumns: [] };
  }
}
