"use server";

import { resolveActor } from "@/server/users/actor";

import {
  RECEIPT_WIDTH_58MM,
  RECEIPT_WIDTH_80MM,
  type ReceiptWidth,
} from "@/lib/pos-receipt";

import { readPosReceipt, type PosReceiptBundle } from "./receipt";

/**
 * Server Action de lecture du **reçu de vente** — `FCT-407`, `B9`, `B10`,
 * `B13`.
 *
 * ## Règles
 *
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - la permission **`checkout`** est exigée : c'est la permission qui protège
 *   la route `/pos` (§16.11), appliquée ici **en défense de profondeur** ;
 * - l'action ne fait **aucune** écriture : elle ne peut donc **jamais**
 *   annuler une vente (`B13`, règle 9 de `§13.1`) ;
 * - aucun montant n'est accepté de l'appelant : le reçu est **relu en base**
 *   (`B10`) ;
 * - la largeur demandée est **bornée** aux deux largeurs du §13.1 : toute
 *   autre valeur retombe sur le **58 mm** (`B9`).
 */

/**
 * Codes de refus de la lecture du reçu.
 */
export type PosReceiptErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise (`checkout`). */
  | "forbidden"
  /** La vente n'existe pas, ou n'est pas encore encaissée. */
  | "not-found"
  /** Échec inattendu. */
  | "unknown";

/**
 * Résultat de la lecture du reçu.
 */
export type PosReceiptActionResult =
  | {
      readonly ok: true;
      readonly code: null;
      readonly receipt: PosReceiptBundle | null;
    }
  | {
      readonly ok: false;
      readonly code: PosReceiptErrorCode;
      readonly receipt: null;
    };

/**
 * Borne la largeur demandée aux deux largeurs du §13.1 — `B9`.
 *
 * @param width Largeur demandée par l'appelant.
 * @returns La largeur retenue.
 */
function resolveReceiptWidth(width: number | undefined): ReceiptWidth {
  return width === RECEIPT_WIDTH_80MM ? RECEIPT_WIDTH_80MM : RECEIPT_WIDTH_58MM;
}

/**
 * Lit le **reçu** d'une vente encaissée — `FCT-407`, `B9`, `B10`.
 *
 * @param saleId Vente concernée.
 * @param width Largeur du reçu (`42` = 58 mm, `48` = 80 mm).
 * @returns Le reçu (texte, flux ESC/POS, lien WhatsApp), ou le code de refus.
 */
export async function readPosReceiptAction(
  saleId: string,
  width?: number,
): Promise<PosReceiptActionResult> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated", receipt: null };
  }

  if (!actor.capabilities.includes("checkout")) {
    return { ok: false, code: "forbidden", receipt: null };
  }

  try {
    const receipt = await readPosReceipt(
      saleId,
      null,
      resolveReceiptWidth(width),
    );

    if (receipt === null) {
      return { ok: false, code: "not-found", receipt: null };
    }

    return { ok: true, code: null, receipt };
  } catch {
    return { ok: false, code: "unknown", receipt: null };
  }
}
