import { buildCsvDocument } from "@/lib/audit-csv";
import {
  parseCsvFile,
  resolveCsvMapping,
  type CsvColumnDefinition,
} from "@/server/stock/csv-records";

/**
 * Vocabulaire **CSV** du registre des dépenses — `FCT-806`, décisions `D4` à
 * `D8` de l'architecte.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun import de
 * Prisma. Il est donc importable par le serveur (analyse et application) comme
 * par l'interface (types du rapport, clés de traduction), et il reste
 * testable unitairement.
 *
 * ## Le format est **stable** et **réimportable**
 *
 * Les en-têtes de colonnes sont **fixes** (identifiants techniques, non
 * traduits) et leur **ordre** est garanti : le fichier produit par l'export
 * peut donc être réimporté tel quel, dans n'importe quelle langue de
 * l'interface.
 *
 * ## Le lecteur RFC 4180 n'est **pas** réécrit
 *
 * La lecture du fichier est celle du **lecteur générique** livré par le dépôt
 * (`src/server/stock/csv-records.ts`) : il est précisément écrit pour être
 * partagé par tous les imports CSV du projet. Le doublon serait du code mort
 * (`NFR-05`).
 *
 * ## La **contre-passation** n'est **jamais** importée
 *
 * Une dépense contre-passée est **annulée** par une écriture d'annulation
 * append-only (`FCT-801`, CDC v2.25) : la contre-passation est le **seul**
 * chemin de correction d'une dépense. La colonne `contre-passee` figure
 * donc dans l'export — pour que le gérant **constate** l'état du registre —
 * mais elle est **ignorée** à l'import, et le rapport le dit explicitement.
 */

/** Clé logique d'une colonne du registre des dépenses CSV. */
export type ExpenseCsvColumnKey =
  | "date"
  | "title"
  | "category"
  | "amount"
  | "description"
  | "counterpassed";

/**
 * Colonnes du registre des dépenses CSV, **dans l'ordre canonique**.
 *
 * L'ordre est celui du formulaire de dépense (`FCT-801`) : date, titre,
 * catégorie, montant, description — puis l'information de gestion
 * (contre-passation).
 */
export const EXPENSE_CSV_COLUMNS: readonly CsvColumnDefinition<ExpenseCsvColumnKey>[] =
  [
    {
      key: "date",
      header: "date",
      required: false,
      aliases: ["jour", "date-depense"],
    },
    {
      key: "title",
      header: "titre",
      required: true,
      aliases: ["title", "libelle", "intitule"],
    },
    {
      key: "category",
      header: "categorie",
      required: true,
      aliases: ["category", "categorie-depense"],
    },
    {
      key: "amount",
      header: "montant",
      required: true,
      aliases: ["amount", "montant-depense"],
    },
    {
      key: "description",
      header: "description",
      required: false,
      aliases: ["detail", "note"],
    },
    {
      key: "counterpassed",
      header: "contre-passee",
      required: false,
      aliases: ["counterpass", "annulee", "contre-passee"],
    },
  ];

/**
 * Colonnes du registre des dépenses CSV **ignorées** à l'import — **liste
 * fermée**.
 *
 * La contre-passation est une **écriture d'annulation** : elle n'est jamais
 * produite par un import (`FCT-801`, CDC v2.25).
 */
export const EXPENSE_CSV_IGNORED_COLUMNS: readonly ExpenseCsvColumnKey[] = [
  "counterpassed",
];

/**
 * Taille maximale du fichier CSV importé — **200 Kio**.
 *
 * La borne de traitement des Server Actions du projet est
 * `experimental.serverActions.bodySizeLimit = "256kb"` (`next.config.mjs`) :
 * elle borne le **corps entier** de la requête. Un fichier de 200 Kio laisse
 * donc au formulaire une marge réelle sous la borne du framework, et l'analyse
 * **refuse** un fichier plus volumineux avec un message explicite.
 */
