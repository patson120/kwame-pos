import { buildCsvDocument } from "@/lib/audit-csv";
import {
  parseCsvFile,
  resolveCsvMapping,
  type CsvColumnDefinition,
} from "@/server/stock/csv-records";

/**
 * Vocabulaire **CSV** du carnet clients et du carnet de dettes — `FCT-707`,
 * décisions `D4` à `D8` de l'architecte.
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
 * la langue active.
 *
 * ## Le lecteur RFC 4180 n'est **pas** réécrit
 *
 * La lecture du fichier est celle du **lecteur générique** livré par le dépôt
 * (`src/server/stock/csv-records.ts`) : il est précisément écrit pour être
 * partagé par les imports CSV du catalogue, des achats, du référentiel et du
 * carnet clients. Le doublon serait du code mort (`NFR-05`).
 *
 * ## L'**encours** et les **points** ne sont **jamais** importés
 *
 * L'encours se déduit des dettes non soldées (`D6` de `P4.1`) et les points
 * se gagnent par les ventes (`D2` de `P4.1`) : ce ne sont pas des champs
 * modifiables par un carnet. Les colonnes correspondantes figurent dans
 * l'export — pour que le gérant **constate** l'état du carnet — mais elles
 * sont **ignorées** à l'import, et le rapport le dit explicitement.
 *
 * ## Le fichier est un **flux de données**, pas un support d'injection
 *
 * Les valeurs sont **échappées** (`escapeCsvValue`, appelé par
 * `buildCsvDocument`) et **jamais** interprétées comme du code : un nom de
 * client contenant un `;` ou un guillemet ne produit pas une ligne
 * falsifiée.
 */

/** Clé logique d'une colonne du carnet clients CSV. */
export type CustomerCsvColumnKey =
  | "name"
  | "phone"
  | "address"
  | "preferredLang"
  | "creditLimit"
  | "loyaltyPoints"
  | "outstanding"
  | "debtCount"
  | "debtLevel"
  | "createdAt";

/**
 * Colonnes du carnet clients CSV, **dans l'ordre canonique**.
 *
 * L'ordre est celui du formulaire client (`FCT-701`), puis les informations de
 * gestion (points, encours, dettes, statut). Il est **fixe** : l'export et
 * l'import s'appuient dessus.
 */
export const CUSTOMER_CSV_COLUMNS: readonly CsvColumnDefinition<CustomerCsvColumnKey>[] =
  [
    {
      key: "name",
      header: "nom",
      required: true,
      aliases: ["name", "client", "nom-client"],
    },
    {
      key: "phone",
      header: "telephone",
      required: true,
      aliases: ["phone", "tel", "telephone-client", "mobile"],
    },
    {
      key: "address",
      header: "quartier",
      required: false,
      aliases: ["address", "adresse", "quartier-client"],
    },
    {
      key: "preferredLang",
      header: "langue",
      required: false,
      aliases: ["lang", "language", "langue-preferencee"],
    },
    {
      key: "creditLimit",
      header: "plafond-credit",
      required: false,
      aliases: ["credit-limit", "plafond", "limite-credit"],
    },
    {
      key: "loyaltyPoints",
      header: "points-fidelite",
      required: false,
      aliases: ["points", "loyalty-points", "points-fidelite"],
    },
    {
      key: "outstanding",
      header: "encours",
      required: false,
      aliases: ["encours-client", "outstanding"],
    },
    {
      key: "debtCount",
      header: "nombre-dettes",
      required: false,
      aliases: ["debts", "nombre-de-dettes", "nombre-dettes"],
    },
    {
      key: "debtLevel",
      header: "statut-dette",
      required: false,
      aliases: ["level", "statut", "statut-dette"],
    },
    {
      key: "createdAt",
      header: "cree-le",
      required: false,
      aliases: ["created-at", "date-creation", "cree-le"],
    },
  ];

/**
 * Colonnes du carnet clients CSV **ignorées** à l'import — **liste fermée**.
 *
 * Elles portent des **états dérivés** (points, encours, nombre de dettes,
 * statut, date de création) : les écrire reviendrait à laisser un tiers
 * modifier un encours ou un solde de fidélité — ce que la règle métier
 * interdit (`D6` et `D2` de `P4.1`).
 */
export const CUSTOMER_CSV_IGNORED_COLUMNS: readonly CustomerCsvColumnKey[] = [
  "loyaltyPoints",
  "outstanding",
  "debtCount",
  "debtLevel",
  "createdAt",
];

/** Clé logique d'une colonne du carnet de dettes CSV. */
export type CustomerDebtCsvColumnKey =
  | "customerName"
  | "customerPhone"
  | "dueDate"
  | "totalAmount"
  | "paidAmount"
  | "remainingAmount"
  | "daysLate"
  | "level"
  | "outstanding"
  | "creditLimit";

