import { MovementType, Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { isManagerAuthorizationThresholdExceeded } from "@/lib/manager-authorization";
import { CART_MAX_QUANTITY_MILLI, parseCents } from "@/lib/pos-cart";
import { formatIsoDate } from "@/lib/pos-credit";
import {
  validatePaymentPlan,
  type CreditPlanContext,
  type PaymentEntry,
  type PaymentEntryInput,
} from "@/lib/pos-payment";
import {
  computeLoyaltyPointsEarned,
  computeSalePaymentLines,
  LOYALTY_POINT_VALUE_FALLBACK_CENTS,
  resolveSalePaymentMethod,
  sumSalePaymentLines,
  type SaleErrorCode,
  type SaleLineInput,
  type SalePaymentLine,
  type SalePaymentMethod,
  type ValidatedSaleData,
} from "@/lib/pos-sale";
import {
  checkTicketDiscount,
  formatTicketInvoiceNo,
  parseTicketInvoiceSequence,
  priceTicketLine,
  RECEIPT_INVOICE_PREFIX,
  TICKET_INVOICE_SEQUENCE_DIGITS,
  TICKET_MAX_SEQUENCE,
  ticketBusinessDayBounds,
  ticketBusinessDayKey,
  type TicketManagerAuthorization,
} from "@/lib/pos-ticket";
import { toWholesaleMinQtyMilli } from "@/lib/pos-wholesale";
import { BatchOperationError } from "@/server/stock/batch-error";
import { ensureAvailableStock } from "@/server/stock/availability";
import { allocateFefoBatches } from "@/server/stock/fefo";
import { StockOperationError } from "@/server/stock/pack-breakdown";

import { readPosCustomer } from "./customers";
import {
  readManagerAuthorizationSecret,
  verifyManagerAuthorizations,
  type ManagerAuthorizationGrant,
} from "./manager-authorization";
import { appendSaleAuditEntry, SALE_AUDIT_ACTIONS } from "./sale-audit";
import { readFrozenLineDerogations } from "./tickets";

/**
 * Service de la **validation d'une vente** — `FCT-406` (volet validation),
 * `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `SEC-01`, `NFR-03`, et
 * les arbitrages de l'architecte `A1` à `A14` (sous-lot `P3.8a`).
 *
 * ## Une **seule** transaction, tout ou rien (`RG-001`, `A1`)
 *
 * La vente, ses lignes, ses paiements, ses mouvements de stock, la dette de
 * crédit, les points de fidélité, les flottants mobiles et la trace d'audit
 * sont écrits dans **une seule** `prisma.$transaction`. Un échec **annule
 * tout** : aucune écriture partielle ne subsiste.
 *
 * | Écriture | Rôle |
 * | :--- | :--- |
 * | `Sale` (`PAID`) | la vente encaissée, avec son numéro `REC-` et sa date de vente |
 * | `SaleItem[]` | les lignes, prix et coût **figés** (`RG-026`) |
 * | `PaymentDetail[]` | le détail par mode de paiement (`FCT-405`) |
 * | `StockMovement[]` | la sortie `SALE_OUT`, en lots **FEFO** (`RG-006`) |
 * | `Debt` | la dette ouverte par une part créditée (`RG-016`) |
 * | `Customer.loyaltyPoints` | les points gagnés par la vente (`FCT-702`) |
 * | `Sale.loyaltyPointsBalanceAfter` | le solde de fidélité **figé** sur la vente (`CDC v2.18`) |
 * | `Shift.momoFloat` / `orangeFloat` | les flottants mobiles, **séparés** (`RG-025`) |
 * | `AuditLog` | la trace `SALE_VALIDATED` (`SEC-01`) |
 *
 * ## Le serveur fait foi (`A2`)
 *
 * Le client ne transmet **jamais** de montant : il transmet des **données**
 * (produit, quantité, remise, note) et un plan de paiement. Le serveur relit
 * le catalogue, retarife chaque ligne (`RG-008`), recalcule les totaux,
 * re-resout le client crédité (`RG-015`) et valide le plan **contre le total
 * qu'il a lui-même calculé**. Un total erroné transmis par le client ne peut
 * donc pas faire passer une vente.
 *
 * ## Le **stock** est revalidé dans la transaction (`A13`)
 *
 * Le moteur de `P2.2` (`ensureAvailableStock`) consomme le stock et
 * décompose les cartons si nécessaire ; l'allocation **FEFO** de `P2.3`
 * (`allocateFefoBatches`) consomme les lots par péremption la plus proche. Une
 * ligne dont le stock a disparu est refusée **entièrement** : la vente est
 * annulée et **rien** n'est écrit (`stock-unavailable`).
 *
 * ## Le **ticket repris** devient la vente (`CDC v2.11`)
 *
 * Un panier issu d'un ticket **suspendu** conserve la ligne `Sale` du ticket :
 * elle passe au statut `PAID`, reçoit un **nouveau** numéro de reçu
 * (`REC-YYYYMMDD-XXXX`) et sa **date de vente** (`soldAt`). La date de
 * suspension reste dans `createdAt` et dans le journal d'audit (`SEC-01`).
 */

/** Nombre maximal de tentatives d'écriture de la vente. */
const SALE_MAX_ATTEMPTS = 5;

/** Attente (ms) avant une nouvelle tentative d'écriture. */
const SALE_RETRY_DELAY_MS = 20;

/**
 * Erreur métier de la vente, porteuse d'un code applicatif.
 *
 * Elle est levée **à l'intérieur** de la transaction : son fait annule
 * l'ensemble des écritures (`RG-001`).
 */
class SaleOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: SaleErrorCode) {
    super(code);
    this.name = "SaleOperationError";
  }
}

/** Auteur de la validation d'une vente. */
export interface SaleActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
}

/**
 * Vente soumise à la validation — `A2`.
 */
export interface ValidateSaleInput {
  /** Shift courant (`RG-020`). */
  readonly shiftId: string;
  /**
   * Ticket **repris** dont le panier est issu (`null` si le panier a été
   * composé normalement) — `CDC v2.11`.
   */
  readonly sourceTicketId: string | null;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes du panier (données seules : le serveur retarifie). */
  readonly lines: readonly SaleLineInput[];
  /** Remise **globale** du ticket, en centimes entiers — `FCT-308`. */
  readonly ticketDiscountCents?: number;
  /** Lignes de paiement composées par le caissier. */
  readonly entries: readonly PaymentEntryInput[];
  /**
   * Bloc de **crédit** du plan — `FCT-404`, `RG-016`.
   *
   * Le serveur **re-resout** le client : l'encours et le plafond transmis
   * par le client ne sont jamais repris tels quels (`A8`).
   */
  readonly credit?: {
    /** Client crédité (`Customer.id`). */
    readonly customerId: string | null;
    /** Date d'échéance (`AAAA-MM-JJ`). */
    readonly dueDate: string | null;
  } | null;
  /**
   * Autorisations du **PIN Manager** présentées pour les remises au-delà du
   * seuil de `RG-009` — `A1`.
   *
   * Elles sont **vérifiées côté serveur** (signature, périmètre, expiration,
   * usage unique).
   */
  readonly managerAuthorizations?: readonly TicketManagerAuthorization[];
}

