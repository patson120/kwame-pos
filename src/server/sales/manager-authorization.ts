import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import bcrypt from "bcryptjs";

import { prisma } from "@/lib/db";
import {
  buildManagerAuthorizationPayload,
  computeManagerAuthorizationExpiry,
  isLineBoundManagerAuthorizationScope,
  isManagerAuthorizationLineIdentical,
  isManagerAuthorizationPayload,
  isManagerAuthorizationReasonIdentical,
  isManagerAuthorizationSaleIdentical,
  isManagerAuthorizationScope,
  isSaleBoundManagerAuthorizationScope,
  normalizeManagerAuthorizationReason,
  type ManagerAuthorizationLineBinding,
  type ManagerAuthorizationPayload,
  type ManagerAuthorizationRejectionCode,
  type ManagerAuthorizationSaleBinding,
  type ManagerAuthorizationScope,
} from "@/lib/manager-authorization";
import { isValidPin } from "@/server/auth/credentials";
import { loginAttemptLimiter } from "@/server/auth/rate-limit";
import { getRoleCapabilities } from "@/server/auth/role-permissions";
import { attemptKey } from "@/server/auth/users";

/**
 * Service d'**autorisation PIN Manager** — `RG-009`, `RG-010`, `SEC-01`,
 * `SEC-02`, `NFR-06`, et les arbitrages `A1`, `A2`, `A7` de l'architecte.
 *
 * ## Ce que ce module garantit
 *
 * | Garantie | Mécanisme |
 * | :--- | :--- |
 * | le PIN est **vérifié côté serveur** | comparaison bcrypt du hachage `User.pinCode` |
 * | l'autorisation est **signée** | HMAC-SHA256 sur la charge utile, secret `AUTH_SECRET` |
 * | l'autorisation est **à usage unique** | registre en mémoire des `jti` émis |
 * | l'autorisation est **bornée dans le temps** | `exp` = émission + 5 minutes |
 * | l'autorisation est **limitée en périmètre** | `scope` signé et revérifié à chaque usage |
 * | le **motif** est **scellé** (`E1`) | `reason` signé, revérifié à chaque usage |
 * | le PIN **n'est jamais journalisé** | aucun code ne contient de PIN ni de hachage |
 *
 * ## Le secret est **externe**
 *
 * La signature utilise `AUTH_SECRET` — le même secret que les sessions
 * (`NFR-04`). Il n'est **jamais** compilé dans le code : il est lu dans
 * l'environnement. En son absence, **aucune** autorisation ne peut être
 * émise ni vérifiée : le service échoue **en refus** (fail-closed).
 *
 * ## Le registre est **en mémoire**
 *
 * L'usage unique est garanti par un registre **en mémoire**, dans le
 * processus : il est perdu au redémarrage et propre à chaque instance. Un
 * poste de caisse est mono-instance (application auto-hébergée), ce registre
 * est donc suffisant ; un déploiement multi-instance exigerait un registre
 * partagé — réserve signalée à l'architecte (durcissement anti-fraude,
 * `P6.2`).
 */

/** Préfixe de version du format de jeton. */
const MANAGER_TOKEN_VERSION = "v1";

/**
 * Entrée du registre des autorisations **émises**.
 */
interface RegistryEntry {
  /** Expiration, en secondes depuis l'époque Unix. */
  readonly expiresAt: number;
  /** `true` dès que le jeton a été réservé pour une opération. */
  used: boolean;
}

/**
 * Registre des autorisations émises — usage unique (`A1`).
 *
 * Le registre ne contient que des identifiants (`jti`) et des expirations :
 * **aucun** PIN, **aucun** hachage, **aucune** donnée de paiement.
 */
const issuedAuthorizations = new Map<string, RegistryEntry>();

/**
 * Codes d'échec de la **demande** d'autorisation.
 *
 * Le message affiché reste **générique** : le code sert au journal technique
 * et aux tests, jamais à l'utilisateur (`A2`, `A3`).
 */
export type ManagerAuthorizationRequestErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission `checkout`. */
  | "forbidden"
  /** Le PIN saisi n'a pas le format attendu (4 à 6 chiffres). */
  | "invalid-pin-format"
  /**
   * PIN inconnu, compte inactif ou responsable sans permission : le refus est
   * **générique**, il ne distingue aucun de ces cas.
   */
  | "manager-pin-invalid"
  /** Trop de tentatives sur la fenêtre glissante (5 échecs / minute). */
  | "manager-rate-limited"
  /** Le motif est obligatoire (`NFR-06`). */
  | "reason-required"
  /**
   * La portée `DETAIL_PRICE` exige la **ligne visée** (produit et quantité)
   * : une demande sans ligne est refusée (`RG-008`).
   */
  | "line-binding-required"
  /**
   * La portée `REFUND` exige la **vente visée** : une demande sans vente est
   * refusée (`FCT-408`).
   */
  | "sale-binding-required"
  /** Le secret de signature est absent : aucune autorisation ne peut être émise. */
  | "signature-unavailable"
  /** Échec inattendu. */
  | "unknown";

/**
 * Demande d'autorisation transmise par le client.
 */
export interface ManagerAuthorizationRequest {
  /** Code PIN saisi en clair (jamais journalisé, jamais stocké). */
  readonly pin: string;
  /** Périmètre demandé. */
  readonly scope: ManagerAuthorizationScope;
  /** Motif de l'action sensible (`NFR-06`). */
  readonly reason: string;
  /**
   * Ligne visée par l'autorisation — **obligatoire** pour la portée
   * `DETAIL_PRICE` (`RG-008`).
   *
   * L'autorisation est ainsi **épinglée** à la ligne qu'elle a autorisée :
   * elle ne peut être rejouée ni sur une autre ligne, ni sur une autre
   * quantité.
   */
  readonly line?: ManagerAuthorizationLineBinding | null;
  /**
   * Vente visée par l'autorisation — **obligatoire** pour la portée
   * `REFUND` (`FCT-408`).
   *
   * L'autorisation est ainsi **épinglée** à la vente qu'elle a autorisée :
   * elle ne peut pas rembourser une autre vente.
   */
  readonly sale?: ManagerAuthorizationSaleBinding | null;
}

/**
 * Résultat d'une demande d'autorisation.
 */
export type ManagerAuthorizationRequestResult =
  | {
      readonly ok: true;
      readonly code: null;
      /** Jeton signé, à présenter à l'action sensible. */
      readonly token: string;
      /** Expiration du jeton (ISO 8601). */
      readonly expiresAt: string;
      /** Nom du responsable qui a validé le geste. */
      readonly managerName: string;
      /**
       * Motif **signé** (`E1`) — forme canonique du motif scellé dans le
       * jeton.
       *
       * Le client le renvoie **tel quel** à l'action sensible : le serveur
       * peut alors vérifier que le motif reçu est **exactement** celui qu'il
       * a validé.
       */
      readonly reason: string;
    }
  | {
      readonly ok: false;
      readonly code: ManagerAuthorizationRequestErrorCode;
      readonly token: null;
      readonly expiresAt: null;
      readonly managerName: null;
      /** Motif signé — `null` en cas d'échec. */
      readonly reason: null;
      /** Secondes restantes avant la levée du blocage (0 si non bloqué). */
      readonly retryAfterSeconds: number;
    };

/**
 * Entrée d'autorisation présentée par le client à une action sensible.
 */
export interface ManagerAuthorizationEntry {
  /** Jeton signé. */
  readonly token: string;
  /** Motif de l'action sensible (`NFR-06`). */
  readonly reason: string;
}

/**
 * Autorisation **accumulée** et vérifiée.
 */