export const EXPENSE_CSV_MAX_BYTES = 200 * 1024;

/**
 * Nombre maximal de **lignes de données** importables — **5 000**.
 *
 * L'import s'exécute dans **une seule transaction** (`RG-001`) : le nombre de
 * lignes est borné pour que la transaction reste courte et lisible.
 */
export const EXPENSE_CSV_MAX_LINES = 5000;

/** Code d'erreur **appliqué au fichier** importé. */
export type ExpenseCsvFileErrorCode =
  /** Le fichier dépasse la taille maximale. */
  | "file-too-large"
  /** Le fichier comporte trop de lignes. */
  | "too-many-lines"
  /** Le fichier ne comporte aucune ligne de données. */
  | "empty-file"
  /** Une colonne obligatoire est absente. */
  | "missing-column"
  /** Le fichier n'est pas un CSV lisible. */
  | "invalid-file"
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission du domaine. */
  | "forbidden"
  /** La requête a été refusée avant l'exécution de l'action. */
  | "access-denied"
  /** L'opération a échoué. */
  | "unknown";

/**
 * Code d'erreur **appliqué à une ligne** du fichier importé.
 *
 * Les codes du formulaire de dépense (`ExpenseErrorCode`) sont **repris tels
 * quels** : l'import ne passe pas par une validation plus laxiste que celle
 * du formulaire (`FCT-801`).
 */
export type ExpenseCsvLineErrorCode =
  /** La ligne ne porte pas le même nombre de champs que l'en-tête. */
  | "invalid-format"
  /** Le titre est vide ou trop long. */
  | "invalid-title"
  /** La catégorie est hors de la liste fermée. */
  | "invalid-category"
  /** Le montant est absent, illisible ou non positif. */
  | "invalid-amount"
  /** La description est trop longue. */
  | "invalid-description"
  /** La date est illisible. */
  | "invalid-date"
  /** La dépense existe déjà à l'identique : elle ne doit pas être rejouée. */
  | "duplicate-expense";

/** Correspondance code d'erreur de fichier → clé de traduction (`expenses`). */
export const EXPENSE_CSV_FILE_ERROR_KEYS = {
  "file-too-large": "csv.errors.fileTooLarge",
  "too-many-lines": "csv.errors.tooManyLines",
  "empty-file": "csv.errors.emptyFile",
  "missing-column": "csv.errors.missingColumn",
  "invalid-file": "csv.errors.invalidFile",
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  unknown: "errors.unknown",
} as const satisfies Record<ExpenseCsvFileErrorCode, string>;

/**
 * Correspondance code d'erreur de ligne → clé de traduction (`expenses`).
 *
 * Les codes du formulaire de dépense pointent vers leurs propres libellés
 * (`expenses.errors.*`) : l'import et la saisie manuelle parlent donc **la
 * même langue**.
 */
export const EXPENSE_CSV_LINE_ERROR_KEYS = {
  "invalid-format": "csv.errors.invalidFormat",
  "invalid-title": "errors.invalidTitle",
  "invalid-category": "errors.invalidCategory",
  "invalid-amount": "errors.invalidAmount",
  "invalid-description": "errors.invalidDescription",
  "invalid-date": "errors.invalidDate",
  "duplicate-expense": "csv.errors.duplicateExpense",
} as const satisfies Record<ExpenseCsvLineErrorCode, string>;

/** État d'une ligne du fichier analysé. */
export type ExpenseImportLineStatus = "created" | "rejected";

/** Rapport d'une ligne de fichier. */
export interface ExpenseImportLineReport {
  /** Numéro de la ligne dans le fichier (la ligne 1 est l'en-tête). */
  readonly line: number;
  /** Titre de la dépense lu dans le fichier (tel que saisi). */
  readonly title: string;
  /** État de la ligne. */
  readonly status: ExpenseImportLineStatus;
  /** Motif du refus (`null` si la ligne est acceptée). */
  readonly reason: ExpenseCsvLineErrorCode | null;
}

