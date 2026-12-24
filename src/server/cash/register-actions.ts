"use server";

import { resolveCashActor } from "./actor";
import {
  createRegister,
  deactivateRegister,
  reactivateRegister,
  renameRegister,
  type RegisterActionResult,
} from "./register-service";

/**
 * Server Actions du **référentiel des caisses** — `FCT-206`, `FCT-207`,
 * `FCT-208`, `FCT-209`, `NFR-03`, `SEC-01`, `SEC-05`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission dédiée **`cashRegisters`** : c'est elle
 *   qui protège la route `/admin/registers` (§16.11), appliquée ici **en
 *   défense de profondeur** — le middleware n'est jamais contourné
 *   (`SEC-05`, `FCT-210`) ;
 * - chaque opération est **atomique** : tout ou rien (`AD-11`), trace
 *   d'audit comprise (`SEC-01`) ;
 * - le refus est **explicite** : la réponse porte un **code** d'erreur, jamais
 *   une exception, et **aucune donnée sensible** n'y figure. Le refus est
 *   `{ ok: false, code: "forbidden" }` lorsque la session ne porte pas la
 *   permission `cashRegisters`, et `{ ok: false, code: "unauthenticated" }`
 *   lorsqu'aucune session n'est active.
 *
 * ## Ces quatre actions sont **les seules** de leur lot
 *
 * Le référentiel des caisses offre exactement quatre opérations : créer,
 * renommer, désactiver, réactiver. Il n'existe **aucune** action de
 * **suppression** : une caisse se désactive, elle ne se supprime jamais
 * (`FCT-207`).
 */

/**
 * Lit une valeur textuelle d'un formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide.
 */
function readField(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Crée une **caisse** — `FCT-206`, `FCT-209`.
 *
 * @param formData Données du formulaire (nom de la caisse).
 * @returns Le résultat de l'opération.
 */
export async function createRegisterAction(
  formData: FormData,
): Promise<RegisterActionResult> {
  const resolution = await resolveCashActor("cashRegisters");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, registerId: null };
  }

  return createRegister(resolution.actor, {
    name: readField(formData, "name"),
  });
}

/**
 * Renomme une **caisse** — `FCT-206`, `FCT-209`.
 *
 * @param formData Données du formulaire (caisse visée + nouveau nom).
 * @returns Le résultat de l'opération.
 */
export async function renameRegisterAction(
  formData: FormData,
): Promise<RegisterActionResult> {
  const resolution = await resolveCashActor("cashRegisters");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, registerId: null };
  }

  return renameRegister(resolution.actor, {
    registerId: readField(formData, "registerId"),
    name: readField(formData, "name"),
  });
}

/**
 * **Désactive** une **caisse** — `FCT-207`, `FCT-208`, `FCT-209`.
 *
 * @param formData Données du formulaire (caisse visée + motif).
 * @returns Le résultat de l'opération.
 */
export async function deactivateRegisterAction(
  formData: FormData,
): Promise<RegisterActionResult> {
  const resolution = await resolveCashActor("cashRegisters");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, registerId: null };
  }

  return deactivateRegister(resolution.actor, {
    registerId: readField(formData, "registerId"),
    reason: readField(formData, "reason"),
  });
}

/**
 * **Réactive** une **caisse** — `FCT-207`, `FCT-209`.
 *
 * @param formData Données du formulaire (caisse visée).
 * @returns Le résultat de l'opération.
 */
export async function reactivateRegisterAction(
  formData: FormData,
): Promise<RegisterActionResult> {
  const resolution = await resolveCashActor("cashRegisters");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, registerId: null };
  }

  return reactivateRegister(resolution.actor, {
    registerId: readField(formData, "registerId"),
  });
}
