"use client";

import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useRef } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatCartFCFA,
  formatQuantityMilli,
  isDetailPriceAuthorizationApplicable,
  lineTotalCents,
  type CartLine,
} from "@/lib/pos-cart";
import {
  QUICK_DISCOUNT_BASIS_POINTS,
  type SwipeDirection,
} from "@/lib/pos-cart-swipe";
import { cn } from "@/lib/utils";

import { CartLinePopover } from "./cart-line-popover";
import { usePosCart } from "./pos-cart-provider";
import { usePosToast } from "./pos-toast";
import { useSwipeGesture } from "./use-swipe-gesture";

/**
 * Ligne du panier — `FCT-304`, `FCT-305`, `FCT-306`, `RG-003`, `RG-008`,
 * `RG-014`, `FCT-309`.
 *
 * ## Le clic ouvre la modale (`FCT-305`)
 *
 * La ligne entière est un bouton : il ouvre la modale de ligne (quantité,
 * remise, note). La ligne porte donc `aria-haspopup="dialog"` et
 * `aria-expanded`, et la modale est **fermable au clavier** (`Échap`).
 * La modale est **centrée à l'écran**, avec un **voile** (`P12.3`) : elle
 * n'est plus ancrée à la ligne, mais elle **rend le focus** à la ligne
 * lorsqu'elle se ferme.
 *
 * ## Les gestes sont une **alternative** (`FCT-306`)
 *
 * - **swipe gauche** → suppression de la ligne ;
 * - **swipe droit** → remise rapide : **−5 %**, puis **−10 %** au second
 *   swipe (les deux valeurs du CDC sont donc atteignables par le geste seul).
 *
 * Le chemin **non gestuel** reste disponible : bouton « retirer » sur la
 * ligne, boutons de remise rapide dans le popover. Le geste peut en outre être
 * **désactivé** depuis le panneau du panier.
 *
 * ## Aucun stock n'est décrémenté
 *
 * La ligne en rupture (`RG-003`) est **signalée** mais reste utilisable : le
 * stock n'est décrémenté qu'au moment de la vente (`P3.8`), dans la
 * transaction unique exigée par `RG-001`.
 */

/** Propriétés de {@link CartLineItem}. */
export interface CartLineItemProps {
  /** Ligne affichée. */
  readonly line: CartLine;
  /** `true` si le popover de la ligne est ouvert. */
  readonly isPopoverOpen: boolean;
  /** Ouvre ou ferme le popover de la ligne. */
  readonly onTogglePopover: () => void;
  /**
   * Ferme le popover de la ligne.
   *
   * @param restoreFocus `true` pour rendre le focus à la ligne.
   */
  readonly onClosePopover: (restoreFocus: boolean) => void;
}

/**
 * Ligne du panier.
 *
 * @param props Propriétés de la ligne.
 * @returns La ligne.
 */
