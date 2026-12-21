"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { PackagePlus } from "lucide-react";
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
import { BATCH_RECEIPT_REASON_CODE } from "@/lib/batch-reason";
import {
  BATCH_ERROR_MESSAGE_KEYS,
  type BatchActionResult,
  type BatchErrorCode,
} from "@/lib/batch-messages";
import type { BatchProductOption } from "@/lib/batch-types";
import { formatFCFA } from "@/lib/format";
import { selectHint } from "@/lib/select-hint";
import { receiveBatchAction } from "@/server/stock/actions";

/**
 * Panneau « Réception de lot » de l'écran `/inventory` — `FCT-505`, `RG-005`.
 *
 * ## Ce que fait l'utilisateur
 *
 * 1. il choisit le **produit** reçu ;
 * 2. il saisit la **quantité**, le **numéro de lot** et la **date de
 *    péremption** (`RG-005`) ;
 * 3. lorsque le produit **ne porte aucun lot** mais a du **stock**, il saisit
 *    en plus la **date de péremption du stock existant** : la réception crée
 *    alors un **lot d'ouverture** qui couvre exactement ce stock, et
 *    l'invariant « `Σ lots = currentStock` » (§14.5) reste respecté ;
 * 4. il confirme : la Server Action crée le lot, **incrémente** le stock et
 *    écrit un mouvement `PURCHASE_IN` **valorisé au prix d'achat** — le tout
 *    dans **une seule transaction** (`RG-001`).
 *
 * ## Les produits éligibles
 *
 * Tout produit **suivi en stock** peut recevoir un lot. Les produits dont le
 * stock n'est pas suivi sont proposés mais **désactivés**, avec l'explication
 * affichée.
 *
 * ## Les écritures passent par une Server Action — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base : il déclenche
 * `receiveBatchAction()` (permission **`stock`** revérifiée côté serveur) puis
 * rafraîchit l'affichage.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px, les libellés sont **associés** aux
 * champs (`htmlFor` / `id`) et le champ « date de péremption du stock
 * existant » est marqué **obligatoire** (`aria-required`) quand il est
 * affiché.
 */

/** Propriétés du panneau de réception de lot. */
export interface BatchReceiptPanelProps {
  /** Produits proposés. */
  readonly products: readonly BatchProductOption[];
}

