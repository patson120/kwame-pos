"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type SubmitEvent } from "react";

import { Amount } from "@/components/ui/amount";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatFCFA } from "@/lib/format";
import {
  DEBT_REFUND_ERROR_MESSAGE_KEYS,
  DEBT_REFUND_METHODS,
  DEBT_REFUND_METHOD_LABEL_KEYS,
  parseDebtRefundCents,
  type DebtRefundActionResult,
  type DebtRefundErrorCode,
  type DebtRefundMethod,
} from "@/lib/customers-debt-refund";
import type { CustomerDebtView } from "@/lib/customers-types";

/**
 * Dialogue d'**encaissement d'un remboursement de dette** — `FCT-704`,
 * `RG-017`, `RG-018`, `RG-029`, et les décisions `D1`, `D15` et `D16` de
 * l'architecte (sous-lot `P4.2a`).
 *
 * ## Le dialogue ne **décide** rien (`D2`)
 *
 * Il ne valide **pas** le montant : le serveur relit la dette, recalcule le
 * solde restant dû et **borne** le montant. Le dialogue ne fait que
 * refléter le code de refus renvoyé par la Server Action, traduit dans la
 * langue active (`I18N-03`).
 *
 * ## Le solde restant dû est **toujours visible** (`D15`, `D16`)
 *
 * Il est affiché en permanence, dans une zone `aria-live` : l'opérateur
 * sait, à tout instant, combien le client doit encore — et la valeur
 * **mise à jour** après un remboursement est annoncée par la même zone.
 *
 * ## L'action « solder » (`D16`)
 *
 * Elle propose le **solde restant exact** : c'est une aide à la saisie, pas
 * une décision — le serveur recalcule de toute façon.
 *
 * ## Aucun bouton n'est désactivé hors opération en cours (`AD-08`)
 *
 * Le bouton d'enregistrement est désactivé **pendant** l'appel ; tous les
 * autres restent actionnables.
 */

/** Propriétés du dialogue de remboursement. */
export interface DebtRefundDialogProps {
  /** `true` si le dialogue est ouvert. */
  readonly open: boolean;
  /** Ferme le dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Dette remboursée. */
  readonly debt: CustomerDebtView | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<DebtRefundActionResult>;
}

/**
 * Échappe un texte destiné à une fenêtre d'impression.
 *
 * @param value Texte à échapper.
 * @returns Le texte échappé.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Imprime un reçu de remboursement — **non bloquant** (`FCT-406`).
 *
 * L'échec de l'impression (fenêtre bloquée, imprimante absente) **n'annule
 * jamais** le remboursement : il est déjà écrit en base. La fonction ne
 * lève donc jamais.
 *
 * @param text Texte du reçu.
 */
function printReceipt(text: string): void {
  try {
    const popup = window.open(
      "",
      "kwame-debt-refund-receipt",
      "width=420,height=680,menubar=no,toolbar=no",
    );

    if (popup === null) {
      return;
    }

    popup.document.write(
      `<pre style="font-family:monospace;font-size:12px;white-space:pre">${escapeHtml(text)}</pre>`,
    );
    popup.document.close();
    popup.focus();
    popup.print();
  } catch {
    // L'impression est **non bloquante** : le remboursement reste acquis.
  }
}

/**
 * Dialogue de remboursement d'une dette client.
 *
 * @param props Propriétés du dialogue.
 * @returns Le dialogue.
 */
