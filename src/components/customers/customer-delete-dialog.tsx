"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CUSTOMER_ERROR_MESSAGE_KEYS,
  type CustomerActionResult,
  type CustomerErrorCode,
} from "@/lib/customers-messages";
import type { CustomerListItem } from "@/lib/customers-types";

/**
 * Confirmation de **suppression** d'un client — `FCT-701`, décision `D2` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Le refus est explicite
 *
 * Un client qui porte un **historique** (ventes ou dettes) n'est pas
 * supprimé : le serveur refuse, et ce refus est **tracé** avec son motif
 * (`D10`). Le message affiché est donc explicite : il ne laisse pas croire
 * à une suppression effective.
 *
 * Le bouton de suppression n'est **jamais désactivé** hors opération en
 * cours (`AD-08`) : l'utilisateur peut toujours tenter l'action, et le
 * serveur tranche.
 */

/** Propriétés de la boîte de confirmation. */
export interface CustomerDeleteDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Client visé par la suppression. */
  readonly customer: CustomerListItem | null;
  /** Soumet la suppression et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<CustomerActionResult>;
}

/**
 * Confirmation de suppression.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function CustomerDeleteDialog({
  open,
  onOpenChange,
  customer,
  onSubmit,
}: CustomerDeleteDialogProps) {
  const t = useTranslations("customers");

  const [errorCode, setErrorCode] = useState<CustomerErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Demande la suppression du client.
   */
  async function handleConfirm(): Promise<void> {
    if (customer === null) {
      return;
    }

    const formData = new FormData();
    formData.set("targetId", customer.id);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("delete.title")}</DialogTitle>
          <DialogDescription>
            {t("delete.description", { name: customer?.name ?? "" })}
          </DialogDescription>
        </DialogHeader>

        {customer?.hasHistory === true ? (
          <p className="rounded-field border border-border-subtle bg-surface-2 px-4 py-3 type-body text-muted-foreground">
            {t("delete.historyWarning")}
          </p>
        ) : null}

        {errorCode === null ? null : (
          <p
            role="alert"
            className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(CUSTOMER_ERROR_MESSAGE_KEYS[errorCode])}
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
            {t("delete.cancel")}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isSubmitting}
          >
            {t("delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
