"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ClipboardList, PackagePlus, Wallet } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/ui/amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { callServerAction } from "@/lib/action-result";
import { formatFCFA } from "@/lib/format";
import {
  PURCHASE_ERROR_MESSAGE_KEYS,
  type PurchaseErrorCode,
} from "@/lib/purchase-messages";
import type {
  PurchaseOrderListItem,
  PurchaseProductOption,
  SupplierListItem,
} from "@/lib/purchase-types";
import {
  SUPPLIER_PAYMENT_METHOD_LABEL_KEYS,
} from "@/lib/supplier-debt-labels";
import {
  SUPPLIER_PAYMENT_METHODS,
  type SupplierPaymentMethodValue,
} from "@/lib/supplier-debt-types";
import {
  createPurchaseOrderAction,
  payPurchaseOrderAction,
  receivePurchaseOrderAction,
} from "@/server/purchase/actions";

/**
 * Gestion des **bons de commande** — `FCT-602`, `FCT-603`, `RG-030`, `RG-001`.
 *
 * ## Les trois opérations
 *
 * | Opération | Effet |
 * | :--- | :--- |
 * | **Création** | fournisseur + lignes (produit, quantité, coût unitaire) ; le total est calculé par le serveur |
 * | **Réception** | stock **et** lots créés, lots **rattachés** au bon, mouvement `PURCHASE_IN`, dette fournisseur augmentée |
 * | **Paiement** | paiement **échelonné** : le `paidAmount` est cumulé, le solde fournisseur décrémenté |
 *
 * Les trois sont **atomiques** : tout ou rien (`RG-001`). Elles passent par
 * des Server Actions dont la permission **`purchases`** est revérifiée côté
 * serveur (`NFR-03`, `FCT-116`).
 *
 * ## Les lots sont créés à la réception — `RG-005`
 *
 * Un lot est créé **par ligne** du bon : son **numéro** et sa **date de
 * péremption** sont saisis par l'opérateur, et il est **rattaché** au bon de
 * commande (`ProductBatch.purchaseOrderId`). Un produit qui porte du stock
 * mais **aucun lot** déclenche la création d'un **lot d'ouverture** : sa date
 * de péremption est alors demandée à l'opérateur, l'application n'invente
 * aucune date.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px, les libellés sont **associés** aux
 * champs et les messages d'erreur sont **traduits** (`I18N-03`).
 */

/** Ligne saisie dans le formulaire de création d'un bon de commande. */
interface DraftLine {
  /** Produit commandé. */
  readonly productId: string;
  /** Quantité commandée. */
  readonly quantity: string;
  /** Coût unitaire saisi. */
  readonly unitCost: string;
}

/** Valeur sentinelle des sélecteurs « aucun choix ». */
const NO_SELECTION = "__none__";

/**
 * Nombre maximal de lignes d'un bon de commande.
 *
 * La borne est **la même** que celle du serveur (`readPurchaseOrderForm`) :
 * au-delà, la saisie serait refusée. L'interface l'applique donc en amont,
 * pour ne jamais présenter un formulaire voué à l'échec.
 */
const MAX_ORDER_LINES = 50;

/** Propriétés du panneau des bons de commande. */
export interface PurchaseOrderManagerProps {
  /** Bons de commande affichés. */
  readonly orders: readonly PurchaseOrderListItem[];
  /** Fournisseurs proposés. */
  readonly suppliers: readonly SupplierListItem[];
  /** Produits proposés. */
  readonly products: readonly PurchaseProductOption[];
}

