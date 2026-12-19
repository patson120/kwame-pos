/**
 * Protocole de refus d'accès du middleware — `FCT-105`, `FCT-116`, `SEC-05`,
 * `SEC-01`, `NFR-01`.
 *
 * ## Ce que ce module fixe
 *
 * Le middleware protège les routes par permission (§16.11). Il doit ensuite
 * **répondre dans le protocole attendu par l'appelant** :
 *
 * | Requête | Refus | Réponse |
 * | :--- | :--- | :--- |
 * | `GET` (page) | permission insuffisante | réécriture de `/unauthorized` (403) |
 * | **`POST`** (Server Action, API) | permission insuffisante **ou** session absente | `403` **JSON** `{ "error": "…" }` |
 * | route `/api/**` | session absente | `401` JSON `{ "error": "unauthorized" }` |
 *
 * ## La surface d'attaque locale — `P7.5`
 *
 * Le POS tourne sur le **réseau local** de la boutique : un appareil
 * **malveillant** de ce réseau peut interroger le serveur **directement**,
 * sans navigateur, sans session. Ce module porte les **deux refus de surface**
 * qui ne dépendent **ni** de la session **ni** de la permission :
 *
 * | Surface | Refus | Statut |
 * | :--- | :--- | :--- |
 * | **verbe HTTP non implémenté** (`PUT`, `PATCH`, `DELETE`) | `{ "error": "method-not-allowed" }` | `405` |
 * | **corps de requête trop volumineux** | `{ "error": "payload-too-large" }` | `413` |
 *
 * Ces refus sont **antérieurs à l'application** : ils ne consultent ni la
 * session, ni la matrice des permissions — un verbe interdit est interdit,
 * même pour un utilisateur authentifié **et** autorisé.
 *
 * Ils s'appliquent à **toutes** les routes servies, **y compris** les points
 * d'entrée Auth.js (`/api/auth/**`) : ceux-ci sont les plus exposés du
 * projet, puisqu'ils sont **non authentifiés** et que `next@16.4.6` ne
 * borne **aucun** corps de route handler.
 *
 * ## Pourquoi la distinction `GET` / non-`GET`
 *
 * Une requête `GET` de navigation **attend une page** : la réécriture de
 * `/unauthorized` (statut 403) est donc l'expérience correcte — l'utilisateur
 * voit « Accès refusé » et peut se déconnecter.
 *
 * Une requête **non-`GET`** (une Server Action, un `POST`/`PUT`/`PATCH`/
 * `DELETE`) **attend une réponse protocolaire** — un payload RSC ou du JSON.
 * Lui renvoyer une page HTML est un **désaccord de protocole** : selon la
 * version et le chemin de traitement, le client peut ignorer la réponse,
 * bloquer la requête ou afficher une page brute. Le refus est donc renvoyé
 * **directement**, en JSON, avec le statut `403`.
 *
 * Ce durcissement est **indépendant** de toute constatation de fuite : il
 * supprime la seule réponse qui n'est pas dans le protocole de l'appelant.
 *
 * > Depuis le sous-lot `P7.5`, les verbes `PUT`, `PATCH` et `DELETE` sont
 * > **refusés plus tôt** — en `405`, en JSON, avant toute lecture de session
 * > (voir `isDisallowedMethod`) : `isProtocolMethod` reste, pour eux, un
 * > **filet de sécurité** — il ne les atteint plus.
 *
 * ## Module **pur** et partagé
 *
 * Il ne dépend ni de `next/server`, ni de Prisma, ni de `next-auth` : il est
 * importable depuis le **middleware** (Edge Runtime) comme depuis les
 * composants clients, et il est testable sans serveur HTTP.
 */

/** Codes de refus renvoyés par le middleware, au format JSON. */
export type AccessRefusalCode =
  /** Aucune session valide n'est présente. */
  | "unauthorized"
  /** La session est valide mais ne porte pas la permission requise. */
  | "forbidden";

/** Corps de la réponse JSON de refus. */
export interface AccessRefusalBody {
  /** Code du refus. */
  readonly error: AccessRefusalCode;
}

/**
 * Méthodes HTTP dont la réponse doit rester **protocolaire** (RSC ou JSON).
 *
 * `GET` et `HEAD` sont volontairement exclus : ce sont des requêtes de
 * navigation, dont la réponse attendue est une page.
 */
const PROTOCOL_METHODS: readonly string[] = ["POST", "PUT", "PATCH", "DELETE"];

/**
 * Indique si une méthode HTTP attend une réponse protocolaire.
 *
 * @param method Méthode de la requête (`request.method`).
 * @returns `true` pour `POST`, `PUT`, `PATCH` et `DELETE`.
 */
