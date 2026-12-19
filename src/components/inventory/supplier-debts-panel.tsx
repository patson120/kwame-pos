"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { useState, type SubmitEvent } from "react";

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
import type { SupplierDebtsResult } from "@/lib/purchase-types";
import {
  SUPPLIER_DEBT_STATUS_LABEL_KEYS,
  SUPPLIER_PAYMENT_METHOD_LABEL_KEYS,
} from "@/lib/supplier-debt-labels";
import {
  SUPPLIER_PAYMENT_METHODS,
  type SupplierDebtDetail,
  type SupplierPaymentMethodValue,
} from "@/lib/supplier-debt-types";
import { paySupplierDebtAction } from "@/server/purchase/actions";

/**
 * Vue des **dettes fournisseurs** — `FCT-603`, `RG-030`.
 *
 * ## La source est le **grand livre**
 *
 * Le panneau lit le résultat de `listSupplierDebts()` : le total, la part
 * adossée aux bons de commande, la part d'ouverture, le **détail des dettes**
 * et le **détail des règlements** (montant, mode, référence, date). Aucune
 * entrée du journal d'audit n'est analysée : le journal ne conserve que la
 * **trace** de l'action (`SEC-01`).
 *
 * ## La séparation avec les dettes **clients** est **stricte** — `RG-030`
 *
 * Cette vue ne présente que le module **fournisseurs** : aucune donnée du
 * modèle `Debt` (dettes **clients**) n'y figure. Les deux dettes sont donc
 * distinctes **par construction**, et pas seulement par le libellé affiché.
 *
 * ## Le règlement — `FCT-603`
 *
 * L'opérateur règle **n'importe quelle dette** : le solde d'ouverture comme
 * la dette d'un bon de commande. Le montant est **libre** (règlement partiel
 * autorisé) mais **borné** au reste dû, et le mode est **borné** à la liste
 * blanche des modes fournisseurs (`CASH`, `MOMO`, `ORANGE_MONEY`).
 *
 * ## Accessibilité — `NFR-07`
 *
 * Les cibles tactiles font au moins 48 px, les libellés sont **associés** aux
 * champs et les messages d'erreur sont **traduits** (`I18N-03`).
 */

/** Propriétés du panneau des dettes fournisseurs. */
export interface SupplierDebtsPanelProps {
  /** Situation de dette des fournisseurs. */
  readonly debts: SupplierDebtsResult;
}

/** Mode de règlement retenu dans le formulaire de règlement. */
const DEFAULT_METHOD: SupplierPaymentMethodValue = "CASH";

/**
 * Panneau des dettes fournisseurs.
 *
 * @param props Propriétés du panneau.
 * @returns Le panneau.
 */
