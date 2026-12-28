import {
  parseCsvFile,
  resolveCsvMapping,
  type CsvColumnDefinition,
} from "./csv-records";

/**
 * Vocabulaire **partagé** des imports CSV du **référentiel** — `FCT-511`,
 * décisions `D7` et `D8` de l'architecte.
 *
 * ## Ce que le module couvre
 *
 * Le référentiel de l'application est composé de deux familles de données :
 *
 * - les **catégories** de produits (`Category`) — domaine **stock** ;
 * - les **fournisseurs** (`Supplier`) — domaine **achats**.
 *
 * Les deux familles partagent le **même parcours** d'import (décision `D7`) :
 * analyse **sans écriture** (rapport ligne par ligne + motif du refus), puis
 * application confirmée en **une seule transaction** (`RG-001`) avec **une**
 * trace `AuditLog` **dans la même transaction** (`SEC-01`). Elles partagent
 * donc le même **vocabulaire** : mêmes codes d'erreur, même forme de rapport,
 * mêmes bornes.
 *
 * ## Pourquoi le module vit dans `src/server/stock/`
 *
 * `src/lib/**` est le dépôt de `p1-socle` : ce vocabulaire ne peut donc pas y
 * vivre. Il est placé dans l'arbre serveur — comme le vocabulaire du
 * catalogue produit (`src/server/stock/product-csv.ts`), que l'interface
 * importe déjà — et il reste **pur** : aucune base, aucun `next/*`.
 *
 * ## Ce que l'import **ne fait pas** (`D8`)
 *
 * - il ne crée **aucun référentiel** : un nom inconnu **refuse** la ligne ;
 * - il n'écrit **aucun mouvement de stock** ;
 * - il ne modifie **aucune** dette existante.
 */

/**
 * Taille maximale du fichier CSV importé — **200 Kio**.
 *
 * La borne de traitement des Server Actions du projet est
 * `experimental.serverActions.bodySizeLimit = "256kb"` (`next.config.mjs`) :
 * elle borne le **corps entier** de la requête. Un fichier de 200 Kio laisse
 * donc au formulaire une marge réelle sous la borne du framework, et l'analyse
 * **refuse** un fichier plus volumineux avec un message explicite.
 */
export const REFERENCE_CSV_MAX_BYTES = 200 * 1024;

/**
 * Nombre maximal de **lignes de données** importables — **5 000**.
 *
 * L'import s'exécute dans **une seule transaction** (`RG-001`) : le nombre de
 * lignes est borné pour que la transaction reste courte et lisible.
 */
const REFERENCE_CSV_MAX_LINES = 5000;

/**
 * Code d'erreur **appliqué au fichier** importé.
 */
export type ReferenceCsvFileErrorCode =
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
 * Les codes sont **communs** aux deux familles du référentiel : une ligne
 * refusée l'est toujours pour l'une de ces raisons, quel que soit le
 * référentiel visé.
 */
export type ReferenceCsvLineErrorCode =
  /** La ligne ne porte pas le même nombre de champs que l'en-tête. */
  | "invalid-format"
  /** Le libellé nommé est vide ou trop long. */
  | "invalid-name"
  /** Le téléphone nommé est vide ou invalide. */
  | "invalid-phone"
  /** La couleur nommée n'est pas un code hexadécimal exploitable. */
  | "invalid-color"
  /** Le même nom apparaît **deux fois** dans le fichier. */
  | "duplicate-name"
  /** Le nom correspond à **deux** référentiels distincts : la ligne est ambiguë. */
  | "ambiguous-name";

/** État d'une ligne de fichier importé. */
export type ReferenceImportLineStatus = "created" | "updated" | "rejected";

/** Rapport d'une ligne de fichier importé. */
export interface ReferenceImportLineReport {
  /** Numéro de la ligne dans le fichier (la ligne 1 est l'en-tête). */
  readonly line: number;
  /** Libellé du référentiel lu dans le fichier (tel que saisi). */
  readonly label: string;
  /** État de la ligne. */
  readonly status: ReferenceImportLineStatus;
  /** Motif du refus (`null` si la ligne est acceptée). */
  readonly reason: ReferenceCsvLineErrorCode | null;
}

/** Récapitulatif de l'analyse d'un fichier. */
export interface ReferenceImportSummary {
  /** Nombre de lignes analysées. */
  readonly total: number;
  /** Nombre de lignes qui créent un référentiel. */
  readonly created: number;
  /** Nombre de lignes qui mettent à jour un référentiel. */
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
export interface ReferenceImportReport {
  /** Récapitulatif chiffré. */
  readonly summary: ReferenceImportSummary;
  /** Rapport ligne par ligne. */
  readonly lines: readonly ReferenceImportLineReport[];
}

/**
 * Résultat d'une Server Action d'import / d'analyse du référentiel.
 *
 * Le rapport est **sérialisable** : il ne porte que des chaînes, des nombres
 * et des booléens — aucun `Decimal`, aucun identifiant technique.
 */
export interface ReferenceImportActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: ReferenceCsvFileErrorCode | null;
  /** Rapport ligne par ligne (`null` si le fichier entier est refusé). */
  readonly report: ReferenceImportReport | null;
  /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
  readonly missingColumns: readonly string[];
}

