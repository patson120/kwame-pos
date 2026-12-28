import {
  buildCsvDocument,
  CSV_BOM,
  CSV_SEPARATOR,
} from "@/lib/audit-csv";
import {
  PRODUCT_ERROR_MESSAGE_KEYS,
  type ProductErrorCode,
} from "@/lib/product-messages";

/**
 * Vocabulaire **CSV** du catalogue produit — `FCT-508`, `FCT-509`.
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
 * l'interface. C'est la raison pour laquelle les en-têtes ne suivent **pas**
 * la langue active : un fichier exporté en anglais resterait importable dans
 * une session française (et l'inverse).
 *
 * ## Le stock n'est **jamais** importé
 *
 * Le stock entre par un **mouvement** (`FCT-504`, `FCT-505`), jamais par un
 * champ de catalogue (`FCT-502`). La colonne `stock` figure donc dans
 * l'export — pour que le gérant **constate** l'état du catalogue — mais elle
 * est **ignorée** à l'import, et le rapport le dit explicitement.
 *
 * ## Le fichier est un **flux de données**, pas un support d'injection
 *
 * Les valeurs sont **échappées** (`escapeCsvValue`, appelé par
 * `buildCsvDocument`) et **jamais** interprétées comme du code : un nom de
 * produit contenant un `;` ou un guillemet ne produit pas une ligne
 * falsifiée.
 */

/** Clé logique d'une colonne du catalogue CSV. */
export type ProductCsvColumnKey =
  | "name"
  | "barcode"
  | "category"
  | "unit"
  | "costPrice"
  | "sellPrice"
  | "wholesalePrice"
  | "wholesaleMinQty"
  | "alertThreshold"
  | "supplier"
  | "stock"
  | "isParentPack"
  | "childProduct"
  | "packSize";

/** Colonne du catalogue CSV. */
export interface ProductCsvColumn {
  /** Clé logique de la colonne. */
  readonly key: ProductCsvColumnKey;
  /** En-tête **fixe** écrit dans le fichier (identifiant technique). */
  readonly header: string;
  /** `true` si la colonne doit figurer dans le fichier importé. */
  readonly required: boolean;
  /** En-têtes acceptés à l'import (en plus de l'en-tête canonique). */
  readonly aliases: readonly string[];
}

/**
 * Colonnes du catalogue CSV, **dans l'ordre canonique**.
 *
 * L'ordre est celui du formulaire produit (`FCT-502`), puis les informations
 * de gestion (fournisseur, stock, relation carton → détail). Il est **fixe** :
 * l'export et l'import s'appuient dessus.
 */
export const PRODUCT_CSV_COLUMNS: readonly ProductCsvColumn[] = [
  {
    key: "name",
    header: "nom",
    required: true,
    aliases: ["name", "produit", "nom-produit"],
  },
  {
    key: "barcode",
    header: "code-barres",
    required: true,
    aliases: ["barcode", "code-barre", "ean", "code"],
  },
  {
    key: "category",
    header: "categorie",
    required: true,
    aliases: ["category", "categorie-produit"],
  },
  {
    key: "unit",
    header: "unite",
    required: false,
    aliases: ["unit", "unite-vente"],
  },
  {
    key: "costPrice",
    header: "prix-achat",
    required: true,
    aliases: ["prixachat", "prix-dachat", "cost-price", "purchase-price"],
  },
  {
    key: "sellPrice",
    header: "prix-vente",
    required: true,
    aliases: ["prixvente", "sell-price", "sale-price"],
  },
  {
    key: "wholesalePrice",
    header: "prix-gros",
    required: false,
    aliases: ["prixgros", "wholesale-price", "gros"],
  },
  {
    key: "wholesaleMinQty",
    header: "seuil-gros",
    required: false,
    aliases: ["seuilgros", "wholesale-min-qty", "quantite-gros"],
  },
  {
    key: "alertThreshold",
    header: "seuil-alerte",
    required: true,
    aliases: ["seuilalerte", "alert-threshold", "seuil-stock"],
  },
  {
    key: "supplier",
    header: "fournisseur",
    required: false,
    aliases: ["supplier", "fournisseur-nom"],
  },
  {
    key: "stock",
    header: "stock",
    required: false,
    aliases: ["stock-actuel", "quantite-stock"],
  },
  {
    key: "isParentPack",
    header: "carton-parent",
    required: false,
    aliases: ["is-parent-pack", "parent", "carton"],
  },
  {
    key: "childProduct",
    header: "produit-detail",
    required: false,
    aliases: ["child-product", "detail", "produit-enfant"],
  },
  {
    key: "packSize",
    header: "taille-pack",
    required: false,
    aliases: ["pack-size", "taille-carton"],
  },
];