/**
 * Panneau de réception de lot.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function BatchReceiptPanel({ products }: BatchReceiptPanelProps) {
  const t = useTranslations("batches");
  const router = useRouter();
  const toast = useToast();

  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [batchNumber, setBatchNumber] = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [openingExpirationDate, setOpeningExpirationDate] = useState("");
  const [reason, setReason] = useState("");
  const [errorCode, setErrorCode] = useState<BatchErrorCode | null>(null);
  const [outcome, setOutcome] = useState<BatchActionResult["outcome"]>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selected = products.find((product) => product.id === productId);

  /**
   * `true` si la réception exige la **date de péremption du stock existant**.
   *
   * Le serveur en décide (`requiresOpeningExpirationDate`) : le cas est celui
   * d'un produit **sans lot** dont le stock est **non nul**.
   */
  const requiresOpeningDate =
    selected?.requiresOpeningExpirationDate === true;

  /** Stock du produit sélectionné, repris dans l'indication du lot d'ouverture. */
  const openingStock = selected?.currentStock ?? 0;

  /** Unité de vente du produit sélectionné. */
  const openingUnit = selected?.unit ?? "";

  /**
   * Soumet la réception du lot et rafraîchit l'affichage.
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
    formData.set("quantity", quantity);
    formData.set("batchNumber", batchNumber);
    formData.set("expirationDate", expirationDate);
    formData.set("reason", reason);

    // Le champ n'est pertinent que pour le lot d'ouverture : il n'est alors
    // transmis que lorsqu'il est affiche.
    if (requiresOpeningDate) {
      formData.set("openingExpirationDate", openingExpirationDate);
    }

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => receiveBatchAction(formData),
        { ok: false, code: "access-denied", outcome: null },
      );

      if (!result.ok) {
        setOutcome(null);
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setOutcome(result.outcome);
      setBatchNumber("");
      setExpirationDate("");
      setOpeningExpirationDate("");
      setReason("");

      /*
       * La réception est confirmée par un **toast** : le **bilan** (stock
       * avant/après, lot créé, lot d'ouverture) reste **affiché** dans le
       * panneau — c'est lui qui porte la preuve de l'écriture (`SEC-01`).
       */
      toast.success(t("receipt.resultTitle"));
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <InventorySection
      title={t("receipt.title")}
      description={t("receipt.subtitle")}
      icon={<PackagePlus aria-hidden="true" className="size-5 text-primary" />}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="receipt-product">{t("receipt.product")}</Label>
          <Select
            value={productId === "" ? undefined : productId}
            onValueChange={(value) => {
              setProductId(value);
              setOpeningExpirationDate("");
            }}
          >
            <SelectTrigger id="receipt-product">
              <SelectValue {...selectHint(t("receipt.product"))} />
            </SelectTrigger>
            <SelectContent>
              {products.map((product) => (
                <SelectItem
                  key={product.id}
                  value={product.id}
                  disabled={!product.canReceiveBatch}
                >
                  {product.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="type-caption text-muted-foreground">
            {t("receipt.productHint")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="receipt-quantity">{t("receipt.quantity")}</Label>
          <Input
            id="receipt-quantity"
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
          <Label htmlFor="receipt-batch-number">
            {t("receipt.batchNumber")}
          </Label>
          <Input
            id="receipt-batch-number"
            name="batchNumber"
            type="text"
            value={batchNumber}
            onChange={(event) => {
              setBatchNumber(event.target.value);
            }}
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="receipt-expiration-date">
            {t("receipt.expirationDate")}
          </Label>
          <Input
            id="receipt-expiration-date"
            name="expirationDate"
            type="date"
            value={expirationDate}
            onChange={(event) => {
              setExpirationDate(event.target.value);
            }}
            disabled={isSubmitting}
          />
        </div>

        {requiresOpeningDate ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="receipt-opening-expiration-date">
              {t("receipt.openingExpirationDate")}
            </Label>
            <Input
              id="receipt-opening-expiration-date"
              name="openingExpirationDate"
              type="date"
              value={openingExpirationDate}
              onChange={(event) => {
                setOpeningExpirationDate(event.target.value);
              }}
              disabled={isSubmitting}
              aria-required="true"
            />
            <span className="type-caption text-muted-foreground">
              {t("receipt.openingExpirationHint", {
                quantity: openingStock,
                unit: openingUnit,
              })}
            </span>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="receipt-reason">{t("receipt.reason")}</Label>
          <Input
            id="receipt-reason"
            name="reason"
            type="text"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
            disabled={isSubmitting}
          />
          <span className="type-caption text-muted-foreground">
            {t("receipt.reasonHint", { code: BATCH_RECEIPT_REASON_CODE })}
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
            <span className="type-body font-semibold">{t("receipt.resultTitle")}</span>
            <span>
              {t("receipt.resultStock", {
                before: outcome.stockBefore,
                after: outcome.stockAfter,
                unit: outcome.unit,
              })}
            </span>
            <span>
              {t("receipt.resultBatch", {
                batch: outcome.batchNumber,
                quantity: outcome.quantity,
                unit: outcome.unit,
                date: outcome.expirationDate.slice(0, 10),
              })}
            </span>
            {outcome.openingBatchNumber === null ? null : (
              <span>
                {t("receipt.resultOpening", {
                  batch: outcome.openingBatchNumber,
                  quantity: outcome.openingBatchQuantity ?? 0,
                  unit: outcome.unit,
                  date: (outcome.openingBatchExpirationDate ?? "").slice(0, 10),
                })}
              </span>
            )}
            <span className="text-amount tabular-nums">
              {t("receipt.resultCost", {
                cost: formatFCFA(outcome.totalCost),
              })}
            </span>
            <span>{t("receipt.resultReason", { reason: outcome.reason })}</span>
          </div>
        )}

        <Button
          variant="outline"
          type="submit"
          disabled={
            isSubmitting ||
            productId === "" ||
            (requiresOpeningDate && openingExpirationDate === "")
          }
        >
          {t("receipt.submit")}
        </Button>
      </form>
    </InventorySection>
  );
}