/** Récapitulatif de l'analyse d'un fichier. */
export interface ExpenseImportSummary {
  /** Nombre de lignes analysées. */
  readonly total: number;
  /** Nombre de lignes qui enregistrent une dépense. */
  readonly created: number;
  /** Nombre de lignes refusées. */
  readonly rejected: number;
  /**
   * Colonnes présentes dans le fichier mais **ignorées** à l'import.
   *
   * Le rapport les nomme explicitement : une colonne lue mais non appliquée
   * ne doit jamais être silencieuse.
   */
  readonly ignoredColumns: readonly string[];
}

/** Rapport d'analyse d'un fichier d'import. */
export interface ExpenseImportReport {
  /** Récapitulatif chiffré. */
  readonly summary: ExpenseImportSummary;
  /** Rapport ligne par ligne. */
  readonly lines: readonly ExpenseImportLineReport[];
}

/**
 * Résultat d'une Server Action d'import / d'analyse des dépenses.
 *
 * Le rapport est **sérialisable** : il ne porte que des chaînes, des nombres
 * et des booléens — aucun `Decimal`, aucun identifiant technique.
 */
export interface ExpenseCsvImportActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: ExpenseCsvFileErrorCode | null;
  /** Rapport ligne par ligne (`null` si le fichier entier est refusé). */
  readonly report: ExpenseImportReport | null;
  /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
  readonly missingColumns: readonly string[];
}

/**
 * Résultat de la résolution des colonnes d'un fichier CSV de dépenses.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | toutes les colonnes obligatoires sont présentes |
 * | `ok: false` | des colonnes obligatoires manquent |
 */
export type ExpenseCsvMappingResult =
  | {
      readonly ok: true;
      /** Index de chaque colonne reconnue, dans l'ordre du fichier. */
      readonly indexes: ReadonlyMap<ExpenseCsvColumnKey, number>;
    }
  | {
      readonly ok: false;
      /** En-têtes canoniques des colonnes obligatoires manquantes. */
      readonly missing: readonly string[];
    };

/**
 * Résultat de la lecture d'un fichier CSV de dépenses.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | en-têtes et lignes de données lus |
 * | `ok: false` | le fichier est mal formé ou vide |
 */
export type ExpenseCsvParseResult =
  | {
      readonly ok: true;
      /** En-têtes de colonnes (première ligne). */
      readonly headers: readonly string[];
      /** Lignes de données, sans la ligne d'en-tête. */
      readonly rows: readonly (readonly string[])[];
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: ExpenseCsvFileErrorCode;
    };

/**
 * Associe les en-têtes lus aux colonnes du registre des dépenses.
 *
 * @param headers En-têtes lus dans la première ligne du fichier.
 * @returns La correspondance, ou la liste des colonnes obligatoires
 *          manquantes.
 */
export function resolveExpenseCsvMapping(
  headers: readonly string[],
): ExpenseCsvMappingResult {
  const mapping = resolveCsvMapping(headers, EXPENSE_CSV_COLUMNS);

  if (!mapping.ok) {
    return { ok: false, missing: mapping.missing };
  }

  return { ok: true, indexes: mapping.indexes };
}

/**
 * Lit un fichier CSV de dépenses : en-têtes et lignes de données.
 *
 * Les **lignes vides** sont ignorées : un saut de ligne final ne produit
 * donc pas une ligne de données fantôme.
 *
 * @param text Contenu du fichier.
 * @returns Les en-têtes et les lignes, ou le motif du refus.
 */
export function parseExpenseCsv(text: string): ExpenseCsvParseResult {
  const parsed = parseCsvFile(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code };
  }

  return { ok: true, headers: parsed.headers, rows: parsed.rows };
}

/**
 * Construit le **document CSV** du registre des dépenses à partir de ses
 * lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildExpenseCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    EXPENSE_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}