/**
 * Normalise un libellé pour une recherche insensible à la casse et aux
 * espaces superflus.
 *
 * @param value Libellé lu.
 * @returns Le libellé normalisé.
 */
export function normaliseReferenceLabel(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Lit la cellule d'une colonne dans une ligne.
 *
 * @param cells Ligne lue dans le fichier.
 * @param indexes Index des colonnes reconnues.
 * @param key Colonne recherchée.
 * @returns La cellule (chaîne vide si la colonne est absente).
 */
export function readReferenceCell(
  cells: readonly string[],
  indexes: ReadonlyMap<string, number>,
  key: string,
): string {
  const index = indexes.get(key);

  if (index === undefined) {
    return "";
  }

  return cells[index] ?? "";
}

/**
 * Résultat de l'analyse d'un fichier d'import du référentiel.
 *
 * @typeParam P Type de la charge utile prête à être écrite.
 */
export type ReferenceAnalysisResult<P> =
  | {
      readonly ok: true;
      /** Rapport ligne par ligne. */
      readonly report: ReferenceImportReport;
      /** Données prêtes à être écrites (une par ligne acceptée). */
      readonly payloads: readonly P[];
    }
  | {
      readonly ok: false;
      /** Motif du refus du fichier entier. */
      readonly code: ReferenceCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Résultat de la **lecture** d'un fichier d'import du référentiel.
 */
export type ReferenceFileRead<K extends string> =
  | {
      readonly ok: true;
      /** En-têtes lus dans la première ligne du fichier. */
      readonly headers: readonly string[];
      /** Lignes de données, sans la ligne d'en-tête. */
      readonly rows: readonly (readonly string[])[];
      /** Index de chaque colonne reconnue, dans l'ordre du fichier. */
      readonly indexes: ReadonlyMap<K, number>;
    }
  | {
      readonly ok: false;
      /** Motif du refus du fichier entier. */
      readonly code: ReferenceCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Lit un fichier d'import du référentiel — **sans écrire**.
 *
 * Les contrôles de **fichier** sont communs aux deux familles du
 * référentiel : taille maximale, lisibilité, nombre de lignes, colonnes
 * obligatoires. Seule l'**analyse ligne par ligne** dépend du référentiel
 * visé.
 *
 * @param text Contenu du fichier.
 * @param columns Colonnes attendues, dans l'ordre canonique.
 * @returns La lecture du fichier, ou le motif du refus.
 */
export function readReferenceCsvFile<K extends string>(
  text: string,
  columns: readonly CsvColumnDefinition<K>[],
): ReferenceFileRead<K> {
  if (new TextEncoder().encode(text).length > REFERENCE_CSV_MAX_BYTES) {
    return { ok: false, code: "file-too-large", missingColumns: [] };
  }

  const parsed = parseCsvFile(text);

  if (!parsed.ok) {
    return { ok: false, code: parsed.code, missingColumns: [] };
  }

  if (parsed.rows.length > REFERENCE_CSV_MAX_LINES) {
    return { ok: false, code: "too-many-lines", missingColumns: [] };
  }

  const mapping = resolveCsvMapping(parsed.headers, columns);

  if (!mapping.ok) {
    return {
      ok: false,
      code: "missing-column",
      missingColumns: mapping.missing,
    };
  }

  return {
    ok: true,
    headers: parsed.headers,
    rows: parsed.rows,
    indexes: mapping.indexes,
  };
}

/**
 * Auteur d'un import du référentiel.
 */
export interface ReferenceImportActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Résultat de l'**application** d'un fichier d'import.
 *
 * | Variante | Signification |
 * | :--- | :--- |
 * | `ok: true` | les lignes valides ont été écrites |
 * | `ok: false` | le fichier entier a été refusé |
 */
export type ReferenceApplyResult =
  | {
      readonly ok: true;
      /** Rapport final (les lignes refusées y restent listées). */
      readonly report: ReferenceImportReport;
    }
  | {
      readonly ok: false;
      /** Motif du refus. */
      readonly code: ReferenceCsvFileErrorCode;
      /** Colonnes obligatoires manquantes (`[]` si le motif est autre). */
      readonly missingColumns: readonly string[];
    };

/**
 * Refus **interne** d'un import : il est levé **dans** la transaction, de
 * sorte que son traitement provoque le **rollback** intégral (`RG-001`).
 */
export class ReferenceImportRefused extends Error {
  /**
   * @param code Motif du refus.
   * @param missingColumns Colonnes obligatoires manquantes.
   */
  constructor(
    readonly code: ReferenceCsvFileErrorCode,
    readonly missingColumns: readonly string[] = [],
  ) {
    super(code);
    this.name = "ReferenceImportRefused";
  }
}
