import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import type { TicketActionResult } from "@/lib/pos-ticket";

import {
  readManagerAuthorizationSecret,
  verifyManagerAuthorizations,
} from "./manager-authorization";

/**
 * Service du **retour au prix de détail autorisé** — `RG-008` (dernière
 * clause), `SEC-02`.
 *
 * ## Ce que le service garantit
 *
 * | Garantie | Mécanisme |
 * | :--- | :--- |
 * | le retour au détail **exige** une autorisation | refus `detail-price-requires-pin` si aucun jeton n'est présenté |
 * | l'autorisation est **liée à la ligne** | la ligne scellée dans le jeton doit être **exactement** la ligne visée (produit **et** quantité) |
 * | le jeton est **vérifié côté serveur** | signature, portée `DETAIL_PRICE`, expiration, usage unique, motif signé |
 * | le service n'**écrit rien** | l'opération est **en lecture seule** : la trace est écrite à la **suspension**, seule instante où le prix devient un fait (`P3.4`) |
 *
 * ## Le serveur est l'autorité du **prix** (`AD-17.2`)
 *
 * Le prix de détail renvoyé est celui du **catalogue courant** : le
 * panier ne l'impose jamais. C'est ce prix qui sera appliqué — et
 * rejoué sur le tarif courant — au moment de la suspension.
 */

/**
 * Résultat d'une autorisation de retour au prix de détail.
 */
export interface PosLineDetailPriceData {
  /** Identifiant du produit de la ligne. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly productName: string;
  /** Quantité visée par l'autorisation, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Prix de détail **courant** du catalogue, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** Prix de gros de référence, en centimes entiers (`null` si absent). */
  readonly wholesaleUnitPriceCents: number | null;
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Motif **signé** de la validation (`E1`). */
  readonly reason: string;
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers**.
 *
 * @param value Montant stocké.
 * @returns Le montant en centimes, ou `null` si la conversion est impossible.
 */
function toCents(value: Prisma.Decimal): number | null {
  const cents = value.mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  const asNumber = cents.toNumber();

  return Number.isSafeInteger(asNumber) ? asNumber : null;
}

/**
 * Autorise le **retour au prix de détail** d'une ligne — `RG-008`.
 *
 * ## L'autorisation est **exigée**
 *
 * Sans jeton, la demande est **refusée** (`detail-price-requires-pin`) :
 * le geste ne peut donc pas être accomplished sans le PIN Manager.
 *
 * ## L'autorisation est **liée à la ligne**
 *
 * Le jeton présenté est vérifié : signature, portée `DETAIL_PRICE`,
 * expiration, usage unique, motif signé, et **concordance** de la ligne
 * (produit **et** quantité). Un jeton rejoué, d'une autre portée, expiré ou
 * lié à une autre ligne est **refusé** (`detail-price-authorization-invalid`).
 *
 * ## L'opération n'**écrit rien**
 *
 * Aucune vente, aucun mouvement de stock, aucune trace : la trace est
 * écrite à la **suspension**, dans la transaction qui écrit la vente
 * (`SEC-01`).
 *
 * @param input Ligne visée, jeton et motif.
 * @returns Le prix de détail à appliquer, ou le code du refus.
 */
export async function authorizeLineDetailPrice(input: {
  /** Produit de la ligne visée. */
  readonly productId: string;
  /** Quantité de la ligne visée, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Jeton signé (`null` si aucune autorisation n'a été produite). */
  readonly token: string | null;
  /** Motif **signé** de la validation. */
  readonly reason: string;
}): Promise<TicketActionResult<PosLineDetailPriceData>> {
  if (input.token === null || input.token.trim().length === 0) {
    return { ok: false, code: "detail-price-requires-pin", data: null };
  }

  if (
    !Number.isSafeInteger(input.quantityMilli) ||
    input.quantityMilli <= 0
  ) {
    return { ok: false, code: "invalid-quantity", data: null };
  }

  const verification = await verifyManagerAuthorizations({
    entries: [{ token: input.token, reason: input.reason }],
    scope: "DETAIL_PRICE",
    line: {
      productId: input.productId,
      quantityMilli: input.quantityMilli,
    },
    consume: false,
    secret: readManagerAuthorizationSecret(),
  });

  const grant = verification.grants[0] ?? null;

  if (grant === null) {
    return {
      ok: false,
      code: "detail-price-authorization-invalid",
      data: null,
    };
  }

  const product = await prisma.product.findUnique({
    where: { id: input.productId },
    select: {
      id: true,
      name: true,
      sellPrice: true,
      wholesalePrice: true,
    },
  });

  if (product === null) {
    return { ok: false, code: "unknown-product", data: null };
  }

  const detailUnitPriceCents = toCents(product.sellPrice);

  if (detailUnitPriceCents === null) {
    return { ok: false, code: "unknown", data: null };
  }

  const wholesaleUnitPriceCents =
    product.wholesalePrice === null ? null : toCents(product.wholesalePrice);

  return {
    ok: true,
    code: null,
    data: {
      productId: product.id,
      productName: product.name,
      quantityMilli: input.quantityMilli,
      detailUnitPriceCents,
      wholesaleUnitPriceCents,
      managerName: grant.managerName,
      reason: grant.reason,
    },
  };
}
