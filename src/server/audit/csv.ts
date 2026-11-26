import {
  buildCsvDocument,
  buildCsvFileName,
  CSV_CURRENCY,
  formatCsvAmount,
  type CsvFile,
  type CsvTranslator,
} from "@/lib/audit-csv";
import {
  formatCameroonDateTime,
  type AuditAnomalyReport,
  type AuditEntryView,
} from "@/lib/audit-types";

/**
 * Construction des **exports CSV** du journal d'audit et du rapport
 * d'anomalies — `FCT-804`, `SEC-04`, `RG-029`, décision `D9` de
 * l'architecte (sous-lot `P4.4`).
 *
 * ## Les fichiers sont produits **côté serveur** (`D9`)
 *
 * Ce module ne fait que **composer** le contenu : la Server Action
 * (`src/server/audit/actions.ts`) l'appelle, puis le client télécharge le
 * résultat. Aucun composant client ne connaît le format du fichier.
 *
 * ## Les libellés sont **traduits** (`I18N-03`)
 *
 * Les en-têtes et les libellés de ligne passent par un **traducteur**
 * injecté : la construction reste ainsi **pure** (testable sans contexte de
 * requête) et le rapport parle la langue de l'interface.
 *
 * ## Le journal exporté respecte **exactement** les filtres actifs (`D9`)
 *
 * Les entrées exportées sont celles que le serveur a lues : le fichier ne
 * peut donc pas contenir une entrée que l'écran ne montrait pas.
 */

/**
 * Compose le **CSV du journal d'audit filtré** — `FCT-805`, `D9`.
 *
 * ## Les colonnes
 *
 * `date` · `utilisateur` · `action` · `detail`
 *
 * Le détail est le contenu **brut** de l'entrée : il est déjà une **liste
 * blanche** (`SEC-01`, `D14`) — ni PIN, ni mot de passe, ni hash. Comme il
 * contient des guillemets et des points-virgules, il est **échappé** selon
 * RFC 4180 : le fichier reste relisible par n'importe quel tableur.
 *
 * @param params Entrées exportées, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildAuditJournalCsv(params: {
  /** Entrées du journal, **déjà filtrées** par le serveur. */
  readonly entries: readonly AuditEntryView[];
  /** Traducteur des libellés (namespace `audit`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const headers = [
    params.t("csv.headers.date"),
    params.t("csv.headers.user"),
    params.t("csv.headers.action"),
    params.t("csv.headers.details"),
  ];

  const rows = params.entries.map((entry) => [
    formatCameroonDateTime(new Date(entry.createdAt)),
    entry.userName,
    entry.action,
    entry.details,
  ]);

  return {
    filename: buildCsvFileName("journal-audit", params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}

/**
 * Compose le **CSV du rapport d'anomalies** — `SEC-04`, `D9`.
 *
 * ## Les colonnes
 *
 * `famille` · `utilisateur` · `date` · `libellé` · `montant` · `devise` ·
 * `quantité` · `détail`
 *
 * Les trois familles du rapport (`D8`) figurent dans le **même** fichier :
 * le gérant lit ainsi les écarts de caisse, les annulations et les remises
 * excessives dans un seul export.
 *
 * @param params Rapport d'anomalies, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildAnomalyReportCsv(params: {
  /** Rapport hebdomadaire des anomalies. */
  readonly report: AuditAnomalyReport;
  /** Traducteur des libellés (namespace `audit`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const headers = [
    params.t("csv.headers.family"),
    params.t("csv.headers.user"),
    params.t("csv.headers.date"),
    params.t("csv.headers.label"),
    params.t("csv.headers.amount"),
    params.t("csv.headers.currency"),
    params.t("csv.headers.quantity"),
    params.t("csv.headers.details"),
  ];

  const rows: string[][] = [];

  for (const difference of params.report.cashDifferences) {
    rows.push([
      params.t("csv.families.cashDifference"),
      difference.cashierName,
      difference.date,
      difference.registerName,
      formatCsvAmount(difference.difference),
      CSV_CURRENCY,
      "",
      params.t("csv.details.cashDifference", {
        expected:
          difference.expectedCash === null
            ? "—"
            : formatCsvAmount(difference.expectedCash),
        actual:
          difference.actualCash === null
            ? "—"
            : formatCsvAmount(difference.actualCash),
      }),
    ]);
  }

  for (const entry of params.report.cancellations) {
    rows.push([
      params.t("csv.families.cancellation"),
      entry.userName,
      "",
      params.t("csv.labels.cancellations"),
      "",
      "",
      String(entry.count),
      params.t(
        entry.isFrequent ? "csv.details.frequent" : "csv.details.belowThreshold",
        { threshold: params.report.threshold },
      ),
    ]);
  }

  for (const entry of params.report.excessiveDiscounts) {
    rows.push([
      params.t("csv.families.discount"),
      entry.userName,
      "",
      params.t("csv.labels.discounts"),
      "",
      "",
      String(entry.count),
      params.t(
        entry.isFrequent ? "csv.details.frequent" : "csv.details.belowThreshold",
        { threshold: params.report.threshold },
      ),
    ]);
  }

  return {
    filename: buildCsvFileName("anomalies", params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}