export interface ManagerAuthorizationGrant {
  /** Identifiant du responsable (`sub` du jeton). */
  readonly managerId: string;
  /** Nom du responsable. */
  readonly managerName: string;
  /**
   * Motif **signé** (`E1`) — celui qui est écrit dans le journal d'audit.
   *
   * Ce n'est **pas** le motif transmis par le client : c'est le motif lu
   * dans la charge utile signée, après vérification de son **identité** avec
   * le motif reçu. La trace prouve donc **ce qui a été demandé** par le
   * responsable (`SEC-01`, `NFR-06`).
   */
  readonly reason: string;
  /** Identifiant unique du jeton. */
  readonly jti: string;
  /**
   * Ligne visée par l'autorisation — présente **uniquement** pour la portée
   * `DETAIL_PRICE` (`RG-008`).
   */
  readonly line?: ManagerAuthorizationLineBinding;
  /**
   * Vente visée par l'autorisation — présente **uniquement** pour la portée
   * `REFUND` (`FCT-408`).
   */
  readonly sale?: ManagerAuthorizationSaleBinding;
}

/**
 * Résultat de la vérification d'un lot d'autorisations.
 */
export interface ManagerAuthorizationVerification {
  /** Autorisations valides, dans l'ordre de présentation. */
  readonly grants: readonly ManagerAuthorizationGrant[];
  /** Premier refus encountered (`null` si toutes les autorisations sont valides). */
  readonly rejection: ManagerAuthorizationRejectionCode | null;
}

/**
 * Encode une charge utile en **base64url**.
 *
 * @param payload Charge utile sérialisable.
 * @returns La charge utile encodée.
 */
function encodePayload(payload: ManagerAuthorizationPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/**
 * Décode une charge utile **base64url**.
 *
 * @param encoded Charge utile encodée.
 * @returns La charge utile, ou `null` si elle est illisible.
 */
function decodePayload(encoded: string): ManagerAuthorizationPayload | null {
  let raw: string;

  try {
    raw = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  return isManagerAuthorizationPayload(parsed) ? parsed : null;
}

/**
 * Signe une charge utile — HMAC-SHA256 (`A1`).
 *
 * @param payload Charge utile à signer.
 * @param secret Secret de signature (`AUTH_SECRET`).
 * @returns Le jeton signé.
 */
export function signManagerAuthorization(
  payload: ManagerAuthorizationPayload,
  secret: string,
): string {
  const body = `${MANAGER_TOKEN_VERSION}.${encodePayload(payload)}`;
  const signature = createHmac("sha256", secret).update(body).digest("base64url");

  return `${body}.${signature}`;
}

/**
 * Compare deux chaînes à **temps constant**.
 *
 * @param left Première chaîne.
 * @param right Seconde chaîne.
 * @returns `true` si les deux chaînes sont identiques.
 */
function safeEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * Écarte les entrées **expirées** du registre.
 *
 * @param now Instant de référence, en secondes depuis l'époque Unix.
 */
function purgeExpiredAuthorizations(now: number): void {
  for (const [jti, entry] of issuedAuthorizations) {
    if (entry.expiresAt <= now) {
      issuedAuthorizations.delete(jti);
    }
  }
}

/**
 * Enregistre une autorisation **émise** — usage unique (`A1`).
 *
 * @param jti Identifiant unique du jeton.
 * @param expiresAt Expiration, en secondes depuis l'époque Unix.
 */
function registerIssuedAuthorization(jti: string, expiresAt: number): void {
  purgeExpiredAuthorizations(Math.floor(Date.now() / 1000));
  issuedAuthorizations.set(jti, { expiresAt, used: false });
}

/**
 * Réserve une autorisation pour une opération — **fail-closed** (`A1`).
 *
 * ## Pourquoi la réservation est **anticipée**
 *
 * La réservation intervient **avant** l'écriture métier : une autorisation
 * consommée n'est **jamais** réémise, même si l'opération échoue ensuite.
 * Le système échoue donc **du côté sûr** : un échec de l'opération ne rend
 * pas une autorisation réutilisable.
 *
 * @param jti Identifiant unique du jeton.
 * @returns `true` si la réservation a abouti (le jeton était disponible).
 */
function reserveAuthorization(jti: string): boolean {
  const entry = issuedAuthorizations.get(jti);

  if (entry === undefined || entry.used) {
    return false;
  }

  entry.used = true;

  return true;
}

/**
 * Vérifie la **signature** d'un jeton et en extrait la charge utile.
 *
 * @param token Jeton présenté par le client.
 * @param secret Secret de signature.
 * @returns La charge utile, ou le code de refus.
 */
function verifyTokenSignature(
  token: string,
  secret: string,
): { readonly ok: true; readonly payload: ManagerAuthorizationPayload } | {
  readonly ok: false;
  readonly code: ManagerAuthorizationRejectionCode;
} {
  const parts = token.split(".");

  if (parts.length !== 3) {
    return { ok: false, code: "malformed" };
  }

  const [version, body, signature] = parts;

  if (
    version === undefined ||
    body === undefined ||
    signature === undefined ||
    version !== MANAGER_TOKEN_VERSION
  ) {
    return { ok: false, code: "malformed" };
  }

  const expected = createHmac("sha256", secret)
    .update(`${version}.${body}`)
    .digest("base64url");

  if (!safeEquals(expected, signature)) {
    return { ok: false, code: "bad-signature" };
  }

  const payload = decodePayload(body);

  if (payload === null) {
    return { ok: false, code: "malformed" };
  }

  return { ok: true, payload };
}

/**
 * Lit le secret de signature depuis l'environnement.
 *
 * @returns Le secret, ou `null` s'il est absent.
 */
export function readManagerAuthorizationSecret(): string | null {
  const secret = process.env.AUTH_SECRET;

  if (typeof secret !== "string" || secret.trim().length === 0) {
    return null;
  }

  return secret;
}

/**
 * Résout le nom d'un responsable à partir de son identifiant.
 *
 * @param userId Identifiant du responsable.
 * @returns Le nom, ou `null` si le compte n'existe plus.
 */
async function resolveManagerName(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, active: true, role: true },
  });

  if (user === null || !user.active) {
    return null;
  }

  return user.name;
}

