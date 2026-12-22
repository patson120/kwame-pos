/**
 * **Joignabilité du serveur** — `FCT-904`, `D2`, `D15`.
 *
 * ## Un réseau « présent » n'est pas un serveur « joignable »
 *
 * `navigator.onLine` décrit l'**interface réseau** du poste : il dit que le
 * poste est branché, pas que l'application répond. Un serveur arrêté, un
 * tunnel coupé ou un DNS mort laissent donc `navigator.onLine` à `true` — et
 * l'indicateur annonçait alors « En ligne » pendant que rien ne répondait
 * (`FCT-904`). L'indicateur distingue désormais les **deux** états :
 *
 * | État | Ce qui est mesuré | Ton de l'indicateur |
 * | :--- | :--- | :--- |
 * | `offline` | l'interface réseau est **coupée** | « Hors-ligne » |
 * | `unreachable` | le réseau est là, le serveur **ne répond pas** | « Serveur injoignable » |
 * | `online` | le réseau est là et le serveur **répond** | « En ligne » |
 *
 * ## La sonde est **bon marché** et **sans effet de bord**
 *
 * La sonde émet une requête **`HEAD`** vers une route de **métadonnées** de
 * l'application (`/manifest.webmanifest`) : elle ne produit **aucune**
 * écriture, ne traverse **aucune** donnée métier, et ne renvoie **aucun**
 * corps. Elle n'est émise **que si le réseau est présent** : hors ligne, le
 * poste n'émet **aucune** requête (`D3`, `D13`).
 *
 * ## Le repli du Service Worker est **reconnu**, pas confondu
 *
 * Le Service Worker (`src/app/sw.ts`) sert un repli `503` lorsqu'une
 * requête échoue (§ 4.1 n° 2 et 4). Sans reconnaissance de cette signature,
 * une coupure réseau serait lue comme une **réponse** du serveur : le poste
 * annoncerait « joignable » alors qu'il ne l'est pas. La signature du repli
 * (`503` + `Retry-After: 30`) est donc **reconnue explicitement** : elle
 * vaut « serveur injoignable », et rien d'autre.
 *
 * ## Le module est **pur**
 *
 * Il ne connaît ni React, ni le DOM : il ne fait que sonder, publier et
 * notifier. La **périodicité** de la sonde est le fait du client qui possède
 * le navigateur (`src/components/offline/use-server-reachability.ts`).
 */

/**
 * État de **joignabilité** du serveur — `FCT-904`.
 *
 * - `unknown` : le serveur n'a **pas encore été sondé** (premier rendu) ;
 * - `reachable` : le serveur a **répondu** ;
 * - `unreachable` : le serveur **n'a pas répondu**.
 */
export type ServerReachability = "unknown" | "reachable" | "unreachable";

/**
 * Route **sondée** — `FCT-904`.
 *
 * La route de métadonnées du manifeste est dynamique (elle suit la langue
 * active) : une réponse HTTP y prouve donc que **l'application répond**, et
 * pas seulement qu'un CDN sert un fichier statique. La requête est un
 * `HEAD` : aucun corps n'est transféré.
 */
export const OFFLINE_SERVER_PROBE_PATH = "/manifest.webmanifest";

/**
 * Durée maximale de la sonde, en millisecondes — `FCT-904`.
 *
 * La borne est **courte** : un poste de caisse ne doit pas attendre une
 * réponse qui ne viendra pas. Le poste reste utilisable hors ligne pendant
 * toute la durée de la sonde.
 */
export const OFFLINE_SERVER_PROBE_TIMEOUT_MS = 4000;

/**
 * Statut HTTP du **repli** du Service Worker — `src/app/sw.ts` (§ 4.1).
 *
 * Le Service Worker répond `503` lorsqu'il ne peut pas servir la requête.
 * Ce statut n'est **pas** une réponse du serveur : il prouve au contraire
 * que le serveur est **injoignable**.
 */
export const OFFLINE_SERVICE_WORKER_FALLBACK_STATUS = 503;

/**
 * En-tête `Retry-After` du **repli** du Service Worker — `src/app/sw.ts`.
 *
 * Il **caractérise** le repli : une réponse `503` qui ne le porte pas vient
 * du serveur, et prouve donc que le serveur **répond**.
 */
export const OFFLINE_SERVICE_WORKER_FALLBACK_RETRY_AFTER = "30";

