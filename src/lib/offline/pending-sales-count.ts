/**
 * **Compteur partagé** des ventes en attente de synchronisation — `FCT-904`,
 * `D2`, `D3`.
 *
 * ## Une source **unique**
 *
 * Le nombre de ventes en attente affiché par l'indicateur permanent de
 * l'en-tête (`P5.3`) et le compteur du catalogue local (`P5.1`) portent la
 * **même** information : ils sont donc publiés dans ce module, qui en est la
 * source unique. L'en-tête vit **hors** de l'arbre du fournisseur de
 * catalogue (il est rendu par le shell), il ne peut donc pas consommer le
 * contexte du catalogue : le compteur est ici **publié** par quiconque
 * détient la base locale, et **relu** par l'indicateur.
 *
 * ## Le module est **pur**
 *
 * Il ne connaît **ni** la base locale, **ni** le DOM, **ni** React : il ne
 * fait que porter une valeur et notifier ses abonnés. La lecture de la base
 * locale reste le fait du client qui la possède (`D3`).
 */

/** Nombre de ventes en attente **connu**, ou `null` s'il n'a pas été lu. */
let currentPendingCount: number | null = null;

/** Abonnés au **changement de valeur** du compteur. */
const valueListeners = new Set<() => void>();

/** Abonnés à la **modification de la file** (ils doivent relire). */
const changeListeners = new Set<() => void>();

/**
 * Restitue le compteur connu — `D2`.
 *
 * @returns Le nombre de ventes en attente, ou `null` s'il n'a pas été lu.
 */
export function getPendingSalesCount(): number | null {
  return currentPendingCount;
}

/**
 * Publie le compteur lu — `D2`, `D3`.
 *
 * La publication est **idempotente** : une valeur identique ne notifie
 * personne, et l'indicateur ne se redessine donc pas inutilement.
 *
 * @param count Nombre de ventes en attente lu dans la base locale.
 */
export function publishPendingSalesCount(count: number): void {
  const normalized = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;

  if (currentPendingCount === normalized) {
    return;
  }

  currentPendingCount = normalized;

  for (const listener of [...valueListeners]) {
    listener();
  }
}

/**
 * Abonne un lecteur au compteur — `D2`.
 *
 * @param listener Notifié à chaque changement de valeur.
 * @returns La fonction de désabonnement.
 */
export function subscribePendingSalesCount(listener: () => void): () => void {
  valueListeners.add(listener);

  return () => {
    valueListeners.delete(listener);
  };
}

/**
 * Signale que la **file** a changé — `D3`.
 *
 * Les lecteurs doivent alors **relire** la base locale : la notification ne
 * porte aucune valeur, elle ne fait que demander une relecture.
 */
export function notifyPendingSalesChanged(): void {
  for (const listener of [...changeListeners]) {
    listener();
  }
}

/**
 * Abonne un lecteur aux **modifications de la file** — `D3`.
 *
 * @param listener Notifié à chaque modification de la file.
 * @returns La fonction de désabonnement.
 */
export function subscribePendingSalesChanges(listener: () => void): () => void {
  changeListeners.add(listener);

  return () => {
    changeListeners.delete(listener);
  };
}
