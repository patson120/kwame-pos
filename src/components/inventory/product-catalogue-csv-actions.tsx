"use client";

import { useTranslations } from "next-intl";

import { ProductCatalogueExportButton } from "@/components/inventory/product-catalogue-export-button";
import { ProductCatalogueImportDialog } from "@/components/inventory/product-catalogue-import-dialog";

/**
 * Rangée des gestes **CSV** du catalogue produit — `FCT-508`, `FCT-509`.
 *
 * ## Deux gestes **secondaires**
 *
 * « Exporter le catalogue (CSV) » et « Importer un catalogue (CSV) » sont
 * portés par une **rangée d'actions secondaires** (`outline`), placée
 * au-dessus des filtres du catalogue. L'action **primaire** de l'écran reste
 * « Nouveau produit » (`CDC v2.32` § 4.3 : une seule action primaire par
 * écran).
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les deux gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit) : un lecteur d'écran annonce « Import et export CSV du catalogue »
 * avant d'énoncer les deux gestes.
 */
export function ProductCatalogueCsvActions() {
  const t = useTranslations("products");

  return (
    <div
      role="group"
      aria-label={t("csv.actionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <ProductCatalogueExportButton />
      <ProductCatalogueImportDialog />
    </div>
  );
}
