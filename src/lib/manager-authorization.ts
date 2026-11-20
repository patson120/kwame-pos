/**
 * Domaine **pur** de l'autorisation **PIN Manager** — `RG-009`, `RG-010`,
 * `FCT-308`, `SEC-01`, `SEC-02`, `NFR-06`, et les arbitrages `A1`, `A2`, `A7`
 * de l'architecte.
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** de l'autorisation : périmètres (*scopes*), charge
 *   utile signée, codes de refus ;
 * - les **règles** qui encadrent le geste : seuil de `RG-009`, motif
 *   obligatoire, durée de vie.
 *
 * Il ne contient **aucune** dépendance à Prisma, à `node:crypto` ni à
 * `next/*` : il est importable par un composant client, par un Server
 * Component et par un test unitaire, sans effet de bord.
 *
 * ## L'autorisation est un **jeton signé par le serveur** (`A1`)
 *
 * Le PIN Manager ne renvoie **jamais** un drapeau « autorisé : true » : il
 * renvoie un **jeton** produit par le serveur, signé en HMAC-SHA256 avec le
 * secret `AUTH_SECRET`. Le jeton est **opaque** pour le client : sa charge
 * utile est signée, et toute modification de celle-ci invalide la signature.
 *
 * | Claim | Rôle |
 * | :--- | :--- |
 * | `sub` | identifiant du responsable qui a validé le geste |
 * | `scope` | périmètre autorisé (`DISCOUNT` ou `CANCEL_ITEM`) |
 * | `jti` | identifiant unique du jeton (usage unique) |
 * | `exp` | expiration (secondes depuis l'époque Unix) |
 * | `reason` | **motif** de l'action sensible, **signé** (`E1`) |
 *
 * Un jeton absent, forgé, expiré, déjà utilisé ou de **mauvais périmètre**
 * est **refusé** avec un code applicatif explicite : l'acceptation n'est
 * jamais implicite.
 *
 * ## Le **motif** est **signé** (`E1`)
 *
 * Le motif est collecté **avant** la validation du PIN, puis **scellé** dans
 * la charge utile signée : il est donc **impossible** de le remplacer après
 * la validation du responsable. L'action sensible **revérifie** que le motif
 * qu'elle reçoit est **identique** au motif signé (comparaison exacte,
 * chaîne entière) ; s'il diffère, l'action est **refusée** et **aucune
 * écriture** n'est faite.
 *
 * Le journal d'audit (`SEC-01`) porte donc le **motif signé** : la trace
 * prouve **ce qui a été demandé**, et non seulement **qui a validé**.
 *
 * ## Les périmètres sont **distincts** (`A1`, `A7`)
 *
 * - `DISCOUNT` : autorise une remise de ligne ou de ticket **au-delà du
 *   seuil** de `RG-009` ;
 * - `CANCEL_ITEM` : autorise l'annulation d'un article **déjà saisi**
 *   (`RG-010`).
 *
 * Un jeton `DISCOUNT` n'autorise donc **jamais** une annulation, et
 * réciproquement : le périmètre est vérifié **côté serveur**, à chaque usage.
 */

/**
 * Périmètres d'autorisation du **PIN Manager** — `A1`.
 *
 * Le vocabulaire est **figé** : ces chaînes sont signées dans le jeton et ne
 * sont jamais construites dynamiquement.
 */
export const MANAGER_AUTHORIZATION_SCOPES = [
  /** Remise de ligne ou de ticket au-delà du seuil de `RG-009`. */
  "DISCOUNT",
  /** Annulation d'un article déjà saisi (`RG-010`). */
  "CANCEL_ITEM",
] as const;

/**
 * Périmètre d'autorisation — union de types littéraux, jamais `string`.
 */
export type ManagerAuthorizationScope =
  (typeof MANAGER_AUTHORIZATION_SCOPES)[number];

/**
 * Durée de vie d'une autorisation — **5 minutes** (`A1`).
 *
 * La durée est courte : une autorisation est un geste **immédiat**, pas une
 * permission durable. Passé ce délai, le jeton est expiré et doit être
 * renouvelé par une nouvelle validation du PIN Manager.
 */
export const MANAGER_AUTHORIZATION_TTL_SECONDS = 300;

