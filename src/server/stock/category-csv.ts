import { buildCsvDocument } from "@/lib/audit-csv";

import {
  type CsvColumnDefinition,
} from "./csv-records";
import {
  normaliseReferenceLabel,
  readReferenceCsvFile,
  readReferenceCell,
  type ReferenceAnalysisResult,
  type ReferenceCsvLineErrorCode,
  type ReferenceImportLineReport,
} from "./reference-csv";

/**
 * Import / export **CSV** des **catégories** de produits — `FCT-511`,
 * `FCT-502`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le fichier est **réimportable**
 *
 * Les en-têtes sont **fixes** (identifiants techniques, non traduits) et leur
 * **ordre** est garanti : le fichier produit par l'export peut donc être
 * réimporté tel quel, dans n'importe quelle langue de l'interface. C'est la
 * raison pour laquelle les en-têtes ne suivent **pas** la langue active.
 *
 * ## L'import est un **upsert par nom de catégorie**
 *
 * - une catégorie dont le libellé français **ou** anglais est déjà connu est
 *   **mise à jour** ;
 * - une catégorie inconnue est **créée**.
 *
 * La résolution par l'un **ou** l'autre libellé est celle du catalogue
 * produit (`src/server/stock/product-csv-import.ts`) : une catégorie ne peut
 * ainsi pas être dupliquée par un simple changement de casse ou d'accent.
 *
 * ## L'import **n'écrit aucun mouvement de stock**
 *
 * Le stock entre par un **mouvement** (`FCT-504`, `FCT-505`) : une catégorie
 * n'a pas de stock, et l'import n'en écrit donc aucun.
 *
 * Module **pur** : aucune base de données, aucun `next/*`.
 */

/** Clé logique d'une colonne du fichier des catégories. */
export type CategoryCsvColumnKey = "nameFr" | "nameEn" | "color";

/**
 * Colonnes du fichier des catégories, **dans l'ordre canonique**.
 *
 * L'ordre est celui du modèle `Category` (§12) : libellé français, libellé
 * anglais, couleur. Il est **fixe** : l'export et l'import s'appuient dessus.
 */
export const CATEGORY_CSV_COLUMNS: readonly CsvColumnDefinition<CategoryCsvColumnKey>[] =
  [
    {
      key: "nameFr",
      header: "nom-fr",
      required: true,
      aliases: ["nomfr", "nom-francais", "name-fr", "categorie-fr", "libelle-fr"],
    },
    {
      key: "nameEn",
      header: "nom-en",
      required: true,
      aliases: ["namen", "nom-anglais", "name-en", "categorie-en", "libelle-en"],
    },
    {
      key: "color",
      header: "couleur",
      required: false,
      aliases: ["color", "couleur-carte", "couleur-hex"],
    },
  ];

/** Longueur minimale d'un libellé de catégorie. */
const CATEGORY_NAME_MIN_LENGTH = 2;

/** Longueur maximale d'un libellé de catégorie. */
const CATEGORY_NAME_MAX_LENGTH = 80;

/**
 * Motif d'une **couleur** de catégorie : un code hexadécimal à six chiffres,
 * préfixé d'un `#` (la valeur par défaut du modèle est `#059669`).
 */
