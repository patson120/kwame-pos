import NextAuth, {
  type NextAuthConfig,
  type Session,
  type User,
} from "next-auth";
import type { JWT } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";

import { defaultLocale, isLocale, type Locale } from "@/i18n/config";

import {
  isValidEmail,
  isValidPasswordShape,
  isValidPin,
  normalizeEmail,
  parseSignInFlow,
} from "./credentials";
import {
  InactiveAccountAuthError,
  InvalidCredentialsAuthError,
  InvalidInputAuthError,
  InvalidPinAuthError,
  RateLimitedAuthError,
} from "./errors";
import { defaultCapabilitiesFor, parseCapabilityClaim } from "./capabilities";
import { isAppRole } from "./permissions";
import { loginAttemptLimiter } from "./rate-limit";
import {
  primeLocaleCookie,
  registerSessionLocaleProvider,
} from "./session-locale";
import { attemptKey, checkEmailCredentials, findUserByPin, isAccountActive } from "./users";

import "./types";

/**
 * Configuration Auth.js (NextAuth v5) — `FCT-101`, `FCT-102`, `FCT-104`,
 * `FCT-106`, `NFR-04`.
 *
 * ## Un fournisseur, deux flux
 *
 * Un **unique** fournisseur `Credentials` porte les deux flux de connexion :
 *
 *  - `flow = "pin"` — connexion caissier par code PIN (`FCT-101`) ;
 *  - `flow = "email"` — connexion administrateur par adresse e-mail et mot de
 *    passe (`FCT-102`).
 *
 * Le flux est discriminationné par le champ `flow` transmis par la Server
 * Action : un attaquant qui rejouerait un formulaire avec les deux jeux de
 * champs fait échouer la validation du format, et **aucun** hachage n'est
 *Comparé dans ce cas.
 *
 * ## Stratégie de session : `jwt`
 *
 * `NFR-04` impose des « sessions JWT » : la stratégie `jwt` est donc
 * explicite (aucun adaptateur de base de données). Le jeton est **chiffré**
 * (JWE) par Auth.js et ne contient que quatre claims applicatifs : `id`,
 * `name`, `role`, `language`.
 *
 * ## Runtime
 *
 * Ce module est **serveur Node uniquement** : il importe Prisma et
 * `bcryptjs` (via `src/server/auth/users.ts`). Il ne doit **jamais** être
 * importé depuis `src/middleware.ts` (Edge Runtime) — le middleware lit le
 * jeton de session via `src/server/auth/session-token.ts`, qui ne dépend que
 * de `jose`.
 */

/** Durée de vie d'une session authentifiée (une journée de caisse). */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

/** Renouvellement de la session (session glissante, une heure). */
export const SESSION_UPDATE_AGE_SECONDS = 60 * 60;

/** Champs transmis par les Server Actions de connexion. */
type CredentialsInput = Partial<
  Record<"flow" | "pin" | "email" | "password", unknown>
>;

/**
 * Lit une valeur textuelle dans les identifiants reçus.
 *
 * @param value Valeur brute.
 * @returns La chaîne, ou une chaîne vide si la valeur n'est pas textuelle.
 */
function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Autorise l'amorçage du cookie de langue sans jamais faire échouer une
 * connexion.
 *
 * L'amorçage est **asynchrone** depuis la migration `next@16` : `cookies()`
 * est une promesse (CDC `v2.30` § 4.2, Règle 1). La fonction reste donc
 * `async` et le `try`/`catch` **attend** l'écriture.
 *
 * @param language Langue de profil de l'utilisateur connecté.
 */
async function primeLocaleCookieSafely(language: Locale): Promise<void> {
  try {
    await primeLocaleCookie(language);
  } catch {
    // L'amorçage du cookie de langue est un confort, pas une condition
    // d'accès : en cas d'échec, la langue par défaut (français) s'applique.
  }
}

/**
 * Vérifie les identifiants soumis — `FCT-101`, `FCT-102`.
 *
 * @param credentials Identifiants reçus (flux, PIN, e-mail, mot de passe).
 * @returns L'utilisateur authentifié, ou `null` (jamais atteint : les échecs
 *          sont signalés par une erreur typée, jamais par un `null`).
 * @throws {InvalidInputAuthError} Format de saisie refusé.
 * @throws {RateLimitedAuthError} Trop de tentatives sur la fenêtre glissante.
 * @throws {InvalidPinAuthError} Code PIN inconnu ou incorrect.
 * @throws {InvalidCredentialsAuthError} E-mail ou mot de passe incorrect.
 * @throws {InactiveAccountAuthError} Compte désactivé.
 */
