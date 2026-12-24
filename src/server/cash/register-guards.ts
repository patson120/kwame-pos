import type { GuardResult } from "./guards";

/**
 * Garde-fous ** purs** du **référentiel des caisses** — `FCT-206`,
 * `FCT-207`, `FCT-208`, `FCT-209`, `R11`, `R7`.
 *
 * ## Pourquoi des garde-fous séparés
 *
 * Les règles qui décident *ce qui est refusé* ne dépendent **ni** de la base,
 * **ni** de la session, **ni** du framework : elles sont donc exprimées ici,
 * sous forme de fonctions pures, et testées **unitairement**.
 *
 * Les fonctions d'écriture (`src/server/cash/register-service.ts`) les
 * appliquent **avant** d'ouvrir leur transaction pour les entrées, puis
 * revérifient l'état en base : un garde-fou côté client ne peut jamais
 * suffire (`NFR-03`).
 *
 * ## Le refus est explicite
 *
 * Chaque refus porte un **code** que l'interface traduit : l'administrateur
 * sait toujours pourquoi l'opération n'a pas abouti.
 *
 * ## Le nom est **libre**, mais **unique**
 *
 * Le nom d'une caisse est une **donnée affichée** (historique des shifts,
 * Rapport Z) : il n'est donc **pas** borné en longueur, il est seulement
 * **trimé** et **non vide**. L'unicité, elle, est vérifiée **en base**, dans
 * la transaction d'écriture (`R11`) : elle ne peut pas être exprimée par un
 * garde-fou pur.
 *
 * ## Aucune suppression
 *
 * Ce module ne connaît **aucune** opération de suppression : une caisse se
 * désactive, elle ne se supprime jamais (`FCT-207`, `R7`).
 */

/**
 * Contrôle le **nom** d'une caisse — `FCT-206`, `R11`.
 *
 * Le nom est **trimé** : un nom composé de seuls espaces est un nom vide.
 *
 * @param name Nom saisi.
 * @returns Le verdict du garde-fou.
 */
export function checkRegisterName(name: string): GuardResult {
  if (name.trim().length === 0) {
    return { ok: false, code: "register-name-required" };
  }

  return { ok: true };
}

/**
 * Contrôle le **motif** de désactivation d'une caisse — `FCT-208`, `SEC-01`.
 *
 * Le motif est **obligatoire** : une désactivation sans justification n'est
 * pas traçable, et le journal d'audit doit pouvoir expliquer pourquoi une
 * caisse a quitté le sélecteur d'ouverture.
 *
 * @param reason Motif saisi.
 * @returns Le verdict du garde-fou.
 */
export function checkRegisterReason(reason: string): GuardResult {
  if (reason.trim().length === 0) {
    return { ok: false, code: "reason-required" };
  }

  return { ok: true };
}

/**
 * Contrôle la **désactivation** d'une caisse — `FCT-207`, `FCT-208`.
 *
 * ## Deux refus, dans cet ordre
 *
 * 1. la caisse est **déjà désactivée** : l'état demandé est déjà celui de la
 *    caisse (`register-state-unchanged`) ;
 * 2. la caisse porte un **shift ouvert** : la désactiver reviendrait à
 *    retirer un poste de travail sous le caissier qui y travaille
 *    (`register-has-open-shift`).
 *
 * @param input État de la caisse au moment de la désactivation.
 * @returns Le verdict du garde-fou.
 */
export function checkRegisterDeactivation(input: {
  readonly isActive: boolean;
  readonly hasOpenShift: boolean;
}): GuardResult {
  if (!input.isActive) {
    return { ok: false, code: "register-state-unchanged" };
  }

  if (input.hasOpenShift) {
    return { ok: false, code: "register-has-open-shift" };
  }

  return { ok: true };
}

/**
 * Contrôle la **réactivation** d'une caisse — `FCT-207`.
 *
 * Réactiver une caisse déjà active est un **no-op** : il est refusé, pour
 * que la trace d'audit ne contienne que des changements d'état réels.
 *
 * @param input État de la caisse au moment de la réactivation.
 * @returns Le verdict du garde-fou.
 */
export function checkRegisterActivation(input: {
  readonly isActive: boolean;
}): GuardResult {
  if (input.isActive) {
    return { ok: false, code: "register-state-unchanged" };
  }

  return { ok: true };
}
