"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatCartFCFA } from "@/lib/pos-cart";
import { cn } from "@/lib/utils";

import { PaymentPanel } from "./payment-panel";
import { POS_PAYER_DOCK_CLASS } from "./pos-mobile-layout";
import { usePosPayment } from "./pos-payment-provider";
import { SaleSuccessOverlay } from "./sale-success-overlay";

/**
 * Modale d'**encaissement** du terminal POS — `FCT-401`, `FCT-402`, `FCT-403`,
 * `RG-011`, `RG-012`, `RG-025`, `CTX-05`, `NFR-07`.
 *
 * ## Le bouton géant « PAYER » (`FCT-401`)
 *
 * Le bouton porte le **total du ticket**, mis à jour en temps réel : le
 * caissier voit ce qu'il doit encaisser sans quitter l'écran de caisse. Il
 * ouvre la **modale d'encaissement**, qui contient le panneau livré par
 * `P3.6` (coupures, saisie, monnaie, onglets MoMo / Orange Money, références,
 * flottants) : il n'existe donc **qu'un seul** code d'encaissement.
 *
 * ## La modale est **superposée** (`G2`)
 *
 * Elle est rendue **par-dessus** la page : aucune navigation n'a lieu, le
 * panier, le ticket et l'état du plan de paiement ne sont **pas** perdus.
 * `Échap` la ferme, le focus y est **maîtrisé** (il entre dans la modale, il
 * y reste, puis revient sur le bouton), et le fond de page ne défile plus
 * tant qu'elle est ouverte.
 *
 * ## Le bouton « PAYER » est un **dock** fixe (`UI-07`, `NFR-07`)
 *
 * Sur mobile, le bouton est **fixe**, posé juste au-dessus de la barre basse
 * de navigation (68 px) : il ne chevauche **ni** la barre basse, **ni** la
 * feuille basse du panier — il est **au-dessus** d'elle (132 → 212 px), avec
 * 8 px de respiration.
 *
 * ## Le bouton est **dense sur mobile**
 *
 * Il mesure **56 px** en dessous de 768 px (`h-14`) et **64 px** au-delà
 * (`md:h-16`) : la cible tactile reste très au-dessus des 48 px exigés
 * (`UI-07`, `NFR-07`), et le chrome fixe rend 8 px de plus à la grille sur
 * un écran de 360 px. La géométrie exacte est portée par
 * `src/components/pos/pos-mobile-layout.ts`.
 *
 * Son plan (`z-[45]`) est **au-dessus** de celui de la feuille (`z-40`) : le
 * bouton reste donc **visible et actionnable** même lorsque le caissier a
 * ouvert le panier — il encaisse sans avoir à refermer la feuille, et le
 * bouton ne disparaît jamais sans raison.
 *
 * ## Le refus est affiché **dedans** (`G2`, `AD-08`)
 *
 * Le bouton n'est **jamais désactivé** : si le panier est vide ou si la
 * caisse est fermée, la modale s'ouvre **et** le refus est affiché dans le
 * panneau. Aucun geste n'est silencieusement bloqué.
 *
 * ## Le contenu reste **monté** (`G2`)
 *
 * Le panneau d'encaissement est rendu en permanence et masqué (`display:
 * none`) tant que la modale est fermée : le montant, les coupures et les
 * onglets sont donc déjà là, et la modale s'ouvre sans latence.
 *
 * ## Après la vente, l'écran de **succès** (`FCT-406`)
 *
 * La validation de la vente remplace le panneau par l'écran « Cha-Ching » :
 * le caissier y vérifie le récapitulatif de ce qui a été encaissé, puis le
 * referme pour la vente suivante. L'écran est **non bloquant** : la vente
 * est déjà écrite, et le panier est déjà vidé.
 */

/** Identifiant de la modale (cible de `aria-controls`). */
const PAYMENT_MODAL_ID = "pos-payment-modal";

/** Sélecteur des éléments focusables de la modale. */
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/** Propriétés du {@link PaymentModal}. */
export interface PaymentModalProps {
  /**
   * Ouvre la modale au premier rendu — lien profond `?pay=1`.
   *
   * L'ouverture reste **côté client** : le lien ouvre l'encaissement sans
   * navigation, et l'état de la modale ne vit pas dans l'URL.
   */
  readonly defaultOpen?: boolean;
}

/**
 * Bouton géant « PAYER » et modale d'encaissement.
 *
 * @param props Propriétés de la modale.
 * @returns Le bouton et la modale.
 */
export function PaymentModal({ defaultOpen = false }: PaymentModalProps) {
  const t = useTranslations("pos.payment");
  const payment = usePosPayment();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  /**
   * Ouvre la modale d'encaissement.
   */
  const open = useCallback((): void => {
    setIsOpen(true);
  }, []);

  /**
   * Ferme la modale d'encaissement et rend le focus au bouton.
   */
  const close = useCallback((): void => {
    setIsOpen(false);
    triggerRef.current?.focus();
  }, []);

  // `Échap` ferme la modale ; `Tab` reste **piégé** dans le panneau.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const container = dialogRef.current;

    if (container === null) {
      return;
    }

    container.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();

        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((element) => element.getClientRects().length > 0);

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (first === undefined || last === undefined) {
        event.preventDefault();
        container.focus();

        return;
      }

      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === container)) {
        event.preventDefault();
        last.focus();

        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [close, isOpen]);

  // Le fond de page ne défile plus tant que la modale est ouverte.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previous = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  return (
    <>
      {/*
        Le **dock** du bouton « PAYER » (`UI-07`, `NFR-07`).

        Sur mobile, le bouton est **fixe**, posé juste au-dessus de la barre
        basse de navigation : il ne chevauche ni la barre basse, ni la feuille
        basse du panier (dont il est **au-dessus**). Son plan (`z-[45]`) est
        **au-dessus** de celui de la feuille (`z-40`) : le bouton reste donc
        visible et actionnable, y compris lorsque le panier est ouvert — le
        caissier encaisse sans avoir à refermer la feuille.
      */}
      <div className={POS_PAYER_DOCK_CLASS}>
        <Button
          ref={triggerRef}
          variant="accent"
          size="lg"
          className="h-14 w-full whitespace-normal type-title text-amount md:h-16"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={PAYMENT_MODAL_ID}
          onClick={open}
        >
          {/*
            Le bouton porte le **total à payer** : il tient donc compte de la
            conversion de fidélité, qui l'a déjà réduit (`FCT-702`, `D6`).
          */}
          {t("pay.label", {
            amount: formatCartFCFA(payment.totals.totalCents),
          })}
        </Button>
      </div>

      <div
        className={cn(
          "fixed inset-0 z-50 items-center justify-center p-4",
          isOpen ? "flex" : "hidden",
        )}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={close}
        />

        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={t("modal.label")}
          data-state={isOpen ? "open" : "closed"}
          tabIndex={-1}
          className="relative z-10 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-dialog outline-none"
        >
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-3 top-3 z-10"
            aria-label={t("modal.close")}
            onClick={close}
          >
            <X aria-hidden="true" />
          </Button>

          {/*
            L'écran de **succès** remplace le panneau d'encaissement après
            l'écriture de la vente (`FCT-406`) : le caissier voit le
            récapitulatif de ce qui a été encaissé, puis referme l'écran
            pour la vente suivante.
          */}
          {payment.sale === null ? (
            <PaymentPanel />
          ) : (
            <SaleSuccessOverlay
              sale={payment.sale}
              onClose={() => {
                payment.dismissSale();
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}