/**
 * Résultat de la validation d'une vente.
 *
 * @typeParam T Type de la charge utile renvoyée en cas de succès.
 */
export type SaleValidationResult<T> =
  | { readonly ok: true; readonly code: null; readonly data: T }
  | { readonly ok: false; readonly code: SaleErrorCode; readonly data: null };

/**
 * Produit lu pour la tarification d'une ligne de vente.
 */
interface SaleProductRow {
  /** Identifiant du produit. */
  readonly id: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /**
   * `false` si le produit **ne suit pas** son stock (`Product.trackStock`).
   *
   * Un produit non suivi n'est ni décrémenté, ni mouvementé : la vente le
   * concernant est nevertheless enregistrée, avec son coût **figé**.
   */
  readonly trackStock: boolean;
  /** Coût unitaire du produit (figé à la vente, `RG-026`). */
  readonly costPrice: Prisma.Decimal;
  /** Prix unitaire de détail. */
  readonly sellPrice: Prisma.Decimal;
  /** Prix unitaire de gros (`null` si absent). */
  readonly wholesalePrice: Prisma.Decimal | null;
  /** Seuil de bascule du prix de gros. */
  readonly wholesaleMinQty: number | null;
}

/**
 * Dérogation « prix détail autorisé » **retenue** pour une ligne — `RG-008`.
 */
interface SaleLineDerogation {
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Motif **signé** de la validation (`E1`). */
  readonly reason: string;
  /** Prix de gros de référence, en chaîne décimale exacte. */
  readonly wholesaleUnitPrice: string;
}

/** Ligne préparée pour l'écriture — montants **exacts**. */
interface PreparedSaleLine {
  /** Produit de la ligne. */
  readonly product: SaleProductRow;
  /** Quantité demandée, en **milli-unités entières**. */
  readonly quantityMilli: number;
  /** Quantité stockée (`Float`, §12). */
  readonly quantity: number;
  /** Prix unitaire **appliqué** (`RG-008`). */
  readonly unitPrice: Prisma.Decimal;
  /** Indicateur « prix de gros » **figé** (`CDC v2.10`). */
  readonly isWholesale: boolean;
  /** Indicateur « prix détail autorisé » **figé** (`CDC v2.13`). */
  readonly detailPriceAuthorized: boolean;
  /** Total brut de la ligne. */
  readonly subTotal: Prisma.Decimal;
  /** Remise effective de la ligne. */
  readonly discount: Prisma.Decimal;
  /** Total net de la ligne. */
  readonly total: Prisma.Decimal;
  /** Total brut de la ligne, en **centimes entiers**. */
  readonly subTotalCents: number;
  /** Remise effective de la ligne, en **centimes entiers**. */
  readonly discountCents: number;
  /** Total net de la ligne, en **centimes entiers**. */
  readonly totalCents: number;
  /** Note libre de la ligne. */
  readonly note: string | null;
  /**
   * Dérogation retenue pour la ligne (`null` si la ligne n'est pas dérogée).
   */
  readonly derogation: SaleLineDerogation | null;
  /**
   * `true` si la remise de la ligne dépasse 10 % du total brut (`RG-009`).
   */
  readonly exceedsDiscountThreshold: boolean;
}

/**
 * Remise **figée** d'une ligne d'un ticket repris — `A2`, `CDC v2.11`.
 */
interface FrozenLineDiscount {
  /** Quantité figée, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Remise figée, en centimes entiers. */
  readonly discountCents: number;
}

/**
 * Contenu **figé** d'un ticket repris — `A2`.
 */
interface FrozenTicket {
  /** Remise **globale** figée, en centimes entiers. */
  readonly ticketDiscountCents: number;
  /** Remises de ligne figées, indexées par produit. */
  readonly lines: ReadonlyMap<string, FrozenLineDiscount>;
}

/**
 * Préparation de la vente — tarification faite, écritures à venir.
 */
interface PreparedSale {
  /** Lignes préparées, dans l'ordre du panier. */
  readonly lines: readonly PreparedSaleLine[];
  /** Sous-total brut du ticket. */
  readonly subTotal: Prisma.Decimal;
  /** Remise totale du ticket (remises de ligne + remise globale). */
  readonly discountAmount: Prisma.Decimal;
  /** Total de la vente. */
  readonly totalAmount: Prisma.Decimal;
  /** Remise **globale** du ticket. */
  readonly ticketDiscount: Prisma.Decimal;
  /** Montant crédité par le plan, en centimes. */
  readonly creditCents: number;
  /** Client crédité (`null` si la vente n'est pas créditée). */
  readonly creditCustomerId: string | null;
  /** Date d'échéance du crédit (`AAAA-MM-JJ`). */
  readonly creditDueDate: string | null;
  /** Lignes de paiement validées. */
  readonly entries: readonly PaymentEntry[];
  /**
   * Lignes de paiement **nettes** — celles écrites en `PaymentDetail[]`.
   *
   * La monnaie rendue y est **déduite** des espèces : leur somme cash + MoMo
   * + Orange Money est donc exactement le montant **encaissé** (`A7`).
   */
  readonly paymentLines: readonly SalePaymentLine[];
  /** Monnaie à rendre, en centimes. */
  readonly changeCents: number;
  /** Espèces reçues, en centimes. */
  readonly cashCents: number;
  /** Flottant MTN MoMo incrémenté, en centimes. */
  readonly momoCents: number;
  /** Flottant Orange Money incrémenté, en centimes. */
  readonly orangeCents: number;
  /**
   * Points de fidélité **crédités** par la vente — `A7`.
   *
   * La valeur est **zéro** si la vente n'a pas de client : elle est donc
   * exactement le nombre de points crédités à `Customer.loyaltyPoints`. Elle
   * est calculée sur le seul **montant encaissé** : la part créditée, qui
   * n'est pas un paiement mais une dette (`RG-019`), n'en produit aucun.
   */
  readonly loyaltyPointsEarned: number;
  /** Client associé à la vente (`null` si aucun) — `FCT-310`. */
  readonly customerId: string | null;
  /** Lignes dont la remise dépasse le seuil de `RG-009`. */
  readonly linesRequiringAuthorization: readonly PreparedSaleLine[];
  /** `true` si la remise globale dépasse le seuil de `RG-009`. */
  readonly ticketDiscountRequiresAuthorization: boolean;
  /** Autorisation du PIN Manager retenue, si le seuil est dépassé. */
  readonly authorization: ManagerAuthorizationGrant | null;
}

