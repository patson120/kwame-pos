import {
  buildCsvDocument,
  buildCsvFileName,
  CSV_CURRENCY,
  formatCsvAmount,
  type CsvFile,
  type CsvTranslator,
} from "@/lib/audit-csv";
import {
  LOSS_CAUSE_LABEL_KEYS,
  type AnalyticsDashboard,
} from "@/lib/analytics-types";

/**
 * Construction de l'**export CSV du tableau de bord** — `FCT-804`, `RG-029`,
 * décisions `D9` et `D13` de l'architecte (sous-lot `P4.4`).
 *
 * ## Le rapport exporté est celui **affiché** (`D15`)
 *
 * L'export porte le chiffre d'affaires **jour / semaine / mois** en
 * simultané, les marges du mois, les pertes, les charges, le seuil de
 * rentabilité, le bénéfice net, le top 5 des produits, les dettes et les
 * écarts de caisse — c'est-à-dire **exactement** les cartes du tableau de
 * bord.
 *
 * ## Une **colonne montant**, une **colonne devise** (`D9`)
 *
 * Les montants sont formatés en FCFA sans décimales, séparateur de milliers
 * insécable (`RG-029`) ; la devise occupe la colonne voisine.
 *
 * ## Les dettes clients et fournisseurs restent **séparées** (`RG-030`)
 *
 * Les deux dettes figurent sur **deux lignes distinctes** : le fichier ne
 * les additionne jamais.
 */

/**
 * Compose le **CSV du rapport du tableau de bord** — `FCT-804`, `D9`, `D13`.
 *
 * @param params Tableau de bord affiché, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildDashboardReportCsv(params: {
  /** Tableau de bord agrégé par le serveur. */
  readonly dashboard: AnalyticsDashboard;
  /** Traducteur des libellés (namespace `analytics`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const { dashboard, t } = params;

  const headers = [
    t("csv.headers.section"),
    t("csv.headers.label"),
    t("csv.headers.amount"),
    t("csv.headers.currency"),
    t("csv.headers.quantity"),
    t("csv.headers.details"),
  ];

  const rows: string[][] = [];

  const addMoney = (
    section: string,
    label: string,
    amount: string,
    quantity = "",
    details = "",
  ): void => {
    rows.push([
      section,
      label,
      formatCsvAmount(amount),
      CSV_CURRENCY,
      quantity,
      details,
    ]);
  };

  /*
   * Le chiffre d'affaires des **trois** périodes, en simultané (`D15`).
   */
  addMoney(
    t("csv.sections.revenue"),
    t("revenue.day"),
    dashboard.day.revenue,
    String(dashboard.day.saleCount),
  );
  addMoney(
    t("csv.sections.revenue"),
    t("revenue.week"),
    dashboard.week.revenue,
    String(dashboard.week.saleCount),
  );
  addMoney(
    t("csv.sections.revenue"),
    t("revenue.month"),
    dashboard.month.revenue,
    String(dashboard.month.saleCount),
  );

  /*
   * Les marges du mois (`RG-026`) : chaque terme est exporté séparément,
   * pour que le calcul reste vérifiable par le comptable.
   */
  addMoney(t("csv.sections.margin"), t("revenue.grossMargin"), dashboard.month.grossMargin);
  addMoney(t("csv.sections.margin"), t("revenue.netMargin"), dashboard.month.netMargin);
  addMoney(t("csv.sections.margin"), t("revenue.discount"), dashboard.month.discount);
  addMoney(t("csv.sections.margin"), t("revenue.costOfGoods"), dashboard.month.costOfGoods);

  /*
   * Les pertes par cause (`RG-028`).
   */
  addMoney(t("csv.sections.losses"), t("losses.total"), dashboard.losses.total);

  for (const cause of dashboard.losses.byCause) {
    addMoney(
      t("csv.sections.losses"),
      t(LOSS_CAUSE_LABEL_KEYS[cause.cause]),
      cause.amount,
      String(cause.occurrences),
    );
  }

  addMoney(
    t("csv.sections.losses"),
    t("losses.eneo"),
    dashboard.losses.eneoAmount,
    String(dashboard.losses.eneoOccurrences),
  );

  /*
   * Les charges du mois (`RG-027`) : fixes, variables, autres et total.
   */
  addMoney(t("csv.sections.expenses"), t("expenses.fixed"), dashboard.expenses.fixed);
  addMoney(t("csv.sections.expenses"), t("expenses.variable"), dashboard.expenses.variable);
  addMoney(t("csv.sections.expenses"), t("expenses.other"), dashboard.expenses.other);
  addMoney(t("csv.sections.expenses"), t("expenses.total"), dashboard.expenses.total);

  /*
   * Le seuil de rentabilité (`RG-027`) : « — » quand il est indéfini.
   */
  rows.push([
    t("csv.sections.breakEven"),
    t("breakEven.threshold"),
    dashboard.breakEven.threshold === null
      ? "—"
      : formatCsvAmount(dashboard.breakEven.threshold),
    dashboard.breakEven.threshold === null ? "" : CSV_CURRENCY,
    "",
    dashboard.breakEven.undefinedReason === null
      ? ""
      : t("breakEven.undefined"),
  ]);

  /*
   * Le bénéfice net, terme par terme (`RG-028`).
   */
  addMoney(t("csv.sections.netProfit"), t("netProfit.netMargin"), dashboard.netProfit.netMargin);
  addMoney(t("csv.sections.netProfit"), t("netProfit.losses"), dashboard.netProfit.losses);
  addMoney(t("csv.sections.netProfit"), t("netProfit.expenses"), dashboard.netProfit.expenses);
  addMoney(t("csv.sections.netProfit"), t("netProfit.netProfit"), dashboard.netProfit.netProfit);

  /*
   * Le top 5 produits par marge (`D12` de `P4.3`) : le nom du produit est
   * exporté **tel que stocké** (`I18N-04`).
   */
  for (const product of dashboard.topProducts) {
    addMoney(
      t("csv.sections.topProducts"),
      product.name,
      product.margin,
      product.quantity,
    );
  }

  /*
   * Les dettes clients et fournisseurs : **deux lignes distinctes**
   * (`RG-030`), jamais fusionnées.
   */
  addMoney(
    t("csv.sections.debts"),
    t("debts.customers"),
    dashboard.debts.customerTotal,
    String(dashboard.debts.customerDebtCount),
  );
  addMoney(
    t("csv.sections.debts"),
    t("debts.suppliers"),
    dashboard.debts.supplierTotal,
    String(dashboard.debts.supplierDebtCount),
  );

  /*
   * Les écarts de caisse (`D14` de `P4.3`).
   */
  for (const difference of dashboard.cashDifferences) {
    rows.push([
      t("csv.sections.cash"),
      difference.registerName,
      formatCsvAmount(difference.difference),
      CSV_CURRENCY,
      "",
      t("csv.details.cashDifference", {
        cashier: difference.cashierName,
        date: difference.date,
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

  return {
    filename: buildCsvFileName("tableau-de-bord", params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}