export function SupplierDebtsPanel({ debts }: SupplierDebtsPanelProps) {
  const t = useTranslations("suppliers");
  const locale = useLocale();
  const router = useRouter();

  const [target, setTarget] = useState<SupplierDebtDetail | null>(null);
  const [method, setMethod] = useState<SupplierPaymentMethodValue>(
    DEFAULT_METHOD,
  );
  const [reference, setReference] = useState("");
  const [errorCode, setErrorCode] = useState<PurchaseErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "short" });

  const listed = debts.suppliers.filter(
    (supplier) => supplier.hasDebt || supplier.debts.length > 0,
  );

  /**
   * Ouvre le formulaire de règlement d'une dette.
   *
   * @param debt Dette à régler.
   */
  function openSettlement(debt: SupplierDebtDetail): void {
    setTarget(debt);
    setMethod(DEFAULT_METHOD);
    setReference("");
    setErrorCode(null);
  }

  /**
   * Soumet le règlement de la dette.
   *
   * @param event Événement de soumission.
   */
  async function handleSettlement(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (target === null) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    formData.set("debtId", target.id);
    formData.set("method", method);
    formData.set("reference", reference);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await callServerAction(
        () => paySupplierDebtAction(formData),
        { ok: false, code: "access-denied", targetId: null },
      );

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      setTarget(null);
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("debts.title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("debts.subtitle")}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {t("debts.totalGlobal")}
            </span>
            <Amount value={debts.totalGlobal} className="text-xl font-semibold" />
          </div>

          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            <span>
              {t("debts.totalUnpaidOrders", {
                amount: formatFCFA(debts.totalUnpaidOrders, {
                  withCurrency: false,
                }),
              })}
            </span>
            <span>
              {t("debts.totalOpeningBalance", {
                amount: formatFCFA(debts.totalOpeningBalance, {
                  withCurrency: false,
                }),
              })}
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">{t("debts.distinctionNote")}</p>

        {listed.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("debts.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {listed.map((supplier) => (
              <li
                key={supplier.supplierId}
                className="flex flex-col gap-3 rounded-2xl border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-foreground">
                      {supplier.supplierName}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {supplier.phone}
                      {supplier.company === null ? "" : ` · ${supplier.company}`}
                    </span>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Amount value={supplier.balance} className="font-semibold" />
                    <span className="text-xs text-muted-foreground">
                      {t("debts.unpaidOrders", {
                        count: supplier.unpaidOrderCount,
                        amount: formatFCFA(supplier.unpaidOrderTotal, {
                          withCurrency: false,
                        }),
                      })}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("debts.openingBalance", {
                        amount: formatFCFA(supplier.openingBalance, {
                          withCurrency: false,
                        }),
                      })}
                    </span>
                  </div>
                </div>

                {supplier.isReconciled ? (
                  <Badge variant="success">{t("debts.reconciled")}</Badge>
                ) : (
                  <Badge variant="destructive">
                    {t("debts.notReconciled")}
                  </Badge>
                )}

                {supplier.debts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("debts.noDebts")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {supplier.debts.map((debt) => (
                      <li
                        key={debt.id}
                        className="flex flex-col gap-2 rounded-2xl border border-border p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="text-sm font-medium text-foreground">
                              {debt.label}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t("debts.debtTotal", {
                                amount: formatFCFA(debt.totalAmount, {
                                  withCurrency: false,
                                }),
                              })}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t("debts.debtRemaining", {
                                amount: formatFCFA(debt.remainingAmount, {
                                  withCurrency: false,
                                }),
                              })}
                            </span>
                          </div>

                          <div className="flex flex-col items-end gap-2">
                            <Badge
                              variant={
                                debt.status === "PAID"
                                  ? "success"
                                  : debt.status === "PARTIAL"
                                    ? "warning"
                                    : "outline"
                              }
                            >
                              {t(SUPPLIER_DEBT_STATUS_LABEL_KEYS[debt.status])}
                            </Badge>

                            {debt.isOpen ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  openSettlement(debt);
                                }}
                              >
                                <Wallet aria-hidden="true" />
                                {t("debts.settle")}
                              </Button>
                            ) : null}
                          </div>
                        </div>

                        {debt.payments.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {t("debts.noPayments")}
                          </p>
                        ) : (
                          <ul className="flex flex-col gap-1">
                            {debt.payments.map((payment) => (
                              <li
                                key={payment.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                              >
                                <span>
                                  {t(SUPPLIER_PAYMENT_METHOD_LABEL_KEYS[payment.method])}
                                  {" · "}
                                  {dateFormat.format(new Date(payment.createdAt))}
                                  {payment.reference === null
                                    ? ""
                                    : ` · ${t("debts.referenceShort", {
                                        reference: payment.reference,
                                      })}`}
                                </span>
                                <span className="font-medium text-foreground">
                                  <Amount value={payment.amount} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-2">
          <Badge variant="outline">{t("debts.scopeBadge")}</Badge>
        </div>

        <Dialog
          open={target !== null}
          onOpenChange={(open) => {
            if (!open) {
              setTarget(null);
            }
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("debts.settleTitle")}</DialogTitle>
              <DialogDescription>
                {t("debts.settleDescription", {
                  label: target?.label ?? "",
                  amount: formatFCFA(target?.remainingAmount ?? "0"),
                })}
              </DialogDescription>
            </DialogHeader>

            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                void handleSettlement(event);
              }}
            >
              <div className="flex flex-col gap-2">
                <Label htmlFor="debt-amount">{t("debts.amount")}</Label>
                <Input
                  id="debt-amount"
                  name="amount"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                />
                <span className="text-xs text-muted-foreground">
                  {t("debts.amountHint")}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="debt-method">{t("debts.methodLabel")}</Label>
                <Select
                  value={method}
                  onValueChange={(value) => {
                    setMethod(value as SupplierPaymentMethodValue);
                  }}
                >
                  <SelectTrigger id="debt-method">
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
                <Label htmlFor="debt-reference">{t("debts.reference")}</Label>
                <Input
                  id="debt-reference"
                  name="reference"
                  autoComplete="off"
                  required={method !== "CASH"}
                  value={reference}
                  onChange={(event) => {
                    setReference(event.target.value);
                  }}
                />
                <span className="text-xs text-muted-foreground">
                  {t("debts.referenceHint")}
                </span>
              </div>

              {errorCode === null ? null : (
                <p
                  role="alert"
                  className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
                >
                  {t(PURCHASE_ERROR_MESSAGE_KEYS[errorCode])}
                </p>
              )}

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setTarget(null);
                  }}
                  disabled={isSubmitting}
                >
                  {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {t("debts.settle")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
