"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { CustomerImportDialog } from "@/components/customers/customer-import-dialog";
import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import type { CsvExportResult } from "@/lib/audit-types";
import type { CustomerCsvImportActionResult } from "@/server/customers/customer-csv";

/**
 * Gestes **CSV** et **impression** du **carnet clients** — `FCT-707`,
 * `FCT-701`, `FCT-703`.
 *
 * ## Les Server Actions sont **injectées par référence** (`AN-P6.2BIS-1`)
 *
 * Le composant **n'importe aucun module `"use server"`** : les actions lui
 * sont **injectées par la page** `/customers` (composant serveur), qui passe
 * les **références** des actions — et non des fonctions ordinaires. Un
 * composant client qui importe un module `"use server"` expose le manifeste
 * d'actions du module au navigateur — la discipline du module clients est donc
 * respectée (`D1` de `P4.2`).
 *
 * ## Pourquoi des **références**, et non des fonctions (`RSC`)
 *
 * Une **fonction ordinaire** ne franchit pas la frontière serveur → client :
 * React la refuse (*Event handlers cannot be passed to Client Component
 * props*) et le composant client est rendu **en erreur**. Une **Server
 * Action**, elle, est **sérialisable** : la page peut donc la transmettre
 * telle quelle, et c'est **ici**, dans le composant client, que le
 * `FormData` attendu par l'action est construit.
 *
 * ## Les gestes sont **secondaires**
 *
 * « Nouveau client » reste l'**action primaire unique** de l'écran
 * (`CDC v2.32` § 4.3) : les gestes d'export, d'import et d'impression sont
 * des actions **secondaires** (`outline`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * « Imprimer le carnet » ouvre la **vue d'impression** dédiée
 * (`/customers/print`) : c'est cette vue qui porte la feuille `print-sheet`
 * et le bouton d'impression (`print:hidden`). Aucune bibliothèque PDF n'est
 * introduite.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Les gestes sont des **boutons** du design system (cibles ≥ 48 px),
 * regroupés dans un ensemble **nommé** (`role="group"` + `aria-label`
 * traduit).
 */

/** Propriétés des gestes CSV et impression du carnet clients. */
export interface CustomerBookActionsProps {
  /**
   * Export du carnet clients (lecture seule).
   *
   * La prop reçoit la **référence** de la Server Action : l'action attend un
   * `FormData`, que le composant client construit au moment du clic.
   */
  readonly onExportBook: (formData: FormData) => Promise<CsvExportResult>;
  /**
   * Export du carnet de dettes (lecture seule).
   *
   * La prop reçoit la **référence** de la Server Action : l'action attend un
   * `FormData`, que le composant client construit au moment du clic.
   */
  readonly onExportDebts: (formData: FormData) => Promise<CsvExportResult>;
  /** Analyse d'un fichier de clients (dry-run, aucune écriture). */
  readonly onAnalyse: (
    formData: FormData,
  ) => Promise<CustomerCsvImportActionResult>;
  /** Application d'un fichier de clients (une seule transaction). */
  readonly onApply: (
    formData: FormData,
  ) => Promise<CustomerCsvImportActionResult>;
  /**
   * `true` si la session peut **importer** des clients.
   *
   * L'import écrit dans le fichier client : il exige donc la permission
   * `management` en plus de `debts` (`D9` de `P4.1`). Le geste n'est proposé
   * que si la session en est capable — le serveur revérifie de toute façon.
   */
  readonly canImport: boolean;
}

/**
 * Gestes CSV et impression du carnet clients.
 *
 * @param props Propriétés des gestes.
 * @returns La rangée de gestes.
 */
export function CustomerBookActions({
  onExportBook,
  onExportDebts,
  onAnalyse,
  onApply,
  canImport,
}: CustomerBookActionsProps) {
  const t = useTranslations("customers");

  return (
    <div
      role="group"
      aria-label={t("csv.actionsLabel")}
      className="flex flex-wrap gap-2"
    >
      <CsvExportButton
        label={t("csv.exportBook")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={() => onExportBook(new FormData())}
      />

      <CsvExportButton
        label={t("csv.exportDebts")}
        pendingLabel={t("csv.exporting")}
        errorLabel={t("csv.exportFailed")}
        onExport={() => onExportDebts(new FormData())}
      />

      {canImport ? (
        <CustomerImportDialog
          label={t("csv.import")}
          defaultFileName="carnet-clients.csv"
          analyse={onAnalyse}
          apply={onApply}
        />
      ) : null}

      <Button variant="outline" asChild>
        <Link href="/customers/print">
          <Printer aria-hidden="true" />
          {t("csv.print")}
        </Link>
      </Button>
    </div>
  );
}