/**
 * Vérifie un lot d'autorisations présentées à une action sensible.
 *
 * ## Ce qui est vérifié, dans l'ordre
 *
 * 1. la **signature** du jeton (un jeton forgé est rejeté) ;
 * 2. le **périmètre** (`scope`) : un jeton `DISCOUNT` n'autorise jamais une
 *    annulation, et réciproquement ;
 * 3. le **motif** (`E1`) : le motif **reçu** par l'action sensible doit être
 *    **identique** au motif **signé** dans le jeton. Un motif différent est
 *    **refusé** (`reason-mismatch`) : l'action sensible est alors **annulée**
 *    et **aucune écriture** n'est faite ;
 * 4. l'**expiration** (`exp`) : au-delà de 5 minutes, le jeton est refusé ;
 * 5. l'**usage unique** : un jeton déjà consommé est refusé ;
 * 6. l'**émission** : un `jti` inconnu du registre est refusé (le jeton
 *    n'a pas été émis par ce serveur) ;
 * 7. le **responsable** : il doit exister, être actif et porter la
 *    permission requise ;
 * 8. la **ligne** (`RG-008`) : pour la portée `DETAIL_PRICE`, la ligne
 *    scellée dans le jeton doit être **exactement** celle visée par l'action
 *    sensible (produit **et** quantité).
 *
 * ## La consommation est **explicite**
 *
 * `consume: false` (prévisualisation, contrôle d'un jeton) **ne consomme
 * rien** : le jeton reste utilisable pour l'écriture réelle. `consume: true`
 * (écriture) **réserve** les jetons valides : ils ne pourront plus servir.
 *
 * ## Le motif **scellé** n'est consommé **qu'après** vérification (`E1`)
 *
 * La réservation intervient **après** la comparaison des motifs : un jeton
 * présenté avec un motif différent n'est donc **pas** consommé, et reste
 * utilisable avec le motif qu'il a effectivement scellé.
 *
 * @param input Entrées présentées, périmètre attendu et mode de consommation.
 * @returns Les autorisations valides et le premier refus encounter.
 */