/**
 * Panneau de gestion des bons de commande.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function PurchaseOrderManager({
  orders,
  suppliers,
  products,
}: PurchaseOrderManagerProps) {
  const t = useTranslations("suppliers");
  const router = useRouter();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<readonly DraftLine[]>([
    { productId: "", quantity: "1", unitCost: "" },
  ]);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrderListItem | null>(null);
  const [payTarget, setPayTarget] = useState<PurchaseOrderListItem | null>(null);
  const [payMethod, setPayMethod] = useState<SupplierPaymentMethodValue>("CASH");
  const [payReference, setPayReference] = useState("");
  const [errorCode, setErrorCode] = useState<PurchaseErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Remplace une ligne du brouillon.
   *
   * @param index Index de la ligne.
   * @param next Nouvelle ligne.
   */
  function updateLine(index: number, next: DraftLine): void {
    setLines((current) =>
      current.map((line, position) => (position === index ? next : line)),
    );
  }

  /**
   * Ajoute une ligne au brouillon.
   */
  function addLine(): void {
    setLines((current) => [
      ...current,
      { productId: "", quantity: "1", unitCost: "" },
    ]);
  }

  /**
   * Supprime une ligne du brouillon.
   *
   * @param index Index de la ligne.
   */
  function removeLine(index: number): void {
    setLines((current) =>
      current.length === 1
        ? current
        : current.filter((_line, position) => position !== index),
    );
  }

  /**
   * Crée le bon de commande.
   */
  async function handleCreate(): Promise<void> {
    const formData = new FormData();
    formData.set("supplierId", supplierId);
    formData.set("lineCount", String(lines.length));

    lines.forEach((line, index) => {
      formData.set(`productId_${String(index)}`, line.productId);
      formData.set(`quantity_${String(index)}`, line.quantity);
      formData.set(`unitCost_${String(index)}`, line.unitCost);
    });

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => createPurchaseOrderAction(formData),
        { ok: false, code: "access-denied", targetId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setIsCreateOpen(false);
      setSupplierId("");
      setLines([{ productId: "", quantity: "1", unitCost: "" }]);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Reçoit le bon de commande (stock + lots).
   */
  async function handleReceive(formData: FormData): Promise<void> {
    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => receivePurchaseOrderAction(formData),
        { ok: false, code: "access-denied", targetId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setReceiveTarget(null);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * Paie le bon de commande (paiement échelonné).
   */
  async function handlePay(formData: FormData): Promise<void> {
    formData.set("method", payMethod);
    formData.set("reference", payReference);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => payPurchaseOrderAction(formData),
        { ok: false, code: "access-denied", targetId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setPayTarget(null);
      setPayMethod("CASH");
      setPayReference("");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList aria-hidden="true" />
          {t("orders.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("orders.subtitle")}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <Button
          onClick={() => {
            setErrorCode(null);
            setIsCreateOpen(true);
          }}
          className="w-fit"
        >
          {t("orders.create")}
        </Button>

        {errorCode === null ? null : (
          <p
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {t(PURCHASE_ERROR_MESSAGE_KEYS[errorCode])}
          </p>
        )}

        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("orders.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((order) => (
              <li
                key={order.id}
                className="flex flex-col gap-3 rounded-2xl border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-foreground">
                      {order.reference}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {order.supplierName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {order.lines
                        .map(
                          (line) =>
                            `${line.productName} × ${String(line.quantity)}`,
                        )
                        .join(", ")}
                    </span>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Amount value={order.totalAmount} className="font-semibold" />
                    <span className="text-xs text-muted-foreground">
                      {t("orders.remaining", {
                        amount: formatFCFA(order.remainingAmount),
                      })}
                    </span>

                    {order.isFullyPaid ? (
                      <Badge variant="success">{t("orders.status.paid")}</Badge>
                    ) : order.isReceived ? (
                      <Badge variant="warning">
                        {t("orders.status.unpaid")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">
                        {t("orders.status.pending")}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.isReceived ? null : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setErrorCode(null);
                        setReceiveTarget(order);
                      }}
                    >
                      <PackagePlus aria-hidden="true" />
                      {t("orders.receive")}
                    </Button>
                  )}

                  {order.isReceived && !order.isFullyPaid ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setErrorCode(null);
                        setPayTarget(order);
                      }}
                    >
                      <Wallet aria-hidden="true" />
                      {t("orders.pay")}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Création d'un bon de commande */}
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("orders.createTitle")}</DialogTitle>
              <DialogDescription>
                {t("orders.createDescription")}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="order-supplier">{t("orders.supplier")}</Label>
                <Select
                  value={supplierId === "" ? NO_SELECTION : supplierId}
                  onValueChange={(value) => {
                    setSupplierId(value === NO_SELECTION ? "" : value);
                  }}
                >
                  <SelectTrigger id="order-supplier">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {lines.map((line, index) => {
                const product = products.find(
                  (candidate) => candidate.id === line.productId,
                );

                return (
                  <fieldset
                    key={index}
                    className="flex flex-col gap-3 rounded-2xl border border-border p-3"
                  >
                    <legend className="px-1 text-xs uppercase tracking-wide text-muted-foreground">
                      {t("orders.line", { index: index + 1 })}
                    </legend>

                    <div className="flex flex-col gap-2">
                      <Label htmlFor={`order-product-${String(index)}`}>
                        {t("orders.product")}
                      </Label>
                      <Select
                        value={line.productId === "" ? NO_SELECTION : line.productId}
                        onValueChange={(value) => {
                          const selected =
                            value === NO_SELECTION ? undefined : value;

                          updateLine(index, {
                            ...line,
                            productId: value === NO_SELECTION ? "" : value,
                            unitCost:
                              selected === undefined
                                ? line.unitCost
                                : (products.find(
                                    (candidate) => candidate.id === selected,
                                  )?.costPrice ?? line.unitCost),
                          });
                        }}
                      >
                        <SelectTrigger id={`order-product-${String(index)}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((candidate) => (
                            <SelectItem key={candidate.id} value={candidate.id}>
                              {candidate.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`order-quantity-${String(index)}`}>
                          {t("orders.quantity")}
                        </Label>
                        <Input
                          id={`order-quantity-${String(index)}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          value={line.quantity}
                          onChange={(event) => {
                            updateLine(index, {
                              ...line,
                              quantity: event.target.value,
                            });
                          }}
                        />
                      </div>

                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`order-cost-${String(index)}`}>
                          {t("orders.unitCost")}
                        </Label>
                        <Input
                          id={`order-cost-${String(index)}`}
                          inputMode="numeric"
                          value={line.unitCost}
                          onChange={(event) => {
                            updateLine(index, {
                              ...line,
                              unitCost: event.target.value,
                            });
                          }}
                        />
                        {product === undefined ? null : (
                          <span className="text-xs text-muted-foreground">
                            {t("orders.catalogPrice", {
                              amount: formatFCFA(product.costPrice),
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        removeLine(index);
                      }}
                      disabled={lines.length === 1}
                    >
                      {t("orders.removeLine")}
                    </Button>
                  </fieldset>
                );
              })}

              <Button variant="outline" onClick={addLine} disabled={lines.length >= MAX_ORDER_LINES}>
                {t("orders.addLine")}
              </Button>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setIsCreateOpen(false);
                }}
                disabled={isSubmitting}
              >
                {t("actions.cancel")}
              </Button>
              <Button
                onClick={() => {
                  void handleCreate();
                }}
                disabled={isSubmitting || supplierId === ""}
              >
                {t("orders.create")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Réception d'un bon de commande */}
        <Dialog
          open={receiveTarget !== null}
          onOpenChange={(open) => {
            if (!open) {
              setReceiveTarget(null);
            }
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("orders.receiveTitle")}</DialogTitle>
              <DialogDescription>
                {t("orders.receiveDescription", {
                  reference: receiveTarget?.reference ?? "",
                })}
              </DialogDescription>
            </DialogHeader>

            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();

                const formData = new FormData(event.currentTarget);
                formData.set(
                  "purchaseOrderId",
                  receiveTarget?.id ?? "",
                );
                formData.set("lineCount", String(receiveTarget?.lines.length ?? 0));

                void handleReceive(formData);
              }}
            >
              {(receiveTarget?.lines ?? []).map((line, index) => {
                const product = products.find(
                  (candidate) => candidate.id === line.productId,
                );

                const requiresOpeningDate =
                  product !== undefined &&
                  !product.hasBatches &&
                  product.currentStock > 0;

                return (
                  <fieldset
                    key={line.id}
                    className="flex flex-col gap-3 rounded-2xl border border-border p-3"
                  >
                    <legend className="px-1 text-xs uppercase tracking-wide text-muted-foreground">
                      {line.productName} × {String(line.quantity)}
                    </legend>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`receive-batch-${String(index)}`}>
                          {t("orders.batchNumber")}
                        </Label>
                        <Input
                          id={`receive-batch-${String(index)}`}
                          name={`batchNumber_${String(index)}`}
                          autoComplete="off"
                          required
                        />
                      </div>

                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`receive-expiration-${String(index)}`}>
                          {t("orders.expirationDate")}
                        </Label>
                        <Input
                          id={`receive-expiration-${String(index)}`}
                          name={`expirationDate_${String(index)}`}
                          type="date"
                          required
                        />
                      </div>
                    </div>

                    {requiresOpeningDate ? (
                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`receive-opening-${String(index)}`}>
                          {t("orders.openingExpirationDate")}
                        </Label>
                        <Input
                          id={`receive-opening-${String(index)}`}
                          name={`openingExpirationDate_${String(index)}`}
                          type="date"
                          required
                        />
                        <span className="text-xs text-muted-foreground">
                          {t("orders.openingExpirationDateHint")}
                        </span>
                      </div>
                    ) : null}
                  </fieldset>
                );
              })}

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setReceiveTarget(null);
                  }}
                  disabled={isSubmitting}
                >
                  {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {t("orders.receive")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Paiement d'un bon de commande */}
        <Dialog
          open={payTarget !== null}
          onOpenChange={(open) => {
            if (!open) {
              setPayTarget(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("orders.payTitle")}</DialogTitle>
              <DialogDescription>
                {t("orders.payDescription", {
                  reference: payTarget?.reference ?? "",
                  amount: formatFCFA(payTarget?.remainingAmount ?? "0"),
                })}
              </DialogDescription>
            </DialogHeader>

            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();

                const formData = new FormData(event.currentTarget);
                formData.set("purchaseOrderId", payTarget?.id ?? "");

                void handlePay(formData);
              }}
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="payment-amount">{t("orders.amount")}</Label>
                <Input
                  id="payment-amount"
                  name="amount"
                  inputMode="numeric"
                  required
                />
                <span className="text-xs text-muted-foreground">
                  {t("orders.amountHint")}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="payment-method">{t("orders.method")}</Label>
                <Select
                  value={payMethod}
                  onValueChange={(value) => {
                    setPayMethod(value as SupplierPaymentMethodValue);
                  }}
                >
                  <SelectTrigger id="payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPLIER_PAYMENT_METHODS.map((candidate) => (
                      <SelectItem key={candidate} value={candidate}>
                        {t(SUPPLIER_PAYMENT_METHOD_LABEL_KEYS[candidate])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="payment-reference">{t("orders.reference")}</Label>
                <Input
                  id="payment-reference"
                  name="reference"
                  autoComplete="off"
                  required={payMethod !== "CASH"}
                  value={payReference}
                  onChange={(event) => {
                    setPayReference(event.target.value);
                  }}
                />
                <span className="text-xs text-muted-foreground">
                  {t("orders.referenceHint")}
                </span>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setPayTarget(null);
                  }}
                  disabled={isSubmitting}
                >
                  {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {t("orders.pay")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
