/**
 * Normalisation du résultat d'une Server Action — `FCT-105`, `FCT-116`,
 * `NFR-03`.
 *
 * ## Pourquoi ce module existe
 *
 * Une Server Action **refusée par le middleware** ne renvoie **aucun payload
 * RSC** : le middleware répond `403` en JSON (voir `src/middleware.ts`), le
 * client React ne trouve donc pas de réponse de vol (*flight*) et résout
 * l'appel avec `undefined`.
 *
 * Sans normalisation, l'interface lirait `result.ok` sur `undefined` et
 * lèverait une `TypeError` : l'utilisateur verrait **rien** — ni message, ni
 * page d'explication. La normalisation convertit ce refus de protocole en
 * **résultat applicatif**, que l'interface traduit (`I18N-03`).
 *
 * ## Trois cas couverts
 *
 * | Situation | Résultat rendu |
 * | :--- | :--- |
 * | l'action répond normalement | résultat de l'action, **inchangé** |
 * | l'action est refusée par le middleware (`undefined`) | le refus transmis par l'appelant |
 * | l'action lève une exception | le refus transmis par l'appelant |
 *
 * Module **pur** : il ne dépend ni de React, ni de `next/*`. Il est donc
 * testable unitairement, sans navigateur.
 */

/**
 * Appelle une Server Action et convertit un refus de protocole en résultat
 * applicatif.
 *
 * @param action Appel de la Server Action.
 * @param refusal Résultat rendu lorsque l'action ne répond pas (refus du
 *                middleware ou exception).
 * @returns Le résultat de l'action, ou le refus.
 */
export async function callServerAction<T>(
  action: () => Promise<T | undefined>,
  refusal: T,
): Promise<T> {
  try {
    const result = await action();

    return result === undefined ? refusal : result;
  } catch {
    return refusal;
  }
}
