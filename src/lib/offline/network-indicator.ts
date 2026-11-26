/**
 * **Indicateur réseau permanent** — `FCT-904`, `D1`, `D2`, `D3`.
 *
 * ## L'indicateur est un **état**, pas une action
 *
 * Il rend l'état du poste : le réseau (`navigator.onLine`) et le nombre
 * **exact** de ventes locales en attente de synchronisation. Le bouton du
 * Mode ENEO Outage est, lui, une **action** : les deux éléments sont donc
 * distincts (`D10`).
 *
 * ## Le nombre est **exact**, jamais approximatif
 *
 * Le compteur vient de la **base locale** (`pendingSales`, ventes `pending`) :
 * il n'est jamais estimé, jamais arrondi, et il n'est **jamais affiché** tant
 * qu'il n'a pas été lu. Un compteur inconnu est rendu comme tel — un « 0 »
 * affiché avant la lecture serait un **mensonge** (`D2`, `D3`).
 */

/**
 * Ton de l'indicateur — `D2`.
 *
 * - `online` : le poste est en ligne ;
 * - `offline` : le poste est hors ligne.
 */
export type NetworkIndicatorTone = "online" | "offline";

/**
 * Entrées de calcul de l'indicateur — `D2`.
 */
export interface NetworkIndicatorInput {
  /**
   * `true` si le poste est **en ligne** (`navigator.onLine`).
   */
  readonly isOnline: boolean;
  /**
   * Nombre **exact** de ventes locales en attente.
   *
   * `null` signifie : le compteur **n'a pas encore été lu** (base locale
   * indisponible, ou lecture en cours). Aucun nombre ne doit alors être
   * affiché.
   */
  readonly pendingCount: number | null;
}

/**
 * Modèle rendu par l'indicateur — `D2`.
 */
export interface NetworkIndicatorModel {
  /** Ton de l'indicateur. */
  readonly tone: NetworkIndicatorTone;
  /**
   * Nombre de ventes en attente **connu** (`null` s'il est inconnu).
   */
  readonly pendingCount: number | null;
  /**
   * `true` si le nombre de ventes en attente doit être **annoncé**.
   *
   * Le nombre n'est annoncé que s'il est **connu** : l'indicateur ne peut
   * donc jamais afficher « 0 » avant la lecture de la base locale, ni
   * « undefined » (`D2`).
   */
  readonly showsPendingCount: boolean;
}

/**
 * Calcule le modèle de l'indicateur — `D2`.
 *
 * ## La règle
 *
 * | Réseau | Ventes en attente | Indicateur |
 * | :--- | :--- | :--- |
 * | en ligne | quelconque | 🌐 « En ligne » (discret, **sans** nombre) |
 * | hors ligne | `N > 0` **connu** | ⚠️ « Hors-ligne — N ventes en attente » |
 * | hors ligne | `0` **connu** | ⚠️ « Hors-ligne — aucune vente en attente » |
 * | hors ligne | **inconnu** | ⚠️ « Hors-ligne — comptage en cours » |
 *
 * ## Pourquoi le nombre n'est annoncé que hors ligne
 *
 * Le nombre de ventes en attente n'a de sens que lorsque le poste **n'a pas
 * pu** les pousser : en ligne, la file est vidée en quelques secondes et le
 * rapport de synchronisation (`P5.2`) porte déjà le décompte. L'indicateur
 * permanent ne porte donc que l'**état du réseau** et, hors ligne, le nombre
 * **exact** de ventes à resynchroniser (`D2`).
 *
 * L'état nominal ne porte **jamais** de nombre : l'indicateur affiche « En
 * ligne », jamais « En ligne — 0 ventes en attente » (`D2`).
 *
 * @param input État du réseau et compteur lu.
 * @returns Le modèle rendu par l'indicateur.
 */
export function resolveNetworkIndicator(
  input: NetworkIndicatorInput,
): NetworkIndicatorModel {
  /*
   * Le compteur est conservé **tel quel** : un compteur connu à `0` reste
   * distinguishable d'un compteur **inconnu** (`null`). L'indicateur peut
   * donc annoncer « aucune vente en attente » (hors ligne, rien à
   * resynchroniser) sans jamais assimiler l'inconnu à un zéro (`D2`).
   */
  const pendingCount =
    input.pendingCount !== null && input.pendingCount < 0
      ? 0
      : input.pendingCount;

  const tone: NetworkIndicatorTone = input.isOnline ? "online" : "offline";

  return {
    tone,
    pendingCount,
    showsPendingCount: tone === "offline" && pendingCount !== null,
  };
}