/**
 * Indique si une exception est un **conflit à rejouer** — `A3`.
 *
 * Deux codes sont concernés :
 *
 * - `P2002` : l'index unique de `Sale.invoiceNo` a été violé — un autre
 *   ticket a obtenu le même numéro de reçu (mécanisme attendu en
 *   concurrence) ;
 * - `P2034` : conflit de sérialisation — la transaction doit être rejouée
 *   (isolation `Serializable`, `A1`).
 *
 * @param error Exception capturée.
 * @returns `true` si la transaction peut être rejouée telle quelle.
 */
function isRetryableConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2002" || error.code === "P2034")
  );
}

/**
 * Traduit une exception technique en code applicatif — `A11`.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapSaleError(error: unknown): SaleErrorCode {
  if (error instanceof SaleOperationError) {
    return error.code;
  }

  if (error instanceof StockOperationError) {
    return error.code === "not-found" ? "unknown-product" : "stock-unavailable";
  }

  if (error instanceof BatchOperationError) {
    return "stock-unavailable";
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "P2034") {
      return "sale-conflict";
    }

    if (error.code === "P2025") {
      return "ticket-not-found";
    }
  }

  return "unknown";
}

/**
 * Attend un instant — utilisé entre deux tentatives d'écriture.
 *
 * @param ms Durée de l'attente, en millisecondes.
 */
async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Convertit un montant stocké (`Decimal(12, 2)`) en **centimes entiers**.
 *
 * @param value Montant stocké.
 * @returns Le montant en centimes entiers, ou `null` si le montant est
 *          illisible.
 */
function toCents(value: Prisma.Decimal): number | null {
  return parseCents(value.toString());
}

/**
 * Convertit des centimes entiers en montant `Decimal(12, 2)` — `RG-014`.
 *
 * @param cents Montant en centimes entiers.
 * @returns Le montant stockable.
 */
function fromCents(cents: number): Prisma.Decimal {
  return new Prisma.Decimal(cents).div(100);
}

/**
 * Normalise la note libre d'une ligne — `FCT-305`.
 *
 * @param note Note transmise par le client.
 * @returns La note normalisée, ou `null`.
 */
function normalizeNote(note: string | undefined): string | null {
  const trimmed = (note ?? "").trim();

  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Convertit une date civile (`AAAA-MM-JJ`) en instant de **minuit local**.
 *
 * L'échéance d'une dette est une **date** (`RG-016`) : elle est donc stockée
 * au minuit du jour concerné, comme les dettes d'ouverture du §14.
 *
 * @param value Date civile (`AAAA-MM-JJ`).
 * @returns L'instant correspondant, ou `null` si la date est illisible.
 */
function toDueDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (match === null) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  return new Date(year, month - 1, day);
}

/**
 * Vérifie la dérogation « prix détail autorisé » d'une ligne — `RG-008`.
 *
 * L'autorisation présentée est **vérifiée côté serveur** : signature,
 * portée `DETAIL_PRICE`, expiration, usage unique, motif signé et
 * **concordance** de la ligne (produit **et** quantité).
 *
 * Une dérogation **invalide** ne fait pas échouer la vente : la ligne est
 * alors re-tarifiée normalement (prix de gros automatique).
 *
 * @param line Ligne transmise par le client.
 * @param product Produit lu en base.
 * @returns La dérogation retenue, ou `null`.
 */
async function resolveLineDerogation(
  line: SaleLineInput,
  product: SaleProductRow,
): Promise<SaleLineDerogation | null> {
  const authorization = line.detailPriceAuthorization ?? null;

  if (authorization === null) {
    return null;
  }

  const verification = await verifyManagerAuthorizations({
    entries: [{ token: authorization.token, reason: authorization.reason }],
    scope: "DETAIL_PRICE",
    line: {
      productId: product.id,
      quantityMilli: line.quantityMilli,
    },
    consume: true,
    secret: readManagerAuthorizationSecret(),
  });

  const grant = verification.grants[0] ?? null;

  if (grant === null) {
    return null;
  }

  const wholesaleUnitPriceCents =
    product.wholesalePrice === null ? null : toCents(product.wholesalePrice);

  return {
    managerName: grant.managerName,
    reason: grant.reason,
    wholesaleUnitPrice:
      wholesaleUnitPriceCents === null
        ? "0"
        : fromCents(wholesaleUnitPriceCents).toFixed(2),
  };
}

/**
 * Lit le contenu **figé** d'un ticket repris — `A2`, `CDC v2.11`.
 *
 * ## Ce que le ticket fait foi
 *
 * Les remises de ligne et la remise globale du ticket sont **figées** à la
 * suspension : le serveur les relit et **borne** les remises demandées par
 * le client à ce qui a déjà été validé (et donc tracé). Le client ne peut
 * donc pas obtenir une remise supérieure à celle qui a été autorisée.
 *
 * @param sourceTicketId Ticket repris (`null` si le panier n'en est pas issu).
 * @param shiftId Shift de l'écriture.
 * @returns Le contenu figé, ou `null` si le ticket n'est pas reprenable.
 */
async function readFrozenTicket(
  sourceTicketId: string | null,
  shiftId: string,
): Promise<FrozenTicket | null> {
  if (sourceTicketId === null) {
    return null;
  }

  const sale = await prisma.sale.findUnique({
    where: { id: sourceTicketId },
    select: {
      id: true,
      status: true,
      shiftId: true,
      discountAmount: true,
      items: {
        select: { productId: true, quantity: true, discount: true },
      },
    },
  });

  if (
    sale === null ||
    sale.status !== TicketStatus.OPEN ||
    sale.shiftId !== shiftId
  ) {
    return null;
  }

  const lines = new Map<string, FrozenLineDiscount>();
  let lineDiscountTotal = 0;

  for (const item of sale.items) {
    const discountCents = toCents(item.discount) ?? 0;

    lineDiscountTotal += discountCents;

    lines.set(item.productId, {
      quantityMilli: Math.round(item.quantity * 1000),
      discountCents,
    });
  }

  const totalDiscountCents = toCents(sale.discountAmount) ?? 0;

  return {
    ticketDiscountCents: Math.max(0, totalDiscountCents - lineDiscountTotal),
    lines,
  };
}