async function authorizeCredentials(
  credentials: CredentialsInput,
): Promise<User | null> {
  const flow = parseSignInFlow(credentials.flow);

  if (flow === null) {
    throw new InvalidInputAuthError();
  }

  if (flow === "pin") {
    const pin = readString(credentials.pin);

    if (!isValidPin(pin)) {
      throw new InvalidInputAuthError();
    }

    const key = attemptKey(`pin:${pin}`);
    const window = loginAttemptLimiter.check(key);

    if (!window.allowed) {
      throw new RateLimitedAuthError(window.retryAfterSeconds);
    }

    const user = await findUserByPin(pin);

    if (user === null) {
      loginAttemptLimiter.recordFailure(key);
      throw new InvalidPinAuthError();
    }

    loginAttemptLimiter.reset(key);
    return user;
  }

  const email = normalizeEmail(readString(credentials.email));
  const password = readString(credentials.password);

  if (!isValidEmail(email) || password.length === 0) {
    throw new InvalidInputAuthError();
  }

  const key = attemptKey(`email:${email}`);
  const window = loginAttemptLimiter.check(key);

  if (!window.allowed) {
    throw new RateLimitedAuthError(window.retryAfterSeconds);
  }

  // La politique de mot de passe est vérifiée avant la comparaison bcrypt :
  // un mot de passe trop court ne peut pas être authentifié, et l'erreur
  // reste générique (« identifiants invalides »).
  if (!isValidPasswordShape(password)) {
    loginAttemptLimiter.recordFailure(key);
    throw new InvalidCredentialsAuthError();
  }

  const result = await checkEmailCredentials(email, password);

  if (result.status === "invalid") {
    loginAttemptLimiter.recordFailure(key);
    throw new InvalidCredentialsAuthError();
  }

  if (result.status === "inactive") {
    loginAttemptLimiter.recordFailure(key);
    throw new InactiveAccountAuthError();
  }

  loginAttemptLimiter.reset(key);
  return result.user;
}

/**
 * Configuration de l'authentification.
 *
 * @see https://authjs.dev/getting-started/authentication/credentials
 */
export const authConfig = {
  providers: [
    Credentials({
      id: "credentials",
      name: "KWAMÉ POS",
      credentials: {
        flow: { type: "text" },
        pin: { type: "password" },
        email: { type: "email" },
        password: { type: "password" },
      },
      authorize: authorizeCredentials,
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
  },
  pages: {
    signIn: "/login",
    signOut: "/login",
    error: "/login",
  },
  // L'application est servie en auto-hébergé (poste de caisse local) : le
  // middleware ne s'exécute pas derrière un proxy Vercel qui certifierait
  // l'hôte, la confiance dans l'en-tête `Host` doit donc être explicite.
  trustHost: true,
  callbacks: {
    /**
     * Construit les claims du jeton de session — `NFR-04`, `FCT-116`.
     *
     * Le jeton ne porte que `id`, `name`, `role`, `language` et
     * `capabilities`. L'adresse e-mail et l'image sont retirées :
     * l'application n'en a pas besoin et la surface exposée au client doit
     * rester minimale.
     *
     * Le paramètre `user` est absent lors d'un simple renouvellement de
     * session : les claims déjà présents sont alors conservés.
     *
     * ## Snapshot des permissions — `FCT-116`
     *
     * Les permissions du rôle sont lues en base **au moment de la
     * connexion** et inscrites dans le jeton. Le middleware (Edge Runtime,
     * sans accès à PostgreSQL) les applique ensuite telles quelles.
     *
     * Le callback **ne relit pas** la matrice à chaque requête : le
     * snapshot est préservé, et une modification de la matrice ne prend
     * effet qu'à la **prochaine connexion** — cohérent avec `FCT-113`.
     *
     * ## Contrôle du statut du compte — `FCT-110`
     *
     * À chaque lecture de session, le statut `active` du compte est vérifié
     * **côté serveur** (une seule requête indexée sur `id`). Un compte
     * désactivé voit sa session **invalidée** immédiatement : le callback
     * renvoie `null`, ce qui supprime le cookie de session côté client.
     *
     * Ce contrôle **ne rafraîchit ni le rôle, ni la langue, ni les
     * permissions** du jeton : un changement de rôle, de langue ou de
     * matrice ne prend effet qu'à la **prochaine connexion** (`FCT-113`,
     * `FCT-116`).
     */
    async jwt({
      token,
      user,
    }: {
      token: JWT;
      user?: User;
    }): Promise<JWT | null> {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.role = user.role;
        token.language = user.language;
        token.capabilities = [...user.capabilities];

        delete token.email;
        delete token.picture;

        return token;
      }

      const id: unknown = token.id;

      if (typeof id !== "string" || id.length === 0) {
        return token;
      }

      const active = await isAccountActive(id);

      return active ? token : null;
    },
    /**
     * Expose la session au client — `NFR-04`, `FCT-116`.
     *
     * La session ne contient **que** les cinq claims autorisées.
     *
     * Les permissions exposées sont celles **inscrites dans le jeton** : une
     * session émise avant l'introduction de la claim retombe sur la matrice
     * de référence du rôle (§14.4), afin qu'un déploiement ne verrouille pas
     * les utilisateurs déjà connectés.
     */
    session({ session, token }: { session: Session; token: JWT }) {
      const id: unknown = token.id;
      const name: unknown = token.name;
      const role: unknown = token.role;
      const language: unknown = token.language;
      const resolvedRole = isAppRole(role) ? role : "CASHIER";
      const claimed = parseCapabilityClaim(token.capabilities);

      return {
        ...session,
        user: {
          id: typeof id === "string" ? id : "",
          name: typeof name === "string" ? name : "",
          role: resolvedRole,
          language: isLocale(language) ? language : defaultLocale,
          capabilities: claimed ?? defaultCapabilitiesFor(resolvedRole),
        },
      };
    },
    /**
     * Amorce le cookie de langue au moment de la connexion — `I18N-02`.
     *
     * Le cookie n'est écrit que s'il est **absent** : un choix explicite de
     * langue posé par l'utilisateur n'est jamais écrasé.
     */
    async signIn({ user }: { user: User }) {
      await primeLocaleCookieSafely(user.language);
      return true;
    },
  },
} satisfies NextAuthConfig;

// Câblage du fournisseur de locale de session (`src/i18n/session-locale.ts`).
registerSessionLocaleProvider();

/**
 * Interface Auth.js : handlers de route, lecture de session, connexion et
 * déconnexion.
 */
export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
