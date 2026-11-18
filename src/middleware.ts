import { NextResponse, type NextRequest } from "next/server";

import {
  accessRefusalBody,
  isProtocolMethod,
} from "@/lib/access-protocol";
import {
  SHELL_SCOPE_APP,
  SHELL_SCOPE_BARE,
  SHELL_SCOPE_HEADER,
  isShellBarePath,
} from "@/lib/shell/scope";
import { isPublicPath, resolveAccess } from "@/server/auth/permissions";
import { readSessionClaims } from "@/server/auth/session-token";

/**
 * Middleware de protection des routes par permission — `FCT-105`,
 * `FCT-116`, `SEC-05`.
 *
 * ## Règles appliquées
 *
 * | Situation | Méthode | Réponse |
 * | :--- | :--- | :--- |
 * | Route publique (`/`, `/login`, `/unauthorized`) | — | laisse passer |
 * | Route protégée, session valide portant la **permission requise** | — | laisse passer |
 * | Route protégée, **aucune session** | `GET` | redirection vers `/login?callbackUrl=…` |
 * | Route protégée, **aucune session** | **non-`GET`** | `403` **JSON** `{ "error": "unauthorized" }` |
 * | Route protégée, session valide **sans** la permission requise | `GET` | page `/unauthorized` (403) |
 * | Route protégée, session valide **sans** la permission requise | **non-`GET`** | `403` **JSON** `{ "error": "forbidden" }` |
 * | Route d'API protégée, aucune session | — | réponse `401` JSON |
 *
 * ## `GET` → réécriture ; non-`GET` → refus JSON direct
 *
 * Le refus **doit** être rendu dans le protocole attendu par l'appelant :
 *
 * - une **navigation** (`GET`) attend une **page** : la réécriture de
 *   `/unauthorized` avec le statut `403` est donc **conservée** — l'ergonomie
 *   de l'utilisateur n'en souffre pas ;
 * - une **requête non-`GET`** (Server Action, `POST`/`PUT`/`PATCH`/`DELETE`)
 *   attend une **réponse protocolaire** (payload RSC ou JSON) : lui renvoyer
 *   une page HTML est un désaccord de protocole qui, selon la version et le
 *   chemin de traitement, peut faire ignorer la réponse, bloquer la requête
 *   ou afficher une page brute à l'utilisateur. Le refus est donc renvoyé
 *   **directement**, en JSON, avec le statut `403` — **jamais** par
 *   `NextResponse.rewrite(...)`.
 *
 * Ce durcissement est indépendant de toute constatation de fuite : il
 * supprime la seule réponse qui n'est pas dans le protocole de l'appelant.
 * Les Server Actions des modules produits (`P2.1`) et cartons (`P2.2`)
 * reçoivent ainsi un refus **exploitable**, que l'interface traduit.
 *
 * ## La permission est le seul critère — `FCT-116`
 *
 * L'accès est décidé par la **seule permission requise** par la route
 * (§16.11) : le rôle n'intervient pas. C'est la matrice rôle → permission,
 * modifiable par l'`ADMIN` (`FCT-115`), qui détermine l'accès — accorder une
 * permission à un rôle ouvre la route correspondante, la retirer la ferme.
 *
 * ## Les permissions viennent du jeton — `FCT-116`
 *
 * Le middleware s'exécute en **Edge Runtime** : il ne peut pas interroger
 * PostgreSQL. Il applique donc les permissions **inscrites dans le jeton de
 * session** au moment de la connexion (snapshot de la matrice). Une
 * modification de la matrice par l'`ADMIN` prend effet à la **prochaine
 * connexion** des utilisateurs concernés — cohérent avec `FCT-113`.
 *
 * ## Edge Runtime — contrainte structurante
 *
 * Le middleware s'exécute en **Edge Runtime** : son graphe d'imports ne doit
 * contenir **ni Prisma, ni `bcryptjs`, ni la configuration Auth.js** (qui
 * déclare le fournisseur `Credentials` et donc le hachage bcrypt — runtime
 * Node). Le module n'importe ici que :
 *
 *  - `src/server/auth/permissions.ts` — carte « route → permission requise »
 *    (pur) ;
 *  - `src/server/auth/session-token.ts` — lecture du jeton JWT via `jose`
 *    (compatible Edge), qui expose aussi les permissions du snapshot.
 *
 * Le hachage des identifiants reste dans le flux d'authentification
 * (`src/server/auth/config.ts`), exécuté en runtime Node.
 */

/**
 * Applique les règles de protection à une requête.
 *
 * @param request Requête entrante.
 * @returns La réponse du middleware.
 */
export async function middleware(
  request: NextRequest,
): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);

  // Portée du shell : le layout racine habille la page de la charpente de
  // l'application — sauf pour les écrans d'authentification, qui restent nus.
  // La décision est prise ici, **côté serveur** : aucun paramètre d'URL ne
  // peut faire apparaître une zone sensible.
  requestHeaders.set(
    SHELL_SCOPE_HEADER,
    isShellBarePath(pathname) ? SHELL_SCOPE_BARE : SHELL_SCOPE_APP,
  );

  if (isPublicPath(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const claims = await readSessionClaims(request);
  const decision = resolveAccess(pathname, claims?.capabilities ?? null);

  if (decision === "public" || decision === "allowed") {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (decision === "unauthenticated") {
    // Une route d'API ne doit pas répondre par une redirection HTML : elle
    // renvoie un `401` exploitable par le client.
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "unauthorized" },
        { status: 401 },
      );
    }

    // Une requête non-`GET` attend une réponse protocolaire (RSC ou JSON) :
    // le refus est renvoyé directement, en JSON, sans réécriture de page.
    if (isProtocolMethod(request.method)) {
      return NextResponse.json(accessRefusalBody("unauthorized"), {
        status: 403,
      });
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);

    return NextResponse.redirect(loginUrl);
  }

  // Permissions insuffisantes : la page 403 est servie à la place de la route
  // demandée, avec un statut HTTP 403.
  //
  // Une requête non-`GET` (Server Action, API) attend une réponse
  // protocolaire : le refus est donc renvoyé **directement**, en JSON, avec
  // le statut 403 — jamais par une réécriture de page HTML.
  if (isProtocolMethod(request.method)) {
    return NextResponse.json(accessRefusalBody("forbidden"), { status: 403 });
  }

  return NextResponse.rewrite(new URL("/unauthorized", request.url), {
    status: 403,
    request: { headers: requestHeaders },
  });
}

/**
 * Périmètre d'application du middleware.
 *
 * Sont exclus : les points d'entrée Auth.js (`/api/auth/**` — le handler
 * gère lui-même l'authentification), les assets statiques, les fichiers du
 * dossier `public/`, et le **Service Worker** (`/sw.js` et sa source map) :
 * celui-ci est une ressource technique, servie à la racine, et ne doit
 * jamais être redirigé vers la page de connexion — sans quoi l'installation
 * de l'application (`FCT-901`) serait impossible.
 */
export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|robots.txt|sw\\.js|sw\\.js\\.map|swe-worker-.*\\.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2|webmanifest|txt)$).*)",
  ],
};