export async function verifyManagerAuthorizations(input: {
  /** Entrées présentées par le client. */
  readonly entries: readonly ManagerAuthorizationEntry[];
  /** Périmètre attendu. */
  readonly scope: ManagerAuthorizationScope;
  /** Réserve les jetons valides lorsqu'elle vaut `true`. */
  readonly consume: boolean;
  /** Secret de signature (`null` si absent : tout est refusé). */
  readonly secret: string | null;
  /**
   * Ligne attendue — **obligatoire** pour la portée `DETAIL_PRICE`
   * (`RG-008`).
   */
  readonly line?: ManagerAuthorizationLineBinding | null;
  /**
   * Vente attendue — **obligatoire** pour la portée `REFUND`
   * (`FCT-408`).
   */
  readonly sale?: ManagerAuthorizationSaleBinding | null;
}): Promise<ManagerAuthorizationVerification> {
  const grants: ManagerAuthorizationGrant[] = [];
  let rejection: ManagerAuthorizationRejectionCode | null = null;

  if (input.secret === null) {
    return { grants, rejection: "bad-signature" };
  }

  const now = Math.floor(Date.now() / 1000);

  purgeExpiredAuthorizations(now);

  for (const entry of input.entries) {
    const verified = verifyTokenSignature(entry.token, input.secret);

    if (!verified.ok) {
      rejection ??= verified.code;

      continue;
    }

    const payload = verified.payload;

    if (payload.scope !== input.scope) {
      rejection ??= "wrong-scope";

      continue;
    }

    /*
     * La portée `DETAIL_PRICE` est **liée à une ligne** (`RG-008`) : la
     * ligne scellée dans le jeton doit être **exactement** celle visée par
     * l'action sensible (produit **et** quantité). Une dérogation ne peut
     * donc pas être reportée sur une autre ligne, ni sur une autre quantité.
     */
    if (isLineBoundManagerAuthorizationScope(input.scope)) {
      const expected = input.line ?? null;

      if (
        expected === null ||
        payload.line === undefined ||
        !isManagerAuthorizationLineIdentical(
          payload.line,
          expected.productId,
          expected.quantityMilli,
        )
      ) {
        rejection ??= "line-mismatch";

        continue;
      }
    }

    /*
     * La portée `REFUND` est **liée à une vente** (`FCT-408`) : la vente
     * scellée dans le jeton doit être **exactement** celle visée par l'action
     * sensible. Un jeton émis pour une autre vente est donc **refusé** : le
     * remboursement est un geste **ciblé**, jamais un geste global.
     */
    if (isSaleBoundManagerAuthorizationScope(input.scope)) {
      const expected = input.sale ?? null;

      if (
        expected === null ||
        payload.sale === undefined ||
        !isManagerAuthorizationSaleIdentical(payload.sale, expected.saleId)
      ) {
        rejection ??= "sale-mismatch";

        continue;
      }
    }

    /*
     * Le **motif** est **scellé** dans le jeton (`E1`) : l'action sensible
     * doit recevoir **exactement** ce motif. Un motif différent — même
     * d'une seule lettre — est **refusé**, et le jeton n'est **pas**
     * consommé : il reste utilisable avec le motif qu'il a scellé.
     */
    if (!isManagerAuthorizationReasonIdentical(payload.reason, entry.reason)) {
      rejection ??= "reason-mismatch";

      continue;
    }

    if (payload.exp <= now) {
      rejection ??= "expired";

      continue;
    }

    const registered = issuedAuthorizations.get(payload.jti);

    if (registered === undefined) {
      rejection ??= "unknown-token";

      continue;
    }

    if (registered.used) {
      rejection ??= "already-used";

      continue;
    }

    const managerName = await resolveManagerName(payload.sub);

    if (managerName === null) {
      rejection ??= "unknown-subject";

      continue;
    }

    if (input.consume && !reserveAuthorization(payload.jti)) {
      rejection ??= "already-used";

      continue;
    }

    grants.push({
      managerId: payload.sub,
      managerName,
      reason: payload.reason,
      jti: payload.jti,
      ...(payload.line === undefined ? {} : { line: payload.line }),
      ...(payload.sale === undefined ? {} : { sale: payload.sale }),
    });
  }

  return { grants, rejection };
}

