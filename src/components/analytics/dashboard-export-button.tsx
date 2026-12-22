"use client";

import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import { exportDashboardReportCsvAction } from "@/server/analytics/actions";

/**
 * Bouton d'**export CSV** du rapport du tableau de bord — `FCT-804`, `RG-029`,
 * décisions `D9`, `D13` et `D15` de l'architecte (sous-lot `P4.4`).
 *
 * ## Le fichier est produit **côté serveur** (`D9`)
 *
 * Le bouton déclenche une **Server Action** qui renvoie le contenu du
 * fichier ; le client ne fait que le **télécharger**. Le composant ne
 * connaît ni le format CSV, ni les règles d'export, et n'accède **jamais**
 * à la base.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Aucune écriture n'est produite : ni ligne, ni entrée de journal, ni log.
 */

/**
 * Déclenche le **téléchargement** d'un fichier CSV.
 *
 * Le contenu produit par le serveur porte déjà le **BOM UTF-8** (`D9`) :
 * l'encodage de la chaîne en UTF-8 conserve ces trois octets, et Excel lit
 * donc le fichier correctement.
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

/**
 * Bouton d'export CSV du rapport du tableau de bord.
 *
 * @returns Le bouton.
 */
export function DashboardExportButton() {
  const t = useTranslations("analytics");
  const tToast = useTranslations("toast");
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
        () => exportDashboardReportCsvAction(new FormData()),
        { ok: false, code: "unavailable" as const, filename: null, content: null },
      );

      if (!result.ok || result.filename === null || result.content === null) {
        setHasFailed(true);
        return;
      }

      downloadCsv(result.filename, result.content);
      toast.success(tToast("exportDone"));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {/*
       * L'état **de préparation** reste **en ligne** (`aria-live`) : il est
       * lu par les lecteurs d'écran pendant que le fichier est produit. La
       * **fin** de l'export est, elle, portée par le **toast** — qui est lui
       * aussi annoncé (`role="status"`, `aria-live="polite"`).
       */}
      <p aria-live="polite" className="sr-only">
        {isPending ? t("exports.exporting") : ""}
      </p>

      <Button
        disabled={isPending}
        onClick={() => {
          handleExport();
        }}
      >
        <Download aria-hidden="true" />
        {isPending ? t("exports.exporting") : t("exports.csv")}
      </Button>

      {hasFailed ? (
        <p role="alert" className="type-body font-medium text-destructive-text">
          {t("exports.failed")}
        </p>
      ) : null}
    </div>
  );
}