/**
 * Colonnes du carnet de dettes CSV, **dans l'ordre canonique**.
 *
 * Le carnet de dettes est **en lecture seule** : ce fichier est un **export**
 * et n'a **aucune** contrepartie d'import — une dette ne se modifie que par
 * le formulaire et par les flux de caisse (`FCT-703`, `FCT-704`).
 */
export const CUSTOMER_DEBT_CSV_COLUMNS: readonly CsvColumnDefinition<CustomerDebtCsvColumnKey>[] =
  [
    {
      key: "customerName",
      header: "client",
      required: true,
      aliases: ["name", "nom", "nom-client"],
    },
    {
      key: "customerPhone",
      header: "telephone",
      required: true,
      aliases: ["phone", "tel", "telephone-client"],
    },
    {
      key: "dueDate",
      header: "echeance",
      required: true,
      aliases: ["due-date", "echeance", "date-echeance"],
    },
    {
      key: "totalAmount",
      header: "montant-total",
      required: true,
      aliases: ["total-amount", "montant", "total"],
    },
    {
      key: "paidAmount",
      header: "montant-regle",
      required: false,
      aliases: ["paid-amount", "regle", "montant-paye"],
    },
    {
      key: "remainingAmount",
      header: "reste-du",
      required: true,
      aliases: ["remaining-amount", "reste", "solde-du"],
    },
    {
      key: "daysLate",
      header: "jours-retard",
      required: false,
      aliases: ["days-late", "retard"],
    },
    {
      key: "level",
      header: "statut",
      required: true,
      aliases: ["status", "niveau", "statut-dette"],
    },
    {
      key: "outstanding",
      header: "encours-client",
      required: false,
      aliases: ["outstanding", "encours"],
    },
    {
      key: "creditLimit",
      header: "plafond-credit",
      required: false,
      aliases: ["credit-limit", "plafond", "limite-credit"],
    },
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
export const CUSTOMER_CSV_MAX_BYTES = 200 * 1024;

/**
 * Nombre maximal de **lignes de données** importables — **5 000**.
 *
 * L'import s'exécute dans **une seule transaction** (`RG-001`) : le nombre de
 * lignes est borné pour que la transaction reste courte et lisible.
 */
export const CUSTOMER_CSV_MAX_LINES = 5000;

/**
 * Langue préférée appliquée à une **création** dont le fichier ne nomme pas la
 * langue.
 *
 * Le projet est **francais** par défaut (`AGENTS.md` § 3) : une création
 * sans langue porte donc `FR`.
 */
export const CUSTOMER_CSV_DEFAULT_LANG = "FR";

/** Code d'erreur **appliqué au fichier** importé. */
export type CustomerCsvFileErrorCode =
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
 * Les codes du formulaire client (`CustomerErrorCode`) sont **repris tels
 * quels** : l'import ne passe pas par une validation plus laxiste que celle
 * du formulaire (`FCT-701`).
 */
export type CustomerCsvLineErrorCode =
  /** La ligne ne porte pas le même nombre de champs que l'en-tête. */
  | "invalid-format"
  /** Le nom du client est vide ou hors borne. */
  | "invalid-name"
  /** Le quartier saisi est trop long. */
  | "invalid-address"
  /** Le téléphone saisi n'est pas un numéro camerounais. */
  | "invalid-phone"
  /** Le même téléphone apparaît deux fois dans le fichier. */
  | "duplicate-phone"
  /** La langue préférée saisie n'est pas `FR` ou `EN`. */
  | "invalid-language"
  /** Le plafond de crédit saisi est invalide. */
  | "invalid-credit-limit";

/** Correspondance code d'erreur de fichier → clé de traduction (`customers`). */
export const CUSTOMER_CSV_FILE_ERROR_KEYS = {
  "file-too-large": "csv.errors.fileTooLarge",
  "too-many-lines": "csv.errors.tooManyLines",
  "empty-file": "csv.errors.emptyFile",
  "missing-column": "csv.errors.missingColumn",
  "invalid-file": "csv.errors.invalidFile",
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  unknown: "errors.unknown",
} as const satisfies Record<CustomerCsvFileErrorCode, string>;

/**
 * Correspondance code d'erreur de ligne → clé de traduction (`customers`).
 *
 * Les codes du formulaire client pointent vers leurs propres libellés
 * (`customers.errors.*`) : l'import et la saisie manuelle parlent donc **la
 * même langue**.
 */
export const CUSTOMER_CSV_LINE_ERROR_KEYS = {
  "invalid-format": "csv.errors.invalidFormat",
  "invalid-name": "errors.invalidName",
  "invalid-address": "errors.invalidAddress",
  "invalid-phone": "errors.invalidPhone",
  "duplicate-phone": "errors.duplicatePhone",
  "invalid-language": "errors.invalidLanguage",
  "invalid-credit-limit": "errors.invalidCreditLimit",
} as const satisfies Record<CustomerCsvLineErrorCode, string>;

/** État d'une ligne du fichier analysé. */
export type CustomerImportLineStatus = "created" | "updated" | "rejected";

/** Rapport d'une ligne de fichier. */
export interface CustomerImportLineReport {
  /** Numéro de la ligne dans le fichier (la ligne 1 est l'en-tête). */
  readonly line: number;
  /** Nom du client lu dans le fichier (tel que saisi). */
  readonly name: string;
  /** Téléphone lu dans le fichier, **normalisé** (`null` si illisible). */
  readonly phone: string | null;
  /** État de la ligne. */
  readonly status: CustomerImportLineStatus;
  /** Motif du refus (`null` si la ligne est acceptée). */
  readonly reason: CustomerCsvLineErrorCode | null;
}

/** Récapitulatif de l'analyse d'un fichier. */
export interface CustomerImportSummary {
  /** Nombre de lignes analysées. */
  readonly total: number;
  /** Nombre de lignes qui créent un client. */
  readonly created: number;
  /** Nombre de lignes qui mettent à jour un client. */
  readonly updated: number;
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
export interface CustomerImportReport {
  /** Récapitulatif chiffré. */
  readonly summary: CustomerImportSummary;
  /** Rapport ligne par ligne. */
  readonly lines: readonly CustomerImportLineReport[];
}

/**
 * Résultat d'une Server Action d'import / d'analyse du carnet clients.
 *
 * Le rapport est **sérialisable** : il ne porte que des chaînes, des nombres
 * et des booléens — aucun `Decimal`, aucun identifiant technique.
 */
export interface CustomerCsvImportActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: CustomerCsvFileErrorCode | null;
  /** Rapport ligne par ligne (`null` si le fichier entier est refusé). */
  readonly report: CustomerImportReport | null;
  /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
  readonly missingColumns: readonly string[];
}

/**
 * Résultat de la résolution des colonnes d'un fichier CSV de clients.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | toutes les colonnes obligatoires sont présentes |
 * | `ok: false` | des colonnes obligatoires manquent |
 */
export type CustomerCsvMappingResult =
  | {
      readonly ok: true;
      /** Index de chaque colonne reconnue, dans l'ordre du fichier. */
      readonly indexes: ReadonlyMap<CustomerCsvColumnKey, number>;
    }
  | {
      readonly ok: false;
      /** En-têtes canoniques des colonnes obligatoires manquantes. */
      readonly missing: readonly string[];
    };

/**
 * Résultat de la lecture d'un fichier CSV de clients.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | en-têtes et lignes de données lus |
 * | `ok: false` | le fichier est mal formé ou vide |
 */
export type CustomerCsvParseResult =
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
      readonly code: CustomerCsvFileErrorCode;
    };

