import { NextResponse, type NextRequest } from "next/server";

import {
  ALLOWED_METHODS,
  accessRefusalBody,
  isBodyTooLarge,
  isDisallowedMethod,
  isProtocolMethod,
  surfaceRefusalBody,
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
 * `FCT-116`, `SEC-05`, `SEC-01`, `NFR-01`.
 *
 * ## Règles appliquées
 *
 * | Situation | Méthode | Réponse |
 * | :--- | :--- | :--- |
 * | Verbe **non implémenté** (`PUT`, `PATCH`, `DELETE`) | — | `405` **JSON** `{ "error": "method-not-allowed" }` |
 * | Corps d'écriture **au-delà** de 1 Mio | `POST` | `413` **JSON** `{ "error": "payload-too-large" }` |
 * | Point d'entrée Auth.js (`/api/auth/**`) | `GET`, `POST` | laisse passer (hors périmètre des permissions) |
 * | Route publique (`/`, `/login`, `/unauthorized`) | — | laisse passer |
 * | Route protégée, session valide portant la **permission requise** | — | laisse passer |
 * | Route protégée, **aucune session** | `GET` | redirection vers `/login?callbackUrl=…` |
 * | Route protégée, **aucune session** | **non-`GET`** | `403` **JSON** `{ "error": "unauthorized" }` |
 * | Route protégée, session valide **sans** la permission requise | `GET` | page `/unauthorized` (403) |
 * | Route protégée, session valide **sans** la permission requise | **non-`GET`** | `403` **JSON** `{ "error": "forbidden" }` |
 * | Route d'API protégée, aucune session | — | réponse `401` JSON |
 *
 * ## Le refus de surface passe **avant** la session — `P7.5`
 *
 * Le POS tourne sur le **réseau local** de la boutique : un appareil
 * **malveillant** de ce réseau peut interroger le serveur **directement**,
 * sans navigateur et sans session. La première décision du middleware est
 * donc **inconditionnelle** : un verbe que l'application **n'implémente pas**
 * (`PUT`, `PATCH`, `DELETE`) est refusé **avant** toute lecture de jeton et
 * toute consultation de la matrice des permissions.
 *
 * Ce refus est une restriction de **surface**, pas de **permission** : il
 * s'applique **identiquement** à un visiteur anonyme, à un caissier et à un
 * administrateur. Il est rendu **en JSON** — jamais une page HTML, jamais un
 * `404` trompeur — et porte l'en-tête `Allow` (`GET, HEAD, POST`), que la
 * RFC 9110 rend obligatoire dans une réponse `405`.
 *
 * Le refus ne **change rien** au comportement de `GET` (navigation) ni de
 * `POST` (Server Action) : les deux verbes traversent le middleware comme
 * avant, et les preuves des sous-lots antérieurs restent vertes.
 *
 * ## Le volume du corps est borné **avant** lecture — `P7.5`
 *
 * Le même raisonnement vaut pour le **volume** : le corps d'une requête
 * d'écriture est borné sur l'en-tête `Content-Length`, donc **avant** d'être
 * lu. La version de `next` employée (`16.4.6`) compare, elle, la taille du
 * corps à la limite du framework **pendant** la lecture — le corps est
 * traversé par un `Transform` qui compte les **octets** et interrompt le flux
 * au-delà de la limite
 * (`node_modules/next/dist/server/app-render/action-handler.js:647-656`) :
 * la borne du middleware reste donc la seule qui refuse **sans lire** quoi que
 * ce soit. Elle est volontairement **plus haute** que la borne de traitement
 * (256 Kio, posée dans `next.config.mjs`) : la première arrête la
 * **réception**, la seconde arrête le **traitement**.
 *
 * Le refus `413` ne concerne que `POST` : les trois autres verbes d'écriture
 * sont **déjà** refusés en `405` par la décision précédente, ils n'atteignent
 * donc pas cette borne. Une requête de navigation (`GET`) ne porte pas de
 * corps : son comportement est inchangé.
 *
 * ## Les points d'entrée Auth.js sont **bornés eux aussi** — `P7.5`
 *
 * `/api/auth/**` est le point d'entrée **le plus exposé** de l'application :
 * il est **non authentifié** par nature, et `next@16.4.6` ne pose
 * **aucune** borne de corps sur un route handler — le handler d'Auth.js lit
 * le corps de la requête de connexion **entièrement** et **sans limite**
 * (`@auth/core`, `getBody`). Un appareil du réseau local pouvait donc y
 * envoyer un corps arbitrairement volumineux.
 *
 * Ces routes traversent donc le middleware — pour subir les **deux refus de
 * surface** — puis sont **laissées passer** sans consulter la session ni les
 * permissions, leur comportement restant **inchangé**. Le refus de verbe est
 * aussi plus **exact** ici : Next.js refusait déjà `DELETE` sur
 * `/api/auth/session`, mais avec un `405` **sans corps** et **sans** en-tête
 * `Allow` — donc ni JSON exploitable, ni indication des verbes admis.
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
 * > Depuis le sous-lot `P7.5`, les trois verbes `PUT`, `PATCH` et `DELETE`
 * > sont **refusés plus tôt** (en `405`) : le prédicat `isProtocolMethod`
 * > reste, pour eux, un **filet de sécurité** — il ne les atteint plus.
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
 * Préfixe des points d'entrée **Auth.js** — `/api/auth/**`.
 *
 * Le handler d'authentification les gère **lui-même** : ils ne relèvent ni
 * de la matrice des permissions, ni du jeton de session. Ils sont donc
 * **laissés passer** — mais **après** les refus de surface, qui, eux, les
 * concernent comme toutes les autres routes.
 */
const AUTH_API_PREFIX = "/api/auth";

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

  /*
   * Surface d'attaque locale (`P7.5`) — **avant** toute lecture de session :
   * un verbe que l'application **n'implémente pas** est refusé, quel que soit
   * l'appelant. Le refus est en JSON et porte l'en-tête `Allow` (RFC 9110
   * §15.5.6). Aucun effet de bord : la requête n'atteint pas l'application.
   */
  if (isDisallowedMethod(request.method)) {
    return NextResponse.json(surfaceRefusalBody("method-not-allowed"), {
      status: 405,
      headers: { allow: ALLOWED_METHODS },
    });
  }

  /*
   * Même logique pour le **volume** : le corps d'une requête d'écriture est
   * borné **sur l'en-tête `Content-Length`**, donc **avant** d'être lu. La
   * version de `next` employée (`16.4.6`) compare, elle, la taille du
   * corps à la limite du framework **pendant** la lecture, en **octets**
   * (`node_modules/next/dist/server/app-render/action-handler.js:647-656`) :
   * cette borne arrête donc le **traitement**, mais **après** le début du
   * transfert — la présente borne est la seule qui refuse **sans lire**.
   * Elle vaut volontairement plus que la borne de traitement (256 Kio, voir
   * `next.config.mjs`). Seul `POST` est concerné : les autres verbes
   * d'écriture sont **déjà** refusés en `405` ci-dessus.
   */
  if (request.method === "POST") {
    if (isBodyTooLarge(request.headers.get("content-length"))) {
      return NextResponse.json(surfaceRefusalBody("payload-too-large"), {
        status: 413,
      });
    }
  }

  /*
   * Les points d'entrée **Auth.js** (`/api/auth/**`) sont **hors** du
   * périmètre des permissions : le handler gère lui-même l'authentification.
   * Ils sont donc laissés passer — mais **seulement après** les deux refus de
   * surface ci-dessus, qui les concernent **comme toutes les autres
   * routes**.
   *
   * C'est indispensable : `next@16.4.6` ne pose **aucune** borne de corps
   * sur un route handler, et le handler d'Auth.js lit le corps de la requête
   * de connexion **entièrement** et **sans limite** (`@auth/core`,
   * `getBody`). Sans ce passage, un `POST /api/auth/callback/credentials`
   * **non authentifié** et **volumineux** — exactement le vecteur du sous-lot
   * — resterait à découvert.
   *
   * Le passage se fait **avant** la publication de l'en-tête de portée du
   * shell : le comportement de ces routes est donc **inchangé** par rapport
   * à leur exclusion précédente du middleware.
   */
  if (
    pathname === AUTH_API_PREFIX ||
    pathname.startsWith(`${AUTH_API_PREFIX}/`)
  ) {
    return NextResponse.next();
  }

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
 * Sont exclus : les assets statiques, les fichiers du dossier `public/`, et
 * le **Service Worker** (`/sw.js` et sa source map) : celui-ci est une
 * ressource technique, servie à la racine, et ne doit jamais être redirigé
 * vers la page de connexion — sans quoi l'installation de l'application
 * (`FCT-901`) serait impossible.
 *
 * Les points d'entrée **Auth.js** (`/api/auth/**`) ne sont, eux, **plus**
 * exclus : ils traversent le middleware pour subir les **refus de surface**
 * (`405` sur les verbes non implémentés, `413` sur un corps trop volumineux)
 * — le point d'entrée de connexion est **non authentifié**, et son corps
 * n'est borné par **rien** dans `next@16.4.6`. Le middleware les laisse
 * ensuite **passer** sans consulter la session ni les permissions : leur
 * comportement est donc **inchangé**.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sw\\.js|sw\\.js\\.map|swe-worker-.*\\.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2|webmanifest|txt)$).*)",
  ],
};