export function isProtocolMethod(method: string): boolean {
  return PROTOCOL_METHODS.includes(method.toUpperCase());
}

/**
 * Construit le corps JSON d'un refus d'accès.
 *
 * @param code Code du refus.
 * @returns Le corps de la réponse.
 */
export function accessRefusalBody(code: AccessRefusalCode): AccessRefusalBody {
  return { error: code };
}

/**
 * Codes de refus de **surface** — `P7.5`, `SEC-01`.
 *
 * Ils ne disent **rien** de la session ni de la permission : ils disent que
 * la requête, telle qu'elle est formulée, **n'atteint pas** l'application.
 */
export type SurfaceRefusalCode =
  /** Verbe HTTP que l'application n'implémente pas. */
  | "method-not-allowed"
  /** Corps de requête au-delà de la borne acceptée. */
  | "payload-too-large";

/** Corps de la réponse JSON de refus de surface. */
export interface SurfaceRefusalBody {
  /** Code du refus. */
  readonly error: SurfaceRefusalCode;
}

/**
 * Construit le corps JSON d'un refus de surface.
 *
 * @param code Code du refus.
 * @returns Le corps de la réponse.
 */
export function surfaceRefusalBody(
  code: SurfaceRefusalCode,
): SurfaceRefusalBody {
  return { error: code };
}

/**
 * Verbes HTTP que l'application **n'implémente pas** — `P7.5`, `SEC-01`.
 *
 * L'application n'expose que deux opérations : la **navigation** (`GET`) et
 * l'**écriture** par Server Action (`POST`). `PUT`, `PATCH` et `DELETE` ne
 * correspondent à **aucun** écran, **aucune** action et **aucun** route
 * handler du dépôt : les accepter ne servirait qu'à offrir à un appareil du
 * réseau local une surface d'écriture que le projet n'a pas fondée.
 *
 * Ce constat est **vérifiable** : le dépôt ne contient qu'**un seul** route
 * handler (`src/app/api/auth/[...nextauth]/route.ts`, qui n'exporte que `GET`
 * et `POST`) et **aucune** Server Action n'est invoquée autrement qu'en
 * `POST` (protocole React). La preuve
 * `src/lib/__tests__/p75-surface-contract.test.ts` (cas **(f)**) relève les
 * verbes exportés par **tous** les route handlers du dépôt et **échoue** si
 * l'un d'eux expose `PUT`, `PATCH` ou `DELETE`.
 *
 * Ils sont donc **refusés explicitement** — en `405`, en JSON, **avant**
 * l'application — au lieu d'être laissés au traitement générique de Next.js.
 *
 * Ce traitement générique dépendait de la route, et n'était **jamais** le
 * même :
 *
 * - sur un **écran dynamique** — donc sur `/pos` et sur tous les autres
 *   écrans du POS — la branche `405` du framework n'est atteinte que pour
 *   une page **statique**
 *   (`node_modules/next/dist/server/base-server.js:1574-1586`) : la
 *   condition n'est pas remplie, la page est **rendue**, et la requête
 *   reçoit **`200`** avec le HTML de l'écran ;
 * - sur un **route handler** — le seul du dépôt est celui d'Auth.js — Next.js
 *   refuse bien le verbe non exporté, mais avec un **`405` sans corps** et
 *   **sans** en-tête `Allow`
 *   (`node_modules/next/dist/server/route-modules/app-route/helpers/auto-implement-methods.js:16-19` :
 *   `new Response(null, { status: 405 })` ; le seul `Allow` produit par ce
 *   fichier est celui de la réponse `OPTIONS`, ligne 64).
 *
 * Le refus du projet est donc **uniforme** : `405`, **JSON**, en-tête
 * `Allow`, et **avant** toute lecture de session.
 */
const DISALLOWED_METHODS: readonly string[] = ["PUT", "PATCH", "DELETE"];

/**
 * Valeur de l'en-tête `Allow` du refus `405` — les verbes **réellement**
 * implémentés par l'application.
 *
 * L'en-tête est **obligatoire** dans une réponse `405` (RFC 9110 §15.5.6) :
 * il dit à l'appelant ce qu'il a le droit d'essayer.
 */
export const ALLOWED_METHODS = "GET, HEAD, POST";

/**
 * Indique si une méthode HTTP est **refusée de surface**.
 *
 * @param method Méthode de la requête (`request.method`).
 * @returns `true` pour `PUT`, `PATCH` et `DELETE`.
 */
export function isDisallowedMethod(method: string): boolean {
  return DISALLOWED_METHODS.includes(method.toUpperCase());
}