/**
 * Taille maximale du fichier CSV importé — **200 Kio**.
 *
 * ## Pourquoi cette borne
 *
 * La borne de traitement des Server Actions du projet est
 * `experimental.serverActions.bodySizeLimit = "256kb"`
 * (`next.config.mjs`) : elle borne le **corps entier** de la requête, en
 * incluant les en-têtes du `multipart/form-data`. Un fichier de 200 Kio laisse
 * donc au formulaire une marge réelle sous la borne du framework, et l'analyse
 * **refuse** un fichier plus volumineux avec un message explicite, au lieu de
 * laisser la requête échouer sur une erreur de transport.
 */
export const PRODUCT_CSV_MAX_BYTES = 200 * 1024;

/**
 * Nombre maximal de **lignes de données** importables — **5 000**.
 *
 * L'import s'exécute dans **une seule transaction** (`RG-001`) : le nombre de
 * lignes est borné pour que la transaction reste courte et lisible.
 */
export const PRODUCT_CSV_MAX_LINES = 5000;

/**
 * Unité de vente **par défaut** — celle du formulaire produit (`FCT-502`).
 *
 * La colonne `unite` est facultative : son absence ne doit pas interdire
 * l'import d'un catalogue minimal.
 */
export const PRODUCT_CSV_DEFAULT_UNIT = "pièce";

/** Code d'erreur **appliqué au fichier** importé. */
export type ProductCsvFileErrorCode =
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
  /** La session ne porte pas la permission `stock`. */
  | "forbidden"
  /** La requête a été refusée avant l'exécution de l'action. */
  | "access-denied"
  /** L'opération a échoué. */
  | "unknown";

/**
 * Code d'erreur **appliqué à une ligne** du fichier importé.
 *
 * Les codes du formulaire produit (`ProductErrorCode`) sont **repris tels
 * quels** : l'import ne passe pas par une validation plus laxiste que celle
 * du formulaire (`FCT-502`).
 */
export type ProductCsvLineErrorCode =
  | ProductErrorCode
  /** Le fournisseur nommé n'existe pas. */
  | "unknown-supplier"
  /** La ligne ne porte pas le même nombre de champs que l'en-tête. */
  | "invalid-format";

/** Correspondance code d'erreur de fichier → clé de traduction (`products`). */
export const PRODUCT_CSV_FILE_ERROR_KEYS = {
  "file-too-large": "csv.errors.fileTooLarge",
  "too-many-lines": "csv.errors.tooManyLines",
  "empty-file": "csv.errors.emptyFile",
  "missing-column": "csv.errors.missingColumn",
  "invalid-file": "csv.errors.invalidFile",
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  unknown: "errors.unknown",
} as const satisfies Record<ProductCsvFileErrorCode, string>;

/**
 * Correspondance code d'erreur de ligne → clé de traduction (`products`).
 *
 * Les codes du formulaire produit pointent vers leurs propres libellés
 * (`products.errors.*`) : l'import et la saisie manuelle parlent donc **la
 * même langue**.
 */
export const PRODUCT_CSV_LINE_ERROR_KEYS = {
  ...PRODUCT_ERROR_MESSAGE_KEYS,
  "unknown-supplier": "csv.errors.unknownSupplier",
  "invalid-format": "csv.errors.invalidFormat",
} as const satisfies Record<ProductCsvLineErrorCode, string>;

/** État d'une ligne du fichier analysé. */
export type CatalogueImportLineStatus = "created" | "updated" | "rejected";

/** Rapport d'une ligne de fichier. */
export interface CatalogueImportLineReport {
  /** Numéro de la ligne dans le fichier (la ligne 1 est l'en-tête). */
  readonly line: number;
  /** Nom du produit lu dans le fichier (tel que saisi). */
  readonly name: string;
  /** Code-barres lu dans le fichier (`null` si absent). */
  readonly barcode: string | null;
  /** État de la ligne. */
  readonly status: CatalogueImportLineStatus;
  /** Motif du refus (`null` si la ligne est acceptée). */
  readonly reason: ProductCsvLineErrorCode | null;
}

