"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { PackageMinus } from "lucide-react";
import { useState } from "react";

import { InventorySection } from "@/components/inventory/inventory-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { callServerAction } from "@/lib/action-result";
import {
  BATCH_ERROR_MESSAGE_KEYS,
  type BatchErrorCode,
  type LossActionResult,
} from "@/lib/batch-messages";
import {
  LOSS_TYPES,
  LOSS_TYPE_LABEL_KEYS,
  type BatchProductOption,
} from "@/lib/batch-types";
import { formatFCFA } from "@/lib/format";
import { selectHint } from "@/lib/select-hint";
import { recordLossAction } from "@/server/stock/actions";

/**
 * Panneau « Sorties par perte » de l'écran `/inventory` — `FCT-504`, `RG-004`,
 * `CTX-02`, `SEC-01`.
 *
 * ## Ce que fait l'utilisateur
 *
 * 1. il choisit le **produit**, le **type** de sortie (`LOSS_EXPIRED`,
 *    `LOSS_DAMAGED`, `LOSS_STOLEN`) et la **quantité** perdue ;
 * 2. il saisit le **motif**, qui est **obligatoire** (`RG-004`) ;
 * 3. il confirme : la Server Action décrémente le stock **et** le(s) lot(s)
 *    concerné(s), écrit le mouvement `LOSS_*` **valorisé au prix d'achat** et
 *    l'entrée d'audit `STOCK_ADJUST` — le tout dans **une seule transaction**
 *    (`RG-001`).
 *
 * ## Les écritures passent par une Server Action — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base. Il déclenche `recordLossAction()`
 * (permission **`stock`** revérifiée côté serveur) puis rafraîchit l'affichage
 * pour refléter l'état réel en base.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px (champs, déclencheurs et boutons),
 * les libellés sont **associés** aux champs (`htmlFor` / `id`) et les messages
 * d'erreur sont **traduits** (`I18N-03`).
 */

/** Propriétés du panneau de sorties par perte. */
export interface LossPanelProps {
  /** Produits proposés. */
  readonly products: readonly BatchProductOption[];
}

/**
 * Panneau des sorties par perte.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function LossPanel({ products }: LossPanelProps) {
  const t = useTranslations("batches");
  const router = useRouter();
  const toast = useToast();

  const [productId, setProductId] = useState("");
  const [type, setType] = useState<string>(LOSS_TYPES[0]);
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [errorCode, setErrorCode] = useState<BatchErrorCode | null>(null);
  const [outcome, setOutcome] = useState<LossActionResult["outcome"]>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selected = products.find((product) => product.id === productId);

  /**
   * Soumet la sortie par perte et rafraîchit l'affichage.
   *
   * @param event Événement de soumission du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleSubmit(
    event: React.SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData();
    formData.set("productId", productId);
    formData.set("type", type);
    formData.set("quantity", quantity);
    formData.set("reason", reason);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => recordLossAction(formData),
        { ok: false, code: "access-denied", outcome: null },
      );

      if (!result.ok) {
        setOutcome(null);
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setOutcome(result.outcome);
      setReason("");

      /*
       * La sortie est confirmée par un **toast** : le **bilan** (stock
       * avant/après, lots consommés, trace d'audit) reste **affiché** dans le
       * panneau — c'est lui qui porte la preuve de l'écriture (`SEC-01`).
       */
      toast.success(t("loss.resultTitle"));
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  const consumedBatches =
    outcome === null
      ? ""
      : outcome.batches
          .map((batch) => `${batch.batchNumber} (${String(batch.quantity)})`)
          .join(", ");

  return (
    <InventorySection
      title={t("loss.title")}
      description={t("loss.subtitle")}
      icon={<PackageMinus aria-hidden="true" className="size-5 text-primary" />}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-product">{t("loss.product")}</Label>
          <Select
            value={productId === "" ? undefined : productId}
            onValueChange={(value) => {
              setProductId(value);
            }}
          >
            <SelectTrigger id="loss-product">
              <SelectValue {...selectHint(t("loss.product"))} />
            </SelectTrigger>
            <SelectContent>
              {products.map((product) => (
                <SelectItem key={product.id} value={product.id}>
                  {product.name} — {product.currentStock} {product.unit}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-type">{t("loss.type")}</Label>
          <Select
            value={type}
            onValueChange={(value) => {
              setType(value);
            }}
          >
            <SelectTrigger id="loss-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOSS_TYPES.map((lossType) => (
                <SelectItem key={lossType} value={lossType}>
                  {t(LOSS_TYPE_LABEL_KEYS[lossType])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-quantity">{t("loss.quantity")}</Label>
          <Input
            id="loss-quantity"
            name="quantity"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value);
            }}
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="loss-reason">{t("loss.reason")}</Label>
          <Input
            id="loss-reason"
            name="reason"
            type="text"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
            disabled={isSubmitting}
            aria-required="true"
          />
          <span className="type-caption text-muted-foreground">
            {t("loss.reasonHint")}
          </span>
        </div>

        {errorCode === null ? null : (
          <p
            role="alert"
            className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(BATCH_ERROR_MESSAGE_KEYS[errorCode])}
          </p>
        )}

        {outcome === null ? null : (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-field border border-border-subtle bg-success-subtle px-4 py-3 type-body text-success"
          >
            <span className="type-body font-semibold">{t("loss.resultTitle")}</span>
            <span>
              {t("loss.resultStock", {
                before: outcome.stockBefore,
                after: outcome.stockAfter,
                unit: outcome.unit,
              })}
            </span>
            <span className="text-amount tabular-nums">
              {t("loss.resultAmount", {
                amount: formatFCFA(outcome.lossAmount),
              })}
            </span>
            {outcome.batches.length === 0 ? null : (
              <span>
                {t("loss.resultBatches", { batches: consumedBatches })}
              </span>
            )}
            <span>{t("loss.resultReason", { reason: outcome.reason })}</span>
            {outcome.audited ? (
              <span>{t("loss.resultAudit")}</span>
            ) : null}
          </div>
        )}

        <Button
          variant="outline"
          type="submit"
          disabled={isSubmitting || productId === ""}
        >
          {t("loss.submit")}
        </Button>

        {selected === undefined ? null : (
          <span className="flex flex-col gap-1 type-caption text-muted-foreground">
            <span>
              {t("loss.stockHint", {
                quantity: selected.currentStock,
                unit: selected.unit,
              })}
            </span>
            <span>
              {selected.hasBatches
                ? t("loss.batchesHint")
                : t("loss.noBatchesHint")}
            </span>
          </span>
        )}
      </form>
    </InventorySection>
  );
}
