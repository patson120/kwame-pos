"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import type { MovementQueryState } from "@/lib/movement-query";
import { exportStockMovementsCsvAction } from "@/server/stock/actions";

/**
 * Gestes d'**export CSV** et d'**impression** de l'historique des
 * mouvements — `FCT-510`, `FCT-506`.
 *
 * ## L'export reprend **exactement** les filtres de l'écran
 *
 * Le bouton d'export transmet à la Server Action les **mêmes** filtres que
 * ceux affichés (produit, recherche, type, période) : le fichier produit porte
 * donc le même périmètre que l'historique lu à l'écran. La vue d'impression
 * porte les mêmes filtres, dans son **URL** : les deux sorties sont
 * partageables.
 *
 * ## L'export est **une lecture** (`D5`)
 *
 * Aucune écriture n'est produite : ni ligne, ni mouvement, ni trace de
 * journal.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/** Propriétés de la rangée de gestes de l'historique. */
export interface StockHistoryActionsProps {
  /** État de recherche courant (issu de l'URL). */
  readonly state: MovementQueryState;
}

/**
 * Construit l'URL de la **vue d'impression** de l'historique.
 *
 * Les paramètres sont ceux de l'écran : la vue d'impression est donc
 * partageable, et porte le même périmètre que l'historique affiché.
 *
 * @param state État de recherche courant.
 * @returns L'URL de la vue d'impression.
 */
function buildPrintHref(state: MovementQueryState): string {
  const params = new URLSearchParams();

  if (state.productId !== null) {
    params.set("product", state.productId);
  }

  if (state.search.length > 0) {
    params.set("q", state.search);
  }

  if (state.type !== null) {
    params.set("type", state.type);
  }

  if (state.from !== null) {
    params.set("from", state.from);
  }

  if (state.to !== null) {
    params.set("to", state.to);
  }

  const query = params.toString();

  return query.length > 0
    ? `/inventory/movements/print?${query}`
    : "/inventory/movements/print";
}

/**
 * Rangée des gestes de l'historique des mouvements.
 *
 * @param props Propriétés de la rangée.
 * @returns La rangée de gestes.
 */
export function StockHistoryActions({ state }: StockHistoryActionsProps) {
  const t = useTranslations("movements");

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
        onExport={() => {
          const formData = new FormData();

          formData.set("product", state.productId ?? "");
          formData.set("q", state.search);
          formData.set("type", state.type ?? "");
          formData.set("from", state.from ?? "");
          formData.set("to", state.to ?? "");

          return exportStockMovementsCsvAction(formData);
        }}
      />

      <Button variant="outline" asChild>
        <Link href={buildPrintHref(state)}>
          <Printer aria-hidden="true" />
          {t("print.printButton")}
        </Link>
      </Button>
    </div>
  );
}
