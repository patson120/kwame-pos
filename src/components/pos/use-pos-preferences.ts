"use client";

import { useCallback, useEffect, useState } from "react";

import {
  DEFAULT_POS_PREFERENCES,
  readPosPreferences,
  writePosPreferences,
  type PosPreferences,
} from "@/lib/pos-preferences";

/**
 * Préférences du poste de caisse — `UI-05`, `UI-06`.
 *
 * ## Le réglage est **par poste**
 *
 * Les préférences vivent dans le `localStorage` du poste (voir
 * `src/lib/pos-preferences.ts` pour la justification) : elles s'appliquent
 * donc à **tous** les rôles, sans passer par la base de données ni par une
 * permission d'administration.
 *
 * ## Application **instantanée**
 *
 * Chaque bascule est écrite immédiatement dans le `localStorage` : le moteur
 * de retour sensoriel (`src/lib/pos-feedback.ts`) relit les préférences au
 * moment de chaque son et de chaque vibration — le réglage s'applique donc
 * **sans rechargement** et sans état partagé fragile.
 */

/** Résultat du hook {@link usePosPreferences}. */
export interface UsePosPreferencesResult {
  /** Préférences courantes du poste. */
  readonly preferences: PosPreferences;
  /** Active ou désactive le retour sonore (`UI-06`). */
  readonly setSoundEnabled: (enabled: boolean) => void;
  /** Active ou désactive le retour haptique (`UI-05`). */
  readonly setHapticsEnabled: (enabled: boolean) => void;
}

/**
 * Lit et met à jour les préférences du poste.
 *
 * @returns Les préférences et leurs setters.
 */
export function usePosPreferences(): UsePosPreferencesResult {
  const [preferences, setPreferences] = useState<PosPreferences>(
    DEFAULT_POS_PREFERENCES,
  );

  // Les préférences sont lues **après** le premier rendu : le composant est
  // rendu côté serveur, où le `localStorage` n'existe pas.
  useEffect(() => {
    setPreferences(readPosPreferences());
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean): void => {
    setPreferences((current) => {
      const next: PosPreferences = { ...current, soundEnabled: enabled };
      writePosPreferences(next);

      return next;
    });
  }, []);

  const setHapticsEnabled = useCallback((enabled: boolean): void => {
    setPreferences((current) => {
      const next: PosPreferences = { ...current, hapticsEnabled: enabled };
      writePosPreferences(next);

      return next;
    });
  }, []);

  return { preferences, setSoundEnabled, setHapticsEnabled };
}
