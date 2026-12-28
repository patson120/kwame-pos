import {
  buildCsvDocument,
  buildCsvFileName,
  CSV_CURRENCY,
  formatCsvAmount,
  type CsvFile,
  type CsvTranslator,
} from "@/lib/audit-csv";
import { formatCameroonDateTime } from "@/lib/audit-types";

import {
  salesJournalPaymentMethodLabelKey,
  salesJournalStatusLabelKey,
  type SalesJournalRow,
} from "./sales-journal-domain";

/**
 * Construction de l'**export CSV** du journal des ventes — `FCT-312`,
 * `RG-029`, décision `D4` de l'architecte.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * Ce module ne fait que **composer** le contenu : la Server Action
 * (`src/server/sales/sales-journal-actions.ts`) l'appelle, puis le client
 * télécharge le résultat. Aucun composant client ne connaît le format du
 * fichier.
 *
 * ## Le format est celui du **projet** (`D4`)
 *
 * Séparateur `;`, BOM UTF-8, fins de ligne `CRLF`, valeurs échappées
 * (RFC 4180), montants **sans décimales** et devise en colonne séparée.
 * Le vocabulaire vient de `src/lib/audit-csv.ts` — **lecture seule** : il
 * n'est ni réécrit, ni dupliqué.
 *
 * ## Les libellés sont **traduits** (`I18N-03`)
 *
 * Les en-têtes, les statuts et les modes de paiement passent par un
 * **traducteur** injecté : la construction reste **pure** (testable sans
 * contexte de requête) et le rapport parle la langue de l'interface.
 *
 * ## L'export est **une lecture** (`D5`)
 *
 * Il ne produit **aucune** trace d'audit : consulter le journal n'est pas un
 * événement métier.
 */

/**
 * Compose le **CSV du journal des ventes filtré** — `FCT-312`, `D4`.
 *
 * ## Les colonnes
 *
 * `reçu` · `date` · `caisse` · `caissier` · `client` · `montant` ·
 * `devise` · `mode de paiement` · `statut`
 *
 * Le montant est celui de `Sale.totalAmount` — **exactement** la valeur qui
 * entre dans le chiffre d'affaires du tableau de bord et du Rapport Z
 * (`RG-029`) : le journal ne recalcule rien.
 *
 * @param params Ventes exportées, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildSalesJournalCsv(params: {
  /** Ventes du journal, **déjà filtrées** par le serveur. */
  readonly rows: readonly SalesJournalRow[];
  /** Traducteur des libellés (namespace `pos.report.sales`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const headers = [
    params.t("csv.headers.invoiceNo"),
    params.t("csv.headers.occurredAt"),
    params.t("csv.headers.register"),
    params.t("csv.headers.cashier"),
    params.t("csv.headers.customer"),
    params.t("csv.headers.total"),
    params.t("csv.headers.currency"),
    params.t("csv.headers.payment"),
    params.t("csv.headers.status"),
  ];

  const rows = params.rows.map((row) => [
    row.invoiceNo,
    formatCameroonDateTime(new Date(row.occurredAt)),
    row.registerName,
    row.cashierName,
    row.customerName ?? "",
    formatCsvAmount(row.totalAmount),
    CSV_CURRENCY,
    params.t(salesJournalPaymentMethodLabelKey(row.paymentMethod)),
    params.t(salesJournalStatusLabelKey(row.status)),
  ]);

  return {
    filename: buildCsvFileName("journal-ventes", params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}
