import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import type { UserActionResult, UserErrorCode } from "@/lib/user-messages";
import {
  USER_AUDIT_ACTIONS,
  USER_AUDIT_ACTION_LIST,
  type ManagedUser,
  type UserAuditAction,
  type UserAuditEntry,
} from "@/lib/user-types";
import type { Capability } from "@/server/auth/capabilities";
import { BCRYPT_COST } from "@/server/auth/password";
import type { AppRole } from "@/server/auth/permissions";

import {
  appendAuditEntry,
  extractAuditTargetName,
  type AuditChange,
} from "./audit";
import {
  checkCanManageUsers,
  checkLastAdmin,
  checkReactivation,
  checkSelfDeactivation,
  guardFailureToErrorCode,
} from "./guards";
import {
  isValidUserPassword,
  isValidUserPin,
  resolvePasswordUpdate,
  roleAcceptsPassword,
  validateUserProfile,
  type NormalizedUserProfile,
  type RawUserInput,
  type UserLanguage,
} from "./validation";

/**
 * Service de gestion des comptes utilisateurs — `FCT-107`…`FCT-113`.
 *
 * ## Règles d'architecture
 *
 * - **Toutes** les écritures passent par ce module, appelé **exclusivement**
 *   depuis des Server Actions (`NFR-03`) : aucun composant client n'accède à
 *   la base, aucun SQL n'est écrit à la main ;
 * - chaque écriture métier et son entrée de journal sont **atomiques** : elles
 *   partagent la même transaction Prisma (`FCT-111`, `SEC-01`) ;
 * - les garde-fous de `FCT-112` sont appliqués **ici**, côté serveur : l'UI
 *   masque les boutons, mais c'est ce module qui refuse ;
 * - les permissions vérifiées sont celles **portées par la session** de
 *   l'acteur (`FCT-116`) : elles ne peuvent jamais être fournies par
 *   l'appelant ;
 * - aucun identifiant en clair n'est **renvoyé** : les PIN et mots de passe
 *   sont hachés (bcrypt, coût 10 — identique au seed) et ne quittent jamais ce
 *   module sous forme claire (`FCT-107`, `FCT-108`, `FCT-109`).
 */

/** Auteur d'une action de gestion de compte. */
export interface UserActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
  /** Rôle applicatif de l'utilisateur authentifié. */
  readonly role: AppRole;
  /**
   * Permissions portées par la session de l'utilisateur — `FCT-116`.
   *
   * L'**écriture** exige la permission `users`, la **lecture** de la liste
   * exige la permission `management` : le `MANAGER` reste donc en lecture
   * seule (`FCT-112`).
   */
  readonly capabilities: readonly Capability[];
}

export type { ManagedUser };

/** Résultat interne d'une opération de gestion de compte. */
interface ServiceResult {
  readonly ok: boolean;
  readonly code: UserErrorCode | null;
}

/** Réponse de succès. */
const SUCCESS: ServiceResult = { ok: true, code: null };

/**
 * Construit une réponse d'échec.
 *
 * @param code Code d'erreur applicatif.
 * @returns La réponse d'échec.
 */
function failure(code: UserErrorCode): ServiceResult {
  return { ok: false, code };
}

/**
 * Vérifie si une erreur Prisma correspond à une violation d'unicité.
 *
 * @param error Erreur capturée.
 * @returns `true` si l'erreur est une violation de contrainte unique (`P2002`).
 */
function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Liste les comptes de l'application — `FCT-107`.
 *
 * La sélection **exclut** explicitement `pinCode` et `passwordHash` : aucun
 * hachage d'identifiant ne sort de la couche serveur (`FCT-108`, `FCT-109`).
 *
 * @returns Les comptes, actifs d'abord, puis par nom.
 */
export async function listManagedUsers(): Promise<ManagedUser[]> {
  const users = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      language: true,
      active: true,
      // Le hachage ne sort pas du serveur : il est réduit à un booléen
      // (`hasPassword`) dont l'interface a besoin pour savoir si elle doit
      // demander un mot de passe lors d'une modification (`FCT-109`).
      passwordHash: true,
      createdAt: true,
    },
  });

  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    language: user.language,
    active: user.active,
    hasPassword: user.passwordHash !== null,
    createdAt: user.createdAt.toISOString(),
  }));
}

/**
 * Liste les entrées du journal d'audit de la gestion des comptes — `FCT-111`.
 *
 * La lecture est **strictement en lecture seule** : le journal est append-only
 * (`SEC-01`), aucune modification ni suppression n'est possible depuis
 * l'application.
 *
 * @param limit Nombre maximal d'entrées renvoyées.
 * @returns Les entrées, de la plus récente à la plus ancienne.
 */
