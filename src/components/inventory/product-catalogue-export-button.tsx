"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import { exportProductCatalogueCsvAction } from "@/server/stock/actions";

/**
 * Bouton d'**export CSV** du catalogue produit — `FCT-509`.
 *
 * ## Le fichier est produit **côté serveur**
 *
 * Le bouton déclenche une **Server Action** qui renvoie le contenu du
 * fichier ; le client ne fait que le **télécharger**. Le catalogue complet
 * ne transite donc jamais par une page : c'est le serveur qui l'interroge
 * (`FCT-501`).
 *
 * ## L'export est une **lecture**
 *
 * Aucune écriture n'est produite : ni produit, ni mouvement de stock, ni
 * trace de journal.
 *
 * ## Le fichier est **réimportable**
 *
 * Les colonnes sont **fixes** et **ordonnées** : le fichier produit peut être
 * réimporté tel quel par l'import du catalogue (`FCT-508`).
 */
export function ProductCatalogueExportButton() {
  const t = useTranslations("products");
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const toast = useToast();

  /**
   * Demande l'export au serveur puis télécharge le fichier produit.
   */
  function handleExport(): void {
    setHasFailed(false);

    startTransition(async () => {
      const result = await callServerAction(
        () => exportProductCatalogueCsvAction(new FormData()),
        { ok: false, code: "unavailable" as const, filename: null, content: null },
      );

      if (!result.ok || result.filename === null || result.content === null) {
        setHasFailed(true);
        toast.error(t("csv.exportFailed"));
        return;
      }

      downloadCsv(result.filename, result.content);
      toast.success(t("csv.exportDone"));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {/*
       * L'état de **préparation** reste **en ligne** (`aria-live`) : il est
       * lu par les lecteurs d'écran pendant que le fichier est produit.
       */}
      <p aria-live="polite" className="sr-only">
        {isPending ? t("csv.exporting") : ""}
      </p>

      <Button
        variant="outline"
        disabled={isPending}
        onClick={() => {
          handleExport();
        }}
      >
        <Download aria-hidden="true" />
        {isPending ? t("csv.exporting") : t("csv.export")}
      </Button>

      {hasFailed ? (
        <p role="alert" className="type-body font-medium text-destructive-text">
          {t("csv.exportFailed")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Déclenche le **téléchargement** d'un fichier CSV.
 *
 * Le contenu produit par le serveur porte déjà le **BOM UTF-8** : l'encodage
 * de la chaîne en UTF-8 conserve ces trois octets, et Excel lit donc le
 * fichier correctement (`D9`).
 *
 * @param filename Nom du fichier téléchargé.
 * @param content Contenu du fichier.
 */
function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
