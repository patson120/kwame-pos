"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  applyEneoMode,
  ENEO_MODE_NORMAL,
  ENEO_MODE_OLED,
  ENEO_MODE_STORAGE_KEY,
  readEneoMode,
  toggleEneoMode,
  type EneoElement,
  type EneoMode,
  type EneoStorage,
} from "@/lib/offline/eneo-mode";

/**
 * **Mode ENEO Outage** — bascule du thème OLED du poste — `FCT-905`, `UI-09`,
 * `CTX-01`, `D4`, `D5`, `D6`, `D8`.
 *
 * ## Un **clic**, une bascule
 *
 * Le hook expose une unique action : `toggle()`. Elle calcule le mode
 * suivant, l'**applique** au document (classe `dark`) et le **persiste**
 * (`localStorage`). Aucun menu, aucune confirmation, aucune étape
 * supplémentaire (`D5`).
 *
 * ## Le mode est **restauré** avant l'hydratation
 *
 * Le script inline du layout racine (`src/app/layout.tsx`) applique déjà la
 * classe `dark` **avant** le premier rendu : l'écran ne flashe donc jamais
 * en thème clair. Le hook se contente de **reconcilier** l'état React avec
 * la préférence persistée, et de l'appliquer si le script n'a pas pu le
 * faire (stockage refusé, par exemple) (`D6`).
 *
 * ## Le mode ne change **rien** à la logique
 *
 * Le hook ne touche ni aux prix, ni au stock, ni aux règles de gestion, ni
 * aux écritures : c'est une stricte présentation (`D8`).
 */

/**
 * Stockage local du poste — `null` hors navigateur.
 *
 * @returns Le `localStorage`, ou `null` s'il est inaccessible.
 */
function browserStorage(): EneoStorage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    /* Navigation privée ou stockage refusé : le poste reste utilisable. */
    return null;
  }
}

/**
 * Élément `<html>` du poste — `null` hors navigateur.
 *
 * @returns L'élément, ou `null` s'il est inaccessible.
 */
function browserRoot(): EneoElement | null {
  if (typeof document === "undefined") {
    return null;
  }

  return document.documentElement;
}

/**
 * État du Mode ENEO Outage — `FCT-905`, `D5`.
 */
export interface EneoModeState {
  /** Mode courant. */
  readonly mode: EneoMode;
  /** `true` si le thème OLED est actif. */
  readonly isOled: boolean;
  /**
   * Bascule le mode — **un clic** (`D5`).
   */
  readonly toggle: () => void;
}

/**
 * Pilote le Mode ENEO Outage — `FCT-905`, `D5`, `D6`.
 *
 * @returns L'état du mode et l'action de bascule.
 */
export function useEneoMode(): EneoModeState {
  const [mode, setMode] = useState<EneoMode>(ENEO_MODE_NORMAL);

  /*
   * Le mode courant est **mémorisé dans une référence** : l'action de
   * bascule ne dépend donc jamais de l'état React (et ne peut pas être
   * rejouée deux fois par un rendu strict).
   */
  const modeRef = useRef<EneoMode>(ENEO_MODE_NORMAL);

  /*
   * Restauration de la préférence persistée : le script inline l'a déjà
   * appliquée au document, le hook ne fait donc que **réconcilier** l'état
   * React avec elle (`D6`).
   */
  useEffect(() => {
    const stored = readEneoMode(browserStorage());

    modeRef.current = stored;
    setMode(stored);
    applyEneoMode(browserRoot(), stored);
  }, []);

  /*
   * Un autre onglet du même poste a changé le mode : la préférence est
   * relue, et le thème suit. Le mode reste ainsi **par poste** (`D6`).
   */
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const onStorage = (event: StorageEvent): void => {
      if (event.key !== null && event.key !== ENEO_MODE_STORAGE_KEY) {
        return;
      }

      const stored = readEneoMode(browserStorage());

      modeRef.current = stored;
      setMode(stored);
      applyEneoMode(browserRoot(), stored);
    };

    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggle = useCallback((): void => {
    const next = toggleEneoMode(modeRef.current, {
      storage: browserStorage(),
      element: browserRoot(),
    });

    modeRef.current = next;
    setMode(next);
  }, []);

  return { mode, isOled: mode === ENEO_MODE_OLED, toggle };
}