/**
 * Prépare la vente — tarification, remises, plan de paiement — `A2`.
 *
 * ## Ce qui est contrôlé
 *
 * - la **quantité** et la **remise** de chaque ligne — lisibles et bornées ;
 * - le **prix appliqué** — recalculé sur le catalogue courant (`RG-008`) ;
 * - la **remise de ligne** — bornée à 10 % du total brut, sauf autorisation
 *   valide du PIN Manager (`RG-009`) ;
 * - la **remise globale** du ticket — bornée au total, et au-delà de 10 %
 *   seulement avec une autorisation valide (`FCT-308`) ;
 * - le **client** —optionnel pour la vente (`FCT-310`), obligatoire pour le
 *   crédit (`RG-016`) ;
 * - le **plan de paiement** — complet et exact (`RG-011`, `FCT-405`).
 *
 * @param actor Auteur de la vente.
 * @param input Vente soumise à la validation.
 * @param shift Shift courant.
 * @returns La préparation, ou le code de refus.
 */
async function prepareSale(
  input: ValidateSaleInput,
  shift: { readonly id: string; readonly registerId: string },
): Promise<SaleValidationResult<PreparedSale>> {
  if (input.lines.length === 0) {
    return { ok: false, code: "empty-cart", data: null };
  }

  for (const line of input.lines) {
    if (
      !Number.isSafeInteger(line.quantityMilli) ||
      line.quantityMilli <= 0 ||
      line.quantityMilli > CART_MAX_QUANTITY_MILLI
    ) {
      return { ok: false, code: "invalid-quantity", data: null };
    }

    if (!Number.isSafeInteger(line.discountCents) || line.discountCents < 0) {
      return { ok: false, code: "invalid-discount", data: null };
    }
  }

  const requestedTicketDiscount = input.ticketDiscountCents ?? 0;

  if (
    !Number.isSafeInteger(requestedTicketDiscount) ||
    requestedTicketDiscount < 0
  ) {
    return { ok: false, code: "invalid-discount", data: null };
  }

  const productIds = [...new Set(input.lines.map((line) => line.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      name: true,
      costPrice: true,
      sellPrice: true,
      wholesalePrice: true,
      wholesaleMinQty: true,
      trackStock: true,
    },
  });

  if (products.length !== productIds.length) {
    return { ok: false, code: "unknown-product", data: null };
  }

  const productsById = new Map<string, SaleProductRow>(
    products.map((product) => [
      product.id,
      {
        id: product.id,
        name: product.name,
        trackStock: product.trackStock,
        costPrice: product.costPrice,
        sellPrice: product.sellPrice,
        wholesalePrice: product.wholesalePrice,
        wholesaleMinQty: product.wholesaleMinQty,
      },
    ]),
  );

  /*
   * Le contenu **figé** du ticket repris (`A2`) : les remises y sont
   * bornées, et la dérogation « prix détail » y est reportée.
   */
  const frozen = await readFrozenTicket(input.sourceTicketId, shift.id);
  const frozenDerogations = await readFrozenLineDerogations(
    input.sourceTicketId,
    shift.id,
  );

  const prepared: PreparedSaleLine[] = [];

  for (const line of input.lines) {
    const product = productsById.get(line.productId);

    if (product === undefined) {
      return { ok: false, code: "unknown-product", data: null };
    }

    const detailUnitPriceCents = toCents(product.sellPrice);

    if (detailUnitPriceCents === null) {
      return { ok: false, code: "unknown-product", data: null };
    }

    const wholesaleUnitPriceCents =
      product.wholesalePrice === null ? null : toCents(product.wholesalePrice);

    /*
     * La remise demandée est **bornée** par la remise figée du ticket
     * repris : le client ne peut donc pas obtenir une remise supérieure à
     * celle qui a déjà été validée (et tracée) à la suspension.
     */
    const frozenLine = frozen?.lines.get(line.productId) ?? null;
    const frozenDiscount =
      frozenLine !== null && frozenLine.quantityMilli === line.quantityMilli
        ? frozenLine.discountCents
        : null;

    const discountCents =
      frozenDiscount === null
        ? line.discountCents
        : Math.min(line.discountCents, frozenDiscount);

    /*
     * La dérogation « prix détail autorisé » (`RG-008`) est vérifiée
     * **avant** la tarification : c'est elle qui détermine le prix appliqué.
     * L'autorisation **vivante** prime sur la dérogation **figée** : c'est la
     * plus récente des deux validations qui fait foi.
     */
    const liveDerogation = await resolveLineDerogation(line, product);
    const frozenDerogation = frozenDerogations.get(line.productId) ?? null;
    const derogation =
      liveDerogation ??
      (frozenDerogation !== null &&
      frozenDerogation.quantityMilli === line.quantityMilli
        ? {
            managerName: frozenDerogation.managerName,
            reason: frozenDerogation.reason,
            wholesaleUnitPrice:
              wholesaleUnitPriceCents === null
                ? "0"
                : fromCents(wholesaleUnitPriceCents).toFixed(2),
          }
        : null);

    const pricing = priceTicketLine({
      detailUnitPriceCents,
      wholesaleUnitPriceCents,
      wholesaleMinQtyMilli: toWholesaleMinQtyMilli(product.wholesaleMinQty),
      quantityMilli: line.quantityMilli,
      discountCents,
      derogation:
        derogation === null
          ? null
          : {
              quantityMilli: line.quantityMilli,
              detailUnitPriceCents,
            },
    });

    const refusal = checkTicketDiscount(pricing.subTotalCents, discountCents);

    if (refusal === "invalid-discount") {
      return { ok: false, code: "invalid-discount", data: null };
    }

    prepared.push({
      product,
      quantityMilli: line.quantityMilli,
      quantity: line.quantityMilli / 1000,
      unitPrice: fromCents(pricing.unitPriceCents),
      isWholesale: pricing.isWholesale,
      detailPriceAuthorized: derogation !== null,
      subTotal: fromCents(pricing.subTotalCents),
      discount: fromCents(pricing.discountCents),
      total: fromCents(pricing.totalCents),
      subTotalCents: pricing.subTotalCents,
      discountCents: pricing.discountCents,
      totalCents: pricing.totalCents,
      note: normalizeNote(line.note),
      derogation,
      exceedsDiscountThreshold: refusal === "discount-requires-pin",
    });
  }

  const subTotalCents = prepared.reduce(
    (total, line) => total + line.subTotalCents,
    0,
  );
  const lineDiscountCents = prepared.reduce(
    (total, line) => total + line.discountCents,
    0,
  );
  const netLinesCents = subTotalCents - lineDiscountCents;

  /*
   * La remise **globale** du ticket est **bornée** au total net des lignes :
   * le total ne peut donc jamais être négatif (`FCT-308`). Elle est elle aussi
   * bornée par la remise **figée** du ticket repris (`A2`).
   */
  const frozenTicketDiscount = frozen?.ticketDiscountCents ?? null;
  const boundedTicketDiscount = Math.min(requestedTicketDiscount, netLinesCents);
  const ticketDiscountCents =
    frozenTicketDiscount === null
      ? boundedTicketDiscount
      : Math.min(boundedTicketDiscount, frozenTicketDiscount);

  const totalCents = netLinesCents - ticketDiscountCents;

  const linesRequiringAuthorization = prepared.filter(
    (line) => line.exceedsDiscountThreshold,
  );
  const ticketDiscountRequiresAuthorization =
    isManagerAuthorizationThresholdExceeded(ticketDiscountCents, netLinesCents);

  let authorization: ManagerAuthorizationGrant | null = null;

  if (
    linesRequiringAuthorization.length > 0 ||
    ticketDiscountRequiresAuthorization
  ) {
    /*
     * Une remise au-delà du seuil exige une **autorisation valide** du PIN
     * Manager : elle est vérifiée **côté serveur** (signature, périmètre,
     * expiration, usage unique). Le motif est **scellé** dans
     * l'autorisation (`E1`) : le motif présenté ici doit être identique au
     * motif signé, sinon l'action est refusée **sans aucune écriture**.
     */
    const verification = await verifyManagerAuthorizations({
      entries: input.managerAuthorizations ?? [],
      scope: "DISCOUNT",
      consume: true,
      secret: readManagerAuthorizationSecret(),
    });

    if (verification.grants.length === 0) {
      return { ok: false, code: "discount-requires-pin", data: null };
    }

    authorization = verification.grants[0] ?? null;
  }

  /*
   * Le **client** de la vente est **optionnel** (`FCT-310`) : une vente sans
   * client reste valide. Le serveur le **re-resout** : un identifiant
   * inconnu est refusé (`A8`).
   */
  let customerId: string | null = null;

  if (input.customerId !== null && input.customerId.trim() !== "") {
    const customer = await readPosCustomer(input.customerId);

    if (customer === null) {
      return { ok: false, code: "unknown-customer", data: null };
    }

    customerId = customer.id;
  }

  /*
   * Le **crédit** est résolu **côté serveur** (`A3`, `A8`) : l'encours et le
   * plafond sont **relu** de la base, jamais acceptés tels quels.
   */
  const hasCreditLine = input.entries.some(
    (entry) => entry.method === "CREDIT",
  );

  let creditContext: CreditPlanContext | null = null;
  let creditCustomerId: string | null = null;
  let creditDueDate: string | null = null;

  if (hasCreditLine) {
    const requestedCustomerId = (input.credit?.customerId ?? "").trim();

    if (requestedCustomerId === "") {
      return { ok: false, code: "credit-customer-required", data: null };
    }

    const creditCustomer = await readPosCustomer(requestedCustomerId);

    if (creditCustomer === null) {
      return { ok: false, code: "unknown-customer", data: null };
    }

    /*
     * Une vente n'ouvre qu'**une** dette : le client crédité est donc
     * celui de la vente (`A2`).
     */
    if (customerId !== null && customerId !== creditCustomer.id) {
      return { ok: false, code: "credit-customer-mismatch", data: null };
    }

    creditCustomerId = creditCustomer.id;
    creditDueDate = (input.credit?.dueDate ?? "").trim();

    /*
     * Le client crédité est le **client de la vente** : la dette et la
     * vente restent ainsi rattachées au même client (`A2`).
     */
    customerId = creditCustomer.id;

    creditContext = {
      customerId: creditCustomer.id,
      dueDate: creditDueDate,
      today: formatIsoDate(new Date()),
      outstandingCents: creditCustomer.outstandingCents,
      creditLimitCents: creditCustomer.creditLimitCents,
    };
  }

  const validation = validatePaymentPlan({
    entries: input.entries,
    totalCents,
    lineCount: input.lines.length,
    credit: creditContext,
  });

  if (!validation.ok) {
    return { ok: false, code: validation.code, data: null };
  }

  const plan = validation.data;

  /*
   * Les **lignes de paiement nettes** — celles qui seront écrites en
   * `PaymentDetail[]` : la monnaie rendue y est **déduite** des espèces.
   */
  const paymentLines = computeSalePaymentLines(plan.entries, plan.changeCents);

  /*
   * Les **points de fidélité** sont crédités sur le seul **montant
   * encaissé** : la somme des lignes de paiement **cash + MoMo + Orange
   * Money**. La part **créditée** en est exclue — le crédit n'est pas un
   * paiement, c'est une dette (`RG-019`), il ne produit donc aucun point.
   *
   * Une vente **sans client** ne crédite **aucun** point : le nombre porté
   * par la vente vaut alors **zéro**, et il est **exactement** le nombre de
   * points crédités à `Customer.loyaltyPoints` (`A7`).
   */
  const settings = await prisma.shopSettings.findFirst({
    select: { loyaltyPointValue: true },
  });

  const pointValueCents =
    settings === null
      ? LOYALTY_POINT_VALUE_FALLBACK_CENTS
      : settings.loyaltyPointValue * 100;

  const collectedCents = sumSalePaymentLines(
    paymentLines.filter((line) => line.method !== "CREDIT"),
  );

  const loyaltyPointsEarned = computeLoyaltyPointsEarned({
    collectedCents,
    pointValueCents,
    customerId,
  });

  const floatIncrements = {
    cashCents: plan.cashCents,
    momoCents: plan.momoCents,
    orangeCents: plan.orangeCents,
  };

  return {
    ok: true,
    code: null,
    data: {
      lines: prepared,
      subTotal: fromCents(subTotalCents),
      discountAmount: fromCents(lineDiscountCents + ticketDiscountCents),
      totalAmount: fromCents(totalCents),
      ticketDiscount: fromCents(ticketDiscountCents),
      creditCents: plan.creditCents,
      creditCustomerId,
      creditDueDate,
      entries: plan.entries,
      paymentLines,
      changeCents: plan.changeCents,
      cashCents: floatIncrements.cashCents,
      momoCents: floatIncrements.momoCents,
      orangeCents: floatIncrements.orangeCents,
      loyaltyPointsEarned,
      customerId,
      linesRequiringAuthorization,
      ticketDiscountRequiresAuthorization,
      authorization,
    },
  };
}