/**
 * Taille maximale du corps d'une requête **d'écriture**, en octets — 1 Mio.
 *
 * ## Ce que cette borne protège
 *
 * Elle est vérifiée par le middleware, **sur l'en-tête `Content-Length`**,
 * c'est-à-dire **avant** que le corps ne soit lu : le serveur refuse donc la
 * requête **sans charger** les octets en mémoire.
 *
 * ## Pourquoi elle est **plus haute** que la borne des Server Actions
 *
 * `next.config.mjs` pose `experimental.serverActions.bodySizeLimit` à
 * **256 Kio** : c'est la borne du **traitement** — le corps qu'une Server
 * Action accepte de traiter. La présente borne est celle de la **réception** :
 * elle arrête la requête **avant** son transfert. Elle est donc
 * volontairement **supérieure** à la première : un corps entre 256 Kio et
 * 1 Mio est refusé par le framework, un corps au-delà de 1 Mio est refusé
 * **ici**, sans lecture du tout.
 *
 * Elle reprend la valeur par défaut des **Server Actions** de Next.js
 * (`"1 MB"`, `node_modules/next/dist/server/app-render/action-handler.js:513`)
 * : elle ne réduit donc **rien** de ce que l'application traiterait par
 * Server Action — elle rend la limite **explicite** et **appliquée avant**
 * le chargement en mémoire.
 *
 * > **Écart avec `next@14.2.35`, mesuré sous `next@16.4.6`** : la borne du
 * > framework ne compare plus la taille du corps **qu'après** l'avoir lu en
 * > mémoire (`action-handler.js:488-499` en 14). Elle compte désormais les
 * > **octets** au fil de la lecture et **interrompt** le flux au-delà de la
 * > limite (`action-handler.js:647-656`). La présente borne de réception
 * > **reste** la seule qui refuse **sans lire** quoi que ce soit : elle
 * > s'appuie sur l'en-tête `Content-Length`, donc avant toute lecture.
 *
 * Sur les **route handlers**, elle est en revanche une **vraie** borne :
 * `next@16.4.6` n'en pose **aucune** — le handler d'Auth.js lit le corps de
 * la requête de connexion **entièrement** et **sans limite** (`@auth/core`,
 * `getBody`). La seule option nouvelle du framework sur ce sujet,
 * `experimental.proxyClientMaxBodySize`, est une borne **middleware/proxy**
 * (elle borne le corps *transmis* par le proxy) et n'est **pas**
 * renseignée. C'est donc la seule borne qui protège ce point d'entrée, qui
 * est **non authentifié**.
 *
 * ## Pourquoi cet **ordre**, et non l'inverse
 *
 * Les deux bornes ne **redundant** pas : chacune arrête une classe de
 * requêtes que l'autre ne peut pas arrêter.
 *
 * | Classe de requête | Borne qui l'arrête | Pourquoi l'autre ne peut pas |
 * | :--- | :--- | :--- |
 * | corps entre 256 Kio et 1 Mio, sur une Server Action | **traitement** (framework) | le framework l'arrête **pendant** la lecture, en **octets** — il borne donc la mémoire, mais pas **avant** le début du transfert |
 * | corps au-delà de 1 Mio, sur **n'importe quelle** route | **réception** (middleware) | le framework ne pose **aucune** borne sur un route handler |
 * | corps en **transfert par morceaux**, sur une Server Action | **traitement** (framework) | `Content-Length` est absent : la borne de réception ne peut pas le voir — mais le framework, lui, compte le flux (mesuré : un corps `chunked` de 2 Mio est refusé) |
 * | corps en **transfert par morceaux**, sur un route handler | **aucune** des deux | `Content-Length` est absent **et** le framework ne borne pas les route handlers : c'est le risque résiduel assumé |
 *
 * Inverser l'ordre — poser la borne de réception **sous** la borne de
 * traitement — rendrait la borne de traitement **inatteignable** : le
 * middleware refusant déjà tout corps au-delà du seuil, la limite du
 * framework ne serait plus jamais consultée, et l'option
 * `experimental.serverActions.bodySizeLimit` deviendrait une **déclaration
 * morte**. L'ordre retenu garde donc **les deux bornes vivantes et
 * complémentaires** : la plus basse arrête le **traitement**, la plus haute
 * arrête la **réception**.
 *
 * > **Le compromis assumé** : entre 256 Kio et 1 Mio, le corps est **lu** par
 * > le runtime — mais, sous `next@16.4.6`, la borne de traitement
 * > **interrompt** la lecture au-delà de 256 Kio : le plafond mémoire réel
 * > d'une Server Action est donc ramené à **256 Kio**, et non plus à 1 Mio.
 * > La borne de réception reste, elle, la seule qui refuse **sans lire** quoi
 * > que ce soit. Abaisser la borne de réception (512 Kio, par exemple)
 * > réduirait encore ce plafond, mais rendrait la borne de traitement
 * > inatteignable : c'est un arbitrage **d'architecte**, et la valeur
 * > retenue ici est celle qui **préserve les deux bornes** et **n'introduit
 * > aucune régression** sur le trafic légitime (dont le pire cas mesuré
 * > pèse 43 814 o).
 *
 * ## Pourquoi l'en-tête `Content-Length` est digne de confiance
 *
 * La borne est lue sur l'en-tête `Content-Length` : le serveur HTTP de Node
 * en **impose** le découpage — une requête qui déclare une longueur ne peut
 * pas en livrer davantage, et une requête qui déclare à la fois
 * `Content-Length` et `Transfer-Encoding: chunked` est **rejetée** par le
 * parseur (**400**, mesuré). L'appelant ne peut donc pas **mentir** sur la
 * taille qu'il annonce, ni faire passer un corps volumineux pour un corps
 * court.
 *
 * ## Ce que la borne **ne** couvre pas
 *
 * - Un corps envoyé en **transfert par morceaux** (`Transfer-Encoding:
 *   chunked`) ne déclare pas sa longueur : il **échappe** à cette borne. Sur
 *   une **Server Action**, le framework la refuse désormais **pendant** la
 *   lecture (`action-handler.js:647-656`) — mesuré : un corps `chunked` de
 *   2 Mio est refusé, et la mémoire chargée est plafonnée par la borne de
 *   traitement. Sur un **route handler** — le point d'entrée Auth.js —
 *   **aucune** autre borne n'existe : le corps est lu **entièrement**. C'est
 *   le seul vecteur qui reste **non couvert** par le sous-lot.
 * - Un corps dont les caractères occupent **plusieurs octets** est mesuré par
 *   le framework sur le **nombre d'octets reçus**
 *   (`action-handler.js:650` : `Buffer.byteLength(chunk, encoding)`), et non
 *   sur une longueur de caractères : la borne de traitement est donc
 *   exactement de **256 Kio**, quelle que soit l'encodage du corps. C'est un
 *   **changement** par rapport à `next@14.2.35`, qui mesurait
 *   `actionData.length` — la longueur de la chaîne décodée — et laissait donc
 *   passer des corps jusqu'à ≈ 512 Kio (caractères latins accentués) voire
 *   ≈ 1 Mio (hors plan multilingue de base). La présente borne de
 *   **réception** borne, elle, le volume réel de mémoire chargé.
 */
