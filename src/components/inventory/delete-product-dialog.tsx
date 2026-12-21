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
import {
  PRODUCT_ERROR_MESSAGE_KEYS,
  type ProductActionResult,
  type ProductErrorCode,
} from "@/lib/product-messages";
import type { ProductListItem } from "@/lib/product-types";

/**
 * Confirmation de suppression d'un produit — `FCT-502`.
 *
 * ## La suppression est **physique**, et parfois refusée
 *
 * Le modèle `Product` ne porte **aucun** champ d'activation : la suppression
 * est donc définitive. Elle est **refusée** si le produit possède un
 * historique (ventes, mouvements, lots, lignes d'achat) — le message d'erreur
 * renvoyé par la Server Action est alors **explicite et traduit**
 * (`errors.hasHistory`).
 *
 * Le dialogue affiche cette règle **avant** l'action : l'utilisateur n'agit
 * jamais dans l'ignorance de ce qui sera fait.
 */

/** Propriétés du dialogue de suppression. */
export interface DeleteProductDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Produit visé par la suppression (`null` si le dialogue est fermé). */
  readonly product: ProductListItem | null;
  /** Soumet la suppression et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<ProductActionResult>;
}

/**
 * Dialogue de confirmation de suppression.
 *
 * @param props Propriétés du dialogue.
 * @returns La boîte de dialogue.
 */
export function DeleteProductDialog({
  open,
  onOpenChange,
  product,
  onSubmit,
}: DeleteProductDialogProps) {
  const t = useTranslations("products");

  const [errorCode, setErrorCode] = useState<ProductErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setErrorCode(null);
  }, [open]);

  /**
   * Confirme la suppression.
   */
  async function handleConfirm(): Promise<void> {
    if (product === null) {
      return;
    }

    const formData = new FormData();
    formData.set("targetId", product.id);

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
            {t("delete.description", {
              name: product?.name ?? "",
            })}
          </DialogDescription>
        </DialogHeader>

        <p className="rounded-field border border-border-subtle bg-surface-2 px-4 py-3 type-body text-muted-foreground">
          {t("delete.warning")}
        </p>

        {errorCode !== null ? (
          <p
            role="alert"
            className="rounded-field border border-border-subtle bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {t(PRODUCT_ERROR_MESSAGE_KEYS[errorCode])}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
            disabled={isSubmitting}
          >
            {t("actions.cancel")}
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
