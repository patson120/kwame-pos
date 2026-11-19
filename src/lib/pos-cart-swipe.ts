/**
 * Gestes du panier — **décision pure** — `FCT-306`, `UI-07`.
 *
 * ## Pourquoi la décision est **séparée** du geste
 *
 * Le CDC impose deux choses qui se contredisent à première vue :
 *
 * - le **swipe gauche supprime** une ligne, le **swipe droit applique une
 *   remise rapide** (`FCT-306`) ;
 * - le geste ne doit **jamais** déclencher une suppression accidentelle, et
 *   ne doit **jamais** se déclencher lorsque l'utilisateur **scrolle
 *   verticalement**.
 *
 * La décision (quel geste ? vertical ou horizontal ?) est donc **extraite**
 * dans ce module **pur** : elle est testable sans DOM, et le composant React
 * se contente de mesurer le déplacement du pointeur et de l'appliquer.
 *
 * ## Règles
 *
 * 1. un déplacement **vertical dominant** → **aucun** geste : l'utilisateur
 *    fait défiler la liste (`FCT-306` ne doit jamais confisquer le
 *    défilement) ;
 * 2. un déplacement **trop court** → aucun geste ;
 * 3. un geste **trop lent** (glissement long) → aucun geste : il s'agit
 *    d'un repositionnement volontaire, pas d'un swipe ;
 * 4. au-delà du seuil, le sens horizontal du déplacement détermine le geste :
 *    gauche → suppression, droite → remise rapide.
 *
 * Aucun geste n'est **exclusif** : la suppression et la remise restent
 * accessibles au clavier et au clic (bouton de suppression de la ligne,
 * boutons de remise rapide dans le popover de ligne) — `FCT-306` est un
 * chemin **alternatif**, jamais l'unique chemin.
 */

/**
 * Sens d'un geste horizontal.
 *
 * - `left` : swipe vers la gauche → **suppression** de la ligne ;
 * - `right` : swipe vers la droite → **remise rapide** ;
 * - `none` : aucun geste (défilement vertical, distance insuffisante,
 *   glissement trop lent, gestes désactivés).
 */
export type SwipeDirection = "left" | "right" | "none";

/**
 * Mesure d'un geste — déplacement et durée.
 */
export interface SwipeGestureSample {
  /** Déplacement horizontal, en pixels (positif vers la droite). */
  readonly deltaX: number;
  /** Déplacement vertical, en pixels (positif vers le bas). */
  readonly deltaY: number;
  /** Durée du geste, en millisecondes. */
  readonly durationMs: number;
}

/**
 * Paramètres de détection d'un geste.
 */
export interface SwipeGestureOptions {
  /** Distance horizontale minimale, en pixels. */
  readonly thresholdPx: number;
  /** Durée maximale d'un geste, en millisecondes. */
  readonly maxDurationMs: number;
}

/**
 * Paramètres par défaut : seuil de 72 px, durée maximale de 1 200 ms.
 *
 * Le seuil de 72 px est supérieur à la largeur d'un doigt : le geste ne se
 * déclenche donc pas par accident lors d'un simple appui glissé.
 */
export const DEFAULT_SWIPE_OPTIONS: SwipeGestureOptions = {
  thresholdPx: 72,
  maxDurationMs: 1200,
};

/**
 * Remises rapides proposées par le swipe droit — `FCT-306`.
 *
 * Les deux valeurs sont **dans la limite** de `RG-009` (10 %) : le swipe
 * droit ne peut donc jamais déclencher le garde-fou `AD-04`.
 */
export const QUICK_DISCOUNT_BASIS_POINTS = {
  /** Remise rapide de 5 % (`500` points de base). */
  five: 500,
  /** Remise rapide de 10 % (`1 000` points de base). */
  ten: 1000,
} as const;

/**
 * Détermine le geste correspondant à une mesure — `FCT-306`.
 *
 * @param sample Mesure du geste.
 * @param options Paramètres de détection.
 * @returns Le sens du geste (`none` si aucun geste ne doit être déclenché).
 */
export function resolveSwipeDirection(
  sample: SwipeGestureSample,
  options: SwipeGestureOptions = DEFAULT_SWIPE_OPTIONS,
): SwipeDirection {
  const horizontal = Math.abs(sample.deltaX);
  const vertical = Math.abs(sample.deltaY);

  // Défilement vertical : le geste ne doit jamais le confisquer.
  if (vertical > horizontal) {
    return "none";
  }

  if (horizontal < options.thresholdPx) {
    return "none";
  }

  if (sample.durationMs > options.maxDurationMs) {
    return "none";
  }

  return sample.deltaX < 0 ? "left" : "right";
}

/**
 * Indique si un déplacement horizontal **peut** encore devenir un geste.
 *
 * La fonction est appelée **pendant** le mouvement du pointeur : tant que
 * le déplacement vertical domine, le geste est considéré comme impossible et
 * la ligne **ne suit pas** le doigt.
 *
 * @param deltaX Déplacement horizontal cumulé.
 * @param deltaY Déplacement vertical cumulé.
 * @returns `true` si le geste est encore envisageable.
 */
export function isHorizontalGestureCandidate(
  deltaX: number,
  deltaY: number,
): boolean {
  return Math.abs(deltaY) <= Math.abs(deltaX);
}