/**
 * Options de la **sonde** de joignabilité — `FCT-904`.
 */
export interface ServerProbeOptions {
  /** Route sondée (par défaut : la route de métadonnées). */
  readonly path?: string;
  /** Durée maximale de la sonde, en millisecondes. */
  readonly timeoutMs?: number;
  /** Implémentation de `fetch` utilisée (injectée par les tests). */
  readonly fetchImpl?: typeof fetch;
}

/**
 * Sonde la **joignabilité** du serveur — `FCT-904`.
 *
 * ## Ce que la sonde conclut
 *
 * | Résultat de la requête | Conclusion |
 * | :--- | :--- |
 * | la requête **échoue** (réseau coupé, serveur arrêté) | `unreachable` |
 * | la réponse porte le **repli** du Service Worker (`503` + `Retry-After`) | `unreachable` |
 * | toute autre réponse HTTP (2xx, 3xx, 4xx, 5xx) | `reachable` |
 *
 * Une réponse `4xx` ou `5xx` **du serveur** prouve que le serveur
 * **répond** : le poste est donc joignable, même si la requête est refusée.
 * Seule l'**absence de réponse** signifie « serveur injoignable ».
 *
 * @param options Options de la sonde.
 * @returns L'état de joignabilité constaté.
 */
export async function probeServerReachability(
  options: ServerProbeOptions = {},
): Promise<Exclude<ServerReachability, "unknown">> {
  const path = options.path ?? OFFLINE_SERVER_PROBE_PATH;
  const timeoutMs = options.timeoutMs ?? OFFLINE_SERVER_PROBE_TIMEOUT_MS;
  const request = options.fetchImpl ?? fetch;

  /*
   * L'annulation est **bornée** : une sonde qui n'aboutit pas ne laisse
   * jamais de requête pendante — le poste n'attend pas un serveur muet.
   */
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await request(path, {
      method: "HEAD",
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    });

    const isFallback =
      response.status === OFFLINE_SERVICE_WORKER_FALLBACK_STATUS &&
      response.headers.get("Retry-After") ===
        OFFLINE_SERVICE_WORKER_FALLBACK_RETRY_AFTER;

    return isFallback ? "unreachable" : "reachable";
  } catch {
    return "unreachable";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Instantané de la **joignabilité** — `FCT-904`.
 */
export interface ServerReachabilitySnapshot {
  /** État de joignabilité connu. */
  readonly reachability: ServerReachability;
  /** Instant de la **dernière** constatation (ISO 8601), `null` si aucune. */
  readonly checkedAt: string | null;
}

/**
 * Instantané initial — la joignabilité n'est **pas encore** connue.
 *
 * Le premier rendu est donc **identique** à celui d'aujourd'hui (`D16`) : le
 * poste n'affiche jamais un état qu'il n'a pas constaté.
 */
const INITIAL_SNAPSHOT: ServerReachabilitySnapshot = {
  reachability: "unknown",
  checkedAt: null,
};

/** Instantané courant — partagé par tous les lecteurs. */
let currentSnapshot: ServerReachabilitySnapshot = INITIAL_SNAPSHOT;

/** Abonnés au **changement** de joignabilité. */
const listeners = new Set<() => void>();

/**
 * Restitue l'instantané de joignabilité — `FCT-904`.
 *
 * @returns L'instantané courant.
 */
export function getServerReachabilitySnapshot(): ServerReachabilitySnapshot {
  return currentSnapshot;
}

/**
 * Publie une **constatation** de joignabilité — `FCT-904`.
 *
 * L'instantané est **remplacé** à chaque constatation : l'instant de la
 * dernière observation fait partie de l'information affichée, et l'indicateur
 * se redessine donc — une fois par constatation, jamais plus.
 *
 * @param reachability État constaté.
 * @param checkedAt Instant de la constatation (ISO 8601).
 */
export function publishServerReachability(
  reachability: ServerReachability,
  checkedAt: string = new Date().toISOString(),
): void {
  currentSnapshot = { reachability, checkedAt };

  for (const listener of [...listeners]) {
    listener();
  }
}

/**
 * Abonne un lecteur à la **joignabilité** — `FCT-904`.
 *
 * @param listener Notifié à chaque changement d'état.
 * @returns La fonction de désabonnement.
 */
export function subscribeServerReachability(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
