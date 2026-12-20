"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";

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
import {
  centsToDecimalString,
  type CartDiscountInput,
} from "@/lib/pos-cart";

import { usePosCart } from "./pos-cart-provider";

/**
 * Boîte de dialogue de la **remise globale du ticket** — `FCT-308`,
 * `RG-009`.
 *
 * ## Les deux formes sont proposées (`FCT-308`)
 *
 * La remise se saisit **en FCFA** ou **en pourcentage** : le caissier
 * choisit la forme qui lui convient, la remise s'applique **après** les
 * remises de ligne.
 *
 * ## Le seuil de `RG-009` est **explicite**
 *
 * Sans validation du responsable, la remise est **limitée à 10 %** du
 * total : au-delà, le **PIN Manager** est demandé et la remise est appliquée
 * dès que le responsable l'a validée. La remise est de toute façon **bornée**
 * au total : le total du ticket ne peut jamais devenir négatif.
 *
 * ## Le total est **recalculé immédiatement**
 *
 * Les totaux affichés dans le panier suivent la saisie : le caissier voit
 * l'effet de la remise avant de l'appliquer.
 */

/** Modes de remise proposés — `FCT-308` (« FCFA ou % »). */
type TicketDiscountMode = "amount" | "percent";

/** Propriétés de {@link TicketDiscountDialog}. */
export interface TicketDiscountDialogProps {
  /** État d'ouverture de la boîte de dialogue. */
  readonly open: boolean;
  /** Changement d'état d'ouverture. */
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * Boîte de dialogue de la remise globale du ticket.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function TicketDiscountDialog({
  open,
  onOpenChange,
}: TicketDiscountDialogProps) {
  const t = useTranslations("pos");
  const { state, totals, applyTicketDiscount, clearTicketDiscount } =
    usePosCart();
  const [mode, setMode] = useState<TicketDiscountMode>("percent");
  const [value, setValue] = useState("");
  const valueId = useId();
  const modeId = useId();

  // La saisie repart à zéro à chaque ouverture : une remise n'est jamais
  // réappliquée par mégarde.
  useEffect(() => {
    if (open) {
      setValue("");
    }
  }, [open]);

  /**
   * Applique la remise saisie.
   */
  const handleApply = (): void => {
    const input: CartDiscountInput = {
      kind: mode,
      value,
    };

    void applyTicketDiscount(input);
  };

  const hasDiscount = state.ticketDiscount !== null && state.ticketDiscount !== undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("cart.ticketDiscount.title")}</DialogTitle>
          <DialogDescription>
            {t("cart.ticketDiscount.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label id={modeId}>{t("cart.ticketDiscount.value")}</Label>
          <div
            role="group"
            aria-labelledby={modeId}
            className="flex flex-wrap gap-2"
          >
            <Button
              variant={mode === "percent" ? "default" : "outline"}
              aria-pressed={mode === "percent"}
              onClick={() => {
                setMode("percent");
              }}
            >
              {t("cart.ticketDiscount.percent")}
            </Button>
            <Button
              variant={mode === "amount" ? "default" : "outline"}
              aria-pressed={mode === "amount"}
              onClick={() => {
                setMode("amount");
              }}
            >
              {t("cart.ticketDiscount.amount")}
            </Button>
          </div>

          <Input
            id={valueId}
            value={value}
            inputMode="decimal"
            autoComplete="off"
            aria-label={t("cart.ticketDiscount.value")}
            onChange={(event) => {
              setValue(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleApply();
              }
            }}
          />

          <p className="type-caption text-muted-foreground">
            {t("cart.ticketDiscount.hint")}
          </p>
          <p className="type-caption text-muted-foreground">
            {t("cart.ticketDiscount.limitHint")}
          </p>
        </div>

        {hasDiscount ? (
          <div className="flex items-center justify-between gap-2 rounded-card border border-border-subtle bg-surface-2 p-3">
            <span className="type-body font-medium">
              {t("cart.ticketDiscount.applied")}
            </span>
            <Amount
              value={centsToDecimalString(totals.ticketDiscountCents)}
            />
          </div>
        ) : (
          <p className="type-body text-muted-foreground">
            {t("cart.ticketDiscount.empty")}
          </p>
        )}

        <DialogFooter>
          {hasDiscount ? (
            <Button
              variant="outline"
              onClick={() => {
                clearTicketDiscount();
              }}
            >
              {t("cart.ticketDiscount.remove")}
            </Button>
          ) : null}

          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("pinManager.cancel")}
          </Button>

          <Button onClick={handleApply}>
            {t("cart.ticketDiscount.apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
