"use client";

import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import type { AuditQueryState } from "@/lib/audit-query";
import {
  exportAnomalyReportCsvAction,
  exportAuditJournalCsvAction,
} from "@/server/audit/actions";

/**
 * Boutons d'**export CSV** du journal d'audit et du rapport d'anomalies —
 * `FCT-804`, `SEC-04`, `RG-029`, décisions `D9` et `D13` de l'architecte
 * (sous-lot `P4.4`), et `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Les fichiers sont produits **côté serveur** (`D9`)
 *
 * Les Server Actions renvoient le **contenu** du fichier ; le client se
 * contente de le **télécharger**. Aucun composant client ne lit la base, ne
 * connaît le format CSV, et n'écrit quoi que ce soit (`D5`).
 *
 * ## L'export du journal respecte **exactement** les filtres actifs (`D9`)
 *
 * Les filtres courants sont transmis au serveur, qui **rejoue** le
 * filtrage : le fichier contient exactement les entrées que l'écran
 * montrait.
 *
 * ## La restructuration (`P10.3`)
 *
 * Les deux exports sont posés en **pied** de la carte des filtres : ils
 * partagent l'état des filtres, et l'**action primaire** de l'écran reste
 * « Filtrer » (`AuditFilters`), car le journal est un écran de
 * **consultation** (`SEC-01`).
 */

/**
 * Déclenche le **téléchargement** d'un fichier CSV.
 *
 * @param filename Nom du fichier téléchargé.
 * @param content Contenu du fichier (BOM UTF-8 inclus).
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

/** Propriétés des boutons d'export. */
export interface AuditExportButtonsProps {
  /** État de filtration courant (rejoué côté serveur pour l'export). */
  readonly state: AuditQueryState;
}

/**
 * Boutons d'export du journal d'audit et du rapport d'anomalies.
 *
 * @param props Propriétés des boutons.
 * @returns Les boutons.
 */
export function AuditExportButtons({ state }: AuditExportButtonsProps) {
  const t = useTranslations("audit");
  const tToast = useTranslations("toast");
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const toast = useToast();

  /**
   * Demande l'export du journal filtré, puis télécharge le fichier.
   */
  function handleJournalExport(): void {
    setHasFailed(false);

    startTransition(async () => {
      const formData = new FormData();

      if (state.userId !== null) {
        formData.set("user", state.userId);
      }

      if (state.action !== null) {
        formData.set("action", state.action);
      }

      if (state.from !== null) {
        formData.set("from", state.from);
      }

      if (state.to !== null) {
        formData.set("to", state.to);
      }

      const result = await callServerAction(
        () => exportAuditJournalCsvAction(formData),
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

  /**
   * Demande l'export du rapport d'anomalies, puis télécharge le fichier.
   */
  function handleAnomalyExport(): void {
    setHasFailed(false);

    startTransition(async () => {
      const result = await callServerAction(
        () => exportAnomalyReportCsvAction(new FormData()),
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
    <div className="flex w-full flex-col gap-3">
      {/*
       * L'état **de préparation** reste **en ligne** (`aria-live`) : il est
       * lu par les lecteurs d'écran pendant que le fichier est produit. La
       * **fin** de l'export est, elle, portée par le **toast** — qui est lui
       * aussi annoncé (`role="status"`, `aria-live="polite"`).
       */}
      <p aria-live="polite" className="sr-only">
        {isPending ? t("exports.exporting") : ""}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={isPending}
          onClick={() => {
            handleJournalExport();
          }}
        >
          <Download aria-hidden="true" />
          {isPending ? t("exports.exporting") : t("exports.journalCsv")}
        </Button>

        <Button
          variant="ghost"
          disabled={isPending}
          onClick={() => {
            handleAnomalyExport();
          }}
        >
          <Download aria-hidden="true" />
          {t("exports.anomalyCsv")}
        </Button>
      </div>

      {hasFailed ? (
        <p role="alert" className="type-body font-medium text-destructive-text">
          {t("exports.failed")}
        </p>
      ) : null}
    </div>
  );
}