/**
 * Seuil de `RG-009`, en **points de base** (`1 000` = 10 %).
 *
 * Le seuil est **inclusif** : une remise **exactement** égale à 10 % reste
 * autorisée sans PIN Manager (`RG-009` vise « > 10 % »).
 */
export const MANAGER_AUTHORIZATION_DISCOUNT_LIMIT_BASIS_POINTS = 1000;

/**
 * Longueur minimale du **motif** d'une action sensible (`NFR-06`).
 *
 * Le motif est **obligatoire** : il est écrit dans le journal d'audit avec
 * l'action, et il est ce qui rend la trace exploitable.
 */
export const MANAGER_AUTHORIZATION_REASON_MIN_LENGTH = 3;

/**
 * Longueur maximale du **motif** d'une action sensible.
 */
export const MANAGER_AUTHORIZATION_REASON_MAX_LENGTH = 240;

/**
 * Charge utile d'une autorisation — signée par le serveur (`A1`, `E1`).
 */
export interface ManagerAuthorizationPayload {
  /** Identifiant du responsable qui a validé le geste (`sub`). */
  readonly sub: string;
  /** Périmètre autorisé. */
  readonly scope: ManagerAuthorizationScope;
  /** Identifiant unique du jeton — usage unique. */
  readonly jti: string;
  /** Expiration, en secondes depuis l'époque Unix. */
  readonly exp: number;
  /**
   * Motif de l'action sensible — **signé** (`E1`).
   *
   * Le motif est collecté dans la modale du PIN Manager **avant** la
   * validation du PIN : il est scellé dans la charge utile, et l'action
   * sensible revérifie qu'elle reçoit **exactement** ce motif.
   */
  readonly reason: string;
}

/**
 * Codes de refus de l'autorisation — `A1`.
 *
 * Aucun de ces codes ne divulgue d'information sur le compte du
 * responsable : l'interface affiche un message **générique**.
 */
export type ManagerAuthorizationRejectionCode =
  /** Aucune autorisation n'a été présentée. */
  | "missing"
  /** L'autorisation est illisible (format ou signature absente). */
  | "malformed"
  /** La signature ne correspond pas au contenu : jeton forgé. */
  | "bad-signature"
  /** L'autorisation a expiré (5 minutes). */
  | "expired"
  /** L'autorisation a déjà été utilisée : usage unique. */
  | "already-used"
  /** L'autorisation porte un autre périmètre que celui demandé. */
  | "wrong-scope"
  /**
   * Le motif reçu par l'action sensible **diffère** du motif **signé** dans
   * le jeton (`E1`) : l'action est refusée, sans aucune écriture.
   */
  | "reason-mismatch"
  /** L'autorisation n'a pas été émise par ce serveur. */
  | "unknown-token"
  /** Le responsable n'existe plus ou n'a plus la permission requise. */
  | "unknown-subject";

/**
 * Vérifie qu'une valeur est un périmètre d'autorisation connu.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est un périmètre du catalogue.
 */
export function isManagerAuthorizationScope(
  value: unknown,
): value is ManagerAuthorizationScope {
  return (
    typeof value === "string" &&
    (MANAGER_AUTHORIZATION_SCOPES as readonly string[]).includes(value)
  );
}

/**
 * Construit la charge utile d'une autorisation.
 *
 * ## Le motif est **scellé** dans la charge utile (`E1`)
 *
 * Le motif est **canonicalisé** avant d'être signé : la charge utile porte
 * donc toujours la forme canonique du motif, celle que l'action sensible
 * revérifiera.
 *
 * @param input Identifiant du responsable, périmètre, expiration et motif.
 * @returns La charge utile signée.
 */
export function buildManagerAuthorizationPayload(input: {
  /** Identifiant du responsable (`sub`). */
  readonly sub: string;
  /** Périmètre autorisé. */
  readonly scope: ManagerAuthorizationScope;
  /** Identifiant unique du jeton (`jti`). */
  readonly jti: string;
  /** Expiration, en secondes depuis l'époque Unix. */
  readonly exp: number;
  /** Motif de l'action sensible — **signé** (`E1`). */
  readonly reason: string;
}): ManagerAuthorizationPayload {
  return {
    sub: input.sub,
    scope: input.scope,
    jti: input.jti,
    exp: input.exp,
    reason: normalizeManagerAuthorizationReason(input.reason),
  };
}

