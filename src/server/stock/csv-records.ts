import { CSV_BOM, CSV_SEPARATOR } from "@/lib/audit-csv";

/**
 * Lecture **générique** d'un fichier CSV — décisions `D4` et `D7` de
 * l'architecte.
 *
 * ## Pourquoi ce module existe
 *
 * Le dépôt possède déjà un vocabulaire CSV (`src/lib/audit-csv.ts` —
 * **lecture seule**) et un précédent : l'import/export du **catalogue
 * produit** (`src/server/stock/product-csv.ts`). Les exports et imports du
 * **stock**, des **achats** et du **référentiel** ont besoin, eux aussi, de
 * lire un fichier CSV : **sans** dupliquer le lecteur RFC 4180.
 *
 * Ce module factorise donc la **lecture** (et rien d'autre) ; l'**écriture**
 * reste dans `src/lib/audit-csv.ts` (`buildCsvDocument`), qui n'est ni
 * réécrit ni dupliqué.
 *
 * ## La lecture suit **RFC 4180**
 *
 * - le séparateur est le **point-virgule** (`CSV_SEPARATOR`) ;
 * - un champ entre guillemets peut contenir le séparateur, un retour à la
 *   ligne ou un guillemet (**doublé**) ;
 * - une fin de ligne `CRLF` ou `LF` est acceptée ;
 * - le **BOM UTF-8** en tête de fichier est ignoré.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun import de
 * Prisma — il est donc testable unitairement.
 */

/**
 * Normalise un en-tête de colonne : minuscules, sans accent, séparateurs
 * ramenés au trait d'union.
 *
 * @param header En-tête lu dans le fichier.
 * @returns L'en-tête normalisé.
 */
function normaliseCsvHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Définition d'une **colonne** de fichier CSV.
 *
 * @typeParam K Type de la clé logique de la colonne.
 */
export interface CsvColumnDefinition<K extends string> {
  /** Clé logique de la colonne. */
  readonly key: K;
  /** En-tête **fixe** écrit dans le fichier (identifiant technique). */
  readonly header: string;
  /** `true` si la colonne doit figurer dans le fichier importé. */
  readonly required: boolean;
  /** En-têtes acceptés à l'import (en plus de l'en-tête canonique). */
  readonly aliases: readonly string[];
}

/**
 * Résultat de la résolution des colonnes d'un fichier CSV.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | toutes les colonnes obligatoires sont présentes |
 * | `ok: false` | des colonnes obligatoires manquent |
 */
export type CsvMapping<K extends string> =
  | {
      readonly ok: true;
      /** Index de chaque colonne reconnue, dans l'ordre du fichier. */
      readonly indexes: ReadonlyMap<K, number>;
    }
  | {
      readonly ok: false;
      /** En-têtes canoniques des colonnes obligatoires manquantes. */
      readonly missing: readonly string[];
    };

/**
 * Associe les en-têtes lus aux colonnes attendues.
 *
 * @param headers En-têtes lus dans la première ligne du fichier.
 * @param columns Colonnes attendues, dans l'ordre canonique.
 * @returns La correspondance, ou la liste des colonnes obligatoires
 *          manquantes.
 */
export function resolveCsvMapping<K extends string>(
  headers: readonly string[],
  columns: readonly CsvColumnDefinition<K>[],
): CsvMapping<K> {
  const normalised = headers.map((header) => normaliseCsvHeader(header));
  const indexes = new Map<K, number>();
  const missing: string[] = [];

  for (const column of columns) {
    const candidates = [column.header, ...column.aliases].map((candidate) =>
      normaliseCsvHeader(candidate),
    );

    const index = normalised.findIndex((header) =>
      candidates.includes(header),
    );

    if (index < 0) {
      if (column.required) {
        missing.push(column.header);
      }

      continue;
    }

    indexes.set(column.key, index);
  }

  if (missing.length > 0) {
    return { ok: false, missing };
  }

  return { ok: true, indexes };
}

/**
 * Lit les enregistrements d'un texte CSV.
 *
 * @param text Contenu du fichier.
 * @returns Les enregistrements, ou `null` si le CSV est mal formé (guillemet
 *          non refermé).
 */
function parseCsvRecords(
  text: string,
): readonly (readonly string[])[] | null {
  const source = text.startsWith(CSV_BOM) ? text.slice(CSV_BOM.length) : text;
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let isQuoted = false;
  let hasContent = false;
  let index = 0;

  while (index < source.length) {
    const character = source[index] ?? "";

    if (isQuoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }

        isQuoted = false;
        index += 1;
        continue;
      }

      field += character;
      index += 1;
      continue;
    }

    if (character === '"') {
      if (field.length > 0) {
        return null;
      }

      isQuoted = true;
      hasContent = true;
      index += 1;
      continue;
    }

    if (character === CSV_SEPARATOR) {
      record.push(field);
      field = "";
      hasContent = true;
      index += 1;
      continue;
    }

    if (character === "\r" || character === "\n") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
      hasContent = false;
      index += character === "\r" && source[index + 1] === "\n" ? 2 : 1;
      continue;
    }

    field += character;
    hasContent = true;
    index += 1;
  }

  if (isQuoted) {
    return null;
  }

  if (hasContent || field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  return records;
}

/**
 * Résultat de la lecture d'un fichier CSV.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | en-têtes et lignes de données lus |
 * | `ok: false` | le fichier est mal formé ou vide |
 */
export type CsvFileParseResult =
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
      readonly code: "invalid-file" | "empty-file";
    };

/**
 * Lit un fichier CSV : en-têtes et lignes de données.
 *
 * Les **lignes vides** sont ignorées : un saut de ligne final ne produit
 * donc pas une ligne de données fantôme.
 *
 * @param text Contenu du fichier.
 * @returns Les en-têtes et les lignes, ou le motif du refus.
 */
export function parseCsvFile(text: string): CsvFileParseResult {
  const records = parseCsvRecords(text);

  if (records === null) {
    return { ok: false, code: "invalid-file" };
  }

  const [headerRecord, ...dataRecords] = records;

  if (headerRecord === undefined) {
    return { ok: false, code: "empty-file" };
  }

  const rows = dataRecords.filter(
    (record) => !(record.length === 1 && (record[0] ?? "").trim().length === 0),
  );

  if (rows.length === 0) {
    return { ok: false, code: "empty-file" };
  }

  return { ok: true, headers: headerRecord, rows };
}

/**
 * Analyse une valeur **booléenne** de fichier CSV.
 *
 * Les jetons acceptés sont volontairement **explicites** : `1`/`0`,
 * `oui`/`non`, `yes`/`no`, `true`/`false`, `vrai`/`faux`. Une cellule vide
 * vaut `false`.
 *
 * @param value Cellule lue dans le fichier.
 * @returns La valeur booléenne, ou `null` si la cellule est illisible.
 */
export function parseCsvBoolean(value: string): boolean | null {
  const normalised = value.trim().toLowerCase();

  if (normalised.length === 0) {
    return false;
  }

  if (
    normalised === "1" ||
    normalised === "oui" ||
    normalised === "yes" ||
    normalised === "true" ||
    normalised === "vrai"
  ) {
    return true;
  }

  if (
    normalised === "0" ||
    normalised === "non" ||
    normalised === "no" ||
    normalised === "false" ||
    normalised === "faux"
  ) {
    return false;
  }

  return null;
}
