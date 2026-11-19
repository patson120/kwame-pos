"use client";

import { useCallback, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import {
  DEFAULT_SWIPE_OPTIONS,
  isHorizontalGestureCandidate,
  resolveSwipeDirection,
  type SwipeDirection,
} from "@/lib/pos-cart-swipe";

/**
 * Geste **swipe** du panier — `FCT-306`, `UI-07`, `CTX-08`.
 *
 * ## Le geste est une **alternative**, jamais l'unique chemin
 *
 * La suppression et la remise restent accessibles au **clic** et au
 * **clavier** (bouton de suppression de la ligne, boutons de remise rapide
 * dans le popover de ligne) : `FCT-306` n'est jamais imposé comme seul moyen
 * d'agir.
 *
 * ## Le geste peut être **désactivé**
 *
 * `enabled` passe à `false` : la ligne ne suit plus le doigt et aucun geste
 * n'est déclenché. Le réglage est exposed par le panneau du panier
 * (« gestes du panier ») et persisté (`src/lib/pos-cart-storage.ts`).
 *
 * ## Le défilement vertical n'est **jamais** confisqué
 *
 * Dès que le déplacement vertical domine le déplacement horizontal, le geste
 * est abandonné (`isHorizontalGestureCandidate`) : l'utilisateur continue de
 * faire défiler la liste. La ligne ne suit le doigt que pendant un geste
 * **horizontal**.
 *
 * ## Aucune animation coûteuse (`AD-07`, `CTX-08`)
 *
 * Le suivi du doigt est un `transform` CSS ; la remise en place est une
 * transition CSS. Aucune bibliothèque d'animation, aucun moteur 3D, aucune
 * boucle `requestAnimationFrame` : le budget d'image du terminal reste
 * entièrement disponible pour la grille.
 */

/** Options du hook de geste. */
export interface SwipeGestureOptions {
  /** `false` pour neutraliser complètement le geste. */
  readonly enabled: boolean;
  /** Callback invoqué quand un geste est reconnu. */
  readonly onSwipe: (direction: SwipeDirection) => void;
  /** Distance horizontale minimale, en pixels. */
  readonly thresholdPx?: number;
  /** Durée maximale d'un geste, en millisecondes. */
  readonly maxDurationMs?: number;
}

/** Gestionnaires d'événements renvoyés par le hook. */
export interface SwipeGestureHandlers {
  /** Début du geste. */
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  /** Déplacement du pointeur. */
  readonly onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  /** Fin du geste. */
  readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  /** Annulation du geste (interruption du système, par exemple). */
  readonly onPointerCancel: () => void;
  /** Déplacement horizontal courant de la ligne, en pixels. */
  readonly offsetX: number;
}

/** Déplacement minimal (en pixels) avant capture du pointeur. */
const POINTER_CAPTURE_THRESHOLD_PX = 8;

/** Déplacement horizontal maximal suivi par la ligne, en pixels. */
const MAX_TRACKED_OFFSET_PX = 160;

/** État interne d'un geste en cours. */
interface GestureOrigin {
  /** Abscisse de départ, en pixels. */
  readonly x: number;
  /** Ordonnée de départ, en pixels. */
  readonly y: number;
  /** Instant de départ, en millisecondes. */
  readonly time: number;
  /** Identifiant du pointeur. */
  readonly pointerId: number;
}

/**
 * Hook de geste swipe horizontal.
 *
 * @param options Options du hook.
 * @returns Les gestionnaires d'événements et le déplacement courant.
 */
export function useSwipeGesture({
  enabled,
  onSwipe,
  thresholdPx = DEFAULT_SWIPE_OPTIONS.thresholdPx,
  maxDurationMs = DEFAULT_SWIPE_OPTIONS.maxDurationMs,
}: SwipeGestureOptions): SwipeGestureHandlers {
  const originRef = useRef<GestureOrigin | null>(null);
  const capturedRef = useRef(false);
  const [offsetX, setOffsetX] = useState(0);

  const reset = useCallback((): void => {
    originRef.current = null;
    capturedRef.current = false;
    setOffsetX(0);
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>): void => {
      if (!enabled) {
        return;
      }

      originRef.current = {
        x: event.clientX,
        y: event.clientY,
        time: event.timeStamp,
        pointerId: event.pointerId,
      };
      capturedRef.current = false;
    },
    [enabled],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>): void => {
      const origin = originRef.current;

      if (!enabled || origin === null || origin.pointerId !== event.pointerId) {
        return;
      }

      const deltaX = event.clientX - origin.x;
      const deltaY = event.clientY - origin.y;

      // Défilement vertical dominant : le geste est abandonné (`FCT-306`).
      if (!isHorizontalGestureCandidate(deltaX, deltaY)) {
        reset();

        return;
      }

      if (
        !capturedRef.current &&
        Math.abs(deltaX) >= POINTER_CAPTURE_THRESHOLD_PX
      ) {
        capturedRef.current = true;

        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // La capture du pointeur est un confort : son absence (navigateur
          // ancien, pointeur déjà relâché) n'interrompt pas le geste.
        }
      }

      const clamped = Math.max(
        -MAX_TRACKED_OFFSET_PX,
        Math.min(MAX_TRACKED_OFFSET_PX, deltaX),
      );

      setOffsetX(clamped);
    },
    [enabled, reset],
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>): void => {
      const origin = originRef.current;

      if (!enabled || origin === null || origin.pointerId !== event.pointerId) {
        reset();

        return;
      }

      const deltaX = event.clientX - origin.x;
      const deltaY = event.clientY - origin.y;
      const durationMs = event.timeStamp - origin.time;
      const direction = resolveSwipeDirection(
        { deltaX, deltaY, durationMs },
        { thresholdPx, maxDurationMs },
      );

      reset();

      if (direction !== "none") {
        onSwipe(direction);
      }
    },
    [enabled, maxDurationMs, onSwipe, reset, thresholdPx],
  );

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: reset,
    offsetX,
  };
}
