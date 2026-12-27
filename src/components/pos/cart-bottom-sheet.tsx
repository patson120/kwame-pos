"use client";

import { ChevronUp, ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import { formatCartFCFA } from "@/lib/pos-cart";
import { cn } from "@/lib/utils";

import { CartPanel } from "./cart-panel";
import { POS_CART_SHEET_BOTTOM_CLASS } from "./pos-mobile-layout";
import { usePosCart } from "./pos-cart-provider";

/**
 * Feuille basse du panier (mobile) — `FCT-301`, `UI-07`.
 *
 * ## Le badge du total
 *
 * La feuille est **réduite** à une barre qui porte le **nombre de lignes** et
 * le **total** (`RG-029`) : le caissier voit le montant de la vente en cours
 * sans avoir à ouvrir la feuille. C'est le « badge du total » exigé par
 * `FCT-301`.
 *
 * ## Animation **CSS** uniquement (`AD-07`, `CTX-08`)
 *
 * L'ouverture et la fermeture sont un `transform` CSS : aucune bibliothèque
 * d'animation, aucun moteur 3D, aucune boucle de rendu. La feuille reste donc
 * fluide sur un smartphone d'entrée de gamme.
 *
 * ## Le contenu fermé est **inaccessible**
 *
 * Le panneau n'est monté que lorsque la feuille est ouverte : aucun élément
 * focusable ne reste caché dans la page (accessibilité `NFR-07`).
 */

/** Identifiant de la feuille basse (cible de `aria-controls`). */
const CART_SHEET_ID = "pos-cart-sheet";

/** Déplacement vertical (en pixels) requis pour fermer la feuille au doigt. */
const DRAG_CLOSE_THRESHOLD_PX = 48;

/**
 * Feuille basse du panier.
 *
 * @returns La feuille basse.
 */
export function CartBottomSheet() {
  const t = useTranslations("pos");
  const { totals } = usePosCart();
  const [isOpen, setIsOpen] = useState(false);
  const dragOriginRef = useRef<number | null>(null);

  // `Échap` ferme la feuille ouverte.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  /**
   * Ouvre ou ferme la feuille.
   */
  const toggle = useCallback((): void => {
    setIsOpen((current) => !current);
  }, []);

  /**
   * Début d'un glissement sur la poignée.
   *
   * @param event Événement de pointeur.
   */
  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>): void => {
      dragOriginRef.current = event.clientY;
    },
    [],
  );

  /**
   * Fin d'un glissement sur la poignée : le geste ferme la feuille.
   *
   * @param event Événement de pointeur.
   */
  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>): void => {
      const origin = dragOriginRef.current;
      dragOriginRef.current = null;

      if (origin === null) {
        return;
      }

      if (event.clientY - origin > DRAG_CLOSE_THRESHOLD_PX) {
        setIsOpen(false);
      }
    },
    [],
  );

  return (
    <>
      {isOpen ? (
        <div
          aria-hidden="true"
          onClick={() => {
            setIsOpen(false);
          }}
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
        />
      ) : null}

      <section
        id={CART_SHEET_ID}
        aria-label={t("cart.label")}
        className={cn(
          /*
           * Plan `z-40` — **sous** la modale de ligne (`z-[45]`), qui est son
           * **support** : sur mobile, c'est cette feuille qui porte les
           * lignes du panier, donc la modale qui s'ouvre dessus. Le PIN
           * Manager (`z-50`) et les toasts (`z-60`) restent, eux, **au-dessus**
           * de la modale (`P12.3`).
           */
          "fixed inset-x-0 z-40 flex flex-col rounded-t-[20px] border-t border-border-subtle",
          "bg-surface-1 shadow-elev-2",
          "transition-transform duration-slow ease-clay lg:hidden",
          "h-[75vh] max-h-[34rem]",
          /*
           * La feuille est posée **au-dessus** du bouton « PAYER »
           * (`4.25rem` → 68 px, puis 56 px de bouton) : elle ne le chevauche
           * donc jamais, et le bouton reste visible même feuille ouverte
           * (`UI-07`, `NFR-07`).
           */
          POS_CART_SHEET_BOTTOM_CLASS,
          isOpen ? "translate-y-0" : "translate-y-[calc(100%_-_5rem)]",
        )}
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="flex h-20 shrink-0 flex-col items-stretch justify-center gap-1 px-3 pt-2"
        >
          <span
            aria-hidden="true"
            className="mx-auto h-1 w-10 rounded-pill bg-border"
          />

          {/*
            Barre réduite : elle porte le **nombre de lignes** et le **total**
            (« badge du total », `FCT-301`). Elle est un bouton : la feuille
            s'ouvre au clic comme au clavier.
          */}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={isOpen}
            aria-controls={CART_SHEET_ID}
            className="flex min-h-touch w-full items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface-2 px-3 py-2 text-left sm:px-4"
          >
            <span className="flex shrink-0 items-center gap-2 type-body font-medium">
              <ShoppingCart className="size-5 shrink-0" aria-hidden="true" />
              {t("cart.count", { count: totals.lineCount })}
            </span>

            {/*
              Le total du ticket : il peut **réduire** sa largeur (`min-w-0`) et
              se replier sur deux lignes plutôt que de déborder de la barre
              repliée — un ticket de plusieurs centaines de milliers de FCFA
              reste lisible sur un écran de 360 px (`RG-029`, `NFR-07`).
            */}
            <span className="min-w-0 type-title text-amount tabular-nums text-foreground">
              {formatCartFCFA(totals.totalCents)}
            </span>

            <ChevronUp
              aria-hidden="true"
              className={cn(
                "size-5 shrink-0 transition-transform duration-slow ease-clay",
                isOpen ? "rotate-180" : "rotate-0",
              )}
            />
          </button>
        </div>

        {isOpen ? (
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-4">
            <CartPanel />
          </div>
        ) : null}
      </section>
    </>
  );
}
