import { createHash } from "node:crypto";

import bcrypt from "bcryptjs";

import type { Locale } from "@/i18n/config";
import { prisma } from "@/lib/db";

import type { Capability } from "./capabilities";
import { verifyPassword } from "./password";
import type { AppRole } from "./permissions";
import { getRoleCapabilities } from "./role-permissions";

/**
 * Accès aux utilisateurs pour l'authentification — `FCT-101`, `FCT-102`,
 * `FCT-106`, `NFR-04`.
 *
 * Module **serveur Node uniquement** : il utilise Prisma et `bcryptjs`. Il
 * ne doit **jamais** être importé depuis le middleware (`src/middleware.ts`),
 * qui s'exécute en Edge Runtime.
 */

/** Utilisateur authentifié, réduit aux informations portées par la session. */
export interface AuthenticatedUser {
  /** Identifiant interne de l'utilisateur. */
  readonly id: string;
  /** Nom affiché de l'utilisateur. */
  readonly name: string;
  /** Rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`). */
  readonly role: AppRole;
  /** Langue de profil (`fr` ou `en`). */
  readonly language: Locale;
  /**
   * Permissions du rôle, **snapshot** de la matrice au moment de la
   * connexion — `FCT-116`.
   *
   * Elles sont inscrites dans le jeton de session : le middleware (Edge
   * Runtime) les applique sans jamais interroger la base, et la logique
   * serveur s'en sert pour les opérations sensibles.
   */
  readonly capabilities: readonly Capability[];
}

/**
 * Convertit l'énumération Prisma `Language` en locale applicative.
 *
 * @param language Valeur stockée en base (`FR` ou `EN`).
 * @returns La locale correspondante (`fr` ou `en`).
 */
function toLocale(language: "FR" | "EN"): Locale {
  return language === "EN" ? "en" : "fr";
}

/**
 * Dérive une clé de comptage opaque à partir d'un identifiant de connexion.
 *
 * Le PIN en clair (et l'adresse e-mail) ne sont **jamais** conservés en
 * mémoire par le limiteur de tentatives : seule la empreinte SHA-256 de
 * l'identifiant sert de clé. La clé n'est pas réversible, mais elle est
 * stable : deux saisies du même identifiant partagent le même compteur.
 *
 * @param identifier Identifiant de connexion (PIN ou e-mail).
 * @returns Clé de comptage hexadécimale.
 */
export function attemptKey(identifier: string): string {
  return createHash("sha256").update(identifier, "utf8").digest("hex");
}

/**
 * Hachage bcrypt factice, utilisé pour les comparaisons à temps constant.
 *
 * Quand l'identifiant soumis n'existe pas en base, la comparaison bcrypt est
 * malgré tout exécutée sur ce hachage : la durée de la réponse ne permet donc
 * pas de distinguer « compte inexistant » de « mot de passe erroné ».
 */
let dummyPasswordHash: string | null = null;

/**
 * @returns Un hachage bcrypt factice, calculé une seule fois par processus.
 */
function getDummyPasswordHash(): string {
  dummyPasswordHash ??= bcrypt.hashSync(
    "kwame-pos-credential-absent",
    10,
  );
  return dummyPasswordHash;
}

/**
 * Retrouve un utilisateur **actif** à partir de son code PIN.
 *
 * Le PIN n'étant pas unique en base (le hachage bcrypt est salé, donc
 * non indexable), tous les utilisateurs actifs sont comparés au hachage
 * stocké. Le nombre d'utilisateurs d'un point de vente reste faible ; le
 * limiteur de tentatives borne par ailleurs le coût cumulé.
 *
 * @param pin Code PIN saisi en clair.
 * @returns L'utilisateur correspondant, ou `null` si aucun PIN ne correspond.
 */
export async function findUserByPin(
  pin: string,
): Promise<AuthenticatedUser | null> {
  const candidates = await prisma.user.findMany({
    where: { active: true },
    select: {
      id: true,
      name: true,
      pinCode: true,
      role: true,
      language: true,
    },
  });

  for (const candidate of candidates) {
    const matches = await bcrypt.compare(pin, candidate.pinCode);

    if (matches) {
      return {
        id: candidate.id,
        name: candidate.name,
        role: candidate.role,
        language: toLocale(candidate.language),
        capabilities: await getRoleCapabilities(candidate.role),
      };
    }
  }

  return null;
}

/**
 * Vérifie qu'un compte est **actif** — `FCT-110`.
 *
 * La requête est **indexée** sur la clé primaire (`id`) : une seule ligne est
 * lue, jamais une liste. Elle est exécutée à **chaque lecture de session**
 * (callback `jwt` de la configuration Auth.js) : un compte désactivé voit donc
 * sa session invalidée **immédiatement**, sans attendre l'expiration du jeton.
 *
 * @param id Identifiant interne de l'utilisateur.
 * @returns `true` si le compte existe et est actif.
 */
export async function isAccountActive(id: string): Promise<boolean> {
  const account = await prisma.user.findUnique({
    where: { id },
    select: { active: true },
  });

  return account?.active ?? false;
}

/**
 * Résultat d'une vérification d'identifiants par e-mail et mot de passe.
 *
 * La distinction entre « identifiants invalides » et « compte désactivé »
 * n'est exploitable **que** lorsque le mot de passe est correct : elle ne
 * révèle donc jamais l'existence d'un compte à un attaquant.
 */
export type CredentialCheckResult =
  | { readonly status: "authenticated"; readonly user: AuthenticatedUser }
  | { readonly status: "invalid" }
  | { readonly status: "inactive" };

/**
 * Vérifie un couple adresse e-mail / mot de passe.
 *
 * La comparaison bcrypt est **toujours** exécutée, y compris lorsque
 * l'utilisateur n'existe pas ou n'a pas de mot de passe : la durée de la
 * réponse ne révèle jamais l'existence d'un compte.
 *
 * @param email Adresse e-mail normalisée.
 * @param password Mot de passe saisi en clair.
 * @returns L'état de la vérification.
 */
export async function checkEmailCredentials(
  email: string,
  password: string,
): Promise<CredentialCheckResult> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      role: true,
      language: true,
      passwordHash: true,
      active: true,
    },
  });

  const hash = user?.passwordHash ?? getDummyPasswordHash();
  const matches = await verifyPassword(password, hash);

  if (!user || !user.passwordHash || !matches) {
    return { status: "invalid" };
  }

  if (!user.active) {
    return { status: "inactive" };
  }

  return {
    status: "authenticated",
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      language: toLocale(user.language),
      capabilities: await getRoleCapabilities(user.role),
    },
  };
}
