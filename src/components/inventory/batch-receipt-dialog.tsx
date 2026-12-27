"use client";

import { useTranslations } from "next-intl";

import { BatchReceiptPanel } from "@/components/inventory/batch-receipt-panel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { BatchProductOption } from "@/lib/batch-types";

/**
 * Boîte de dialogue de **réception de lot** — `FCT-505`, `RG-005`.
 *
 * ## Deux points d'entrée, **un seul** formulaire
 *
 * La boîte de dialogue est ouverte depuis deux endroits :
 *
 * - l'écran `/inventory`, par la rangée des **opérations de stock** (le
 *   produit reste à choisir) ;
 * - la **fiche produit**, par le geste « Entrer du stock » (le produit est
 *   **pré-sélectionné** : `productId`).
 *
 * Dans les deux cas, c'est le **même** composant `BatchReceiptPanel` qui est
 * rendu : le formulaire de réception n'existe **qu'en un seul endroit** dans
 * le code livré (`FCT-505`).
 *
 * ## Le chrome du dialogue
 *
 * Le dialogue porte le **titre** et la **description** de l'opération ; le
 * panneau porte le **formulaire**. La structure est celle du formulaire
 * produit (`product-form-dialog.tsx`) : titre, description, puis contenu.
 *
 * ## Accessibilité — `NFR-07`, `I18N-03`
 *
 * Le dialogue est **nommé** (`DialogTitle`) et **décrit**
 * (`DialogDescription`) ; son contenu défile si l'écran est court
 * (`max-h-[90dvh]`), pour que le bouton de validation reste atteignable au
 * pouce.
 */

/** Propriétés de la boîte de dialogue de réception de lot. */
export interface BatchReceiptDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Produits proposés à la réception. */
  readonly products: readonly BatchProductOption[];
  /**
   * Produit **pré-sélectionné** (`null` ou absent = aucun).
   *
   * La fiche produit passe l'identifiant du produit affiché : l'opérateur
   * n'a plus à le choisir.
   */
  readonly productId?: string | null;
}

/**
 * Boîte de dialogue de réception de lot.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function BatchReceiptDialog({
  open,
  onOpenChange,
  products,
  productId = null,
}: BatchReceiptDialogProps) {
  const t = useTranslations("batches");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("receipt.title")}</DialogTitle>
          <DialogDescription>{t("receipt.subtitle")}</DialogDescription>
        </DialogHeader>

        {/*
          La clé force le **remontage** du formulaire quand le produit
          pré-sélectionné change : la saisie d'un produit ne doit jamais
          fuiter vers un autre.
        */}
        <BatchReceiptPanel
          key={productId ?? "none"}
          products={products}
          initialProductId={productId}
        />
      </DialogContent>
    </Dialog>
  );
}
