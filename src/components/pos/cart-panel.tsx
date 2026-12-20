"use client";

import { MoveHorizontal, Percent } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Amount } from "@/components/ui/amount";
import { Button } from "@/components/ui/button";
import { centsToDecimalString } from "@/lib/pos-cart";

import { CartErrorAlert } from "./cart-error-alert";
import { CartLineItem } from "./cart-line-item";
import { PosEmptyState } from "./pos-empty-state";
import { usePosCart } from "./pos-cart-provider";
import { TicketActionsBar } from "./ticket-actions-bar";
import { TicketDiscountDialog } from "./ticket-discount-dialog";

/**
 * Panneau du panier — `FCT-301`, `FCT-304`, `FCT-305`, `FCT-306`.
 *
 * ## Deux emplacements, un seul composant
 *
 * Le même panneau est rendu dans la **colonne de droite** (tablette et
 * desktop, 35 % de l'écran — `FCT-301`) et dans la **feuille basse**
 * (mobile). Les deux rendus partagent donc exactement le même contenu : le
 * caissier ne voit jamais deux paniers différents.
 *
 * ## Ce que le panneau affiche
 *
 * - le nombre de lignes et le **total** (`RG-029`) ;
 * - les lignes, avec leurs remises et leurs notes ;
 * - les **totaux** : sous-total, remises, total.
 *
 * ## La hiérarchie du panneau
 *
 * Le panneau est une **grappe** : un en-tête (titre + compte des lignes +
 * réglage des gestes), le corps (les lignes), puis un **pied** — les totaux,
 * qui sont le point de lecture du caissier. Le total est donc mis en avant
 * (`type-title`, chiffres tabulaires) et les totaux intermédiaires restent
 * discrets (`type-body`, texte atténué).
 *
 * Le bouton « PAYER » n'est **pas** livré ici : il relève de `FCT-401`
 * (`P3.6`) et reste l'**action primaire unique** de l'écran.
 */

/**
 * Panneau du panier.
 *
 * @returns Le panneau.
 */
export function CartPanel() {
  const t = useTranslations("pos");
  const {
    state,
    totals,
    error,
    dismissError,
    gesturesEnabled,
    setGesturesEnabled,
  } = usePosCart();
  const [openLineId, setOpenLineId] = useState<string | null>(null);
  const [isDiscountOpen, setDiscountOpen] = useState(false);

  const showGlobalError = error !== null && error.productId !== openLineId;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="type-heading text-foreground">{t("cart.title")}</h3>

        <div className="flex items-center gap-1">
          <span className="type-caption text-muted-foreground">
            {t("cart.count", { count: totals.lineCount })}
          </span>

          {/*
            Les gestes swipe sont **désactivables** (`FCT-306`) : la
            suppression accidentelle d'une ligne doit rester possible à
            neutraliser. L'état est annoncé par `aria-pressed`.
          */}
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={gesturesEnabled}
            aria-label={t("cart.gesturesToggle")}
            title={t("cart.gesturesToggle")}
            onClick={() => {
              setGesturesEnabled(!gesturesEnabled);
            }}
          >
            <MoveHorizontal aria-hidden="true" />
          </Button>
        </div>
      </div>

      {showGlobalError ? (
        <div className="flex items-start gap-2">
          <CartErrorAlert error={error} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              dismissError();
            }}
          >
            {t("cart.dismissError")}
          </Button>
        </div>
      ) : null}

      {state.lines.length === 0 ? (
        <PosEmptyState variant="cart" title={t("cart.empty")} />
      ) : (
        <ul
          aria-label={t("cart.linesLabel")}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
        >
          {state.lines.map((line) => (
            <CartLineItem
              key={line.productId}
              line={line}
              isPopoverOpen={openLineId === line.productId}
              onTogglePopover={() => {
                setOpenLineId((current) =>
                  current === line.productId ? null : line.productId,
                );
              }}
              onClosePopover={() => {
                setOpenLineId(null);
              }}
            />
          ))}
        </ul>
      )}

      {/*
        Les **totaux** sont le point de lecture du caissier : ils vivent dans
        un **pied** surélevé (`surface-2`), et le total est mis en avant
        (rôle `title`, chiffres tabulaires) face aux totaux intermédiaires
        (rôle `body`, texte atténué).
      */}
      <div className="flex flex-col gap-1 rounded-card border border-border-subtle bg-surface-2 px-4 py-3">
        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("cart.subtotal")}</span>
          <Amount value={centsToDecimalString(totals.subtotalCents)} />
        </div>

        <div className="flex items-center justify-between type-body">
          <span className="text-muted-foreground">{t("cart.discounts")}</span>
          <Amount value={centsToDecimalString(totals.discountCents)} />
        </div>

        {/*
          La remise **globale** du ticket est affichée **à part** : elle
          s'applique après les remises de ligne (`FCT-308`) et le caissier
          doit voir ce qui vient d'où.
        */}
        {totals.ticketDiscountCents > 0 ? (
          <div className="flex items-center justify-between type-body">
            <span className="text-muted-foreground">
              {t("cart.ticketDiscount.applied")}
            </span>
            <Amount
              value={centsToDecimalString(totals.ticketDiscountCents)}
            />
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-border-subtle pt-2">
          <span className="type-heading text-foreground">{t("cart.total")}</span>
          <Amount
            value={centsToDecimalString(totals.totalCents)}
            size="title"
            className="text-foreground"
          />
        </div>
      </div>

      {/*
        Remise **globale** du ticket (`FCT-308`) : elle s'applique après les
        remises de ligne. Au-delà de 10 %, le **PIN Manager** est demandé
        (`RG-009`, `SEC-02`). L'action est **secondaire** : l'action primaire
        de l'écran reste « encaisser ».
      */}
      <Button
        variant="outline"
        onClick={() => {
          setDiscountOpen(true);
        }}
      >
        <Percent aria-hidden="true" />
        {t("cart.ticketDiscount.button")}
      </Button>

      <TicketDiscountDialog
        open={isDiscountOpen}
        onOpenChange={setDiscountOpen}
      />

      {/*
        Actions des **tickets suspendus** — « Suspendre » et « Tickets (N) »
        (`FCT-307`). Elles vivent dans le panneau du panier : le caissier les
        trouve au même endroit sur tablette, sur desktop et sur mobile, car le
        même panneau y est rendu.
      */}
      <TicketActionsBar />
    </div>
  );
}