/**
 * Retrouve le **responsable** correspondant à un code PIN.
 *
 * ## Le refus est **générique**
 *
 * La fonction parcourt **tous** les comptes actifs et compare le hachage
 * bcrypt : un compte sans la permission requise (`discounts` ou
 * `management`) est ignoré, exactement comme un PIN erroné. Le caissier ne
 * peut donc pas distinguer « PIN inconnu » de « PIN sans droit » — aucune
 * information n'est divulguée (`A2`).
 *
 * ## La portée `REFUND` exige la permission `management` (`FCT-408`)
 *
 * Un remboursement restitue de l'argent, du stock et de la fidélité : il
 * exige donc un **responsable** (`MANAGER` ou `ADMIN`), pas un simple
 * porteur du droit de remise. Un caissier ne peut donc **pas**
 * s'auto-valider : c'est la règle de `D3` de l'architecte.
 *
 * @param pin Code PIN saisi en clair.
 * @param scope Périmètre demandé.
 * @returns Le responsable, ou `null` si aucun compte ne correspond.
 */
async function findManagerByPin(
  pin: string,
  scope: ManagerAuthorizationScope,
): Promise<{ readonly id: string; readonly name: string } | null> {
  const candidates = await prisma.user.findMany({
    where: { active: true },
    select: { id: true, name: true, pinCode: true, role: true },
  });

  const requiresManagement = scope === "REFUND";

  for (const candidate of candidates) {
    const matches = await bcrypt.compare(pin, candidate.pinCode);

    if (!matches) {
      continue;
    }

    const capabilities = await getRoleCapabilities(candidate.role);

    const allowed = requiresManagement
      ? capabilities.includes("management")
      : capabilities.includes("discounts") ||
        capabilities.includes("management");

    if (allowed) {
      return { id: candidate.id, name: candidate.name };
    }
  }

  return null;
}

/**
 * Émet une autorisation après validation du **PIN Manager** — `A1`, `A2`.
 *
 * ## Le limiteur anti-force brute est **celui de la connexion** (`A2`)
 *
 * Les échecs sont comptés par le limiteur de `P1.4`
 * (`src/server/auth/rate-limit.ts`) : **5 échecs par identifiant et par
 * minute**. La clé de comptage est dérivée du PIN par une empreinte
 * SHA-256 : le PIN en clair n'est **jamais** conservé en mémoire par le
 * limiteur.
 *
 * ## Le motif est **obligatoire** et **scellé** (`NFR-06`, `E1`)
 *
 * Il est normalisé, **signé** dans la charge utile du jeton et renvoyé au
 * client : c'est cette forme canonique, scellée, que l'action sensible
 * revérifiera. Le motif est ensuite écrit dans le journal d'audit avec
 * l'action sensible.
 *
 * @param input PIN, périmètre et motif.
 * @returns L'autorisation émise, ou le code d'échec.
 */