export const MAX_REQUEST_BODY_BYTES = 1_048_576;

/**
 * Indique si un corps de requête **dépasse** la borne de réception.
 *
 * ## La limite de la borne
 *
 * Elle est lue sur l'en-tête `Content-Length` : une requête envoyée en
 * **transfert par morceaux** (`Transfer-Encoding: chunked`), qui ne déclare
 * pas sa longueur, **échappe** donc à cette borne — le framework la refuse
 * ensuite, mais **pendant** la lecture et non après. Ce cas est **assumé et
 * documenté** : sous `next@16.4.6`, le framework compte les **octets** au
 * fil du flux et interrompt la lecture au-delà de sa propre borne
 * (`action-handler.js:647-656`). Sur un **route handler** — le point d'entrée
 * Auth.js — il n'y a **aucune** autre borne : c'est le vecteur **non
 * couvert** que le sous-lot assume.
 *
 * ## Les verbes concernés
 *
 * La borne s'applique aux requêtes **d'écriture**. Le seul verbe d'écriture
 * qui atteint l'application est `POST` : `PUT`, `PATCH` et `DELETE` sont
 * refusés **en amont** (en `405`, voir `isDisallowedMethod`) et n'arrivent
 * jamais ici. Une requête de **navigation** (`GET`) ne porte pas de corps et
 * n'est donc pas concernée — le comportement de navigation est inchangé.
 *
 * @param declaredLength Valeur brute de l'en-tête `Content-Length` (`null` si
 *   l'en-tête est absent — requête en transfert par morceaux, ou sans corps).
 * @returns `true` si le corps dépasse la borne.
 */
export function isBodyTooLarge(declaredLength: string | null): boolean {
  if (declaredLength === null) {
    return false;
  }

  const contentLength = Number.parseInt(declaredLength, 10);

  if (Number.isNaN(contentLength)) {
    return false;
  }

  return contentLength > MAX_REQUEST_BODY_BYTES;
}