export async function listUserAuditEntries(
  limit = 50,
): Promise<UserAuditEntry[]> {
  const entries = await prisma.auditLog.findMany({
    where: { action: { in: [...USER_AUDIT_ACTION_LIST] } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      action: true,
      details: true,
      createdAt: true,
      userId: true,
      user: { select: { name: true } },
    },
  });

  return entries.map((entry) => ({
    id: entry.id,
    action: entry.action as UserAuditAction,
    details: entry.details,
    createdAt: entry.createdAt.toISOString(),
    actorId: entry.userId,
    actorName: entry.user.name,
    targetName: extractAuditTargetName(entry.details),
  }));
}

/**
 * Vérifie qu'une adresse e-mail n'est pas déjà utilisée — `FCT-107`.
 *
 * @param email Adresse e-mail normalisée (`null` si le compte n'en a pas).
 * @param excludeUserId Identifiant du compte à exclure de la recherche.
 * @returns `true` si l'adresse est déjà utilisée par un autre compte.
 */
async function isEmailTaken(
  email: string | null,
  excludeUserId?: string,
): Promise<boolean> {
  if (email === null) {
    return false;
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  return existing !== null && existing.id !== excludeUserId;
}

/**
 * Compte le administrateurs actifs autres que le compte_visé.
 *
 * @param excludeUserId Identifiant du compte à exclure.
 * @returns Le nombre d'administrateurs actifs restants.
 */
async function countOtherActiveAdmins(excludeUserId: string): Promise<number> {
  return prisma.user.count({
    where: { role: "ADMIN", active: true, id: { not: excludeUserId } },
  });
}

/**
 * Crée un compte utilisateur — `FCT-107`, `FCT-108`, `FCT-109`, `FCT-111`.
 *
 * Le PIN est **obligatoire** (`User.pinCode` n'est pas nullable) et le mot de
 * passe est **obligatoire pour les rôles `ADMIN` et `MANAGER`** (`FCT-109`) ;
 * il est **refusé** pour un `CASHIER`, qui se connecte par code PIN.
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function createUser(
  actor: UserActor,
  input: RawUserInput,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const profile = validateUserProfile(input);

  if (!profile.ok) {
    return failure(profile.code);
  }

  const pin = input.pin.trim();

  if (!isValidUserPin(pin)) {
    return failure("invalid-pin");
  }

  const password = input.password;

  if (roleAcceptsPassword(profile.value.role)) {
    if (!isValidUserPassword(password)) {
      return failure("invalid-password");
    }
  } else if (password.length > 0) {
    return failure("password-not-allowed");
  }

  if (await isEmailTaken(profile.value.email)) {
    return failure("duplicate-email");
  }

  const pinHash = await bcrypt.hash(pin, BCRYPT_COST);
  const passwordHash = roleAcceptsPassword(profile.value.role)
    ? await bcrypt.hash(password, BCRYPT_COST)
    : null;

  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: profile.value.name,
          email: profile.value.email,
          phone: profile.value.phone,
          pinCode: pinHash,
          passwordHash,
          role: profile.value.role,
          language: profile.value.language,
          active: true,
        },
        select: { id: true },
      });

      await appendAuditEntry(
        tx,
        actor.id,
        USER_AUDIT_ACTIONS.CREATE,
        {
          targetId: created.id,
          targetName: profile.value.name,
          targetEmail: profile.value.email,
          role: profile.value.role,
          language: profile.value.language,
          active: true,
          // Marqueur non sensible : present uniquement lorsqu'un mot de passe
          // a ete defini a la creation (`FCT-111`).
          passwordSet: passwordHash !== null,
        },
      );
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return failure("duplicate-email");
    }

    return failure("unknown");
  }

  return SUCCESS;
}

/**
 * Modifie un compte utilisateur — `FCT-107`, `FCT-109`, `FCT-111`, `FCT-112`,
 * `FCT-113`.
 *
 * Le rôle et la langue modifiés ne sont **pas** injectés dans la session en
 * cours : ils prennent effet à la **prochaine connexion** de l'utilisateur
 * concerné (`FCT-113`).
 *
 * ## Mot de passe (`FCT-109`)
 *
 * Une promotion vers un rôle qui accepte un mot de passe (`ADMIN`,
 * `MANAGER`) sur un compte qui n'en possède pas est **refusée**
 * (`password-required`) tant qu'un mot de passe n'est pas fourni **dans la
 * même action** : un `ADMIN` sans mot de passe ne pourrait pas se connecter
 * par e-mail. La règle est décidée ici, **côté serveur** ; l'interface n'est
 * qu'un reflet.
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param targetId Identifiant du compte à modifier.
 * @param input Saisie brute du formulaire.
 * @returns Le résultat de l'opération.
 */
export async function updateUser(
  actor: UserActor,
  targetId: string,
  input: RawUserInput,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      language: true,
      active: true,
      passwordHash: true,
    },
  });

  if (target === null) {
    return failure("not-found");
  }

  const profile = validateUserProfile(input);

  if (!profile.ok) {
    return failure(profile.code);
  }

  if (await isEmailTaken(profile.value.email, targetId)) {
    return failure("duplicate-email");
  }

  // Règle « mot de passe obligatoire » pour les rôles `ADMIN` et `MANAGER`
  // (`FCT-109`).
  const passwordUpdate = resolvePasswordUpdate({
    targetRole: profile.value.role,
    accountHasPassword: target.passwordHash !== null,
    submittedPassword: input.password,
  });

  if (!passwordUpdate.ok) {
    return failure(passwordUpdate.code);
  }

  // Garde-fou « dernier administrateur actif » : retirer le rôle `ADMIN` au
  // dernier administrateur actif rendrait l'application non administrable.
  const lastAdmin = checkLastAdmin({
    targetIsActiveAdmin: target.role === "ADMIN" && target.active,
    otherActiveAdminCount: await countOtherActiveAdmins(targetId),
  });

  if (
    !lastAdmin.allowed &&
    target.role === "ADMIN" &&
    profile.value.role !== "ADMIN"
  ) {
    return failure(guardFailureToErrorCode(lastAdmin.failure ?? "last-admin"));
  }

  const changes = buildChanges(target, profile.value);
  const passwordHash =
    passwordUpdate.passwordToSet === null
      ? undefined
      : await bcrypt.hash(passwordUpdate.passwordToSet, BCRYPT_COST);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetId },
        data: {
          name: profile.value.name,
          email: profile.value.email,
          phone: profile.value.phone,
          role: profile.value.role,
          language: profile.value.language,
          ...(passwordHash === undefined ? {} : { passwordHash }),
        },
      });

      await appendAuditEntry(tx, actor.id, USER_AUDIT_ACTIONS.UPDATE, {
        targetId: target.id,
        targetName: profile.value.name,
        targetEmail: profile.value.email,
        role: profile.value.role,
        language: profile.value.language,
        changedFields: Object.keys(changes),
        changes,
        // Marqueur non sensible : present uniquement lorsque cette
        // modification a defini un mot de passe (`FCT-111`).
        passwordSet: passwordUpdate.passwordToSet !== null,
      });
    });
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return failure("duplicate-email");
    }

    return failure("unknown");
  }

  return SUCCESS;
}

