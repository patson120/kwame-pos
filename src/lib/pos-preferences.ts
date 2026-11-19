/**
 * Préférences du **poste de caisse** — `UI-06`.
 *
 * ## Pourquoi une préférence **par poste** (et non par utilisateur)
 *
 * Le CDC demande un « interrupteur ON/OFF dans les paramètres » pour le
 * retour sonore. Ce sous-lot l'implémente comme une préférence **par poste**
 * (donc stockée dans le `localStorage` du poste) :
 *
 * - aucun amendement du schéma de données n'est nécessaire (`CDC §12`) ;
 * - le réglage fonctionne **hors ligne** (phase 5), ce qui compte pour un
 *   poste de caisse en environnement instable (`CTX-01`, `CTX-03`) ;
 * - deux postes d'une même boutique peuvent être configurés différemment
 *   (un poste dans un entrepôt bruyant, un autre en boutique calme).
 *
 * La préférence est donc **par terminal**, et non par compte : c'est un
 * réglage de la **machine**, pas de la personne.
 *
 * ## Robustesse
 *
 * Le service ne lève **jamais** :
 *
 * - clé absente → valeurs **par défaut** (son et vibreur activés) ;
 * - valeur corrompue (JSON invalide, type inattendu) → valeur **par
 *   défaut** du champ concerné ;
 * - `localStorage` inaccessible (navigation privée, quota atteint, contexte
 *   serveur) → les valeurs **par défaut** sont conservées.
 */

/**
 * Clé de stockage des préférences du poste.
 *
 * Versionnée : un changement de format de stockage ne corrompt donc jamais
 * une préférence déjà enregistrée.
 */
export const POS_PREFERENCES_STORAGE_KEY = "kwame.pos.preferences.v1";

/**
 * Préférences du poste de caisse.
 */
export interface PosPreferences {
  /** Retour sonore activé (`UI-06`). */
  readonly soundEnabled: boolean;
  /** Retour haptique activé (`UI-05`). */
  readonly hapticsEnabled: boolean;
}

/**
 * Valeurs par défaut : le retour sensoriel est **activé** (`UI-05`,
 * `UI-06`).
 */
export const DEFAULT_POS_PREFERENCES: PosPreferences = {
  soundEnabled: true,
  hapticsEnabled: true,
};

/**
 * Analyse une charge utile JSON et en déduit des préférences.
 *
 * La fonction est **pure** : elle ne touche jamais au `localStorage`. Elle
 * est donc testable unitairement, y compris sur des charges utiles
 * corrompues.
 *
 * @param raw Charge utile brute (JSON), ou `null` / `undefined`.
 * @returns Les préférences, complétées par les valeurs par défaut.
 */
export function parsePosPreferences(raw: string | null | undefined): PosPreferences {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return DEFAULT_POS_PREFERENCES;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_POS_PREFERENCES;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return DEFAULT_POS_PREFERENCES;
  }

  const record = parsed as Record<string, unknown>;

  return {
    soundEnabled:
      typeof record["soundEnabled"] === "boolean"
        ? record["soundEnabled"]
        : DEFAULT_POS_PREFERENCES.soundEnabled,
    hapticsEnabled:
      typeof record["hapticsEnabled"] === "boolean"
        ? record["hapticsEnabled"]
        : DEFAULT_POS_PREFERENCES.hapticsEnabled,
  };
}

/**
 * Sérialise des préférences en charge utile JSON.
 *
 * @param preferences Préférences à sérialiser.
 * @returns La charge utile JSON.
 */
export function serializePosPreferences(preferences: PosPreferences): string {
  return JSON.stringify({
    soundEnabled: preferences.soundEnabled,
    hapticsEnabled: preferences.hapticsEnabled,
  });
}

/**
 * Lit les préférences du poste depuis un magasin de clés/valeurs.
 *
 * @param storage Magasin visé (`localStorage` par défaut). `null` force la
 *                lecture des valeurs par défaut.
 * @returns Les préférences effectives.
 */
export function readPosPreferences(
  storage?: Storage | null,
): PosPreferences {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return DEFAULT_POS_PREFERENCES;
  }

  try {
    return parsePosPreferences(target.getItem(POS_PREFERENCES_STORAGE_KEY));
  } catch {
    return DEFAULT_POS_PREFERENCES;
  }
}

/**
 * Écrit les préférences du poste dans un magasin de clés/valeurs.
 *
 * L'écriture **n'échoue jamais** : un magasin inaccessible (navigation
 * privée, quota atteint) est silencieusement ignoré — le poste continue de
 * fonctionner avec les valeurs courantes.
 *
 * @param preferences Préférences à écrire.
 * @param storage Magasin visé (`localStorage` par défaut).
 * @returns `true` si l'écriture a abouti.
 */
export function writePosPreferences(
  preferences: PosPreferences,
  storage?: Storage | null,
): boolean {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return false;
  }

  try {
    target.setItem(
      POS_PREFERENCES_STORAGE_KEY,
      serializePosPreferences(preferences),
    );

    return true;
  } catch {
    return false;
  }
}

/**
 * Résout le magasin de stockage par défaut (`localStorage` du navigateur).
 *
 * @returns Le magasin, ou `null` s'il est inaccessible (ou hors navigateur).
 */
function resolveDefaultStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
