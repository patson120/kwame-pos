"use client";

import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useRef } from "react";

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
import { useSwipeGesture } from "./use-swipe-gesture";

/**
 * Ligne du panier — `FCT-304`, `FCT-305`, `FCT-306`, `RG-003`, `RG-008`,
 * `RG-014`, `FCT-309`.
 *
 * ## Le clic ouvre le popover (`FCT-305`)
 *
 * La ligne entière est un bouton : il ouvre le popover de ligne (quantité,
 * remise, note). La ligne porte donc `aria-haspopup="dialog"` et
 * `aria-expanded`, et le popover est **fermable au clavier** (`Échap`).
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

      applyQuickDiscount(
        line.productId,
        escalate
          ? QUICK_DISCOUNT_BASIS_POINTS.ten
          : QUICK_DISCOUNT_BASIS_POINTS.five,
      );
    },
    [applyQuickDiscount, line.discount, line.productId, removeLine],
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
        className="absolute inset-0 flex items-stretch justify-between overflow-hidden rounded-2xl"
      >
        <span className="flex items-center gap-2 bg-brand-emerald px-4 text-sm font-semibold text-white">
          {t("swipe.discountAction")}
        </span>
        <span className="flex items-center gap-2 bg-destructive px-4 text-sm font-semibold text-destructive-foreground">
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
          "relative flex items-stretch gap-1 rounded-2xl border border-border bg-card p-2",
          "shadow-clay-sm transition-transform duration-200 ease-clay",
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
          className="flex min-h-touch flex-1 flex-col items-start gap-1 rounded-xl px-2 py-1 text-left"
        >
          {/*
            Le libellé « (Prix gros) » est affiché **entre parenthèses après
            le nom du produit** (§13, règle 3 de rendu — `RG-008`).
          */}
          <span className="line-clamp-2 text-sm font-medium text-foreground">
            {line.name}
            {line.isWholesale ? ` (${t("wholesale.label")})` : ""}
          </span>

          <span className="text-xs text-muted-foreground">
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
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald/15 px-2 py-0.5 text-xs font-semibold text-foreground">
              {t("wholesale.badge", { price: formatCartFCFA(line.unitPriceCents) })}
            </span>
          ) : null}

          {/*
            Badge « Prix détail appliqué (autorisé) » — `RG-008` (dernière
            clause). Il **remplace** le badge « Prix gros appliqué » : la
            ligne a été dérogée par un responsable, et l'interface le dit.
          */}
          {derogationApplicable ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-foreground">
              {t("wholesale.detailPriceBadge", {
                price: formatCartFCFA(line.unitPriceCents),
              })}
            </span>
          ) : null}

          {discount !== null ? (
            <span className="inline-flex items-center rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-foreground">
              {discount.kind === "percent"
                ? t("cart.discountPercentBadge", {
                    percent: formatQuantityMilli(discount.basisPoints * 10, locale),
                  })
                : t("cart.discountAmountBadge", {
                    amount: formatCartFCFA(discount.amountCents),
                  })}
            </span>
          ) : null}

          {line.note.length > 0 ? (
            <span className="line-clamp-2 text-xs italic text-muted-foreground">
              {line.note}
            </span>
          ) : null}

          {line.stockLevel === "out-of-stock" ? (
            <span className="inline-flex items-center rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-destructive">
              {t("stock.outOfStock")}
            </span>
          ) : null}

          <span className="text-sm font-semibold text-foreground">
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
          anchorRef={triggerRef}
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
