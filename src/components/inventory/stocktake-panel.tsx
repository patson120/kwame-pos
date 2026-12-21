"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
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
import { formatFCFA } from "@/lib/format";
import { selectHint } from "@/lib/select-hint";
import {
  STOCKTAKE_ERROR_MESSAGE_KEYS,
  type StocktakeActionResult,
  type StocktakeErrorCode,
} from "@/lib/stocktake-messages";
import type { StocktakeProductOption } from "@/lib/stocktake-types";
import { recordStocktakeAction } from "@/server/stock/actions";

/**
 * Panneau d'**inventaire physique** de l'écran `/inventory` — `FCT-507`,
 * `RG-004`, `RG-001`, `SEC-01`.
 *
 * ## Ce que fait l'utilisateur
 *
 * 1. il choisit le **produit** inventorié ;
 * 2. il saisit la **quantité comptée** (et non l'écart) ;
 * 3. il saisit le **motif**, **obligatoire** (`RG-004`) ;
 * 4. il confirme : la Server Action calcule l'écart **côté serveur**, écrit
 *    un mouvement `ADJUSTMENT` de quantité **signée** — **valorisé au prix
 *    d'achat** — et l'entrée d'audit `STOCK_ADJUST`, le tout dans **une seule
 *    transaction** (`RG-001`).
 *
 * ## Le **surplus** est autorisé — `FCT-507`
 *
 * Un écart **positif** (le compté dépasse le stock en base) est **accepté** :
 * le surplus est versé dans un **lot d'ouverture**, dont la **date de
 * péremption est fournie par l'opérateur** — l'application n'invente aucune
 * date, et l'invariant « `Σ lots = currentStock` » (§14.5) reste exact.
 *
 * ## Les écritures passent par une Server Action — `NFR-03`
 *
 * Le panneau n'accède **jamais** à la base : il déclenche `recordStocktakeAction()`
 * (permission **`stock`** revérifiée côté serveur) puis rafraîchit l'affichage
 * pour refléter l'état réel en base.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px, les libellés sont **associés** aux
 * champs (`htmlFor` / `id`) et les messages d'erreur sont **traduits**
 * (`I18N-03`).
 */

/** Propriétés du panneau d'inventaire physique. */
export interface StocktakePanelProps {
  /** Produits proposés. */
  readonly products: readonly StocktakeProductOption[];
}

/**
 * Panneau d'inventaire physique.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function StocktakePanel({ products }: StocktakePanelProps) {
  const t = useTranslations("stocktake");
  const router = useRouter();
  const toast = useToast();

  const [productId, setProductId] = useState("");
  const [countedQuantity, setCountedQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [surplusExpirationDate, setSurplusExpirationDate] = useState("");
  const [errorCode, setErrorCode] = useState<StocktakeErrorCode | null>(null);
  const [outcome, setOutcome] = useState<StocktakeActionResult["outcome"]>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selected = products.find((product) => product.id === productId);

  /**
   * Soumet l'inventaire physique et rafraîchit l'affichage.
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
    formData.set("countedQuantity", countedQuantity);
    formData.set("reason", reason);
    formData.set("surplusExpirationDate", surplusExpirationDate);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => recordStocktakeAction(formData),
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
       * L'inventaire est confirmé par un **toast** : le **bilan** (écart,
       * stock avant/après, lots concernés) reste **affiché** dans le panneau
       * — c'est lui qui porte la preuve de l'écriture (`SEC-01`).
       */
      toast.success(t("result.title"));
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  const batches =
    outcome === null
      ? ""
      : outcome.batches
          .map((batch) => `${batch.batchNumber} (${String(batch.quantity)})`)
          .join(", ");

  return (
    <InventorySection
      title={t("title")}
      description={t("subtitle")}
      icon={<ClipboardCheck aria-hidden="true" className="size-5 text-primary" />}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="stocktake-product">{t("product")}</Label>
          <Select
            value={productId === "" ? undefined : productId}
            onValueChange={(value) => {
              setProductId(value);
            }}
          >
            <SelectTrigger id="stocktake-product">
              <SelectValue {...selectHint(t("productPlaceholder"))} />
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
          <Label htmlFor="stocktake-counted">{t("countedQuantity")}</Label>
          <Input
            id="stocktake-counted"
            name="countedQuantity"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={countedQuantity}
            onChange={(event) => {
              setCountedQuantity(event.target.value);
            }}
            disabled={isSubmitting}
          />
          <span className="type-caption text-muted-foreground">
            {t("countedQuantityHint")}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="stocktake-reason">{t("reason")}</Label>
          <Input
            id="stocktake-reason"
            name="reason"
            type="text"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
            disabled={isSubmitting}
            aria-required="true"
          />
          <span className="type-caption text-muted-foreground">{t("reasonHint")}</span>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="stocktake-expiration">{t("surplusExpirationDate")}</Label>
          <Input
            id="stocktake-expiration"
            name="surplusExpirationDate"
            type="date"
            value={surplusExpirationDate}
            onChange={(event) => {
              setSurplusExpirationDate(event.target.value);
            }}
            disabled={isSubmitting}
          />
          <span className="type-caption text-muted-foreground">
            {t("surplusExpirationDateHint")}
          </span>
        </div>

        {errorCode === null ? null : (
          <p
            role="alert"
            className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(STOCKTAKE_ERROR_MESSAGE_KEYS[errorCode])}
          </p>
        )}

        {outcome === null ? null : (
          <div
            role="status"
            className="flex flex-col gap-1 rounded-field border border-border-subtle bg-success-subtle px-4 py-3 type-body text-success"
          >
            <span className="type-body font-semibold">{t("result.title")}</span>

            {outcome.difference === 0 ? (
              <span>{t("result.noDifference")}</span>
            ) : (
              <span>
                {t("result.difference", {
                  difference: outcome.difference,
                  unit: outcome.unit,
                })}
              </span>
            )}

            <span>
              {t("result.stock", {
                before: outcome.stockBefore,
                after: outcome.stockAfter,
                unit: outcome.unit,
              })}
            </span>

            <span className="text-amount tabular-nums">
              {t("result.value", {
                amount: formatFCFA(outcome.unitCost),
              })}
            </span>

            {outcome.batches.length === 0 ? null : (
              <span>{t("result.batches", { batches })}</span>
            )}

            <span>{t("result.reason", { reason: outcome.reason })}</span>

            {outcome.audited ? <span>{t("result.audit")}</span> : null}
          </div>
        )}

        <Button
          variant="outline"
          type="submit"
          disabled={isSubmitting || productId === ""}
        >
          {t("submit")}
        </Button>

        {selected === undefined ? null : (
          <span className="flex flex-col gap-1 type-caption text-muted-foreground">
            <span>
              {t("stockHint", {
                quantity: selected.currentStock,
                unit: selected.unit,
              })}
            </span>
            <span>
              {selected.hasBatches ? t("batchesHint") : t("noBatchesHint")}
            </span>
          </span>
        )}
      </form>
    </InventorySection>
  );
}