/**
 * Associe les en-têtes lus aux colonnes du carnet clients.
 *
 * @param headers En-têtes lus dans la première ligne du fichier.
 * @returns La correspondance, ou la liste des colonnes obligatoires
 *          manquantes.
 */
export function resolveCustomerCsvMapping(
  headers: readonly string[],
): CustomerCsvMappingResult {
  const mapping = resolveCsvMapping(headers, CUSTOMER_CSV_COLUMNS);

  if (!mapping.ok) {
    return { ok: false, missing: mapping.missing };
  }

  return { ok: true, indexes: mapping.indexes };
}

/**
 * Lit un fichier CSV de clients : en-têtes et lignes de données.
 *
 * Les **lignes vides** sont ignorées : un saut de ligne final ne produit
 * donc pas une ligne de données fantôme.
 *
 * @param text Contenu du fichier.
 * @returns Les en-têtes et les lignes, ou le motif du refus.
 */
export function parseCustomerCsv(text: string): CustomerCsvParseResult {
  const parsed = parseCsvFile(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code };
  }

  return { ok: true, headers: parsed.headers, rows: parsed.rows };
}

/**
 * Construit le **document CSV** du carnet clients à partir de ses lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildCustomerCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    CUSTOMER_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}

/**
 * Construit le **document CSV** du carnet de dettes à partir de ses lignes.
 *
 * @param rows Lignes de données (dans l'ordre des colonnes canoniques).
 * @returns Le contenu du fichier (BOM UTF-8, séparateur point-virgule, CRLF).
 */
export function buildCustomerDebtCsvDocument(
  rows: readonly (readonly string[])[],
): string {
  return buildCsvDocument(
    CUSTOMER_DEBT_CSV_COLUMNS.map((column) => column.header),
    rows,
  );
}
