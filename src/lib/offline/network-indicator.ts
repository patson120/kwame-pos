/**
 * **Indicateur réseau permanent** — `FCT-904`, `D1`, `D2`, `D3`.
 *
 * ## L'indicateur est un **état**, pas une action
 *
 * Il rend l'état du poste : le **réseau** (`navigator.onLine`), la
 * **joignabilité du serveur** (sonde de `src/lib/offline/server-reachability.ts`)
 * et le nombre **exact** de ventes locales en attente de synchronisation. Le
 * bouton du Mode ENEO Outage est, lui, une **action** : les deux éléments
 * sont donc distincts (`D10`).
 *
 * ## Le nombre est **exact**, jamais approximatif
 *
 * Le compteur vient de la **base locale** (`pendingSales`, ventes `pending`) :
 * il n'est jamais estimé, jamais arrondi, et il n'est **jamais affiché** tant
 * qu'il n'a pas été lu. Un compteur inconnu est rendu comme tel — un « 0 »
 * affiché avant la lecture serait un **mensonge** (`D2`, `D3`).
 *
 * ## Le nombre est affiché **même en ligne**
 *
 * Une file non vide **après** une reconnexion est un fait : le poste sait
 * qu'il a des ventes à pousser, et l'indicateur le dit. Masquer le compteur
 * sous « En ligne » laisserait croire que la file est vide — c'est-à-dire
 * que les ventes sont perdues (`FCT-904`, `D2`).
 */

/**
 * Ton de l'indicateur — `D2`.
 *
 * - `online` : le réseau est présent **et** le serveur répond ;
 * - `offline` : le **réseau** est coupé (`navigator.onLine` est `false`) ;
 * - `unreachable` : le réseau est présent, mais le **serveur ne répond pas**.
 */
export type NetworkIndicatorTone = "online" | "offline" | "unreachable";

/**
 * Entrées de calcul de l'indicateur — `D2`.
 */
export interface NetworkIndicatorInput {
  /**
   * `true` si l'interface réseau du poste est **présente**
   * (`navigator.onLine`).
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
  /**
   * `false` si le serveur a été constaté **injoignable**.
   *
   * La valeur par défaut est `true` : en l'absence de constatation, le
   * poste n'affirme pas une panne qu'il n'a pas mesurée (`D2`).
   */
  readonly isServerReachable?: boolean;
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
   *
   * En ligne, le nombre n'est annoncé que s'il est **non nul** : l'état
   * nominal reste discret (« En ligne »), mais une file non vide est
   * toujours visible (`FCT-904`).
   */
  readonly showsPendingCount: boolean;
}

/**
 * Calcule le modèle de l'indicateur — `D2`.
 *
 * ## La règle
 *
 * | Réseau | Serveur | Ventes en attente | Indicateur |
 * | :--- | :--- | :--- | :--- |
 * | présent | joignable | `0` **connu** | 🌐 « En ligne » (discret, **sans** nombre) |
 * | présent | joignable | `N > 0` **connu** | 🌐 « En ligne — N ventes en attente de synchronisation » |
 * | présent | joignable | **inconnu** | 🌐 « En ligne » (discret, **sans** nombre) |
 * | coupé | — | quelconque | ⚠️ « Hors-ligne — … » |
 * | présent | **injoignable** | `N > 0` **connu** | 📡 « Serveur injoignable — N ventes en attente de synchronisation » |
 * | présent | **injoignable** | **inconnu** | 📡 « Serveur injoignable — comptage en cours » |
 *
 * ## Pourquoi le nombre apparaît **aussi** en ligne
 *
 * Le nombre de ventes en attente n'est pas seulement un indicateur de
 * coupure : c'est un **fait** du poste. Juste après une reconnexion, la
 * file peut contenir des ventes qui n'ont pas encore été poussées — les
 * masquer sous « En ligne » ferait croire que ces ventes sont perdues. Le
 * nombre est donc annoncé dès qu'il est **connu et non nul**, quel que soit
 * l'état du réseau (`FCT-904`).
 *
 * @param input État du réseau, joignabilité du serveur et compteur lu.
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

  const isServerReachable = input.isServerReachable ?? true;

  const tone: NetworkIndicatorTone = !input.isOnline
    ? "offline"
    : isServerReachable
      ? "online"
      : "unreachable";

  /*
   * Le nombre n'est annoncé que s'il est **connu** — et, en ligne, que s'il
   * est **non nul** : l'état nominal reste discret, une file non vide ne
   * l'est jamais (`FCT-904`).
   */
  const showsPendingCount =
    pendingCount !== null && (tone !== "online" || pendingCount > 0);

  return {
    tone,
    pendingCount,
    showsPendingCount,
  };
}