/**
 * Vérifie qu'une valeur est une charge utile d'autorisation exploitable.
 *
 * La vérification est **stricte** : une charge utile dont le périmètre est
 * inconnu, dont l'identifiant est vide, dont l'expiration n'est pas un
 * entier ou dont le **motif signé** est absent est **rejetée**. Un jeton
 * émis avant la signature du motif (`E1`) est donc **invalide** : le système
 * échoue **du côté sûr**.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est une charge utile exploitable.
 */
export function isManagerAuthorizationPayload(
  value: unknown,
): value is ManagerAuthorizationPayload {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record["sub"] === "string" &&
    record["sub"].length > 0 &&
    isManagerAuthorizationScope(record["scope"]) &&
    typeof record["jti"] === "string" &&
    record["jti"].length > 0 &&
    typeof record["exp"] === "number" &&
    Number.isSafeInteger(record["exp"]) &&
    record["exp"] > 0 &&
    typeof record["reason"] === "string" &&
    record["reason"].length >= MANAGER_AUTHORIZATION_REASON_MIN_LENGTH &&
    record["reason"].length <= MANAGER_AUTHORIZATION_REASON_MAX_LENGTH
  );
}

/**
 * Normalise le **motif** d'une action sensible.
 *
 * Les espaces superflus sont réduits à un seul, le motif est **borné** à la
 * longueur maximale : il est écrit dans le journal d'audit, il ne doit donc
 * jamais être illisible ni tranché au milieu d'un mot.
 *
 * @param raw Motif saisi.
 * @returns Le motif normalisé.
 */
export function normalizeManagerAuthorizationReason(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MANAGER_AUTHORIZATION_REASON_MAX_LENGTH);
}

/**
 * Indique qu'un motif est **exploitable** — motif obligatoire (`NFR-06`).
 *
 * @param raw Motif saisi.
 * @returns `true` si le motif peut être journalisé.
 */
export function isManagerAuthorizationReasonAcceptable(raw: string): boolean {
  const normalized = normalizeManagerAuthorizationReason(raw);

  return normalized.length >= MANAGER_AUTHORIZATION_REASON_MIN_LENGTH;
}

/**
 * Indique si le motif **reçu** par l'action sensible est **identique** au
 * motif **signé** dans le jeton — `E1`.
 *
 * ## La comparaison est **exacte** et **portée à la chaîne entière**
 *
 * Les deux motifs sont mis en forme canonique (espaces superflus réduits à
 * un seul, longueur bornée) puis comparés **entièrement** : il n'existe
 * **aucune** comparaison partielle, **aucun** préfixe accepté et **aucune**
 * tolérance. Un motif différent — même d'une seule lettre — est donc
 * **refusé**.
 *
 * @param signedReason Motif **signé**, lu dans la charge utile du jeton.
 * @param receivedReason Motif **reçu** par l'action sensible.
 * @returns `true` si les deux motifs sont identiques.
 */
export function isManagerAuthorizationReasonIdentical(
  signedReason: string,
  receivedReason: string,
): boolean {
  return (
    normalizeManagerAuthorizationReason(signedReason) ===
    normalizeManagerAuthorizationReason(receivedReason)
  );
}

/**
 * Indique si une remise **dépasse** le seuil de `RG-009`.
 *
 * ## Le seuil est **inclusif**
 *
 * Une remise **exactement** égale à 10 % du total ne dépasse pas le seuil :
 * elle reste autorisée sans PIN Manager (`RG-009` vise « > 10 % »). La
 * comparaison se fait en **centimes entiers** (`remise × 10 > total`), donc
 * sans jamais dépendre d'un flottant.
 *
 * @param discountCents Remise demandée, en centimes entiers.
 * @param baseCents Total de référence, en centimes entiers.
 * @returns `true` si la validation du PIN Manager est requise.
 */
export function isManagerAuthorizationThresholdExceeded(
  discountCents: number,
  baseCents: number,
): boolean {
  if (baseCents <= 0) {
    return discountCents > 0;
  }

  return discountCents * 10 > baseCents;
}

/**
 * Calcule l'expiration d'une autorisation — `A1`.
 *
 * @param now Instant d'émission.
 * @returns L'expiration, en secondes depuis l'époque Unix.
 */
export function computeManagerAuthorizationExpiry(now: Date): number {
  return Math.floor(now.getTime() / 1000) + MANAGER_AUTHORIZATION_TTL_SECONDS;
}