/**
 * Calcule les champs modifiés entre l'état stocké et le nouvel état.
 *
 * @param current État stocké du compte.
 * @param next Profil normalisé demandé.
 * @returns Les champs modifiés, avec leur valeur antérieure et nouvelle.
 */
function buildChanges(
  current: {
    name: string;
    email: string | null;
    phone: string | null;
    role: AppRole;
    language: UserLanguage;
  },
  next: NormalizedUserProfile,
): Record<string, AuditChange> {
  const changes: Record<string, AuditChange> = {};

  if (current.name !== next.name) {
    changes["name"] = { from: current.name, to: next.name };
  }

  if (current.email !== next.email) {
    changes["email"] = { from: current.email, to: next.email };
  }

  if (current.phone !== next.phone) {
    changes["phone"] = { from: current.phone, to: next.phone };
  }

  if (current.role !== next.role) {
    changes["role"] = { from: current.role, to: next.role };
  }

  if (current.language !== next.language) {
    changes["language"] = { from: current.language, to: next.language };
  }

  return changes;
}

/**
 * Désactive un compte — `FCT-110`, `FCT-111`, `FCT-112`.
 *
 * Un compte désactivé ne peut plus s'authentifier (ni par PIN, ni par
 * e-mail) et sa session en cours devient invalide : la vérification du statut
 * `active` est faite **côté serveur**, à chaque lecture de session.
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param targetId Identifiant du compte à désactiver.
 * @returns Le résultat de l'opération.
 */
export async function deactivateUser(
  actor: UserActor,
  targetId: string,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const self = checkSelfDeactivation(actor.id, targetId);

  if (!self.allowed) {
    return failure(guardFailureToErrorCode(self.failure ?? "self-deactivation"));
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, role: true, active: true },
  });

  if (target === null) {
    return failure("not-found");
  }

  if (!target.active) {
    return failure("already-inactive");
  }

  const lastAdmin = checkLastAdmin({
    targetIsActiveAdmin: target.role === "ADMIN",
    otherActiveAdminCount: await countOtherActiveAdmins(targetId),
  });

  if (!lastAdmin.allowed) {
    return failure(guardFailureToErrorCode(lastAdmin.failure ?? "last-admin"));
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetId },
      data: { active: false },
    });

    await appendAuditEntry(tx, actor.id, USER_AUDIT_ACTIONS.DEACTIVATE, {
      targetId: target.id,
      targetName: target.name,
      targetEmail: target.email,
      role: target.role,
      active: false,
    });
  });

  return SUCCESS;
}

