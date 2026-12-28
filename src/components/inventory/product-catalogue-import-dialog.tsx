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
  PRODUCT_CSV_FILE_ERROR_KEYS,
  PRODUCT_CSV_LINE_ERROR_KEYS,
  PRODUCT_CSV_MAX_BYTES,
  type CatalogueImportReport,
  type ProductCsvFileErrorCode,
} from "@/server/stock/product-csv";
import {
  analyseProductCatalogueCsvAction,
  applyProductCatalogueCsvAction,
} from "@/server/stock/actions";

/**
 * Boîte de dialogue d'**import CSV** du catalogue produit — `FCT-508`.
 *
 * ## Le parcours est en **deux temps**
 *
 * 1. **Analyse** : le fichier est lu **sans rien écrire**. L'écran affiche le
 *    **rapport ligne par ligne** — pour chaque ligne, son état (créée, mise à
 *    jour) ou son **motif de refus** — précédé d'un **récapitulatif** ;
 * 2. **Application** : le gérant **confirme**. Les lignes valides sont
 *    écrites **en une seule transaction** (`RG-001`) ; les lignes refusées
 *    ne sont **pas** écrites et restent listées dans le rapport final.
 *
 * ## Le stock n'est **jamais** importé
 *
 * La colonne « stock » du fichier est **ignorée** : le stock entre par un
 * **mouvement** (`FCT-504`, `FCT-505`). Le rapport le dit explicitement.
 *
 * ## Les écritures passent par des Server Actions — `NFR-03`
 *
 * Le composant n'accède **jamais** à la base : il déclenche les Server
 * Actions du stock (permission **`stock`** revérifiée côté serveur) puis
 * rafraîchit l'affichage (`router.refresh()`).
 */
export function ProductCatalogueImportDialog() {
  const t = useTranslations("products");
  const router = useRouter();
  const toast = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [report, setReport] = useState<CatalogueImportReport | null>(null);
  const [errorCode, setErrorCode] = useState<ProductCsvFileErrorCode | null>(
    null,
  );
  const [missingColumns, setMissingColumns] = useState<readonly string[]>([]);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  /**
   * Ouvre la boîte de dialogue en réinitialisant l'état du parcours.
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

    if (file.size > PRODUCT_CSV_MAX_BYTES) {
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
      formData.set("fileName", fileName ?? "catalogue-produits.csv");

      const result = await callServerAction(
        () => analyseProductCatalogueCsvAction(formData),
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
      formData.set("fileName", fileName ?? "catalogue-produits.csv");

      const result = await callServerAction(
        () => applyProductCatalogueCsvAction(formData),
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
        {t("csv.import")}
      </Button>

      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("csv.importTitle")}</DialogTitle>
            <DialogDescription>{t("csv.importDescription")}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="catalogue-csv-file">{t("csv.fileLabel")}</Label>
              <Input
                id="catalogue-csv-file"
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
                {t(PRODUCT_CSV_FILE_ERROR_KEYS[errorCode])}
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
                    updated: report.summary.updated,
                    rejected: report.summary.rejected,
                  })}
                </p>

                {report.summary.stockColumnIgnored ? (
                  <p className="type-caption text-muted-foreground">
                    {t("csv.stockIgnored")}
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
                        {line.name.length > 0 ? ` — ${line.name}` : ""}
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
                          : line.status === "created"
                            ? t("csv.statusCreated")
                            : t("csv.statusUpdated")}
                        {line.reason === null
                          ? ""
                          : ` — ${t(PRODUCT_CSV_LINE_ERROR_KEYS[line.reason])}`}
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