const CATEGORY_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Catégorie lue en base (référence de l'import). */
export interface CategoryReference {
  /** Identifiant de la catégorie. */
  readonly id: string;
  /** Libellé français. */
  readonly nameFr: string;
  /** Libellé anglais. */
  readonly nameEn: string;
  /** Couleur de la catégorie (`null` si aucune). */
  readonly color: string | null;
}

/**
 * Données d'une ligne acceptée, prêtes à être écrites.
 *
 * Ce type ne porte que des chaînes : il est donc **sérialisable** et
 * traversable par la frontière serveur → client sans conversion.
 */
export interface CategoryImportPayload {
  /** Numéro de la ligne dans le fichier. */
  readonly line: number;
  /** Libellé français. */
  readonly nameFr: string;
  /** Libellé anglais. */
  readonly nameEn: string;
  /** Couleur (`null` si le fichier n'en nomme aucune). */
  readonly color: string | null;
  /** Identifiant de la catégorie existante (`null` en création). */
  readonly existingId: string | null;
  /** État de la ligne (`created` ou `updated`). */
  readonly status: "created" | "updated";
}

/**
 * Index des catégories, pour une résolution rapide par libellé.
 */
interface CategoryIndex {
  /** Catégories par libellé normalisé (français **et** anglais). */
  readonly byLabel: Map<string, CategoryReference[]>;
}

/**
 * Construit l'index des catégories.
 *
 * @param categories Catégories lues en base.
 * @returns L'index.
 */
function buildCategoryIndex(
  categories: readonly CategoryReference[],
): CategoryIndex {
  const byLabel = new Map<string, CategoryReference[]>();

  for (const category of categories) {
    for (const label of [category.nameFr, category.nameEn]) {
      const key = normaliseReferenceLabel(label);
      const existing = byLabel.get(key) ?? [];

      if (!existing.some((entry) => entry.id === category.id)) {
        existing.push(category);
      }

      byLabel.set(key, existing);
    }
  }

  return { byLabel };
}

/**
 * Résout la catégorie désignée par une ligne.
 *
 * @param index Index des catégories.
 * @param nameFr Libellé français lu dans le fichier.
 * @param nameEn Libellé anglais lu dans le fichier.
 * @returns La catégorie résolue, `null` si elle est inconnue, ou le motif
 *          `ambiguous-name` si le nom correspond à deux catégories.
 */
function resolveCategory(
  index: CategoryIndex,
  nameFr: string,
  nameEn: string,
): { readonly found: CategoryReference | null; readonly reason: ReferenceCsvLineErrorCode | null } {
  const matches = new Map<string, CategoryReference>();

  for (const label of [nameFr, nameEn]) {
    const found = index.byLabel.get(normaliseReferenceLabel(label)) ?? [];

    for (const category of found) {
      matches.set(category.id, category);
    }
  }

  if (matches.size === 0) {
    return { found: null, reason: null };
  }

  if (matches.size > 1) {
    return { found: null, reason: "ambiguous-name" };
  }

  const [category] = [...matches.values()];

  return { found: category ?? null, reason: null };
}

/**
 * Analyse un fichier CSV de catégories — **dry-run**, aucune écriture.
 *
 * @param text Contenu du fichier.
 * @param categories Catégories lues en base.
 * @returns Le rapport ligne par ligne et les données à écrire, ou le motif du
 *          refus du fichier.
 */
export function analyseCategoryCsv(
  text: string,
  categories: readonly CategoryReference[],
): ReferenceAnalysisResult<CategoryImportPayload> {
  const file = readReferenceCsvFile(text, CATEGORY_CSV_COLUMNS);

  if (!file.ok) {
    return {
      ok: false,
      code: file.code,
      missingColumns: file.missingColumns,
    };
  }

  const index = buildCategoryIndex(categories);
  const lines: ReferenceImportLineReport[] = [];
  const payloads: CategoryImportPayload[] = [];
  /** Noms déjà rencontrés dans le fichier (clé de l'upsert). */
  const seenLabels = new Set<string>();

  file.rows.forEach((cells, position) => {
    const line = position + 2;
    const nameFr = readReferenceCell(cells, file.indexes, "nameFr").trim();
    const nameEn = readReferenceCell(cells, file.indexes, "nameEn").trim();
    const color = readReferenceCell(cells, file.indexes, "color").trim();

    /**
     * Refuse la ligne et l'inscrit au rapport.
     *
     * @param reason Motif du refus.
     */
    const reject = (reason: ReferenceCsvLineErrorCode): void => {
      lines.push({
        line,
        label: nameFr.length > 0 ? nameFr : nameEn,
        status: "rejected",
        reason,
      });
    };

    if (cells.length !== file.headers.length) {
      reject("invalid-format");
      return;
    }

    if (
      nameFr.length < CATEGORY_NAME_MIN_LENGTH ||
      nameFr.length > CATEGORY_NAME_MAX_LENGTH ||
      nameEn.length < CATEGORY_NAME_MIN_LENGTH ||
      nameEn.length > CATEGORY_NAME_MAX_LENGTH
    ) {
      reject("invalid-name");
      return;
    }

    if (color.length > 0 && !CATEGORY_COLOR_PATTERN.test(color)) {
      reject("invalid-color");
      return;
    }

    const labelKey = normaliseReferenceLabel(nameFr);

    if (seenLabels.has(labelKey)) {
      reject("duplicate-name");
      return;
    }

    seenLabels.add(labelKey);

    const resolution = resolveCategory(index, nameFr, nameEn);

    if (resolution.reason !== null) {
      reject(resolution.reason);
      return;
    }

    const existing = resolution.found;

    lines.push({
      line,
      label: nameFr,
      status: existing === null ? "created" : "updated",
      reason: null,
    });

    payloads.push({
      line,
      nameFr,
      nameEn,
      color: color.length > 0 ? color : null,
      existingId: existing === null ? null : existing.id,
      status: existing === null ? "created" : "updated",
    });
  });

  return {
    ok: true,
    report: {
      summary: {
        total: lines.length,
        created: payloads.filter((payload) => payload.status === "created").length,
        updated: payloads.filter((payload) => payload.status === "updated").length,
        rejected: lines.filter((line) => line.status === "rejected").length,
        ignoredColumns: [],
      },
      lines,
    },
    payloads,
  };
}

/**
 * Convertit une catégorie en **champs CSV**, dans l'ordre canonique.
 *
 * @param category Catégorie exportée.
 * @returns Les champs CSV.
 */
export function toCategoryCsvFields(category: CategoryReference): readonly string[] {
  return [category.nameFr, category.nameEn, category.color ?? ""];
}

/**
 * Construit le **document CSV** des catégories à partir de ses lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildCategoryCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    CATEGORY_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}
