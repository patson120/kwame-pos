"use server";

import { getTranslations } from "next-intl/server";

import type { CsvTranslator } from "@/lib/audit-csv";
import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { UserActionResult } from "@/lib/user-messages";

import { resolveActor, resolveSessionUser } from "./actor";
import { readFormValue, readTargetId, readUserForm } from "./form";
import {
  createUser,
  deactivateUser,
  listManagedUsers,
  reactivateUser,
  resetUserPassword,
  resetUserPin,
  updateUser,
} from "./service";
import { buildManagedUsersCsv } from "./users-csv";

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
 *   applicatif, traduit par l'interface ;
 * - l'**export CSV** est une **lecture** (`FCT-120`, `D5`) : il n'écrit
 *   rien et ne produit donc **aucune** trace d'audit (`SEC-01`).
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

/**
 * Exporte la **liste des comptes** en CSV — `FCT-120`, `D4`, `D6`.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * La liste des comptes **dépasse une page** : elle est donc lue en base et
 * mise en forme **ici**, et le client ne fait que **télécharger** le
 * résultat. Le catalogue complet ne transite donc jamais par une page.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * L'action n'écrit **rien** : ni compte, ni trace d'audit, ni log. Elle ne
 * produit donc **aucune** trace (`SEC-01`).
 *
 * ## La permission est **revérifiée côté serveur** (`FCT-116`, `SEC-05`)
 *
 * Le middleware protège déjà `/admin/*` (`FCT-105`) : la revérification ci
 *-dessous est une **défense en profondeur**, et elle porte la permission
 * **`users`** — l'export d'une liste complète de comptes est un geste
 * d'administration, pas une simple lecture d'écran.
 *
 * ## Aucun **secret** ne sort d'ici (`NFR-04`)
 *
 * Le fichier produit ne contient ni PIN, ni hachage de mot de passe, ni
 * secret d'authentification : il ne porte que les six colonnes de la liste
 * des comptes (`FCT-107`…`FCT-109`).
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur
 *                  tous les comptes).
 * @returns Le fichier CSV produit.
 */
export async function exportManagedUsersCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  /*
   * L'auteur vient du **résolveur commun** : la session est lue **et** le
   * compte vérifié comme existant (`FCT-101`, `SEC-05`).
   */
  const user = await resolveSessionUser();

  if (!user) {
    return { ok: false, code: "unauthenticated", filename: null, content: null };
  }

  if (!user.capabilities.includes("users")) {
    return { ok: false, code: "forbidden", filename: null, content: null };
  }

  const users = await listManagedUsers();
  const t = await getTranslations("users");

  const file = buildManagedUsersCsv({
    users,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}