/**
 * Réactive un compte désactivé — `FCT-107`, `FCT-111`, `FCT-112`.
 *
 * ## Garde-fous
 *
 * - l'action est **réservée à l'`ADMIN`** (`canManageUsers`) : un `MANAGER`
 *   est refusé (`forbidden`) ;
 * - la réactivation **n'est pas** un contournement du garde-fou « dernier
 *   `ADMIN` » : elle **augmente** le nombre d'administrateurs actifs, elle
 *   ne peut donc pas laisser l'application sans administrateur ;
 * - un compte **déjà actif** ne peut pas être réactivé : la demande est
 *   sans objet (`already-active`) et n'écrit rien dans le journal.
 *
 * ## Identifiants
 *
 * La désactivation ne modifie **ni le PIN ni le mot de passe** : un compte
 * réactivé retrouve donc immédiatement son accès par PIN (et par e-mail s'il
 * possède un mot de passe).
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param targetId Identifiant du compte à réactiver.
 * @returns Le résultat de l'opération.
 */
export async function reactivateUser(
  actor: UserActor,
  targetId: string,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, role: true, active: true },
  });

  if (target === null) {
    return failure("not-found");
  }

  const reactivation = checkReactivation(target.active);

  if (!reactivation.allowed) {
    return failure(
      guardFailureToErrorCode(reactivation.failure ?? "already-active"),
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetId },
      data: { active: true },
    });

    await appendAuditEntry(tx, actor.id, USER_AUDIT_ACTIONS.REACTIVATE, {
      targetId: target.id,
      targetName: target.name,
      targetEmail: target.email,
      role: target.role,
      active: true,
    });
  });

  return SUCCESS;
}

/**
 * Réinitialise le code PIN d'un compte — `FCT-108`, `FCT-111`.
 *
 * Le PIN saisi est haché (bcrypt) : il n'est **jamais** stocké en clair,
 * **jamais** renvoyé et **jamais** journalisé.
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param targetId Identifiant du compte concerné.
 * @param pin Nouveau code PIN saisi (4 à 6 chiffres).
 * @returns Le résultat de l'opération.
 */
export async function resetUserPin(
  actor: UserActor,
  targetId: string,
  pin: string,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, role: true },
  });

  if (target === null) {
    return failure("not-found");
  }

  const trimmedPin = pin.trim();

  if (!isValidUserPin(trimmedPin)) {
    return failure("invalid-pin");
  }

  const pinHash = await bcrypt.hash(trimmedPin, BCRYPT_COST);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetId },
      data: { pinCode: pinHash },
    });

    await appendAuditEntry(tx, actor.id, USER_AUDIT_ACTIONS.PIN_RESET, {
      targetId: target.id,
      targetName: target.name,
      targetEmail: target.email,
      role: target.role,
    });
  });

  return SUCCESS;
}

/**
 * Réinitialise le mot de passe d'un compte — `FCT-109`, `FCT-111`.
 *
 * Le mot de passe est réservé aux rôles `ADMIN` et `MANAGER` ; il est haché
 * (bcrypt) et n'est **jamais** renvoyé ni journalisé.
 *
 * @param actor Auteur de l'action (doit être `ADMIN`).
 * @param targetId Identifiant du compte concerné.
 * @param password Nouveau mot de passe saisi (au moins 8 caractères).
 * @returns Le résultat de l'opération.
 */
export async function resetUserPassword(
  actor: UserActor,
  targetId: string,
  password: string,
): Promise<UserActionResult> {
  const permission = checkCanManageUsers(actor.capabilities);

  if (!permission.allowed) {
    return failure(guardFailureToErrorCode(permission.failure ?? "forbidden"));
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, role: true },
  });

  if (target === null) {
    return failure("not-found");
  }

  if (!roleAcceptsPassword(target.role)) {
    return failure("password-not-allowed");
  }

  if (!isValidUserPassword(password)) {
    return failure("invalid-password");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetId },
      data: { passwordHash },
    });

    await appendAuditEntry(tx, actor.id, USER_AUDIT_ACTIONS.PASSWORD_RESET, {
      targetId: target.id,
      targetName: target.name,
      targetEmail: target.email,
      role: target.role,
      passwordSet: true,
    });
  });

  return SUCCESS;
}
