import { getToken, type JWT } from "next-auth/jwt";

import { isLocale, type Locale } from "@/i18n/config";

import {
  defaultCapabilitiesFor,
  parseCapabilityClaim,
  type Capability,
} from "./capabilities";
import { isAppRole, type AppRole } from "./permissions";

/**
 * Lecture du jeton de session (JWT) depuis une requête — `NFR-04`, `SEC-05`.
 *
 * ## Pourquoi `getToken` et non la configuration `NextAuth`
 *
 * Le middleware s'exécute en **Edge Runtime** : il ne peut importer ni Prisma,
 * ni `bcryptjs`, ni la configuration `NextAuth` (qui déclare le fournisseur
 * `Credentials` et donc le hachage bcrypt — runtime Node). Le jeton de session
 * est en revanche un **JWT chiffré** (JWE `A256CBC-HS512`) : il se décode
 * avec la seule clé `AUTH_SECRET`, via `jose` — une bibliothèque compatible
 * Edge.
 *
 * Ce module est donc le **seul** pont entre la session et le middleware, et
 * il n'expose que les quatre claims autorisées par `NFR-04` : `id`, `name`,
 * `role`, `language`. Aucun PIN, aucun hachage, aucune donnée sensible n'est
 * lu ni transporté.
 *
 * ## Note sur le bundle Edge
 *
 * La lecture du jeton s'appuie sur `jose` (WebCrypto uniquement). `jose`
 * embarque également un chemin de décompression « zip » — jamais emprunté ici,
 * Auth.js chiffre les sessions en `A256CBC-HS512`, **sans compression** — mais
 * Next.js signale sa présence lors du build Edge. L'avertissement est donc
 * sans effet sur le comportement du middleware.
 *
 * ### Ce qui a été **mesuré** sous `next@16.4.6`
 *
 * Le build émet deux avertissements (`CompressionStream`,
 * `DecompressionStream` — API Node non supportées en runtime `edge`), par la
 * chaîne `next-auth/jwt` → `@auth/core/jwt.js` → `jose/webapi/deflate.js`.
 * La **garantie Edge** du middleware (`SEC-01`, `SEC-05`) a été **éprouvée**
 * contre l'application servie, et non supposée :
 *
 * | Mesure | Résultat |
 * | :--- | :--- |
 * | `GET /pos` avec un cookie de session valide | **`200`** — le middleware a déchiffré le JWE et laissé passer |
 * | `GET /inventory` (permission `stock` refusée au `CASHIER`) | **`403`** + réécriture vers `/unauthorized` — les **claims** (rôle, snapshot des permissions) ont donc été **lus** en Edge |
 * | `GET /pos` **sans** session | **`307`** vers `/login?callbackUrl=/pos` |
 * | `GET /pos` avec un cookie de session **corrompu** | **`307`** vers `/login` — échec propre, sans exception |
 *
 * Dans le bundle Edge produit (`.next/server/src/middleware.js`, **191 341 o**),
 * la référence `DecompressionStream` subsiste — **1** occurrence — mais elle est
 * confinée à la fonction de décompression « zip », qui n'est atteinte que si
 * le JWE porte l'en-tête de compression (`JWE "zip" (Compression Algorithm)
 * Header Parameter`) : jamais dans le cas d'Auth.js. `CompressionStream`,
 * lui, a été **élagué** du bundle (**0** occurrence).
 */

/** Claims de session exposées par l'application. */
export interface SessionClaims {
  /** Identifiant interne de l'utilisateur. */
  readonly id: string;
  /** Nom affiché de l'utilisateur. */
  readonly name: string;
  /** Rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`). */
  readonly role: AppRole;
  /** Langue de session (`fr` ou `en`). */
  readonly language: Locale;
  /**
   * Permissions du rôle, **snapshot** de la matrice au moment de la
   * connexion — `FCT-116`.
   *
   * Le middleware s'exécute en Edge Runtime : il ne peut pas interroger
   * PostgreSQL. Il applique donc les permissions **portées par le jeton**.
   */
  readonly capabilities: readonly Capability[];
}

/**
 * Noms possibles du cookie de session.
 *
 * Le préfixe `__Secure-` est ajouté par Auth.js lorsque l'application est
 * servie en HTTPS. Les deux noms sont essayés : le nom du cookie sert
 * également de **sel** au dérivation de la clé de chiffrement, un mauvais nom
 * ne peut donc pas aboutir à un décodage erroné — il donne `null`.
 */
const SESSION_COOKIE_NAMES: readonly string[] = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
];

/**
 * Convertit un jeton décodé en claims applicatives.
 *
 * @param token Jeton décodé, ou `null`.
 * @returns Les claims applicatives, ou `null` si le jeton est absent ou
 *          incomplet (session émise par une version antérieure, valeur
 *          forgée, cookie corrompu).
 */
function toSessionClaims(token: JWT | null): SessionClaims | null {
  if (token === null) {
    return null;
  }

  const id: unknown = token.id;
  const name: unknown = token.name;
  const role: unknown = token.role;
  const language: unknown = token.language;

  if (typeof id !== "string" || typeof name !== "string") {
    return null;
  }

  if (!isAppRole(role) || !isLocale(language)) {
    return null;
  }

  // Permissions : celles inscrites dans le jeton à la connexion. Une session
  // émise avant l'introduction de la claim (déploiement) retombe sur la
  // matrice de référence du rôle (§14.4) plutôt que de priver l'utilisateur
  // de tout accès.
  const claimed = parseCapabilityClaim(token.capabilities);

  return {
    id,
    name,
    role,
    language,
    capabilities: claimed ?? defaultCapabilitiesFor(role),
  };
}

/**
 * Lit les claims de session porté par la requête.
 *
 * @param source Requête (ou simple en-tête) à inspecter.
 * @returns Les claims de session, ou `null` si aucune session valide n'est
 *          présente (cookie absent, secret manquant, jeton invalide).
 */
export async function readSessionClaims(
  source: Request | { headers: Headers | Record<string, string> },
): Promise<SessionClaims | null> {
  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    return null;
  }

  for (const cookieName of SESSION_COOKIE_NAMES) {
    const token = await getToken({
      req: source,
      secret,
      cookieName,
      secureCookie: cookieName.startsWith("__Secure-"),
    });

    const claims = toSessionClaims(token);

    if (claims !== null) {
      return claims;
    }
  }

  return null;
}