export function CartLineItem({
  line,
  isPopoverOpen,
  onTogglePopover,
  onClosePopover,
}: CartLineItemProps) {
  const t = useTranslations("pos");
  const locale = useLocale();
  const { removeLine, applyQuickDiscount, gesturesEnabled } = usePosCart();
  const { notify } = usePosToast();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const suppressClickRef = useRef(false);

  /**
   * Applique le geste reconnu — `FCT-306`.
   *
   * @param direction Sens du geste.
   */
  const handleSwipe = useCallback(
    (direction: SwipeDirection): void => {
      suppressClickRef.current = true;

      if (direction === "left") {
        removeLine(line.productId);

        return;
      }

      const discount = line.discount;
      const escalate =
        discount !== null &&
        discount.kind === "percent" &&
        discount.basisPoints === QUICK_DISCOUNT_BASIS_POINTS.five;

      const basisPoints = escalate
        ? QUICK_DISCOUNT_BASIS_POINTS.ten
        : QUICK_DISCOUNT_BASIS_POINTS.five;

      applyQuickDiscount(line.productId, basisPoints);

      /*
       * Le geste est **muet** : un toast confirme la remise appliquée, sans
       * interrompre le caissier (`CDC v2.32` § 4.3, pattern « toast »).
       */
      notify(
        "success",
        t("cart.discountPercentBadge", {
          percent: formatQuantityMilli(basisPoints * 10, locale),
        }),
      );
    },
    [
      applyQuickDiscount,
      line.discount,
      line.productId,
      locale,
      notify,
      removeLine,
      t,
    ],
  );

  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, offsetX } =
    useSwipeGesture({
      enabled: gesturesEnabled,
      onSwipe: handleSwipe,
    });

  const discount = line.discount;

  /*
   * La dérogation « prix détail autorisé » (`RG-008`) : elle n'est affichée
   * que tant qu'elle **vaut encore** — c'est-à-dire tant que la quantité de
   * la ligne est celle qui a été autorisée.
   */
  const derogationApplicable = isDetailPriceAuthorizationApplicable(line);

  return (
    <li data-cart-line className="relative">
      {/*
        Fonds des actions révélées par le geste : la suppression à gauche, la
        remise rapide à droite. Les libellés sont **décoratifs** (`aria-hidden`)
        : l'action elle-même est annoncée par le bouton de suppression et par
        le popover, qui portent les libellés accessibles.
      */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-stretch justify-between overflow-hidden rounded-card"
      >
        <span className="flex items-center gap-2 bg-primary px-4 type-body font-semibold text-primary-foreground">
          {t("swipe.discountAction")}
        </span>
        <span className="flex items-center gap-2 bg-destructive px-4 type-body font-semibold text-destructive-foreground">
          {t("swipe.deleteAction")}
        </span>
      </div>

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{ transform: `translateX(${String(offsetX)}px)` }}
        className={cn(
          "relative flex items-stretch gap-1 rounded-card border border-border-subtle bg-surface-1 p-2",
          "shadow-elev-1 transition-[transform,background-color,border-color] duration-base ease-clay",
          "hover:border-border",
          "touch-pan-y select-none",
        )}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isPopoverOpen}
          onClick={() => {
            // Un clic qui suit un geste ne doit pas ouvrir le popover.
            if (suppressClickRef.current) {
              suppressClickRef.current = false;

              return;
            }

            onTogglePopover();
          }}
          className="flex min-h-touch flex-1 flex-col items-start gap-1 rounded-control px-2 py-1 text-left"
        >
          {/*
            Le libellé « (Prix gros) » est affiché **entre parenthèses après
            le nom du produit** (§13, règle 3 de rendu — `RG-008`).
          */}
          <span className="line-clamp-2 type-body font-medium text-foreground">
            {line.name}
            {line.isWholesale ? ` (${t("wholesale.label")})` : ""}
          </span>

          <span className="type-caption text-amount text-muted-foreground">
            {formatQuantityMilli(line.quantityMilli, locale)}
            {" × "}
            {formatCartFCFA(line.unitPriceCents)}
            {line.unit.length > 0 ? ` / ${line.unit}` : ""}
          </span>

          {/*
            Badge « Prix gros appliqué » — `FCT-309`. Il porte **le montant
            appliqué** et **le libellé** : l'indicateur est donc sans
            ambiguïté (`AD-17.5`).
          */}
          {line.isWholesale ? (
            <Badge variant="success" className="text-amount">
              {t("wholesale.badge", { price: formatCartFCFA(line.unitPriceCents) })}
            </Badge>
          ) : null}

          {/*
            Badge « Prix détail appliqué (autorisé) » — `RG-008` (dernière
            clause). Il **remplace** le badge « Prix gros appliqué » : la
            ligne a été dérogée par un responsable, et l'interface le dit.
          */}
          {derogationApplicable ? (
            <Badge variant="warning" className="text-amount">
              {t("wholesale.detailPriceBadge", {
                price: formatCartFCFA(line.unitPriceCents),
              })}
            </Badge>
          ) : null}

          {discount !== null ? (
            <Badge variant="accent" className="text-amount">
              {discount.kind === "percent"
                ? t("cart.discountPercentBadge", {
                    percent: formatQuantityMilli(discount.basisPoints * 10, locale),
                  })
                : t("cart.discountAmountBadge", {
                    amount: formatCartFCFA(discount.amountCents),
                  })}
            </Badge>
          ) : null}

          {line.note.length > 0 ? (
            <span className="line-clamp-2 type-caption italic text-muted-foreground">
              {line.note}
            </span>
          ) : null}

          {line.stockLevel === "out-of-stock" ? (
            <Badge variant="destructive">{t("stock.outOfStock")}</Badge>
          ) : null}

          <span className="type-body font-semibold text-amount text-foreground">
            {formatCartFCFA(lineTotalCents(line))}
          </span>
        </button>

        {/*
          Chemin **non gestuel** de la suppression : le bouton reste accessible
          au clavier et à la souris (`FCT-306` est un chemin alternatif).
        */}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("cart.remove")}
          onClick={() => {
            removeLine(line.productId);
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      {isPopoverOpen ? (
        <CartLinePopover
          line={line}
          onClose={(restoreFocus) => {
            onClosePopover(restoreFocus);

            if (restoreFocus) {
              // Le focus revient sur la ligne d'origine (`FCT-305`).
              triggerRef.current?.focus();
            }
          }}
        />
      ) : null}
    </li>
  );
}
