import { buildCsvFileName, formatCsvAmount, type CsvFile } from "@/lib/audit-csv";
import { prisma } from "@/lib/db";
import {
  cameroonBusinessDate,
  toCameroonCivilDate,
} from "@/lib/customers-debts";

import { buildExpenseCsvDocument } from "./expense-csv";

/**
 * **Export CSV** du registre des dépenses — `FCT-806`, `RG-014`, `RG-029`,
 * décisions `D4` à `D6` de l'architecte.
 *
 * ## Le registre **entier** est exporté
 *
 * L'export ne porte **pas** la seule page affichée : il porte **toutes** les
 * dépenses, dans un ordre **stable** (date décroissante, puis identifiant). Un
 * registre exporté puis réimporté produit donc **le même registre**.
 *
 * ## Le fichier est produit **côté serveur**
 *
 * Le registre complet ne transite donc jamais par une page : la Server Action
 * renvoie le contenu du fichier, et le client ne fait que le télécharger.
 *
 * ## Les montants sont **formatés**, jamais flottants
 *
 * Les montants sont des `Decimal` (`RG-014`) : ils sont mis en forme par
 * `formatCsvAmount()` (FCFA sans décimales, séparateur de milliers
 * insécable). Aucune valeur ne transite par un `Float`.
 *
 * ## La **contre-passation** est **informative**
 *
 * La colonne `contre-passee` permet au gérant de **constater** l'état du
 * registre ; elle est **ignorée** à l'import : une dépense ne s'annule que
 * par la **contre-passation** (`FCT-801`, CDC v2.25).
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Aucun AuditLog n'est écrit : l'export ne produit **aucune** trace.
 */

/** Slug du rapport, utilisé dans le nom du fichier (`D4`). */
const EXPENSE_CSV_SLUG = "registre-depenses";

/**
 * Nombre maximal de dépenses exportées — garde-fou mémoire.
 *
 * Un rapport CSV est chargé **en mémoire** (il est ensuite téléchargé par le
 * client) : la lecture est donc bornée. La borne est très largement
 * supérieure au volume d'un registre de boutique sur plusieurs exercices.
 */
const EXPENSE_CSV_EXPORT_LIMIT = 10_000;

/** Ligne du registre des dépenses exportée en CSV. */
export interface ExpenseCsvRow {
  /** Date de la dépense (date civile `AAAA-MM-JJ`). */
  readonly date: string;
  /** Titre de la dépense. */
  readonly title: string;
  /** Catégorie (clé canonique, telle qu'elle est stockée). */
  readonly category: string;
  /** Montant de la dépense (chaîne décimale exacte). */
  readonly amount: string;
  /** Description libre (`null` si non renseignée). */
  readonly description: string | null;
  /** `true` si la dépense porte une contre-passation. */
  readonly counterpassed: boolean;
}

/**
 * Convertit une ligne du registre en **champs CSV**, dans l'ordre canonique
 * des colonnes.
 *
 * @param row Ligne du registre.
 * @returns Les champs CSV.
 */
export function toExpenseCsvFields(row: ExpenseCsvRow): readonly string[] {
  return [
    row.date,
    row.title,
    row.category,
    formatCsvAmount(row.amount),
    row.description ?? "",
    row.counterpassed ? "1" : "0",
  ];
}

/**
 * Construit le **fichier CSV** du registre des dépenses à partir de ses
 * lignes.
 *
 * @param rows Lignes du registre.
 * @param civilDate Date civile de référence du nom de fichier (`AAAA-MM-JJ`).
 * @returns Le fichier CSV.
 */
export function buildExpenseCsv(
  rows: readonly ExpenseCsvRow[],
  civilDate: string,
): CsvFile {
  return {
    filename: buildCsvFileName(EXPENSE_CSV_SLUG, civilDate),
    content: buildExpenseCsvDocument(
      rows.map((row) => toExpenseCsvFields(row)),
    ),
  };
}

/**
 * Lit le registre des dépenses **entier** et produit son fichier CSV.
 *
 * @returns Le fichier CSV.
 */
export async function exportExpenseCsv(): Promise<CsvFile> {
  const expenses = await prisma.expense.findMany({
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: EXPENSE_CSV_EXPORT_LIMIT,
    select: {
      title: true,
      category: true,
      amount: true,
      description: true,
      date: true,
      counterpass: { select: { id: true } },
    },
  });

  const rows: ExpenseCsvRow[] = expenses.map((expense) => ({
    date: toCameroonCivilDate(expense.date),
    title: expense.title,
    category: expense.category,
    amount: expense.amount.toFixed(2),
    description: expense.description,
    counterpassed: expense.counterpass !== null,
  }));

  return buildExpenseCsv(rows, cameroonBusinessDate());
}