/** Récapitulatif de l'analyse d'un fichier. */
export interface CatalogueImportSummary {
  /** Nombre de lignes analysées. */
  readonly total: number;
  /** Nombre de lignes qui créent un produit. */
  readonly created: number;
  /** Nombre de lignes qui mettent à jour un produit. */
  readonly updated: number;
  /** Nombre de lignes refusées. */
  readonly rejected: number;
  /** `true` si le fichier portait une colonne de stock (ignorée). */
  readonly stockColumnIgnored: boolean;
}

/** Rapport d'analyse d'un fichier d'import. */
export interface CatalogueImportReport {
  /** Récapitulatif chiffré. */
  readonly summary: CatalogueImportSummary;
  /** Rapport ligne par ligne. */
  readonly lines: readonly CatalogueImportLineReport[];
}

/**
 * Résultat d'une Server Action d'import / d'analyse du catalogue.
 *
 * Le rapport est **sérialisable** : il ne porte que des chaînes, des nombres
 * et des booléens — aucun `Decimal`, aucun identifiant technique.
 */
export interface ProductCsvImportActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: ProductCsvFileErrorCode | null;
  /** Rapport ligne par ligne (`null` si le fichier entier est refusé). */
  readonly report: CatalogueImportReport | null;
  /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
  readonly missingColumns: readonly string[];
}

/**
 * Normalise un en-tête de colonne : minuscules, sans accent, séparateurs
 * ramenés au trait d'union.
 *
 * @param header En-tête lu dans le fichier.
 * @returns L'en-tête normalisé.
 */
function normaliseProductCsvHeader(header: string): string {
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
 * Résultat de la résolution des colonnes d'un fichier CSV.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | toutes les colonnes obligatoires sont présentes |
 * | `ok: false` | des colonnes obligatoires manquent |
 */
export type ProductCsvMappingResult =
  | {
      readonly ok: true;
      /** Index de chaque colonne reconnue, dans l'ordre du fichier. */
      readonly indexes: ReadonlyMap<ProductCsvColumnKey, number>;
    }
  | {
      readonly ok: false;
      /** En-têtes canoniques des colonnes obligatoires manquantes. */
      readonly missing: readonly string[];
    };

/**
 * Associe les en-têtes lus aux colonnes du catalogue.
 *
 * @param headers En-têtes lus dans la première ligne du fichier.
 * @returns La correspondance, ou la liste des colonnes obligatoires
 *          manquantes.
 */
export function resolveProductCsvMapping(
  headers: readonly string[],
): ProductCsvMappingResult {
  const normalised = headers.map((header) => normaliseProductCsvHeader(header));
  const indexes = new Map<ProductCsvColumnKey, number>();
  const missing: string[] = [];

  for (const column of PRODUCT_CSV_COLUMNS) {
    const candidates = [column.header, ...column.aliases].map((candidate) =>
      normaliseProductCsvHeader(candidate),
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
 * ## La lecture suit **RFC 4180**
 *
 * - le séparateur est le **point-virgule** (`CSV_SEPARATOR`) ;
 * - un champ entre guillemets peut contenir le séparateur, un retour à la
 *   ligne ou un guillemet (**doublé**) ;
 * - une fin de ligne `CRLF` ou `LF` est acceptée ;
 * - le **BOM UTF-8** en tête de fichier est ignoré.
 *
 * @param text Contenu du fichier.
 * @returns Les enregistrements, ou `null` si le CSV est mal formé (guillemet
 *          non refermé).
 */
function parseProductCsvRecords(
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
 * Résultat de la lecture d'un fichier CSV de catalogue.
 */
export type ProductCsvParseResult =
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
      readonly code: ProductCsvFileErrorCode;
    };

/**
 * Lit un fichier CSV de catalogue : en-têtes et lignes de données.
 *
 * Les **lignes vides** sont ignorées : un saut de ligne final ne produit
 * donc pas une ligne de données fantôme.
 *
 * @param text Contenu du fichier.
 * @returns Les en-têtes et les lignes, ou le motif du refus.
 */
export function parseProductCsv(text: string): ProductCsvParseResult {
  const records = parseProductCsvRecords(text);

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
 * vaut `false` (le produit n'est pas un carton parent).
 *
 * @param value Cellule lue dans le fichier.
 * @returns La valeur booléenne, ou `null` si la cellule est illisible.
 */
export function parseProductCsvBoolean(value: string): boolean | null {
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

/**
 * Construit le **document CSV** du catalogue à partir de ses lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildProductCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    PRODUCT_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}