export function DebtRefundDialog({
  open,
  onOpenChange,
  debt,
  onSubmit,
}: DebtRefundDialogProps) {
  const t = useTranslations("customers");
  const toast = useToast();

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<DebtRefundMethod>("CASH");
  const [reference, setReference] = useState("");
  const [errorCode, setErrorCode] = useState<DebtRefundErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receiptText, setReceiptText] = useState<string | null>(null);
  const [newRemaining, setNewRemaining] = useState<string | null>(null);

  const remaining = debt?.remainingAmount ?? "0";

  // Le formulaire est (re)rempli à chaque ouverture : aucune saisie d'un
  // remboursement ne subsiste dans un autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setAmount("");
    setMethod("CASH");
    setReference("");
    setErrorCode(null);
    setReceiptText(null);
    setNewRemaining(null);
  }, [open, debt?.id]);

  /**
   * Soumet le formulaire de remboursement.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (debt === null) {
      return;
    }

    const formData = new FormData(event.currentTarget);

    formData.set("debtId", debt.id);
    formData.set("amount", amount);
    formData.set("method", method);
    formData.set("reference", reference);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok) {
        setErrorCode(result.code ?? "unknown");
        return;
      }

      /*
       * Le reçu est une **donnée serveur** : il est affiché tel qu'il a été
       * relu en base, et son solde restant dû est **figé** (`D13`).
       */
      setReceiptText(result.receipt?.text ?? null);
      setNewRemaining(result.receipt?.remaining ?? null);

      /*
       * Le remboursement est confirmé par un **toast** : le solde restant dû
       * est annoncé à l'oral, sans quitter la vue du reçu.
       */
      toast.success(
        t("refund.dialog.success", {
          amount: formatFCFA(result.receipt?.remaining ?? remaining),
        }),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isMobile = method !== "CASH";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("refund.dialog.title")}</DialogTitle>
          <DialogDescription>
            {t("refund.dialog.description", {
              customer: debt?.customerName ?? "",
            })}
          </DialogDescription>
        </DialogHeader>

        {receiptText === null ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              void handleSubmit(event);
            }}
          >
            {/*
             * Le solde restant dû est **toujours visible** et sa mise à jour
             * est annoncée (`D15`).
             */}
            <p
              aria-live="polite"
              className="rounded-field bg-surface-sunken px-4 py-3 type-body font-medium"
            >
              {t("refund.dialog.remainingLabel")}{" "}
              <Amount value={remaining} />
            </p>

            <div className="flex flex-col gap-2">
              <Label htmlFor="debt-refund-amount">
                {t("refund.dialog.amount")}
              </Label>
              <Input
                id="debt-refund-amount"
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(event) => {
                  const raw = event.target.value;
                  const cents = parseDebtRefundCents(raw);
                  const remainingCents = parseDebtRefundCents(remaining);

                  /*
                   * La saisie est **bornée** au solde restant dû affiché
                   * (`D16`) : le serveur recalcule de toute façon — le
                   * bornage n'est qu'une aide à la saisie, jamais une
                   * décision (`D2`).
                   */
                  if (
                    cents !== null &&
                    remainingCents !== null &&
                    cents > remainingCents
                  ) {
                    setAmount(remaining);
                    return;
                  }

                  setAmount(raw);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("refund.dialog.amountHint", {
                  amount: formatFCFA(remaining),
                })}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAmount(remaining);
                }}
              >
                {t("refund.dialog.settle")}
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="debt-refund-method">
                {t("refund.dialog.method")}
              </Label>
              <Select
                value={method}
                onValueChange={(value) => {
                  setMethod(value as DebtRefundMethod);
                }}
              >
                <SelectTrigger id="debt-refund-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEBT_REFUND_METHODS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(DEBT_REFUND_METHOD_LABEL_KEYS[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="type-caption text-muted-foreground">
                {t("refund.dialog.methodHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="debt-refund-reference">
                {t("refund.dialog.reference")}
              </Label>
              <Input
                id="debt-refund-reference"
                name="reference"
                autoComplete="off"
                required={isMobile}
                value={reference}
                onChange={(event) => {
                  setReference(event.target.value);
                }}
              />
              <p className="type-caption text-muted-foreground">
                {t("refund.dialog.referenceHint")}
              </p>
            </div>

            {errorCode === null ? null : (
              <p
                role="alert"
                className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
              >
                {t(DEBT_REFUND_ERROR_MESSAGE_KEYS[errorCode])}
              </p>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                }}
                disabled={isSubmitting}
              >
                {t("refund.dialog.cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {t("refund.dialog.submit")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <p aria-live="polite" className="type-body font-medium">
              {t("refund.dialog.success", {
                amount: formatFCFA(newRemaining ?? remaining),
              })}
            </p>

            <pre className="overflow-x-auto rounded-field bg-surface-sunken p-4 font-mono type-caption">
              {receiptText}
            </pre>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t("refund.dialog.close")}
              </Button>
              <Button
                onClick={() => {
                  printReceipt(receiptText);
                }}
              >
                {t("refund.dialog.print")}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
