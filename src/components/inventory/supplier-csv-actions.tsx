"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { ReferenceCsvImportDialog } from "@/components/inventory/reference-csv-import-dialog";
import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import {
  analyseSupplierCsvAction,
  applySupplierCsvAction,
  exportPurchaseOrdersCsvAction,
  exportSupplierDebtsCsvAction,
  exportSuppliersCsvAction,
} from "@/server/purchase/actions";

/**
 * Gestes **CSV** et d'**impression** du module **achats** — `FCT-511`
 * (import des fournisseurs), `FCT-604` (exports et impression), `FCT-601`,
 * `FCT-602`, `FCT-603`, `RG-030`.
 *
 * ## Les exports sont des **lectures** (`D5`)
 *
 * - l'export des **fournisseurs** produit le fichier **réimportable** du
 *   référentiel (`FCT-511`) ;
 * - l'export des **bons de commande** produit **une ligne par ligne de bon** ;
 * - l'export des **dettes** produit le **grand livre** des dettes
 *   fournisseurs — aucune donnée du modèle `Debt` (dettes **clients**) n'y
 *   figure : les deux dettes sont distinctes par construction (`RG-030`).
 *
 * ## La dette n'est **jamais** importée (`FCT-603`, `RG-030`)
 *
 * La colonne « solde impayé » du fichier fournisseurs est **ignorée** à
 * l'import, et le rapport le dit : une dette ne se modifie que par le
 * formulaire fournisseur et par les bons de commande.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/**
 * Rangée des gestes CSV et d'impression des achats.
 *
 * @returns La rangée de gestes.
 */
export function SupplierCsvActions() {
  const t = useTranslations("suppliers");

  return (
    <div
      role="group"
      aria-label={t("csv.actionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <CsvExportButton
        label={t("csv.exportSuppliers")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={exportSuppliersCsvAction}
      />

      <CsvExportButton
        label={t("csv.exportOrders")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={exportPurchaseOrdersCsvAction}
      />

      <CsvExportButton
        label={t("csv.exportDebts")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={exportSupplierDebtsCsvAction}
      />

      <ReferenceCsvImportDialog
        label={t("csv.importSuppliers")}
        defaultFileName="fournisseurs.csv"
        ignoredNote={t("csv.balanceIgnored")}
        analyse={analyseSupplierCsvAction}
        apply={applySupplierCsvAction}
      />

      <Button variant="outline" asChild>
        <Link href="/suppliers/print">
          <Printer aria-hidden="true" />
          {t("print.printButton")}
        </Link>
      </Button>
    </div>
  );
}