/**
 * Attribue le **numéro de reçu** du jour — `REC-YYYYMMDD-XXXX` (`A3`).
 *
 * ## La séquence des reçus reste **contiguë**
 *
 * Le rang du jour est le **maximum** des rangs déjà attribués, plus un. Le
 * maximum est relu dans la transaction : deux ventes simultanées peuvent donc
 * lire le même rang, mais **une seule** peut l'écrire — l'autre est rejetée
 * par l'index unique et **reprend** l'attribution dans une transaction neuve.
 *
 * ## Le rang n'est **jamais relâché**
 *
 * Le journal d'audit, **append-only** (`SEC-01`), conserve l'historique des
 * numéros attribués : il est donc relu **en complément** des ventes
 * existantes, et un rang consommé reste définitivement consommé. La lecture
 * est **bornée au jour d'affaires** (`UTC+01:00`).
 *
 * @param tx Client de transaction Prisma.
 * @param dayKey Jour d'affaires (`AAAA-MM-JJ`).
 * @returns Le numéro attribué.
 */
async function allocateReceiptInvoiceNo(
  tx: Prisma.TransactionClient,
  dayKey: string,
): Promise<string> {
  const dayDigits = dayKey.replaceAll("-", "");
  const prefix = `${RECEIPT_INVOICE_PREFIX}-${dayDigits}-`;
  const rows = await tx.sale.findMany({
    where: { invoiceNo: { startsWith: prefix } },
    select: { invoiceNo: true },
  });

  let highest = 0;

  for (const row of rows) {
    const sequence = parseTicketInvoiceSequence(
      row.invoiceNo,
      RECEIPT_INVOICE_PREFIX,
    );

    if (sequence !== null && sequence > highest) {
      highest = sequence;
    }
  }

  const bounds = ticketBusinessDayBounds(new Date());
  const audits = await tx.auditLog.findMany({
    where: {
      action: SALE_AUDIT_ACTIONS.VALIDATED,
      createdAt: { gte: bounds.start, lt: bounds.end },
      details: { contains: prefix },
    },
    select: { details: true },
  });

  const pattern = new RegExp(
    `${RECEIPT_INVOICE_PREFIX}-${dayDigits}-([0-9]{${String(TICKET_INVOICE_SEQUENCE_DIGITS)}})`,
    "g",
  );

  for (const audit of audits) {
    for (const match of audit.details.matchAll(pattern)) {
      const sequence = Number.parseInt(match[1] ?? "", 10);

      if (Number.isFinite(sequence) && sequence > highest) {
        highest = sequence;
      }
    }
  }

  const sequence = highest + 1;

  if (sequence > TICKET_MAX_SEQUENCE) {
    throw new SaleOperationError("sale-conflict");
  }

  return formatTicketInvoiceNo(dayKey, sequence, RECEIPT_INVOICE_PREFIX);
}

