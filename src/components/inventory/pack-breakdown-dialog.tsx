"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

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
import { formatFCFA } from "@/lib/format";
import {
  PACK_ERROR_MESSAGE_KEYS,
  type PackActionResult,
  type PackErrorCode,
} from "@/lib/pack-messages";
import {
  PACK_BREAKDOWN_REASON_CODE,
  packReasonMessageKey,
} from "@/lib/pack-reason";
import type { PackCandidate, PackBreakdownOutcomeView } from "@/lib/pack-types";

/**
 * Dialogue de décomposition d'un carton parent — `FCT-503`, `RG-002`.
 *
 * ## Ce que fait l'utilisateur
 *
 * 1. il choisit le **carton parent** (la liste est propositionnée par l'écran
 *    `/inventory`) ;
 * 2. il vérifie le **détail associé**, la **taille du pack** et le **stock
 *    disponible** ;
 * 3. il saisit le **nombre de cartons** à ouvrir et, **facultativement**, un
 *    **motif** — laissé vide, l'identifiant métier `PACK_BREAKDOWN` est
 *    enregistré ; saisi, le motif est conservé tel quel ;
 * 4. il **confirme** : la décomposition est alors exécutée par la Server
 *    Action, dans **une seule transaction** (`RG-001`).
 *
 * ## Ce que fait l'interface
 *
 * Elle ne valide **rien** de définitif : la Server Action tranche, et son code
 * d'erreur est **traduit** dans la langue active (`I18N-03`). En cas de succès,
 * le **bilan** de l'opération (stocks avant/après, lot touché, mouvements
 * écrits) est affiché — lui aussi traduit.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px (champs et boutons), les libellés
 * sont **associés** aux champs (`htmlFor` / `id`) et les contrastes respectent
 * le niveau AA.
 */

/** Propriétés du dialogue de décomposition. */
export interface PackBreakdownDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Carton parent visé par la décomposition (`null` si le dialogue est fermé). */
  readonly pack: PackCandidate | null;
  /** Soumet la décomposition et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<PackActionResult>;
}

/**
 * Dialogue de décomposition d'un carton parent.
 *
 * @param props Propriétés du dialogue.
 * @returns La boîte de dialogue.
 */
