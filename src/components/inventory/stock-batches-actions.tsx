"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import {
  exportExpiryAlertsCsvAction,
  exportStockBatchesCsvAction,
} from "@/server/stock/actions";

/**
 * Gestes d'**export CSV** et d'**impression** des **lots** et des **alertes
 * de péremption** — `FCT-510`, `RG-005`, `RG-006`, `RG-007`.
 *
 * ## Les deux exports sont des **lectures** (`D5`)
 *
 * - l'export des **lots** porte **tous** les lots, triés par **FEFO** (du
 *   plus proche de la péremption au plus lointain) ;
 * - l'export des **alertes** ne porte que les lots **non soldés** dont la
 *   péremption tombe dans les **30 jours**, et les lots **déjà périmés**,
 *   avec la **suggestion de remise** calculée **côté serveur** (`RG-007`).
 *
 * La vue d'impression réunit les deux tableaux : c'est la feuille que le
 * gérant remplit à l photocopyienne.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/**
 * Rangée des gestes des lots et des alertes de péremption.
 *
 * @returns La rangée de gestes.
 */
export function StockBatchesActions() {
  const t = useTranslations("batches");

  return (
    <div
      role="group"
      aria-label={t("csv.actionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <CsvExportButton
        label={t("csv.exportLots")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={exportStockBatchesCsvAction}
      />

      <CsvExportButton
        label={t("csv.exportAlerts")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={exportExpiryAlertsCsvAction}
      />

      <Button variant="outline" asChild>
        <Link href="/inventory/batches/print">
          <Printer aria-hidden="true" />
          {t("print.printButton")}
        </Link>
      </Button>
    </div>
  );
}