/**
 * Consomme le stock d'une ligne et écrit le mouvement `SALE_OUT` — `A13`.
 *
 * ## Le **FEFO** est appliqué (`RG-006`)
 *
 * Les lots sont consommés par **péremption la plus proche d'abord**. Un
 * produit **sans lot** ne consomme que son stock : l'invariant « Σ lots =
 * stock » reste alors vrai par construction.
 *
 * ## La **décomposition** des cartons est automatique (`RG-002`)
 *
 * Le moteur de `P2.2` (`ensureAvailableStock`) déclenche la décomposition
 * des cartons lorsque le stock détail est insuffisant ; les mouvements
 * `PACK_BREAKDOWN` qu'elle produit sont écrits dans la **même** transaction.
 *
 * @param tx Client de transaction Prisma.
 * @param line Ligne préparée.
 * @param saleId Identifiant de la vente.
 * @param actorId Auteur de la vente.
 * @param invoiceNo Numéro de reçu (motif du mouvement).
 * @returns Le coût unitaire **figé** de la ligne (`RG-026`).
 */
async function consumeLineStock(
  tx: Prisma.TransactionClient,
  line: PreparedSaleLine,
  saleId: string,
  actorId: string,
  invoiceNo: string,
): Promise<Prisma.Decimal> {
  /*
   * Un produit **non suivi** en stock n'est ni décrémenté, ni mouvementé :
   * la vente est néanmoins enregistrée, avec son coût unitaire **figé**.
   */
  if (!line.product.trackStock) {
    return line.product.costPrice;
  }

  const availability = await ensureAvailableStock(
    tx,
    line.product.id,
    line.quantity,
    {
      actorId,
      saleId,
      reason: invoiceNo,
    },
  );

  const batchCount = await tx.productBatch.count({
    where: { productId: line.product.id },
  });

  if (batchCount > 0) {
    const allocations = await allocateFefoBatches(
      tx,
      line.product.id,
      line.quantity,
    );

    for (const allocation of allocations) {
      const updated = await tx.productBatch.updateMany({
        where: { id: allocation.batchId, quantity: { gte: allocation.quantity } },
        data: { quantity: { decrement: allocation.quantity } },
      });

      if (updated.count === 0) {
        throw new SaleOperationError("stock-unavailable");
      }
    }
  }

  await tx.stockMovement.create({
    data: {
      productId: line.product.id,
      saleId,
      type: MovementType.SALE_OUT,
      quantity: -line.quantity,
      unitCost: availability.consumption.unitCost,
      reason: invoiceNo,
      userId: actorId,
    },
    select: { id: true },
  });

  return availability.consumption.unitCost;
}

/**
 * Valide une vente — `FCT-406` (volet validation), `FCT-310`, `RG-001`,
 * `RG-020`, `RG-025`, `RG-026`, `SEC-01`.
 *
 * ## Ce que fait l'opération
 *
 * 1. le **shift** est vérifié : aucune vente sans caisse ouverte (`RG-020`) ;
 * 2. les lignes sont **re-tarifiées** par le serveur (`A2`) ;
 * 3. les remises sont **bornées** par les autorisations du PIN Manager
 *    (`RG-009`) ;
 * 4. le plan de paiement est **validé** contre le total recalculé (`RG-011`,
 *    `FCT-405`) ;
 * 5. la vente, le stock, les paiements, la dette, la fidélité, les flottants
 *    et la trace d'audit sont écrits dans **une seule** transaction
 *    (`RG-001`, `A1`).
 *
 * @param actor Auteur de la vente (résolu depuis la session).
 * @param input Vente soumise à la validation.
 * @returns La vente validée, ou le code de refus.
 */