export function PackBreakdownDialog({
  open,
  onOpenChange,
  pack,
  onSubmit,
}: PackBreakdownDialogProps) {
  const t = useTranslations("packs");
  const toast = useToast();

  const [errorCode, setErrorCode] = useState<PackErrorCode | null>(null);
  const [outcome, setOutcome] = useState<PackBreakdownOutcomeView | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [packCount, setPackCount] = useState("1");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) {
      return;
    }

    setErrorCode(null);
    setOutcome(null);
    setPackCount("1");
    setReason("");
  }, [open]);

  /**
   * Confirme la décomposition.
   */
  async function handleConfirm(): Promise<void> {
    if (pack === null) {
      return;
    }

    const formData = new FormData();
    formData.set("targetId", pack.id);
    formData.set("packCount", packCount);
    formData.set("reason", reason);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setOutcome(result.outcome);

      /*
       * La décomposition est confirmée par un **toast** : le **bilan** (stocks
       * parent et enfant avant/après, lot touché) reste **affiché** dans le
       * dialogue — c'est lui qui porte la preuve de l'écriture (`SEC-01`).
       */
      toast.success(t("dialog.resultTitle"));
    } finally {
      setIsSubmitting(false);
    }
  }

  const maxPackCount =
    pack === null ? 1 : Math.max(1, Math.floor(pack.parentStock));

  // Le motif enregistré est un **identifiant métier** ou une saisie libre : le
  // libellé humain est **dérivé à la lecture** de l'identifiant, jamais stocké.
  const reasonKey =
    outcome === null ? null : packReasonMessageKey(outcome.reason);
  const recordedReason =
    outcome === null
      ? ""
      : reasonKey === null
        ? outcome.reason
        : t(reasonKey);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialog.title")}</DialogTitle>
          <DialogDescription>
            {t("dialog.description", {
              name: pack?.name ?? "",
              size: pack?.packSize ?? 0,
              child: pack?.childName ?? "",
            })}
          </DialogDescription>
        </DialogHeader>

        {pack === null ? null : (
          <ul className="flex flex-col gap-1 rounded-field border border-border-subtle bg-surface-2 px-4 py-3 type-body text-foreground">
            <li className="type-body font-medium">
              {t("packSummary", {
                size: pack.packSize,
                child: pack.childName,
              })}
            </li>
            <li className="text-muted-foreground">
              {t("parentStock", {
                stock: pack.parentStock,
                unit: pack.unit,
              })}
            </li>
            <li className="text-muted-foreground">
              {t("childStock", {
                stock: pack.childStock,
                unit: pack.childUnit,
              })}
            </li>
            {pack.batchNumber === null ? null : (
              <li className="text-muted-foreground">
                {t("batchSummary", {
                  batch: pack.batchNumber,
                  quantity: pack.batchQuantity ?? 0,
                  unit: pack.unit,
                })}
              </li>
            )}
          </ul>
        )}

        <p className="rounded-field border border-border-subtle bg-surface-2 px-4 py-3 type-body text-muted-foreground">
          {t("dialog.warning")}
        </p>

        <div className="flex flex-col gap-2">
          <Label htmlFor="pack-breakdown-quantity">
            {t("dialog.quantity")}
          </Label>
          <Input
            id="pack-breakdown-quantity"
            name="packCount"
            type="number"
            inputMode="numeric"
            min={1}
            max={maxPackCount}
            step={1}
            value={packCount}
            onChange={(event) => {
              setPackCount(event.target.value);
            }}
            disabled={isSubmitting}
          />
          <span className="type-caption text-muted-foreground">
            {t("dialog.quantityHint")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="pack-breakdown-reason">{t("dialog.reason")}</Label>
          <Input
            id="pack-breakdown-reason"
            name="reason"
            type="text"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
            disabled={isSubmitting}
          />
          <span className="type-caption text-muted-foreground">
            {t("dialog.reasonHint", { code: PACK_BREAKDOWN_REASON_CODE })}
          </span>
        </div>

        {errorCode !== null ? (
          <p
            role="alert"
            className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(PACK_ERROR_MESSAGE_KEYS[errorCode])}
          </p>
        ) : null}

        {outcome !== null ? (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-field border border-border-subtle bg-success-subtle px-4 py-3 type-body text-success"
          >
            <span className="type-body font-semibold">{t("dialog.resultTitle")}</span>
            <span>
              {t("dialog.parentResult", {
                before: outcome.parentStockBefore,
                after: outcome.parentStockAfter,
                unit: outcome.parentUnit,
              })}
            </span>
            <span>
              {t("dialog.childResult", {
                before: outcome.childStockBefore,
                after: outcome.childStockAfter,
                unit: outcome.childUnit,
              })}
            </span>
            {outcome.batchNumber === null ? null : (
              <span>
                {t("dialog.batchResult", {
                  batch: outcome.batchNumber,
                  before: outcome.batchQuantityBefore ?? 0,
                  after: outcome.batchQuantityAfter ?? 0,
                })}
              </span>
            )}
            {outcome.childBatchNumber === null ? null : (
              <span>
                {t("dialog.childBatchResult", {
                  batch: outcome.childBatchNumber,
                })}
              </span>
            )}
            <span>{t("dialog.movements", { count: outcome.movementCount })}</span>
            <span>{t("dialog.reasonResult", { reason: recordedReason })}</span>
            <span className="text-amount tabular-nums">
              {t("dialog.cost", {
                parent: formatFCFA(outcome.parentUnitCost),
                child: formatFCFA(outcome.childUnitCost),
              })}
            </span>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
            disabled={isSubmitting}
          >
            {t("dialog.close")}
          </Button>
          <Button
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isSubmitting}
          >
            {t("dialog.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