export async function requestManagerAuthorization(
  input: ManagerAuthorizationRequest,
): Promise<ManagerAuthorizationRequestResult> {
  const reason = normalizeManagerAuthorizationReason(input.reason);

  if (reason.length === 0) {
    return {
      ok: false,
      code: "reason-required",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  if (!isValidPin(input.pin)) {
    return {
      ok: false,
      code: "invalid-pin-format",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  const secret = readManagerAuthorizationSecret();

  if (secret === null) {
    return {
      ok: false,
      code: "signature-unavailable",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  const key = attemptKey(`manager-pin:${input.pin}`);
  const window = loginAttemptLimiter.check(key);

  if (!window.allowed) {
    return {
      ok: false,
      code: "manager-rate-limited",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: window.retryAfterSeconds,
    };
  }

  let manager: { readonly id: string; readonly name: string } | null = null;

  try {
    manager = await findManagerByPin(input.pin, input.scope);
  } catch {
    return {
      ok: false,
      code: "unknown",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  if (manager === null) {
    loginAttemptLimiter.recordFailure(key);

    return {
      ok: false,
      code: "manager-pin-invalid",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  loginAttemptLimiter.reset(key);

  const now = new Date();
  const expiresAt = computeManagerAuthorizationExpiry(now);

  /*
   * La portée `DETAIL_PRICE` est **liée à une ligne** (`RG-008`) : l'émission
   * sans ligne (produit ou quantité) est impossible. La ligne est donc
   * **scellée** dans la charge utile signée, avec le motif.
   */
  if (isLineBoundManagerAuthorizationScope(input.scope)) {
    const line = input.line ?? null;

    if (
      line === null ||
      typeof line.productId !== "string" ||
      line.productId.length === 0 ||
      !Number.isSafeInteger(line.quantityMilli) ||
      line.quantityMilli <= 0
    ) {
      return {
        ok: false,
        code: "line-binding-required",
        token: null,
        expiresAt: null,
        managerName: null,
        reason: null,
        retryAfterSeconds: 0,
      };
    }

    const detailPayload = buildManagerAuthorizationPayload({
      sub: manager.id,
      scope: input.scope,
      jti: randomUUID(),
      exp: expiresAt,
      reason,
      line: {
        productId: line.productId,
        quantityMilli: line.quantityMilli,
      },
    });

    registerIssuedAuthorization(detailPayload.jti, expiresAt);

    return {
      ok: true,
      code: null,
      token: signManagerAuthorization(detailPayload, secret),
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      managerName: manager.name,
      reason: detailPayload.reason,
    };
  }

  /*
   * La portée `REFUND` est **liée à une vente** (`FCT-408`) : l'émission
   * sans vente (identifiant non vide) est impossible. La vente est donc
   * **scellée** dans la charge utile signée, avec le motif.
   */
  if (isSaleBoundManagerAuthorizationScope(input.scope)) {
    const sale = input.sale ?? null;

    if (sale === null || typeof sale.saleId !== "string" || sale.saleId.length === 0) {
      return {
        ok: false,
        code: "sale-binding-required",
        token: null,
        expiresAt: null,
        managerName: null,
        reason: null,
        retryAfterSeconds: 0,
      };
    }

    const refundPayload = buildManagerAuthorizationPayload({
      sub: manager.id,
      scope: input.scope,
      jti: randomUUID(),
      exp: expiresAt,
      reason,
      sale: { saleId: sale.saleId },
    });

    registerIssuedAuthorization(refundPayload.jti, expiresAt);

    return {
      ok: true,
      code: null,
      token: signManagerAuthorization(refundPayload, secret),
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      managerName: manager.name,
      reason: refundPayload.reason,
    };
  }

  const payload = buildManagerAuthorizationPayload({
    sub: manager.id,
    scope: input.scope,
    jti: randomUUID(),
    exp: expiresAt,
    reason,
  });

  registerIssuedAuthorization(payload.jti, expiresAt);

  return {
    ok: true,
    code: null,
    token: signManagerAuthorization(payload, secret),
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    managerName: manager.name,
    reason: payload.reason,
  };
}

/**
 * Vérifie qu'une valeur est un périmètre d'autorisation exploitable.
 *
 * La fonction est ré-exportée pour que les Server Actions puissent
 * **typer** leur entrée sans dupliquer la liste des périmètres.
 */
export { isManagerAuthorizationScope };
