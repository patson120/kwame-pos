"use server";

import { isManagerAuthorizationScope } from "@/lib/manager-authorization";
import type { ManagerAuthorizationScope } from "@/lib/manager-authorization";
import { resolveActor } from "@/server/users/actor";

import {
  requestManagerAuthorization,
  type ManagerAuthorizationRequestErrorCode,
} from "./manager-authorization";

/**
 * Server Action du **PIN Manager** — `RG-009`, `RG-010`, `SEC-02`, `NFR-06`,
 * et les arbitrages `A1`, `A2` de l'architecte.
 *
 * ## Règles
 *
 * - le **PIN** est vérifié **côté serveur** (bcrypt) : il n'est **jamais**
 *   journalisé, **jamais** stocké en clair, **jamais** renvoyé ;
 * - l'action produit un **jeton signé** (`A1`) : le client ne reçoit
 *   **aucun** drapeau « autorisé » ;
 * - le refus est **générique** : un PIN inconnu et un PIN de compte sans
 *   permission produisent **le même** message (`A2`, `A3`) ;
 * - les échecs sont **comptés** par le limiteur anti-force brute de `P1.4`
 *   (5 échecs / identifiant / minute).
 */

/**
 * Résultat d'une demande d'autorisation — chargé au client.
 */
export interface PosManagerAuthorizationResult {
  /** `true` si l'autorisation a été émise. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` en cas de succès). */
  readonly code: ManagerAuthorizationRequestErrorCode | null;
  /** Jeton signé — `null` en cas d'échec. */
  readonly token: string | null;
  /** Expiration du jeton (ISO 8601) — `null` en cas d'échec. */
  readonly expiresAt: string | null;
  /** Nom du responsable — `null` en cas d'échec. */
  readonly managerName: string | null;
  /**
   * Motif **signé** (`E1`) — `null` en cas d'échec.
   *
   * C'est la forme canonique du motif scellé dans le jeton : le client la
   * renvoie **tel quel** à l'action sensible, qui revérifie qu'elle reçoit
   * **exactement** le motif validé par le responsable.
   */
  readonly reason: string | null;
  /** Secondes restantes avant la levée du blocage (0 si non bloqué). */
  readonly retryAfterSeconds: number;
}

/**
 * Demande une autorisation du **PIN Manager**.
 *
 * ## La permission du **caller** est vérifiée
 *
 * L'appelant doit porter la permission **`checkout`** : c'est la permission
 * qui protège la route `/pos` (§16.11), appliquée ici **en défense de
 * profondeur**. Le **PIN validé**, lui, peut être celui d'un autre compte :
 * c'est le responsable (`discounts` ou `management`) qui autorise le geste.
 * La portée `REFUND` exige en outre la permission **`management`**
 * (`FCT-408`) : un caissier ne peut donc pas s'auto-valider.
 *
 * @param input PIN saisi, périmètre demandé et motif.
 * @returns L'autorisation émise, ou le code d'échec.
 */
export async function requestPosManagerAuthorizationAction(input: {
  readonly pin: string;
  readonly scope: string;
  readonly reason: string;
  /**
   * Ligne visée par l'autorisation — **obligatoire** pour la portée
   * `DETAIL_PRICE` (`RG-008`).
   *
   * L'autorisation est ainsi liée à la ligne qu'elle a autorisée : elle ne
   * peut être rejouée ni sur une autre ligne, ni sur une autre quantité.
   */
  readonly line?: {
    readonly productId: string;
    readonly quantityMilli: number;
  } | null;
  /**
   * Vente visée par l'autorisation — **obligatoire** pour la portée
   * `REFUND` (`FCT-408`).
   *
   * L'autorisation est ainsi liée à la vente qu'elle a autorisée : elle ne
   * peut pas rembourser une autre vente.
   */
  readonly sale?: {
    readonly saleId: string;
  } | null;
}): Promise<PosManagerAuthorizationResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return {
      ok: false,
      code: "unauthenticated",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  if (!actor.capabilities.includes("checkout")) {
    return {
      ok: false,
      code: "forbidden",
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: 0,
    };
  }

  if (!isManagerAuthorizationScope(input.scope)) {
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

  const scope: ManagerAuthorizationScope = input.scope;

  const result = await requestManagerAuthorization({
    pin: input.pin,
    scope,
    reason: input.reason,
    line: input.line ?? null,
    sale: input.sale ?? null,
  });

  if (!result.ok) {
    return {
      ok: false,
      code: result.code,
      token: null,
      expiresAt: null,
      managerName: null,
      reason: null,
      retryAfterSeconds: result.retryAfterSeconds,
    };
  }

  return {
    ok: true,
    code: null,
    token: result.token,
    expiresAt: result.expiresAt,
    managerName: result.managerName,
    reason: result.reason,
    retryAfterSeconds: 0,
  };
}
