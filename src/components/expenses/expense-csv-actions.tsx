"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { ExpenseImportDialog } from "@/components/expenses/expense-import-dialog";
import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import {
  analyseExpenseCsvAction,
  applyExpenseCsvAction,
  exportExpenseRegisterCsvAction,
} from "@/server/expenses/actions";

/**
 * Gestes **CSV** et **impression** du **registre des dépenses** — `FCT-806`,
 * `FCT-801`.
 *
 * ## Les gestes sont **secondaires**
 *
 * « Enregistrer la dépense » reste l'**action primaire** de l'écran
 * (`CDC v2.32` § 4.3) : les gestes d'export, d'import et d'impression sont des
 * actions **secondaires** (`outline`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * « Imprimer le registre » ouvre la **vue d'impression** dédiée
 * (`/admin/expenses/print`) : c'est cette vue qui porte la feuille
 * `print-sheet` et le bouton d'impression (`print:hidden`). Aucune
 * bibliothèque PDF n'est introduite.
 *
 * ## L'import est un parcours en **deux temps** (`D7`)
 *
 * Analyse **sans rien écrire** (rapport ligne par ligne + motif du refus),
 * puis application confirmée en **une seule transaction** (`RG-001`) avec
 * **une** trace `AuditLog` **dans la même transaction** (`SEC-01`).
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/**
 * Gestes CSV et impression du registre des dépenses.
 *
 * @returns La rangée de gestes.
 */
export function ExpenseCsvActions() {
  const t = useTranslations("expenses");

  return (
    <div
      role="group"
      aria-label={t("csv.actionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <CsvExportButton
        label={t("csv.export")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={() => exportExpenseRegisterCsvAction(new FormData())}
      />

      <ExpenseImportDialog
        label={t("csv.import")}
        defaultFileName="registre-depenses.csv"
        analyse={analyseExpenseCsvAction}
        apply={applyExpenseCsvAction}
      />

      <Button variant="outline" asChild>
        <Link href="/admin/expenses/print">
          <Printer aria-hidden="true" />
          {t("csv.print")}
        </Link>
      </Button>
    </div>
  );
}
