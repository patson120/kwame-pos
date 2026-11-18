/**
 * Protocole de refus d'accès du middleware — `FCT-105`, `FCT-116`, `SEC-05`.
 *
 * ## Ce que ce module fixe
 *
 * Le middleware protège les routes par permission (§16.11). Il doit ensuite
 * **répondre dans le protocole attendu par l'appelant** :
 *
 * | Requête | Refus | Réponse |
 * | :--- | :--- | :--- |
 * | `GET` (page) | permission insuffisante | réécriture de `/unauthorized` (403) |
 * | **non-`GET`** (Server Action, API) | permission insuffisante **ou** session absente | `403` **JSON** `{ "error": "…" }` |
 * | route `/api/**` | session absente | `401` JSON `{ "error": "unauthorized" }` |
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
