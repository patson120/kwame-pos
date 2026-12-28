"use client";

import { FileUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { callServerAction } from "@/lib/action-result";
import {
  EXPENSE_CSV_FILE_ERROR_KEYS,
  EXPENSE_CSV_LINE_ERROR_KEYS,
  EXPENSE_CSV_MAX_BYTES,
  type ExpenseCsvFileErrorCode,
  type ExpenseCsvImportActionResult,
  type ExpenseImportReport,
} from "@/server/expenses/expense-csv";

/**
 * Boîte de dialogue d'**import CSV** du **registre des dépenses** —
 * `FCT-806`, `FCT-801`, décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** : le fichier est lu **sans rien écrire**. L'écran affiche le
 *    **rapport ligne par ligne** — pour chaque ligne, son état (créée) ou son
 *    **motif de refus** — précédé d'un **récapitulatif** ;
 * 2. **Application** : le gérant **confirme**. Les lignes valides sont
 *    écrites **en une seule transaction** (`RG-001`) ; les lignes refusées ne
 *    sont **pas** écrites et restent listées dans le rapport final.
 *
 * ## Ce que l'import **ne fait pas** (`D8`)
 *
 * - il n'écrit **aucun mouvement de stock** : la dépense n'a jamais touché le
 *   stock (`FCT-504`, `FCT-505`) ;
 * - il **n'annule jamais** une dépense : la **contre-passation** reste le
 *   **seul** chemin de correction (`FCT-801`, CDC v2.25) ;
 * - il ne modifie **aucune** dépense existante : une dépense est une pièce
 *   comptable, elle s'ajoute au registre.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Le composant n'accède **jamais** à la base : il déclenche les Server
 * Actions des dépenses (permission **`management`**, revérifiée côté serveur)
 * puis rafraîchit l'affichage (`router.refresh()`).
 */

/** Propriétés de la boîte de dialogue d'import des dépenses. */
export interface ExpenseImportDialogProps {
  /** Libellé du bouton d'ouverture — **déjà traduit**. */
  readonly label: string;
  /** Nom de fichier proposé par défaut (extension `.csv`). */
  readonly defaultFileName: string;
  /** Action serveur d'**analyse** (dry-run, aucune écriture). */
  readonly analyse: (
    formData: FormData,
  ) => Promise<ExpenseCsvImportActionResult>;
  /** Action serveur d'**application** (une seule transaction). */
  readonly apply: (
    formData: FormData,
  ) => Promise<ExpenseCsvImportActionResult>;
}

/**
 * Boîte de dialogue d'import CSV du registre des dépenses.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function ExpenseImportDialog({
  label,
  defaultFileName,
  analyse,
  apply,
}: ExpenseImportDialogProps) {
  const t = useTranslations("expenses");
  const router = useRouter();
  const toast = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [report, setReport] = useState<ExpenseImportReport | null>(null);
  const [errorCode, setErrorCode] = useState<ExpenseCsvFileErrorCode | null>(
    null,
  );
  const [missingColumns, setMissingColumns] = useState<readonly string[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  /**
   * Ouvre la boîte de dialogue en réinitialisant l'état du parcours.
   *
   * @param open Nouvel état de la boîte de dialogue.
   */
  function handleOpenChange(open: boolean): void {
    setIsOpen(open);

    if (open) {
      return;
    }

    setFileName(null);
    setCsv(null);
    setReport(null);
    setErrorCode(null);
    setMissingColumns([]);
  }

  /**
   * Lit le fichier choisi et le conserve en mémoire, **sans rien écrire**.
   *
   * @param event Événement de changement du champ de fichier.
   */
  async function handleFileChange(
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const file = event.target.files?.[0];

    setReport(null);
    setErrorCode(null);
    setMissingColumns([]);

    if (file === undefined) {
      setFileName(null);
      setCsv(null);
      return;
    }

    if (file.size > EXPENSE_CSV_MAX_BYTES) {
      setFileName(file.name);
      setCsv(null);
      setErrorCode("file-too-large");
      return;
    }

    setFileName(file.name);
    setCsv(await file.text());
  }

  /**
   * Demande l'**analyse** du fichier — dry-run, aucune écriture.
   */
  function handleAnalyse(): void {
    if (csv === null) {
      return;
    }

    setIsAnalysing(true);
    setErrorCode(null);
    setMissingColumns([]);

    void (async () => {
      const formData = new FormData();

      formData.set("csv", csv);
      formData.set("fileName", fileName ?? defaultFileName);

      const result = await callServerAction(
        () => analyse(formData),
        {
          ok: false,
          code: "access-denied" as const,
          report: null,
          missingColumns: [],
        },
      );

      setIsAnalysing(false);

      if (!result.ok || result.report === null) {
        setReport(null);
        setErrorCode(result.code);
        setMissingColumns(result.missingColumns);
        return;
      }

      setErrorCode(null);
      setMissingColumns([]);
      setReport(result.report);
    })();
  }

  /**
   * Demande l'**application** du fichier — une seule transaction.
   */
  function handleApply(): void {
    if (csv === null) {
      return;
    }

    setIsApplying(true);
    setErrorCode(null);
    setMissingColumns([]);

    void (async () => {
      const formData = new FormData();

      formData.set("csv", csv);
      formData.set("fileName", fileName ?? defaultFileName);

      const result = await callServerAction(
        () => apply(formData),
        {
          ok: false,
          code: "access-denied" as const,
          report: null,
          missingColumns: [],
        },
      );

      setIsApplying(false);

      if (!result.ok || result.report === null) {
        setReport(null);
        setErrorCode(result.code);
        setMissingColumns(result.missingColumns);
        toast.error(t("csv.applyFailed"));
        return;
      }

      setErrorCode(null);
      setMissingColumns([]);
      setReport(result.report);
      toast.success(t("csv.importDone"));
      router.refresh();
    })();
  }

  const hasValidLines = report !== null && report.summary.created > 0;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <FileUp aria-hidden="true" />
        {label}
      </Button>

      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("csv.importTitle")}</DialogTitle>
            <DialogDescription>{t("csv.importDescription")}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="expense-csv-file">{t("csv.fileLabel")}</Label>
              <Input
                id="expense-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  void handleFileChange(event);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("csv.fileHint")}
              </p>
            </div>

            {fileName === null ? null : (
              <p className="type-caption text-muted-foreground">
                {t("csv.selectedFile", { name: fileName })}
              </p>
            )}

            {errorCode === null ? null : (
              <p
                role="alert"
                className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
              >
                {t(EXPENSE_CSV_FILE_ERROR_KEYS[errorCode])}
                {missingColumns.length > 0
                  ? ` — ${t("csv.missingColumns", {
                      columns: missingColumns.join(", "),
                    })}`
                  : ""}
              </p>
            )}

            {report === null ? null : (
              <div className="flex flex-col gap-3">
                <p className="type-body font-medium text-foreground">
                  {t("csv.summary", {
                    total: report.summary.total,
                    created: report.summary.created,
                    rejected: report.summary.rejected,
                  })}
                </p>

                {report.summary.ignoredColumns.length > 0 ? (
                  <p className="type-caption text-muted-foreground">
                    {t("csv.ignoredColumns", {
                      columns: report.summary.ignoredColumns.join(", "),
                    })}
                  </p>
                ) : null}

                <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                  {report.lines.map((line) => (
                    <li
                      key={line.line}
                      className="flex flex-col gap-1 rounded-field border border-border-subtle bg-surface-2 px-3 py-2"
                    >
                      <span className="type-body text-foreground">
                        {t("csv.line", { line: line.line })}
                        {line.title.length > 0 ? ` — ${line.title}` : ""}
                      </span>
                      <span
                        className={
                          line.status === "rejected"
                            ? "type-caption font-medium text-destructive-text"
                            : "type-caption font-medium text-muted-foreground"
                        }
                      >
                        {line.status === "rejected"
                          ? t("csv.statusRejected")
                          : t("csv.statusCreated")}
                        {line.reason === null
                          ? ""
                          : ` — ${t(EXPENSE_CSV_LINE_ERROR_KEYS[line.reason])}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                handleOpenChange(false);
              }}
              disabled={isAnalysing || isApplying}
            >
              {t("csv.close")}
            </Button>

            <Button
              variant="secondary"
              disabled={csv === null || isAnalysing || isApplying}
              onClick={() => {
                handleAnalyse();
              }}
            >
              {isAnalysing ? t("csv.analysing") : t("csv.analyse")}
            </Button>

            <Button
              disabled={!hasValidLines || isAnalysing || isApplying}
              onClick={() => {
                handleApply();
              }}
            >
              {isApplying ? t("csv.applying") : t("csv.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
