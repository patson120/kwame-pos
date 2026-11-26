import { formatFCFA } from "@/lib/format";

/**
 * Sérialisation **CSV** des rapports — `FCT-804`, `RG-029`, décision `D9` de
 * l'architecte (sous-lot `P4.4`).
 *
 * Module **pur** : aucune base de données, aucun `next/*`. Il est donc
 * testable unitairement, sans serveur ni navigateur.
 *
 * ## Le format vise **Excel francophone** (`D9`)
 *
 * - **BOM UTF-8** en tête de fichier : sans lui, Excel lit un CSV accentué
 *   en `ANSI` et massacre les libellés français ;
 * - **séparateur `;`** : le séparateur de champs d'Excel francophone (le
 *   `,` y est le séparateur **décimal**) ;
 * - **une ligne par enregistrement**, preceded d'une ligne d'en-têtes.
 *
 * ## L'échappement suit **RFC 4180**
 *
 * Un champ est mis entre guillemets dès qu'il contient le séparateur, un
 * guillemet, un retour chariot ou un retour à la ligne ; un guillemet
 * présent dans le champ est **doublé**. Sans cette règle, un titre de
 * dépense contenant un `;` produirait une ligne **falsifiée** : le
 *_report_ serait illisible, et le montant de la ligne suivante serait
 * attributed au mauvais enregistrement.
 *
 * ## Les montants sont en **deux colonnes** (`D9`, `RG-029`)
 *
 * Le montant est formaté en FCFA **sans décimales**, avec le séparateur de
 * milliers **insécable** (`15 000`) ; la devise occupe une **colonne
 * séparée** (`FCFA`). La colonne « montant » reste ainsi exploitable par un
 * tableur, et la devise reste explicite.
 */

/** Séparateur de champs : point-virgule (Excel francophone) — `D9`. */
export const CSV_SEPARATOR = ";";

/** Marque d'ordre des octets UTF-8 (BOM) en tête de fichier — `D9`. */
export const CSV_BOM = "\uFEFF";

/** Fin de ligne CSV : `CRLF`, conformément à RFC 4180. */
export const CSV_LINE_ENDING = "\r\n";

/** Devise des montants exportés. */
export const CSV_CURRENCY = "FCFA";

/**
 * Traducteur injecté dans les constructeurs de CSV — `(clé, valeurs) =>
 * libellé`.
 *
 * Les libellés sont **traduits** (`I18N-03`), mais la construction du
 * fichier reste **pure** : elle ne dépend d'aucun contexte de requête et
 * reste donc testable unitairement.
 */
export type CsvTranslator = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/** Fichier CSV produit. */
export interface CsvFile {
  /** Nom du fichier téléchargé. */
  readonly filename: string;
  /** Contenu du fichier (BOM UTF-8 inclus). */
  readonly content: string;
}

/**
 * Échappe une valeur de champ CSV — RFC 4180.
 *
 * @param value Valeur brute.
 * @returns La valeur échappée (guillemets ajoutés si nécessaire).
 */
export function escapeCsvValue(value: string): string {
  const needsQuotes =
    value.includes(CSV_SEPARATOR) ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r");

  if (!needsQuotes) {
    return value;
  }

  return `"${value.replaceAll('"', '""')}"`;
}

/**
 * Construit une **ligne** de CSV.
 *
 * @param values Valeurs des colonnes, dans l'ordre des en-têtes.
 * @returns La ligne (sans fin de ligne).
 */
export function buildCsvRow(values: readonly string[]): string {
  return values.map((value) => escapeCsvValue(value)).join(CSV_SEPARATOR);
}

/**
 * Construit un **document** CSV complet — BOM, en-têtes, lignes.
 *
 * @param headers En-têtes de colonnes.
 * @param rows Lignes de données (une par enregistrement).
 * @returns Le contenu du fichier.
 */
export function buildCsvDocument(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  const lines = [buildCsvRow(headers), ...rows.map((row) => buildCsvRow(row))];

  return `${CSV_BOM}${lines.join(CSV_LINE_ENDING)}${CSV_LINE_ENDING}`;
}

/**
 * Formate un montant pour une colonne « montant » — `RG-029`.
 *
 * Le format est celui de `formatFCFA()` : FCFA **sans décimales**, séparateur
 * de milliers **insécable** (`15 000`). La devise n'est **pas** ajoutée : elle
 * occupe la colonne voisine (`D9`).
 *
 * @param value Chaîne décimale exacte (`"1250.00"`).
 * @returns Le montant formaté (`"1 250"`).
 */
export function formatCsvAmount(value: string): string {
  return formatFCFA(value, { withCurrency: false });
}

/**
 * Construit le **nom de fichier** d'un export — `D9`.
 *
 * Le nom est normalisé : `kwame-<rapport>-<AAAA-MM-JJ>.csv`. Le rapport est
 * un **slug** (minuscules, chiffres, tirets) : aucun caractère d'URL ni
 * d'espace ne peut donc s'y glisser.
 *
 * @param report Slug du rapport (`tableau-de-bord`, `journal-audit`, …).
 * @param civilDate Date civile de référence (`AAAA-MM-JJ`).
 * @returns Le nom de fichier.
 */
export function buildCsvFileName(report: string, civilDate: string): string {
  const slug = report
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return `kwame-${slug}-${civilDate}.csv`;
}
