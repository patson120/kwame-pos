"use client";

import { useTranslations } from "next-intl";

import type { CartError } from "@/lib/pos-cart";

/**
 * Alerte d'erreur du panier — `RG-009`, `RG-008`, `AD-04`, `AD-17.4`.
 *
 * ## Aucun refus n'est **silencieux**
 *
 * Une remise de ligne refusée (supérieure à 10 %, `RG-009`) et un retour au
 * prix de détail refusé (`RG-008`) doivent être **visibles** : le message est
 * annoncé par un lecteur d'écran (`role="alert"`) et affiché en clair dans le
 * panier.
 */

/** Clés de traduction des codes d'erreur du panier (namespace `pos`). */
const ERROR_MESSAGE_KEYS = {
  "discount-requires-pin": "cart.errors.discountRequiresPin",
  "detail-price-requires-pin": "cart.errors.detailPriceRequiresPin",
  "detail-price-authorization-invalid":
    "cart.errors.detailPriceAuthorizationInvalid",
  "discount-exceeds-line": "cart.errors.discountExceedsLine",
  "invalid-discount": "cart.errors.invalidDiscount",
  "invalid-ticket-discount": "cart.errors.invalidTicketDiscount",
  "invalid-quantity": "cart.errors.invalidQuantity",
  "unknown-line": "cart.errors.unknownLine",
  "invalid-price": "cart.errors.invalidPrice",
} as const satisfies Record<CartError["code"], string>;

/** Propriétés de {@link CartErrorAlert}. */
export interface CartErrorAlertProps {
  /** Erreur à afficher. */
  readonly error: CartError;
  /**
   * Identifiant du message.
   *
   * Il permet à un appelant de **rattacher** l'erreur au champ qui l'a
   * provoquée (`aria-describedby`) : le message reste ainsi annoncé par le
   * lecteur d'écran **au même endroit** que le champ (`F6`).
   */
  readonly id?: string;
}

/**
 * Alerte d'erreur du panier.
 *
 * @param props Propriétés de l'alerte.
 * @returns L'alerte.
 */
export function CartErrorAlert({ error, id }: CartErrorAlertProps) {
  const t = useTranslations("pos");

  return (
    <p
      id={id}
      role="alert"
      className="flex-1 rounded-control border border-destructive/50 bg-surface-1 px-4 py-3 type-body font-medium text-foreground"
    >
      {t(ERROR_MESSAGE_KEYS[error.code])}
    </p>
  );
}
