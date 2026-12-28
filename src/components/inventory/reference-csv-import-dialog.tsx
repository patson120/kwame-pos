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
  REFERENCE_CSV_MAX_BYTES,
  type ReferenceCsvFileErrorCode,
  type ReferenceCsvLineErrorCode,
  type ReferenceImportActionResult,
  type ReferenceImportReport,
} from "@/server/stock/reference-csv";

/**
 * Boîte de dialogue d'**import CSV** du **référentiel** — `FCT-511`,
 * décisions `D7` et `D8` de l'architecte.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** : le fichier est lu **sans rien écrire**. L'écran affiche le
 *    **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 *    jour) ou son **motif de refus** — précédé d'un **récapitulatif** ;
 * 2. **Application** : le gérant **confirme**. Les lignes valides sont
 *    écrites **en une seule transaction** (`RG-001`) ; les lignes refusées ne
 *    sont **pas** écrites et restent listées dans le rapport final.
 *
 * ## Ce que l'import **ne fait pas** (`D8`)
 *
 * - il n'écrit **aucun mouvement de stock** : le stock entre par un
 *   mouvement (`FCT-504`, `FCT-505`) ;
 * - il ne modifie **aucune** dette existante ;
 * - il n'écrit **aucune** ligne du référentiel tiers : le catalogue reste
 *   maître de ses catégories et de ses fournisseurs.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Le composant n'accède **jamais** à la base : il déclenche les Server
 * Actions du domaine (permission **`stock`** ou **`purchases`**, revérifiée
 * côté serveur) puis rafraîchit l'affichage (`router.refresh()`).
 *
 * ## Les libellés sont **traduits** (`I18N-03`)
 *
 * Le composant est **agnostique** de la cible : il reçoit les actions et la
 * note « colonne ignorée » de l'appelant, et lit ses propres libellés dans le
 * namespace commun `referenceCsv`.
 */

/** Propriétés de la boîte de dialogue d'import du référentiel. */
export interface ReferenceCsvImportDialogProps {
  /** Libellé du bouton d'ouverture — **déjà traduit**. */
  readonly label: string;
  /** Nom de fichier proposé par défaut (extension `.csv`). */
  readonly defaultFileName: string;
  /** Note « colonne ignorée » — **déjà traduite** (`null` si aucune). */
  readonly ignoredNote: string | null;
  /** Action serveur d'**analyse** (dry-run). */
  readonly analyse: (
    formData: FormData,
  ) => Promise<ReferenceImportActionResult>;
  /** Action serveur d'**application** (une seule transaction). */
  readonly apply: (
    formData: FormData,
  ) => Promise<ReferenceImportActionResult>;
}

/**
 * Boîte de dialogue d'import CSV du référentiel.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function ReferenceCsvImportDialog({
  label,
  defaultFileName,
  ignoredNote,
  analyse,
  apply,
}: ReferenceCsvImportDialogProps) {
  const t = useTranslations("referenceCsv");
  const router = useRouter();
  const toast = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [report, setReport] = useState<ReferenceImportReport | null>(null);
  const [errorCode, setErrorCode] = useState<ReferenceCsvFileErrorCode | null>(
    null,
  );
  const [missingColumns, setMissingColumns] = useState<readonly string[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  /*
   * Les libellés d'erreur sont résolus **explicitement** : la clé de
   * traduction n'est jamais concaténée à l'exécution, ce qui garantit qu'une
   * clé absente est une **erreur de compilation** (`I18N-03`).
   */
  const fileErrorLabels: Record<ReferenceCsvFileErrorCode, string> = {
    "file-too-large": t("errors.fileTooLarge"),
    "too-many-lines": t("errors.tooManyLines"),
    "empty-file": t("errors.emptyFile"),
    "missing-column": t("errors.missingColumn"),
    "invalid-file": t("errors.invalidFile"),
    unauthenticated: t("errors.unauthenticated"),
    forbidden: t("errors.forbidden"),
    "access-denied": t("errors.accessDenied"),
    unknown: t("errors.unknown"),
  };

  const lineErrorLabels: Record<ReferenceCsvLineErrorCode, string> = {
    "invalid-format": t("errors.invalidFormat"),
    "invalid-name": t("errors.invalidName"),
    "invalid-phone": t("errors.invalidPhone"),
    "invalid-color": t("errors.invalidColor"),
    "duplicate-name": t("errors.duplicateName"),
    "ambiguous-name": t("errors.ambiguousName"),
  };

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

    if (file.size > REFERENCE_CSV_MAX_BYTES) {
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
        toast.error(t("applyFailed"));
        return;
      }

      setErrorCode(null);
      setMissingColumns([]);
      setReport(result.report);
      toast.success(t("importDone"));
      router.refresh();
    })();
  }

  const hasValidLines =
    report !== null &&
    report.summary.created + report.summary.updated > 0;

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
            <DialogTitle>{t("importTitle")}</DialogTitle>
            <DialogDescription>{t("importDescription")}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="reference-csv-file">{t("fileLabel")}</Label>
              <Input
                id="reference-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  void handleFileChange(event);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("fileHint")}
              </p>
            </div>

            {fileName === null ? null : (
              <p className="type-caption text-muted-foreground">
                {t("selectedFile", { name: fileName })}
              </p>
            )}

            {errorCode === null ? null : (
              <p
                role="alert"
                className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
              >
                {fileErrorLabels[errorCode]}
                {missingColumns.length > 0
                  ? ` — ${t("missingColumns", {
                      columns: missingColumns.join(", "),
                    })}`
                  : ""}
              </p>
            )}

            {report === null ? null : (
              <div className="flex flex-col gap-3">
                <p className="type-body font-medium text-foreground">
                  {t("summary", {
                    total: report.summary.total,
                    created: report.summary.created,
                    updated: report.summary.updated,
                    rejected: report.summary.rejected,
                  })}
                </p>

                {report.summary.ignoredColumns.length > 0 && ignoredNote !== null ? (
                  <p className="type-caption text-muted-foreground">
                    {ignoredNote}
                  </p>
                ) : null}

                <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                  {report.lines.map((line) => (
                    <li
                      key={line.line}
                      className="flex flex-col gap-1 rounded-field border border-border-subtle bg-surface-2 px-3 py-2"
                    >
                      <span className="type-body text-foreground">
                        {t("line", { line: line.line })}
                        {line.label.length > 0 ? ` — ${line.label}` : ""}
                      </span>
                      <span
                        className={
                          line.status === "rejected"
                            ? "type-caption font-medium text-destructive-text"
                            : "type-caption font-medium text-muted-foreground"
                        }
                      >
                        {line.status === "rejected"
                          ? t("statusRejected")
                          : line.status === "created"
                            ? t("statusCreated")
                            : t("statusUpdated")}
                        {line.reason === null
                          ? ""
                          : ` — ${lineErrorLabels[line.reason]}`}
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
              {t("close")}
            </Button>

            <Button
              variant="secondary"
              disabled={csv === null || isAnalysing || isApplying}
              onClick={() => {
                handleAnalyse();
              }}
            >
              {isAnalysing ? t("analysing") : t("analyse")}
            </Button>

            <Button
              disabled={!hasValidLines || isAnalysing || isApplying}
              onClick={() => {
                handleApply();
              }}
            >
              {isApplying ? t("applying") : t("apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
