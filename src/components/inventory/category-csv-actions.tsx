"use client";

import { useTranslations } from "next-intl";

import { ReferenceCsvImportDialog } from "@/components/inventory/reference-csv-import-dialog";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import {
  analyseCategoryCsvAction,
  applyCategoryCsvAction,
  exportCategoriesCsvAction,
} from "@/server/stock/actions";

/**
 * Gestes **CSV** des **catégories** de produits — `FCT-511`, `FCT-502`.
 *
 * ## Le parcours d'import est en **deux temps** (`D7`)
 *
 * 1. **Analyse** : le fichier est lu **sans rien écrire** ; l'écran affiche
 *    le rapport ligne par ligne (créée / mise à jour / refusée + **motif**) ;
 * 2. **Application** : le gérant **confirme** ; les lignes valides sont
 *    écrites **en une seule transaction** (`RG-001`) avec **une** trace
 *    `AuditLog` **dans cette transaction** (`SEC-01`).
 *
 * ## L'import **ne crée aucun référentiel** (`D8`)
 *
 * L'import porte sur les **catégories** : il les crée ou les met à jour
 * **par nom**. Il ne crée en revanche **ni fournisseur**, **ni produit**, et
 * n'écrit **aucun mouvement de stock** : le stock entre par un mouvement
 * (`FCT-504`, `FCT-505`).
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/**
 * Rangée des gestes CSV des catégories.
 *
 * @returns La rangée de gestes.
 */
export function CategoryCsvActions() {
  const t = useTranslations("products");

  return (
    <div
      role="group"
      aria-label={t("csv.categoriesActionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <CsvExportButton
        label={t("csv.categoriesExport")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.categoriesExportFailed")}
        onExport={exportCategoriesCsvAction}
      />

      <ReferenceCsvImportDialog
        label={t("csv.categoriesImport")}
        defaultFileName="categories.csv"
        ignoredNote={null}
        analyse={analyseCategoryCsvAction}
        apply={applyCategoryCsvAction}
      />
    </div>
  );
}