export async function validatePosSale(
  actor: SaleActor,
  input: ValidateSaleInput,
): Promise<SaleValidationResult<ValidatedSaleData>> {
  const shift = await prisma.shift.findUnique({
    where: { id: input.shiftId },
    select: { id: true, registerId: true, closedAt: true },
  });

  if (shift === null || shift.closedAt !== null) {
    return { ok: false, code: "shift-closed", data: null };
  }

  const preparation = await prepareSale(input, shift);

  if (!preparation.ok) {
    return { ok: false, code: preparation.code, data: null };
  }

  const prepared = preparation.data;
  const paymentMethod = resolveSalePaymentMethod(prepared.entries);

  if (paymentMethod === null) {
    return { ok: false, code: "no-payment", data: null };
  }

  /*
   * Les lignes de paiement **nettes** ont été calculées lors de la
   * préparation : elles sont réutilisées telles quelles, pour que les
   * montants écrits en `PaymentDetail[]` soient **exactement** ceux qui ont
   * servi de base aux points de fidélité (`A7`).
   */
  const paymentLines = prepared.paymentLines;

  const creditCustomerId = prepared.creditCustomerId;
  const dueDate =
    prepared.creditDueDate === null ? null : toDueDate(prepared.creditDueDate);

  if (prepared.creditCents > 0 && (creditCustomerId === null || dueDate === null)) {
    return { ok: false, code: "credit-customer-required", data: null };
  }

  for (let attempt = 1; attempt <= SALE_MAX_ATTEMPTS; attempt += 1) {
    try {
      const written = await prisma.$transaction(
        async (tx) => {
          /*
           * Le shift est **relu** dans la transaction : une caisse clôturée
           * entre la préparation et l'écriture annule la vente (`RG-020`).
           */
          const currentShift = await tx.shift.findUnique({
            where: { id: shift.id },
            select: {
              id: true,
              registerId: true,
              closedAt: true,
              register: { select: { name: true } },
            },
          });

          if (currentShift === null || currentShift.closedAt !== null) {
            throw new SaleOperationError("shift-closed");
          }

          /*
           * Le ticket repris devient la vente : il passe au statut `PAID`,
           * reçoit un **nouveau** numéro de reçu et sa date de vente
           * (`CDC v2.11`).
           */
          let source: { readonly id: string } | null = null;

          if (input.sourceTicketId !== null) {
            const found = await tx.sale.findUnique({
              where: { id: input.sourceTicketId },
              select: { id: true, status: true, shiftId: true },
            });

            if (
              found === null ||
              found.status !== TicketStatus.OPEN ||
              found.shiftId !== currentShift.id
            ) {
              throw new SaleOperationError("ticket-not-found");
            }

            source = { id: found.id };
          }

          const invoiceNo = await allocateReceiptInvoiceNo(
            tx,
            ticketBusinessDayKey(new Date()),
          );

          const soldAt = new Date();

          /*
           * Les **points de fidélité** sont crédités au client de la vente
           * (`FCT-702`, `A7`), et le **solde obtenu** est **figé sur la
           * vente** (`CDC v2.18`).
           *
           * ## Le solde figé vient de la **même** écriture
           *
           * Le solde figé est celui **retourné par l'unique incrément** du
           * client : il vaut donc, par construction, le solde du client
           * **avant** l'incrément **plus** les points gagnés par la vente. Il
           * ne peut pas diverger du solde réellement obtenu — même si une
           * autre vente du même client est encaissée entre la préparation et
           * l'écriture.
           *
           * Le champ reste **nul** tant que la vente n'a produit **aucun**
           * point (pas de client, ou fidélité nulle) : la ligne de fidélité
           * n'est de toute façon imprimée que si des points ont été gagnés.
           */
          let loyaltyPointsBalanceAfter: number | null = null;

          if (prepared.customerId !== null && prepared.loyaltyPointsEarned > 0) {
            const credited = await tx.customer.update({
              where: { id: prepared.customerId },
              data: {
                loyaltyPoints: { increment: prepared.loyaltyPointsEarned },
              },
              select: { id: true, loyaltyPoints: true },
            });

            loyaltyPointsBalanceAfter = credited.loyaltyPoints;
          }

          const saleData = {
            invoiceNo,
            registerId: currentShift.registerId,
            shiftId: currentShift.id,
            cashierId: actor.id,
            customerId: prepared.customerId,
            status: TicketStatus.PAID,
            soldAt,
            subTotal: prepared.subTotal,
            discountAmount: prepared.discountAmount,
            totalAmount: prepared.totalAmount,
            paymentMethod,
            amountTendered: fromCents(prepared.cashCents),
            changeGiven: fromCents(prepared.changeCents),
            loyaltyPointsEarned: prepared.loyaltyPointsEarned,
            /*
             * Le solde de fidélité est **figé** sur la vente (`CDC v2.18`) :
             * le reçu réimprimé plus tard affichera donc **exactement** le
             * solde du jour de la vente.
             */
            loyaltyPointsBalanceAfter,
          };

          let saleId = "";

          if (source === null) {
            const created = await tx.sale.create({
              data: saleData,
              select: { id: true },
            });

            saleId = created.id;
          } else {
            /*
             * Les lignes du ticket sont **réécrites** : elles portent les
             * prix, remises et coûts **figés** au moment de la vente.
             */
            await tx.saleItem.deleteMany({
              where: { saleId: source.id },
            });

            const updated = await tx.sale.update({
              where: { id: source.id },
              data: saleData,
              select: { id: true },
            });

            saleId = updated.id;
          }

          /*
           * Le **stock** est consommé **avant** l'écriture des lignes : le
           * coût unitaire relevé par le moteur est ainsi **figé** sur la
           * ligne de vente (`RG-026`).
           */
          const unitCosts: Prisma.Decimal[] = [];

          for (const line of prepared.lines) {
            unitCosts.push(
              await consumeLineStock(
                tx,
                line,
                saleId,
                actor.id,
                invoiceNo,
              ),
            );
          }

          await tx.saleItem.createMany({
            data: prepared.lines.map((line, index) => ({
              saleId: saleId,
              productId: line.product.id,
              quantity: line.quantity,
              unitCost: unitCosts[index] ?? line.product.costPrice,
              unitPrice: line.unitPrice,
              isWholesale: line.isWholesale,
              detailPriceAuthorized: line.detailPriceAuthorized,
              discount: line.discount,
              totalPrice: line.total,
              note: line.note,
            })),
          });

          /*
           * Le **détail des paiements** est écrit ligne par ligne : chaque
           * paiement mobile conserve sa référence (`CTX-05`), et la somme des
           * lignes vaut **exactement** le total de la vente (`FCT-405`).
           */
          await tx.paymentDetail.createMany({
            data: paymentLines.map((line) => ({
              saleId: saleId,
              method: line.method,
              amount: fromCents(line.amountCents),
              reference: line.reference,
            })),
          });

          /*
           * La **dette de crédit** est ouverte dans la **même** transaction
           * (`A6`) : elle ne rapporte **rien** au tiroir ni aux flottants
           * (`RG-019`).
           */
          if (prepared.creditCents > 0 && creditCustomerId !== null) {
            await tx.debt.create({
              data: {
                customerId: creditCustomerId,
                saleId: saleId,
                totalAmount: fromCents(prepared.creditCents),
                paidAmount: fromCents(0),
                dueDate: dueDate ?? soldAt,
                status: "PENDING",
              },
              select: { id: true },
            });
          }

          /*
           * Les **flottants mobiles** sont incrémentés **séparément** des
           * espèces (`RG-025`, `A4`) : le crédit n'y touche rien (`RG-019`).
           */
          if (prepared.momoCents > 0 || prepared.orangeCents > 0) {
            await tx.shift.update({
              where: { id: currentShift.id },
              data: {
                ...(prepared.momoCents > 0
                  ? { momoFloat: { increment: fromCents(prepared.momoCents) } }
                  : {}),
                ...(prepared.orangeCents > 0
                  ? { orangeFloat: { increment: fromCents(prepared.orangeCents) } }
                  : {}),
              },
              select: { id: true },
            });
          }

          /*
           * La **trace** de la vente (`SEC-01`, `A12`) : elle est écrite dans
           * la **même** transaction que l'écriture métier — une trace
           * impossible annule l'opération entière.
           */
          await appendSaleAuditEntry(
            tx,
            actor.id,
            SALE_AUDIT_ACTIONS.VALIDATED,
            {
              saleId: saleId,
              invoiceNo,
              shiftId: currentShift.id,
              registerId: currentShift.registerId,
              registerName: currentShift.register.name,
              cashierName: actor.name,
              total: prepared.totalAmount.toFixed(2),
              paymentMethods: paymentLines.map((line) => line.method),
              credit:
                prepared.creditCents > 0
                  ? fromCents(prepared.creditCents).toFixed(2)
                  : null,
              customerId: prepared.customerId,
              loyaltyPointsEarned: prepared.loyaltyPointsEarned,
              lineCount: prepared.lines.length,
              occurredAt: soldAt.toISOString(),
            },
          );

          /*
           * Les **remises autorisées** et les **dérogations** sont tracées
           * avec leur motif signé et le nom du responsable (`SEC-01`,
           * `NFR-06`).
           */
          for (const line of prepared.linesRequiringAuthorization) {
            await appendSaleAuditEntry(
              tx,
              actor.id,
              SALE_AUDIT_ACTIONS.LINE_DISCOUNT_AUTHORIZED,
              {
                saleId: saleId,
                invoiceNo,
                shiftId: currentShift.id,
                cashierName: actor.name,
                productId: line.product.id,
                productName: line.product.name,
                quantity: line.quantity.toString(),
                discountAmount: line.discount.toFixed(2),
                reason: prepared.authorization?.reason ?? "",
                managerName: prepared.authorization?.managerName ?? "",
                occurredAt: soldAt.toISOString(),
              },
            );
          }

          if (prepared.ticketDiscountRequiresAuthorization) {
            await appendSaleAuditEntry(
              tx,
              actor.id,
              SALE_AUDIT_ACTIONS.TICKET_DISCOUNT_APPLIED,
              {
                saleId: saleId,
                invoiceNo,
                shiftId: currentShift.id,
                cashierName: actor.name,
                discountAmount: prepared.ticketDiscount.toFixed(2),
                reason: prepared.authorization?.reason ?? "",
                managerName: prepared.authorization?.managerName ?? "",
                occurredAt: soldAt.toISOString(),
              },
            );
          }

          for (const line of prepared.lines) {
            if (line.derogation === null) {
              continue;
            }

            await appendSaleAuditEntry(
              tx,
              actor.id,
              SALE_AUDIT_ACTIONS.LINE_DETAIL_PRICE_AUTHORIZED,
              {
                saleId: saleId,
                invoiceNo,
                shiftId: currentShift.id,
                cashierName: actor.name,
                productId: line.product.id,
                productName: line.product.name,
                quantity: line.quantity.toString(),
                unitPrice: line.unitPrice.toFixed(2),
                wholesalePrice: line.derogation.wholesaleUnitPrice,
                managerName: line.derogation.managerName,
                reason: line.derogation.reason,
                detailPriceAuthorized: true,
                occurredAt: soldAt.toISOString(),
              },
            );
          }

          return {
            saleId: saleId,
            invoiceNo,
            soldAt: soldAt.toISOString(),
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      const sale = await prisma.sale.findUnique({
        where: { id: written.saleId },
        select: {
          id: true,
          invoiceNo: true,
          soldAt: true,
          subTotal: true,
          discountAmount: true,
          totalAmount: true,
          amountTendered: true,
          changeGiven: true,
          paymentMethod: true,
          loyaltyPointsEarned: true,
          loyaltyPointsBalanceAfter: true,
          customerId: true,
          items: {
            orderBy: { id: "asc" },
            select: {
              productId: true,
              product: { select: { name: true } },
              quantity: true,
              unitPrice: true,
              discount: true,
              totalPrice: true,
              isWholesale: true,
              detailPriceAuthorized: true,
            },
          },
          payments: {
            orderBy: { id: "asc" },
            select: { method: true, amount: true, reference: true },
          },
          debt: {
            select: { customerId: true, totalAmount: true, dueDate: true },
          },
        },
      });

      if (sale === null) {
        return { ok: false, code: "unknown", data: null };
      }

      return {
        ok: true,
        code: null,
        data: {
          saleId: sale.id,
          invoiceNo: sale.invoiceNo,
          soldAt: (sale.soldAt ?? new Date()).toISOString(),
          subTotal: sale.subTotal.toFixed(2),
          discountAmount: sale.discountAmount.toFixed(2),
          totalAmount: sale.totalAmount.toFixed(2),
          amountTendered: sale.amountTendered.toFixed(2),
          changeGiven: sale.changeGiven.toFixed(2),
          paymentMethod: (sale.paymentMethod ?? paymentMethod) as SalePaymentMethod,
          loyaltyPointsEarned: sale.loyaltyPointsEarned,
          loyaltyPointsBalanceAfter: sale.loyaltyPointsBalanceAfter,
          customerId: sale.customerId,
          lines: sale.items.map((item) => ({
            productId: item.productId,
            name: item.product.name,
            quantityMilli: Math.round(item.quantity * 1000),
            unitPrice: item.unitPrice.toFixed(2),
            discountAmount: item.discount.toFixed(2),
            totalAmount: item.totalPrice.toFixed(2),
            isWholesale: item.isWholesale,
            detailPriceAuthorized: item.detailPriceAuthorized,
          })),
          payments: sale.payments.map((payment) => ({
            method: payment.method,
            amount: payment.amount.toFixed(2),
            reference: payment.reference,
          })),
          debt:
            sale.debt === null
              ? null
              : {
                  customerId: sale.debt.customerId,
                  amount: sale.debt.totalAmount.toFixed(2),
                  dueDate: formatIsoDate(sale.debt.dueDate),
                },
        },
      };
    } catch (error) {
      if (isRetryableConflict(error) && attempt < SALE_MAX_ATTEMPTS) {
        /*
         * Trace **technique** du mécanisme de reprise : le conflit
         * d'unicité est attendu en concurrence (deux ventes simultanées).
         * Aucun montant, aucun numéro de reçu n'y figure.
         */
        console.warn(
          `vente — conflit d'écriture, reprise (tentative ${String(attempt)})`,
        );
        await delay(SALE_RETRY_DELAY_MS * attempt);

        continue;
      }

      return { ok: false, code: mapSaleError(error), data: null };
    }
  }

  return { ok: false, code: "sale-conflict", data: null };
}
