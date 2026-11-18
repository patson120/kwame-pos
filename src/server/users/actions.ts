"use server";

import type { UserActionResult } from "@/lib/user-messages";

import { resolveActor } from "./actor";
import { readFormValue, readTargetId, readUserForm } from "./form";
import {
  createUser,
  deactivateUser,
  reactivateUser,
  resetUserPassword,
  resetUserPin,
  updateUser,
} from "./service";

/**
 * Server Actions de gestion des comptes — `FCT-107`…`FCT-113`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas être
 *   choisi par l'appelant ;
 * - le rôle `MANAGER` n'obtient **aucune** action de modification : le service
 *   refuse, côté serveur (`FCT-112`) ;
 * - aucune réponse ne contient de PIN, de mot de passe ni de hachage
 *   (`FCT-107`, `FCT-108`, `FCT-109`) : uniquement un code d'erreur
 *   applicatif, traduit par l'interface.
 */

/**
 * Crée un compte utilisateur — `FCT-107`, `FCT-108`, `FCT-109`, `FCT-111`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createUserAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  return createUser(actor, readUserForm(formData));
}

/**
 * Modifie un compte utilisateur — `FCT-107`, `FCT-111`, `FCT-112`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateUserAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return updateUser(actor, targetId, readUserForm(formData));
}

/**
 * Désactive un compte utilisateur — `FCT-110`, `FCT-111`, `FCT-112`.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deactivateUserAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return deactivateUser(actor, targetId);
}

/**
 * Réactive un compte désactivé — `FCT-107`, `FCT-111`, `FCT-112`.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function reactivateUserAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return reactivateUser(actor, targetId);
}

/**
 * Réinitialise le code PIN d'un compte — `FCT-108`, `FCT-111`.
 *
 * @param formData Données du formulaire (`targetId`, `pin`).
 * @returns Le résultat de l'opération.
 */
export async function resetUserPinAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return resetUserPin(actor, targetId, readFormValue(formData, "pin"));
}

/**
 * Réinitialise le mot de passe d'un compte — `FCT-109`, `FCT-111`.
 *
 * @param formData Données du formulaire (`targetId`, `password`).
 * @returns Le résultat de l'opération.
 */
export async function resetUserPasswordAction(
  formData: FormData,
): Promise<UserActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return resetUserPassword(
    actor,
    targetId,
    readFormValue(formData, "password"),
  );
}
