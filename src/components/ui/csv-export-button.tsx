"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import type { CsvExportResult } from "@/lib/audit-types";
import { downloadCsvFile } from "@/lib/csv-download";

/**
 * Bouton d'**export CSV** — `FCT-120`, décision `D4` de l'architecte.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * Le bouton déclenche une **Server Action** — passée par l'appelant — qui
 * renvoie le contenu du fichier ; le client ne fait que le **télécharger**.
 * Le composant ne connaît ni le format CSV, ni les règles d'export, et
 * n'accède **jamais** à la base.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Aucune écriture n'est produite : ni ligne, ni entrée de journal, ni log.
 *
 * ## Les libellés viennent de l'appelant (`I18N-03`)
 *
 * Le composant est **agnostique** de la langue : il reçoit des libellés
 * **déjà traduits**. Le seul texte qu'il produit lui-même est la
 * confirmation de fin d'export, prise dans le catalogue commun `toast`.
 */

/** Propriétés du bouton d'export CSV. */
export interface CsvExportButtonProps {
  /** Libellé du bouton — **déjà traduit**. */
  readonly label: string;
  /** Libellé affiché pendant la préparation du fichier — **déjà traduit**. */
  readonly pendingLabel: string;
  /** Libellé affiché en cas d'échec — **déjà traduit**. */
  readonly errorLabel: string;
  /**
   * Action serveur qui produit le fichier.
   *
   * L'appelant passe l'action elle-même : le module `"use server"` reste
   * donc celui de l'appelant, et le bouton n'expose **aucune** action.
   */
  readonly onExport: () => Promise<CsvExportResult>;
}

/**
 * Bouton d'export CSV.
 *
 * @param props Propriétés du bouton.
 * @returns Le bouton.
 */
export function CsvExportButton({
  label,
  pendingLabel,
  errorLabel,
  onExport,
}: CsvExportButtonProps) {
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
        () => onExport(),
        {
          ok: false,
          code: "unavailable" as const,
          filename: null,
          content: null,
        },
      );

      if (!result.ok || result.filename === null || result.content === null) {
        setHasFailed(true);
        toast.error(errorLabel);

        return;
      }

      downloadCsvFile(result.filename, result.content);
      toast.success(tToast("exportDone"));
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {/*
       * L'état de **préparation** reste **en ligne** (`aria-live`) : il est
       * lu par les lecteurs d'écran pendant que le fichier est produit. La
       * **fin** de l'export est, elle, portée par le **toast** — qui est lui
       * aussi annoncé (`role="status"`, `aria-live="polite"`).
       */}
      <p aria-live="polite" className="sr-only">
        {isPending ? pendingLabel : ""}
      </p>

      <Button
        variant="outline"
        disabled={isPending}
        onClick={() => {
          handleExport();
        }}
      >
        <Download aria-hidden="true" />
        {isPending ? pendingLabel : label}
      </Button>

      {hasFailed ? (
        <p role="alert" className="type-body font-medium text-destructive-text">
          {errorLabel}
        </p>
      ) : null}
    </div>
  );
}
