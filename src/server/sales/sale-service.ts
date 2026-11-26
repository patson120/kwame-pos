import { MovementType, Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { isManagerAuthorizationThresholdExceeded } from "@/lib/manager-authorization";
import { CART_MAX_QUANTITY_MILLI, parseCents } from "@/lib/pos-cart";
import { formatIsoDate } from "@/lib/pos-credit";
import {
  computeLoyaltyConversion,
  POS_LOYALTY_DEFAULT_POINT_VALUE,
  type PosLoyaltyErrorCode,
} from "@/lib/pos-loyalty";
import {
  validatePaymentPlan,
  type CreditPlanContext,
  type PaymentEntryInput,
} from "@/lib/pos-payment";
import {
  computeLoyaltyPointsEarned,
  computeSalePaymentLines,
  resolveSalePaymentMethod,
  sumSalePaymentLines,
  type SaleErrorCode,
  type SaleLineInput,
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
import type { Capability } from "@/server/auth/capabilities";
import { redeemLoyaltyPointsInTransaction } from "@/server/customers/loyalty";
import { canConvertLoyaltyPoints } from "@/server/customers/guards";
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
import {
  appendSaleAuditEntry,
  OFFLINE_SALE_AUDIT_ACTIONS,
  SALE_AUDIT_ACTIONS,
  type SaleAuditRefusedLine,
} from "./sale-audit";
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
   * @param loyaltyConversionRefusal Cause du refus, lorsque le refus porte
   *        sur une **conversion de fidélité** (`C3`).
   * @param syncRefusal Cause **spécifique à la synchronisation hors ligne**,
   *        lorsque le refus en porte une (`FCT-903`, `D5`).
   */
  constructor(
    readonly code: SaleErrorCode,
    readonly loyaltyConversionRefusal: PosLoyaltyErrorCode | null = null,
    readonly syncRefusal: OfflineSyncRefusal | null = null,
  ) {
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
  /**
   * Permissions portées par la session (`D12`).
   *
   * Elles sont **relues côté serveur** : la conversion de fidélité exige
   * `checkout` **et** `discounts`. Le champ est **optionnel** : un appelant
   * qui n'en dispose pas ne peut déclencher **aucune** conversion.
   */
  readonly capabilities?: readonly Capability[];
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
  /**
   * Nombre de points de fidélité que le caissier souhaite **convertir** en
   * remise — `FCT-702`, `D2`.
   *
   * Ce n'est **pas** un montant : le serveur **recalcule** la remise à partir
   * du catalogue, du solde du client et de la valeur du point en vigueur
   * (`D2`). `null` ou `0` signifie « aucune conversion demandée ».
   */
  readonly loyaltyPointsToRedeem?: number | null;
  /**
   * Identifiant **local** de la vente hors-ligne — `FCT-903`, `D2`.
   *
   * Il est la **clé d'idempotence** de la synchronisation : le serveur
   * l'écrit sur la vente (`Sale.offlineLocalId`), et **reconnaît** une vente
   * déjà synchronisée au lieu d'en créer une seconde.
   *
   * Son absence signifie que la vente est **en ligne** : le comportement
   * est alors **strictement** celui d'aujourd'hui (`D16`).
   */
  readonly offlineLocalId?: string | null;
  /**
   * **Instant de la vente hors-ligne** (ISO 8601) — `FCT-903`, `D3`.
   *
   * Il est l'instant **du fait** (la vente a eu lieu à cet instant) : il est
   * écrit dans `Sale.soldAt`. L'horodatage **serveur** de l'enregistrement
   * reste dans `Sale.createdAt` : les deux faits sont distincts et **tous
   * deux** conservés.
   *
   * Le champ est ignoré si `offlineLocalId` est absent : une vente en ligne
   * n'a pas d'instant hors-ligne (`D16`).
   */
  readonly soldAt?: string | null;
}

/**
 * Cause d'un refus propre à la **synchronisation hors-ligne** — `FCT-903`.
 *
 * Ces causes complètent le code de refus applicatif : elles disent **pourquoi**
 * la vente hors-ligne n'a pas pu être enregistrée, sans jamais divulguer de
 * donnée technique.
 */
export type OfflineSyncRefusal =
  /** L'identifiant local est illisible : la vente ne peut pas être idempotente. */
  | "invalid-local-id"
  /** L'instant de la vente hors-ligne est illisible. */
  | "invalid-sold-at"
  /** Le plan de paiement comporte du **crédit** : aucune dette hors-ligne (`D12`). */
  | "credit-not-allowed-offline"
  /** Le plan de paiement comporte un mode **non espèces** : hors-ligne, espèces seules (`D12`). */
  | "payment-not-allowed-offline"
  /** L'instant de la vente est **hors** de la fenêtre du shift (`D9`). */
  | "shift-outside-window"
  /** Une ligne a été refusée : le stock a été modifié après la vente (`D4`). */
  | "stock-conflict"
  /** Le serveur a refusé la vente pour un motif métier ordinaire. */
  | "server-refused";

/**
 * Niveau de **stock serveur** d'un produit concerné par la synchronisation —
 * `FCT-903`, `D11`.
 *
 * Le client **realigne** son cache local sur ces valeurs : le stock local
 * suit donc le serveur, jamais l'inverse.
 */
export interface OfflineSyncStockLevel {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Stock **serveur** du produit, en unités. */
  readonly currentStock: number;
}

/**
 * Résultat de la **synchronisation** d'une vente hors-ligne — `FCT-903`,
 * `D2`, `D4`, `D5`, `D11`.
 *
 * Il n'est présent que si la vente portait un `offlineLocalId` : une vente
 * **en ligne** ne produit donc **aucun** information de synchronisation
 * (`D16`).
 */
export interface OfflineSyncInfo {
  /**
   * Sort de la synchronisation.
   *
   * - `synced` : la vente a été enregistrée ;
   * - `already-synced` : la vente existait déjà (elle est **renvoyée**) ;
   * - `partial` : la vente a été enregistrée **sans** les lignes refusées ;
   * - `refused` : la vente n'a pas été enregistrée.
   */
  readonly status: "synced" | "already-synced" | "partial" | "refused";
  /** Identifiant local de la vente hors-ligne — clé d'idempotence (`D2`). */
  readonly offlineLocalId: string;
  /** Numéro de reçu de la vente (`null` si la vente n'a pas été enregistrée). */
  readonly invoiceNo: string | null;
  /** Identifiant de la vente serveur (`null` si elle n'a pas été enregistrée). */
  readonly saleId: string | null;
  /** Instant de la vente **hors-ligne** (`D3`). */
  readonly soldAt: string | null;
  /** Montant **encaissé hors-ligne**, valorisé aux prix du serveur (`D5`). */
  readonly tenderedAmount: string | null;
  /** Montant **réellement enregistré** (`D5`). */
  readonly recordedAmount: string | null;
  /** **Écart** entre les deux montants (`D5`). */
  readonly differenceAmount: string | null;
  /** Lignes **refusées** (`D4`). */
  readonly refusedLines: readonly SaleAuditRefusedLine[];
  /** Niveaux de stock **serveur** des produits concernés (`D11`). */
  readonly stockLevels: readonly OfflineSyncStockLevel[];
  /** Cause du refus (`null` si la vente a été enregistrée). */
  readonly refusal: OfflineSyncRefusal | null;
}

/**
 * Résultat de la validation d'une vente.
 *
 * ## Le refus de conversion porte sa **cause** (`C3`)
 *
 * Quand le refus porte sur la **conversion de points de fidélité**, sa cause
 * (`insufficient-points`, `no-customer`…) l'accompagne : le caissier reçoit la
 * **vraie** raison du refus, et non un « règlement incomplet » trompeur.
 *
 * ## La synchronisation hors-ligne porte son **résultat** (`FCT-903`)
 *
 * Le champ `sync` n'est renseigné que pour une vente **hors-ligne** : il
 * porte le sort de la vente (`synced`, `already-synced`, `partial`,
 * `refused`), l'**écart** constaté et les **niveaux de stock serveur** (`D11`).
 *
 * @typeParam T Type de la charge utile renvoyée en cas de succès.
 */
export type SaleValidationResult<T> =
  | {
      readonly ok: true;
      readonly code: null;
      readonly data: T;
      readonly sync?: OfflineSyncInfo | null;
    }
  | {
      readonly ok: false;
      readonly code: SaleErrorCode;
      readonly data: null;
      /**
       * Cause du refus, lorsque le refus porte sur une **conversion de
       * fidélité** (`C3`).
       *
       * Elle est **absente** pour tous les autres refus : le champ est donc
       * renseigné **uniquement** quand le refus est un refus de conversion.
       */
      readonly loyaltyConversionRefusal?: PosLoyaltyErrorCode | null;
      /** Résultat de la synchronisation hors-ligne (`null` si hors contexte). */
      readonly sync?: OfflineSyncInfo | null;
    };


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
  /**
   * Remise totale du ticket **hors** conversion de fidélité (remises de ligne
   * + remise globale).
   *
   * La remise de fidélité s'y **ajoute** dans la transaction (`FCT-702`) : une
   * conversion **est** une remise.
   */
  readonly discountAmount: Prisma.Decimal;
  /** Remise de ligne cumulée, en centimes entiers. */
  readonly lineDiscountCents: number;
  /** Remise **globale** du ticket, en centimes entiers. */
  readonly ticketDiscountCents: number;
  /**
   * Total de la vente **avant** conversion de fidélité, en centimes entiers.
   *
   * C'est la base de la conversion : la remise de fidélité est bornée par ce
   * total (`D3`).
   */
  readonly totalCents: number;
  /** Total de la vente avant conversion, en montant `Decimal(12, 2)`. */
  readonly totalAmount: Prisma.Decimal;
  /** Remise **globale** du ticket. */
  readonly ticketDiscount: Prisma.Decimal;
  /** Contexte de **crédit** du plan (`null` si le plan n'est pas crédité). */
  readonly creditContext: CreditPlanContext | null;
  /** Client crédité (`null` si la vente n'est pas créditée). */
  readonly creditCustomerId: string | null;
  /** Date d'échéance du crédit (`AAAA-MM-JJ`). */
  readonly creditDueDate: string | null;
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
 * Conversion de fidélité **résolue** dans la transaction de la vente — `D5`.
 */
interface ResolvedLoyaltyConversion {
  /** Points **effectivement** consommés (`D3`). */
  readonly pointsRedeemed: number;
  /** Remise obtenue, en centimes entiers. */
  readonly discountCents: number;
  /** Solde du client **après** le débit (avant le gain de la vente). */
  readonly balanceAfterDebit: number | null;
  /**
   * `true` si l'acteur ne porte pas les permissions requises : la vente est
   * alors **refusée en entier** (`D12`).
   */
  readonly forbidden: boolean;
  /**
   * Cause du refus de la conversion (`null` si elle a été appliquée).
   *
   * Le refus est **fatal** (`C3`) : la vente est refusée en entier.
   */
  readonly refusal: PosLoyaltyErrorCode | null;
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
 * Motif admis pour l'identifiant local d'une vente hors-ligne — `D2`.
 *
 * L'identifiant est un **UUID** produit par le poste : il ne contient donc
 * que des caractères alphanumériques, un tiret et un tiret bas. Le motif borne
 * la clé d'idempotence : elle ne peut pas devenir un canal d'injection.
 */
const OFFLINE_LOCAL_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Tolérance d'horloge du poste, en millisecondes — `FCT-903`.
 *
 * Le poste peut avoir une horloge légèrement en avance : une vente ne peut
 * donc pas être datée dans un avenir lointain. La tolérance vaut **une
 * heure** — assez large pour une horloge mal réglée, assez étroite pour
 * qu'un instant forgé ne puisse pas être « postérieur » à toute écriture de
 * stock.
 */
const OFFLINE_CLOCK_SKEW_MS = 60 * 60 * 1000;

/**
 * Contexte de **synchronisation hors-ligne** résolu — `FCT-903`, `D2`, `D3`.
 */
type OfflineContext =
  /** La vente est **en ligne** : aucun contexte hors-ligne (`D16`). */
  | { readonly kind: "none" }
  /** Le contexte est **illisible** : la vente ne peut pas être synchronisée. */
  | {
      readonly kind: "invalid";
      readonly localId: string | null;
      readonly refusal: OfflineSyncRefusal;
    }
  /** Le contexte est valide : la vente est une synchronisation. */
  | { readonly kind: "offline"; readonly localId: string; readonly soldAt: Date };

/**
 * Résout le contexte de **synchronisation hors-ligne** — `FCT-903`, `D2`,
 * `D3`.
 *
 * ## Le chemin **en ligne** est **strictement** inchangé (`D16`)
 *
 * Sans `offlineLocalId`, aucun contexte hors-ligne n'existe : la vente est
 * traitée exactement comme avant, et le champ `soldAt` est **ignoré**.
 *
 * @param input Vente soumise à la validation.
 * @returns Le contexte hors-ligne résolu.
 */
function resolveOfflineContext(input: ValidateSaleInput): OfflineContext {
  const localId = (input.offlineLocalId ?? "").trim();

  if (localId === "") {
    return { kind: "none" };
  }

  if (!OFFLINE_LOCAL_ID_PATTERN.test(localId)) {
    return { kind: "invalid", localId: null, refusal: "invalid-local-id" };
  }

  const rawSoldAt = (input.soldAt ?? "").trim();

  if (rawSoldAt === "") {
    return { kind: "invalid", localId, refusal: "invalid-sold-at" };
  }

  const soldAt = new Date(rawSoldAt);

  if (Number.isNaN(soldAt.getTime())) {
    return { kind: "invalid", localId, refusal: "invalid-sold-at" };
  }

  if (soldAt.getTime() > Date.now() + OFFLINE_CLOCK_SKEW_MS) {
    return { kind: "invalid", localId, refusal: "invalid-sold-at" };
  }

  return { kind: "offline", localId, soldAt };
}

/**
 * Vérifie qu'un plan de paiement est acceptable pour une vente **hors
 * ligne** — `FCT-903`, `D12`.
 *
 * ## Pourquoi le serveur **refuse** ces plans
 *
 * Le crédit est refusé hors-ligne : une vente hors-ligne ne crée donc
 * **aucune dette** (`D12`, règle ⑧ du CDC v2.26). Les modes mobiles sont
 * refusés hors-ligne : le terminal MoMo / Orange Money est un terminal
 * **réseau**, et une vente hors-ligne est **encaissée en espèces**.
 *
 * @param input Vente soumise à la validation.
 * @returns La cause du refus, ou `null` si le plan est acceptable.
 */
function checkOfflineSalePlan(input: ValidateSaleInput): OfflineSyncRefusal | null {
  if (input.credit !== null && input.credit !== undefined) {
    return "credit-not-allowed-offline";
  }

  for (const entry of input.entries) {
    if (entry.method === "CREDIT") {
      return "credit-not-allowed-offline";
    }

    if (entry.method !== "CASH") {
      return "payment-not-allowed-offline";
    }
  }

  return null;
}

/**
 * Vérifie qu'un instant de vente est **compris dans la fenêtre** d'un shift —
 * `FCT-903`, `D9`.
 *
 * La fenêtre est `[openedAt, closedAt]` : une vente **hors ligne** dont le
 * shift a été **clos après** l'instant de la vente appartient donc à ce
 * shift — la vente a eu lieu pendant l'ouverture.
 *
 * @param soldAt Instant de la vente hors-ligne.
 * @param openedAt Ouverture du shift.
 * @param closedAt Clôture du shift (`null` si le shift est ouvert).
 * @returns `true` si l'instant est compris dans la fenêtre.
 */
function isWithinShiftWindow(
  soldAt: Date,
  openedAt: Date,
  closedAt: Date | null,
): boolean {
  if (soldAt.getTime() < openedAt.getTime()) {
    return false;
  }

  if (closedAt !== null && soldAt.getTime() > closedAt.getTime()) {
    return false;
  }

  return true;
}

/**
 * Recalcule une vente **préparée** sur les seules lignes **retenues** —
 * `FCT-903`, `D5`.
 *
 * ## Pourquoi le recalcul est **obligatoire**
 *
 * Une vente dont le total ne correspond pas à ses lignes est un **défaut
 * comptable** : le sous-total, la remise, le total, les lignes de paiement et
 * les lignes de vente sont donc **recalculés** sur les lignes retenues.
 *
 * La remise **globale** du ticket est **rebornée** au net des lignes
 * retenues : elle ne peut donc jamais rendre le total négatif (`FCT-308`).
 *
 * @param prepared Vente préparée.
 * @param refused Indices des lignes refusées.
 * @returns La vente préparée recalculée.
 */
function applyRefusedLines(
  prepared: PreparedSale,
  refused: ReadonlySet<number>,
): PreparedSale {
  if (refused.size === 0) {
    return prepared;
  }

  const lines = prepared.lines.filter((_, index) => !refused.has(index));

  const subTotalCents = lines.reduce(
    (total, line) => total + line.subTotalCents,
    0,
  );
  const lineDiscountCents = lines.reduce(
    (total, line) => total + line.discountCents,
    0,
  );
  const netLinesCents = subTotalCents - lineDiscountCents;
  const ticketDiscountCents = Math.min(
    prepared.ticketDiscountCents,
    netLinesCents,
  );
  const totalCents = netLinesCents - ticketDiscountCents;

  return {
    ...prepared,
    lines,
    subTotal: fromCents(subTotalCents),
    discountAmount: fromCents(lineDiscountCents + ticketDiscountCents),
    lineDiscountCents,
    ticketDiscountCents,
    totalCents,
    totalAmount: fromCents(totalCents),
    ticketDiscount: fromCents(ticketDiscountCents),
    linesRequiringAuthorization: prepared.linesRequiringAuthorization.filter(
      (line) => lines.includes(line),
    ),
  };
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

  /*
   * Le **plan de paiement** n'est **pas** validé ici : la conversion de
   * fidélité (`FCT-702`) réduit le total à payer, et le plan doit donc
   * couvrir le **total réduit** (`D6`). La validation du plan est donc
   * effectuée **dans** la transaction, après la conversion (`D5`).
   *
   * Les **points de fidélité** gagnés par la vente ne sont pas non plus
   * calculés ici : ils dépendent de la valeur du point **en vigueur** et du
   * montant des points convertis — deux valeurs connues **dans** la
   * transaction (`D2`, `D5`, `D7`).
   */
  return {
    ok: true,
    code: null,
    data: {
      lines: prepared,
      subTotal: fromCents(subTotalCents),
      discountAmount: fromCents(lineDiscountCents + ticketDiscountCents),
      lineDiscountCents,
      ticketDiscountCents,
      totalCents,
      totalAmount: fromCents(totalCents),
      ticketDiscount: fromCents(ticketDiscountCents),
      creditContext,
      creditCustomerId,
      creditDueDate,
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
 * Résout la **conversion des points de fidélité** — `FCT-702`, `D2`, `D3`,
 * `D5`, `D10`.
 *
 * ## Ce que fait la fonction
 *
 * 1. elle vérifie les **permissions** de l'acteur : la conversion exige
 *    `checkout` **et** `discounts** (`D12`) — un refus est **fatal**, la vente
 *    est alors refusée **en entier** ;
 * 2. elle **relu** le solde de points du client **dans** la transaction ;
 * 3. elle **relu** la valeur du point en vigueur — fournie par l'appelant,
 *    lue **avec le `tx` de la vente** (`D2`) ;
 * 4. elle **plafonne** la conversion au total du ticket (`D3`) ;
 * 5. elle **consomme** les points par le service `P4.1`
 *    (`redeemLoyaltyPointsInTransaction`), **avec le `tx` de la vente** :
 *    c'est le **seul** point d'entrée autorisé (`D5`).
 *
 * ## Les refus sont **fatals** (`D3`, `C3`)
 *
 * Une conversion **demandée** et **refusée** (solde nul, solde insuffisant,
 * valeur du point nulle, pas de client) **interrompt la vente** : elle est
 * refusée **en entier**, **avant toute écriture** — ni vente, ni paiement,
 * ni mouvement, ni trace d'audit, et le **solde du client reste inchangé**.
 *
 * ## Pourquoi le refus est **fatal** (`C3`)
 *
 * Le plan de paiement a été composé pour le **total réduit** : le caissier a
 * annoncé ce prix-là au client. Si la conversion était annulée en silence,
 * le serveur recalculerait le **total plein** — et le plan couvrirait peut-être
 * ce total plein : la vente serait alors encaissée au **prix plein**, sans
 * que personne ne soit informé. Le refus est donc **explicite** et **fatal** :
 * il porte un **code dédié** (`loyalty-conversion-refused`) et sa **cause**.
 *
 * Une vente **sans conversion demandée** n'est pas concernée : elle se
 * déroule **exactement** comme avant.
 *
 * @param tx Client de transaction Prisma — la transaction de la vente.
 * @param input Conversion demandée.
 * @returns La conversion résolue, ou son refus.
 */
async function resolveLoyaltyConversion(
  tx: Prisma.TransactionClient,
  input: {
    /** Client de la vente (`null` si la vente n'a pas de client). */
    readonly customerId: string | null;
    /** Points demandés par le caissier. */
    readonly requestedPoints: number;
    /** Total du ticket **avant** conversion, en centimes. */
    readonly ticketTotalCents: number;
    /** Valeur d'un point en vigueur, en FCFA. */
    readonly pointValue: number;
    /** Permissions de l'acteur. */
    readonly capabilities: readonly Capability[];
  },
): Promise<ResolvedLoyaltyConversion> {
  const requested = Number.isSafeInteger(input.requestedPoints)
    ? input.requestedPoints
    : 0;

  /* Aucune conversion demandée : rien à faire. */
  if (requested <= 0) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal: null,
    };
  }

  /*
   * La conversion produit une **remise** : elle est donc réservée à un profil
   * portant `checkout` **et** `discounts** (`D12`). Le refus est **fatal** :
   * la vente est refusée en entier, sans aucune écriture.
   */
  if (!canConvertLoyaltyPoints(input.capabilities)) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: true,
      refusal: null,
    };
  }

  const customerId = (input.customerId ?? "").trim();

  if (customerId === "") {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal: "no-customer",
    };
  }

  /* Le solde est **relu en base** (`D2`). */
  const customer = await tx.customer.findUnique({
    where: { id: customerId },
    select: { id: true, loyaltyPoints: true },
  });

  if (customer === null) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal: "no-customer",
    };
  }

  const resolution = computeLoyaltyConversion({
    customerId,
    requestedPoints: requested,
    customerPoints: customer.loyaltyPoints,
    pointValue: input.pointValue,
    ticketTotalCents: input.ticketTotalCents,
  });

  if (!resolution.ok) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal: resolution.code,
    };
  }

  /* Le ticket ne peut absorber aucun point : aucune remise n'est accordée. */
  if (resolution.data.points === 0) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal: null,
    };
  }

  /*
   * La **consommation** des points passe par le service de `P4.1`, **avec le
   * `tx` de la vente** (`D5`) : il n'existe **aucun** autre chemin de débit
   * (`C1`). Le service revérifie le solde **conditionnellement** : deux
   * conversions concurrentes ne peuvent donc pas partir du même solde.
   */
  const redemption = await redeemLoyaltyPointsInTransaction(tx, {
    customerId,
    points: resolution.data.points,
    pointValue: resolution.data.pointValue,
    capabilities: input.capabilities,
  });

  if (!redemption.ok) {
    return {
      pointsRedeemed: 0,
      discountCents: 0,
      balanceAfterDebit: null,
      forbidden: false,
      refusal:
        redemption.code === "not-found"
          ? "no-customer"
          : redemption.code === "insufficient-points"
            ? "insufficient-points"
            : redemption.code === "invalid-point-value"
              ? "invalid-point-value"
              : redemption.code === "invalid-points"
                ? "invalid-points"
                : null,
    };
  }

  return {
    pointsRedeemed: resolution.data.points,
    discountCents: redemption.discountCents,
    balanceAfterDebit: redemption.remainingPoints,
    forbidden: false,
    refusal: null,
  };
}

/**
 * Lit une vente **écrite** et la rend dans la forme du domaine — `FCT-406`.
 *
 * La lecture est faite **après** la transaction : la vente est donc
 * **déjà** écrite et **figée** (prix, remises, coûts, points).
 *
 * @param saleId Identifiant de la vente.
 * @param fallbackPaymentMethod Mode de paiement de repli (quand le champ de
 *        la vente est nul — cas d'un ticket repris, `CDC v2.11`).
 * @param loyaltyConversionAmount Remise obtenue par la conversion de
 *        fidélité — chaîne décimale exacte (`FCT-702`).
 * @returns La vente, ou `null` si elle est introuvable.
 */
async function readValidatedSale(
  saleId: string,
  fallbackPaymentMethod: SalePaymentMethod | null = null,
  loyaltyConversionAmount = "0.00",
): Promise<ValidatedSaleData | null> {
  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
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
      loyaltyPointsRedeemed: true,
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
    return null;
  }

  return {
    saleId: sale.id,
    invoiceNo: sale.invoiceNo,
    soldAt: (sale.soldAt ?? new Date()).toISOString(),
    subTotal: sale.subTotal.toFixed(2),
    discountAmount: sale.discountAmount.toFixed(2),
    totalAmount: sale.totalAmount.toFixed(2),
    amountTendered: sale.amountTendered.toFixed(2),
    changeGiven: sale.changeGiven.toFixed(2),
    paymentMethod: (sale.paymentMethod ??
      fallbackPaymentMethod ??
      "CASH") as SalePaymentMethod,
    loyaltyPointsEarned: sale.loyaltyPointsEarned,
    loyaltyPointsRedeemed: sale.loyaltyPointsRedeemed,
    loyaltyConversionAmount,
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
  };
}

/**
 * Lit les **niveaux de stock serveur** des produits concernés par une
 * synchronisation — `FCT-903`, `D11`.
 *
 * Le client **realigne** son cache local sur ces valeurs : le stock local
 * suit donc le serveur, jamais l'inverse (`RG-003`).
 *
 * @param productIds Identifiants des produits concernés.
 * @returns Les niveaux de stock serveur.
 */
async function readOfflineStockLevels(
  productIds: readonly string[],
): Promise<readonly OfflineSyncStockLevel[]> {
  const unique = [...new Set(productIds)];

  if (unique.length === 0) {
    return [];
  }

  const products = await prisma.product.findMany({
    where: { id: { in: unique } },
    select: { id: true, currentStock: true },
  });

  return products.map((product) => ({
    productId: product.id,
    currentStock: product.currentStock,
  }));
}

/**
 * Compose le résultat d'une synchronisation **refusée** — `FCT-903`, `D5`.
 *
 * @param localId Identifiant local de la vente hors-ligne.
 * @param refusal Cause du refus.
 * @returns Le résultat de synchronisation.
 */
function buildRefusedSyncInfo(
  localId: string,
  refusal: OfflineSyncRefusal,
): OfflineSyncInfo {
  return {
    status: "refused",
    offlineLocalId: localId,
    invoiceNo: null,
    saleId: null,
    soldAt: null,
    tenderedAmount: null,
    recordedAmount: null,
    differenceAmount: null,
    refusedLines: [],
    stockLevels: [],
    refusal,
  };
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
 * 4. la **conversion de fidélité** demandée est résolue dans la transaction :
 *    un refus est **fatal** et porte sa **cause** (`C3`) ;
 * 5. le plan de paiement est **validé** contre le total recalculé (`RG-011`,
 *    `FCT-405`) ;
 * 6. la vente, le stock, les paiements, la dette, la fidélité, les flottants
 *    et la trace d'audit sont écrits dans **une seule** transaction
 *    (`RG-001`, `A1`).
 *
 * ## La **synchronisation hors-ligne** (`FCT-903`)
 *
 * Une vente qui porte un `offlineLocalId` est une **synchronisation** :
 *
 * - la clé d'idempotence est **reconnue** : une vente déjà synchronisée est
 *   **renvoyée**, jamais dupliquée (`D2`) ;
 * - l'instant de la vente est celui du **fait** (`D3`) : il est écrit dans
 *   `Sale.soldAt`, et l'horodatage serveur reste dans `Sale.createdAt` ;
 * - le **conflit de stock** est tranché par le **fait le plus récent** : une
 *   ligne dont le stock a été modifié après l'instant de la vente est
 *   **refusée** (`D4`) ;
 * - la vente est alors enregistrée **partiellement**, et l'**écart** est
 *   **explicitement** rapporté et tracé (`D5`) ;
 * - un shift **clos après** l'instant de la vente **reste** le shift de la
 *   vente (`D9`).
 *
 * Sans `offlineLocalId`, le chemin est **strictement** celui d'aujourd'hui
 * (`D16`).
 *
 * @param actor Auteur de la vente (résolu depuis la session).
 * @param input Vente soumise à la validation.
 * @returns La vente validée, ou le code de refus.
 */
export async function validatePosSale(
  actor: SaleActor,
  input: ValidateSaleInput,
): Promise<SaleValidationResult<ValidatedSaleData>> {
  const offline = resolveOfflineContext(input);

  if (offline.kind === "invalid") {
    return {
      ok: false,
      code: "unknown",
      data: null,
      ...(offline.localId === null
        ? {}
        : { sync: buildRefusedSyncInfo(offline.localId, offline.refusal) }),
    };
  }

  const offlineContext = offline.kind === "offline" ? offline : null;

  if (offlineContext !== null) {
    /*
     * Hors-ligne, le plan est **en espèces seul** et **sans dette**
     * (`D12`) : le serveur le vérifie lui-même, et ne se fie pas au poste.
     */
    const planRefusal = checkOfflineSalePlan(input);

    if (planRefusal !== null) {
      return {
        ok: false,
        code: "unknown",
        data: null,
        sync: buildRefusedSyncInfo(offlineContext.localId, planRefusal),
      };
    }
  }

  const shift = await prisma.shift.findUnique({
    where: { id: input.shiftId },
    select: { id: true, registerId: true, openedAt: true, closedAt: true },
  });

  if (shift === null) {
    return { ok: false, code: "shift-closed", data: null };
  }

  if (shift.closedAt !== null) {
    /*
     * Un shift **clos** ne peut porter une vente **en ligne** (`RG-020`).
     * Une vente **hors-ligne** peut en revanche lui être rattachée : si
     * l'instant de la vente est compris dans la fenêtre du shift, la vente a
     * eu lieu pendant l'ouverture (`D9`).
     */
    const withinWindow =
      offlineContext !== null &&
      isWithinShiftWindow(offlineContext.soldAt, shift.openedAt, shift.closedAt);

    if (!withinWindow) {
      return {
        ok: false,
        code: "shift-closed",
        data: null,
        ...(offlineContext === null
          ? {}
          : {
              sync: buildRefusedSyncInfo(
                offlineContext.localId,
                "shift-outside-window",
              ),
            }),
      };
    }
  }

  const preparation = await prepareSale(input, shift);

  if (!preparation.ok) {
    return {
      ok: false,
      code: preparation.code,
      data: null,
      ...(offlineContext === null
        ? {}
        : {
            sync: buildRefusedSyncInfo(
              offlineContext.localId,
              "server-refused",
            ),
          }),
    };
  }

  const prepared = preparation.data;

  const creditCustomerId = prepared.creditCustomerId;
  const dueDate =
    prepared.creditDueDate === null ? null : toDueDate(prepared.creditDueDate);

  for (let attempt = 1; attempt <= SALE_MAX_ATTEMPTS; attempt += 1) {
    try {
      const written = await prisma.$transaction(
        async (tx) => {
          /*
           * La **clé d'idempotence** est relue **dans** la transaction
           * (`D2`) : une vente déjà synchronisée est **renvoyée**, et aucune
           * seconde vente n'est créée. L'unicité est **garantie par la base**
           * (`Sale.offlineLocalId` est `UNIQUE`) : cette lecture est donc une
           * **optimisation**, jamais la seule protection — une course
           * resterait refusée par l'index unique, puis rejouée, puis
           * reconnue.
           */
          if (offlineContext !== null) {
            const existing = await tx.sale.findUnique({
              where: { offlineLocalId: offlineContext.localId },
              select: { id: true },
            });

            if (existing !== null) {
              return {
                kind: "already-synced" as const,
                saleId: existing.id,
              };
            }
          }

          /*
           * Le shift est **relu** dans la transaction : une caisse clôturée
           * entre la préparation et l'écriture annule la vente (`RG-020`).
           */
          const currentShift = await tx.shift.findUnique({
            where: { id: shift.id },
            select: {
              id: true,
              registerId: true,
              openedAt: true,
              closedAt: true,
              register: { select: { name: true } },
            },
          });

          if (currentShift === null) {
            throw new SaleOperationError("shift-closed");
          }

          if (currentShift.closedAt !== null) {
            /*
             * Un shift **clos après** l'instant de la vente hors-ligne
             * **porte** la vente : elle a eu lieu pendant l'ouverture (`D9`).
             */
            const withinWindow =
              offlineContext !== null &&
              isWithinShiftWindow(
                offlineContext.soldAt,
                currentShift.openedAt,
                currentShift.closedAt,
              );

            if (!withinWindow) {
              throw new SaleOperationError(
                "shift-closed",
                null,
                "shift-outside-window",
              );
            }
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

          /*
           * Le **conflit de stock** est tranché par le **fait le plus
           * récent** (`D4`, `RG-003`) : une ligne dont le stock a été modifié
           * **après** l'instant de la vente hors-ligne est **refusée**.
           *
           * La lecture est faite **avant** toute écriture : les mouvements
           * produits par **cette** vente ne peuvent donc pas la perturber.
           */
          let refusedIndices = new Set<number>();
          let refusedLines: SaleAuditRefusedLine[] = [];

          if (offlineContext !== null) {
            const productIds = [
              ...new Set(prepared.lines.map((line) => line.product.id)),
            ];

            const movements = await tx.stockMovement.findMany({
              where: {
                productId: { in: productIds },
                createdAt: { gt: offlineContext.soldAt },
              },
              select: {
                productId: true,
                createdAt: true,
                sale: { select: { offlineLocalId: true, soldAt: true } },
              },
            });

            const conflictingProducts = new Set<string>();

            for (const movement of movements) {
              /*
               * Un mouvement produit par la synchronisation d'une vente
               * hors-ligne **antérieure** n'est **pas** un conflit : son
               * instant d'écriture est celui de la **synchronisation**, pas
               * celui du **fait**. Les faits hors-ligne sont poussés dans
               * l'ordre chronologique (`D7`) : ils ne se contredisent donc
               * pas entre eux.
               */
              const origin = movement.sale;

              if (
                origin !== null &&
                origin.offlineLocalId !== null &&
                origin.soldAt !== null &&
                origin.soldAt.getTime() <= offlineContext.soldAt.getTime()
              ) {
                continue;
              }

              conflictingProducts.add(movement.productId);
            }

            refusedIndices = new Set<number>();
            refusedLines = [];

            prepared.lines.forEach((line, index) => {
              if (!conflictingProducts.has(line.product.id)) {
                return;
              }

              refusedIndices.add(index);
              refusedLines.push({
                productId: line.product.id,
                productName: line.product.name,
                quantity: line.quantity.toString(),
                unitPrice: line.unitPrice.toFixed(2),
                totalAmount: line.total.toFixed(2),
                reason: "stock-conflict",
              });
            });

            /*
             * **Toutes** les lignes sont refusées : la vente ne peut pas
             * être enregistrée — une vente sans ligne n'est pas une vente.
             * Le refus est **explicite** (`D4`, `D15`).
             */
            if (
              refusedIndices.size > 0 &&
              refusedIndices.size === prepared.lines.length
            ) {
              throw new SaleOperationError(
                "stock-unavailable",
                null,
                "stock-conflict",
              );
            }
          }

          /*
           * La vente **effective** ne porte que les lignes **retenues** :
           * sous-total, remise, total et lignes de paiement sont donc
           * **recalculés** sur ces lignes (`D5`).
           */
          const effective = applyRefusedLines(prepared, refusedIndices);

          const invoiceNo = await allocateReceiptInvoiceNo(
            tx,
            ticketBusinessDayKey(new Date()),
          );

          /*
           * L'instant de la vente est celui du **fait** : pour une vente
           * **hors-ligne**, c'est l'instant du poste (`D3`). L'horodatage
           * **serveur** de l'enregistrement reste dans `Sale.createdAt` : les
           * deux faits sont distincts et **tous deux** conservés.
           */
          const soldAt = offlineContext?.soldAt ?? new Date();

          /*
           * La **valeur du point en vigueur** est lue **dans** la
           * transaction (`D2`) : elle est donc celle du **moment de la
           * vente**, et non celle qu'un client antérieur aurait pu lire.
           */
          const settings = await tx.shopSettings.findFirst({
            select: { loyaltyPointValue: true },
          });

          const pointValue =
            settings === null
              ? POS_LOYALTY_DEFAULT_POINT_VALUE
              : settings.loyaltyPointValue;

          /*
           * La **conversion de fidélité** est résolue **dans** la
           * transaction (`D5`) : le débit des points, la remise et le total
           * réduit sont donc écrits — ou annulés — **ensemble** (`RG-001`).
           */
          const conversion = await resolveLoyaltyConversion(tx, {
            customerId: prepared.customerId,
            requestedPoints: input.loyaltyPointsToRedeem ?? 0,
            ticketTotalCents: effective.totalCents,
            pointValue,
            capabilities: actor.capabilities ?? [],
          });

          if (conversion.forbidden) {
            /*
             * L'acteur ne porte pas `checkout` **et** `discounts` : la vente
             * est **refusée en entier** (`D12`). Aucune écriture ne subsiste.
             */
            throw new SaleOperationError("loyalty-conversion-forbidden");
          }

          if (conversion.refusal !== null) {
            /*
             * La conversion **demandée** a été **refusée** : la vente est
             * **refusée en entier** (`C3`). La cause accompagne le refus —
             * le caissier sait ainsi pourquoi la vente n'est pas encaissée,
             * et le ticket n'est **jamais** encaissé au total **plein** après
             * l'annulation de la conversion qu'il avait annoncée.
             *
             * L'exception est levée **dans** la transaction : son fait annule
             * **toute** écriture (`RG-001`) — ni vente, ni paiement, ni
             * mouvement, ni trace d'audit ; le solde du client est inchangé.
             */
            throw new SaleOperationError(
              "loyalty-conversion-refused",
              conversion.refusal,
            );
          }

          const totalCents = effective.totalCents - conversion.discountCents;

          /*
           * Le **plan de paiement** est validé **après** la conversion : il
           * doit couvrir le **total réduit** (`D6`). Aucun montant transmis
           * par le client n'est accepté : le serveur compare le plan au
           * total qu'il a lui-même calculé (`A2`).
           *
           * Le nombre de lignes est celui des lignes **retenues** : une vente
           * dont toutes les lignes ont été refusées n'est pas une vente
           * (`D5`).
           */
          const validation = validatePaymentPlan({
            entries: input.entries,
            totalCents,
            lineCount: effective.lines.length,
            credit: prepared.creditContext,
          });

          if (!validation.ok) {
            throw new SaleOperationError(validation.code);
          }

          const plan = validation.data;
          const paymentMethod = resolveSalePaymentMethod(plan.entries);

          if (paymentMethod === null) {
            throw new SaleOperationError("no-payment");
          }

          /*
           * Les **lignes de paiement nettes** — celles qui seront écrites en
           * `PaymentDetail[]` : la monnaie rendue y est **déduite** des
           * espèces, de sorte que leur somme vaut **exactement** le total de
           * la vente (`FCT-405`, `A7`).
           */
          const paymentLines = computeSalePaymentLines(
            plan.entries,
            plan.changeCents,
          );

          /*
           * Les **points de fidélité** sont crédités sur la **valeur réglée**
           * : l'argent encaissé (espèces + MoMo + Orange Money, montants
           * nets) **plus** les points convertis ; le crédit en est **exclu**
           * (`D7`, `RG-019`).
           */
          const collectedCents = sumSalePaymentLines(
            paymentLines.filter((line) => line.method !== "CREDIT"),
          );

          const loyaltyPointsEarned = computeLoyaltyPointsEarned({
            collectedCents,
            redeemedPointsCents: conversion.discountCents,
            pointValueCents: pointValue * 100,
            customerId: prepared.customerId,
          });

          if (plan.creditCents > 0 && (creditCustomerId === null || dueDate === null)) {
            throw new SaleOperationError("credit-customer-required");
          }

          /*
           * Les **points de fidélité** sont crédités au client de la vente
           * (`FCT-702`, `A7`), et le **solde obtenu** est **figé sur la
           * vente** (`CDC v2.18`, `CDC v2.21`).
           *
           * ## Le solde figé vient de la **même** écriture
           *
           * Le solde figé est celui **retourné par l'unique incrément** du
           * client : il vaut donc, par construction, le solde du client
           * **après** le débit de la conversion **plus** les points gagnés
           * par la vente. Il ne peut pas diverger du solde réellement obtenu
           * — même si une autre vente du même client est encaissée entre la
           * préparation et l'écriture.
           *
           * Le champ reste **nul** tant que la vente ne produit **aucun**
           * point et ne consomme **aucun** point (pas de client) : la ligne
           * de fidélité n'est de toute façon imprimée que si des points ont
           * été gagnés.
           */
          let loyaltyPointsBalanceAfter: number | null =
            conversion.balanceAfterDebit;

          if (prepared.customerId !== null && loyaltyPointsEarned > 0) {
            const credited = await tx.customer.update({
              where: { id: prepared.customerId },
              data: {
                loyaltyPoints: { increment: loyaltyPointsEarned },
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
            /*
             * La **clé d'idempotence** de la synchronisation est **figée** sur
             * la vente (`D2`) : elle est nulle pour une vente **en ligne**.
             */
            offlineLocalId: offlineContext?.localId ?? null,
            subTotal: effective.subTotal,
            /*
             * La remise totale **inclut** la conversion de fidélité : une
             * conversion **est** une remise (`CDC v2.21`).
             */
            discountAmount: fromCents(
              effective.lineDiscountCents +
                effective.ticketDiscountCents +
                conversion.discountCents,
            ),
            totalAmount: fromCents(totalCents),
            paymentMethod,
            amountTendered: fromCents(plan.cashCents),
            changeGiven: fromCents(plan.changeCents),
            loyaltyPointsEarned,
            /*
             * Les points **consommés** par la conversion sont **figés** sur la
             * vente (`CDC v2.21`) : un reçu réimprimé affiche donc exactement
             * le nombre de points consommés le jour de la vente.
             */
            loyaltyPointsRedeemed: conversion.pointsRedeemed,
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

          for (const line of effective.lines) {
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
            data: effective.lines.map((line, index) => ({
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
          if (plan.creditCents > 0 && creditCustomerId !== null) {
            await tx.debt.create({
              data: {
                customerId: creditCustomerId,
                saleId: saleId,
                totalAmount: fromCents(plan.creditCents),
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
          if (plan.momoCents > 0 || plan.orangeCents > 0) {
            await tx.shift.update({
              where: { id: currentShift.id },
              data: {
                ...(plan.momoCents > 0
                  ? { momoFloat: { increment: fromCents(plan.momoCents) } }
                  : {}),
                ...(plan.orangeCents > 0
                  ? { orangeFloat: { increment: fromCents(plan.orangeCents) } }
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
              total: fromCents(totalCents).toFixed(2),
              paymentMethods: paymentLines.map((line) => line.method),
              credit:
                plan.creditCents > 0
                  ? fromCents(plan.creditCents).toFixed(2)
                  : null,
              customerId: prepared.customerId,
              loyaltyPointsEarned,
              lineCount: effective.lines.length,
              occurredAt: soldAt.toISOString(),
            },
          );

          /*
           * L'**écart** de la synchronisation est **tracé** (`FCT-903`,
           * `D5`, `SEC-01`) : la vente est enregistrée **partiellement**, et
           * la différence entre le montant encaissé hors-ligne et le montant
           * réellement enregistré est **explicite** — jamais absorbée en
           * silence.
           *
           * Le montant **encaissé hors-ligne** est valorisé aux **prix du
           * serveur** : le poste hors-ligne n'est pas maître des prix (`D10`),
           * et l'écart annoncé au caissier doit donc reposer sur la même
           * base que la vente enregistrée.
           */
          if (offlineContext !== null && refusedLines.length > 0) {
            await appendSaleAuditEntry(
              tx,
              actor.id,
              OFFLINE_SALE_AUDIT_ACTIONS.PARTIAL,
              {
                saleId: saleId,
                invoiceNo,
                shiftId: currentShift.id,
                cashierName: actor.name,
                localId: offlineContext.localId,
                tenderedAmount: fromCents(prepared.totalCents).toFixed(2),
                recordedAmount: fromCents(totalCents).toFixed(2),
                differenceAmount: fromCents(
                  prepared.totalCents - totalCents,
                ).toFixed(2),
                refusedLines,
                occurredAt: soldAt.toISOString(),
              },
            );
          }

          /*
           * La **conversion de fidélité** est tracée (`FCT-702`, `D4`) :
           * l'action `LOYALTY_CONVERSION_APPLIED` est écrite dans la **même**
           * transaction que la vente. Elle est **exemptée** de la validation
           * du PIN Manager (`RG-009`) — les points sont un avantage **déjà
           * acquis** par le client — mais elle n'est **jamais** silencieuse.
           */
          if (conversion.pointsRedeemed > 0) {
            await appendSaleAuditEntry(
              tx,
              actor.id,
              SALE_AUDIT_ACTIONS.LOYALTY_CONVERSION_APPLIED,
              {
                saleId: saleId,
                invoiceNo,
                shiftId: currentShift.id,
                cashierName: actor.name,
                customerId: prepared.customerId,
                loyaltyPointsRedeemed: conversion.pointsRedeemed,
                loyaltyConversionAmount: fromCents(
                  conversion.discountCents,
                ).toFixed(2),
                ...(loyaltyPointsBalanceAfter === null
                  ? {}
                  : { loyaltyPointsBalanceAfter }),
                occurredAt: soldAt.toISOString(),
              },
            );
          }

          /*
           * Les **remises autorisées** et les **dérogations** sont tracées
           * avec leur motif signé et le nom du responsable (`SEC-01`,
           * `NFR-06`).
           */
          for (const line of effective.linesRequiringAuthorization) {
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

          for (const line of effective.lines) {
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
            kind: "written" as const,
            saleId: saleId,
            invoiceNo,
            soldAt: soldAt.toISOString(),
            paymentMethod,
            loyaltyPointsRedeemed: conversion.pointsRedeemed,
            loyaltyConversionAmount: fromCents(
              conversion.discountCents,
            ).toFixed(2),
            offlineTenderedCents:
              offlineContext === null ? null : prepared.totalCents,
            offlineRecordedCents: offlineContext === null ? null : totalCents,
            refusedLines,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      if (written.kind === "already-synced") {
        /*
         * La vente existait **déjà** (`D2`) : elle est **renvoyée**, jamais
         * dupliquée. Aucune écriture n'a été produite par cette poussée.
         */
        const existing = await readValidatedSale(written.saleId);

        if (existing === null) {
          return { ok: false, code: "unknown", data: null };
        }

        return {
          ok: true,
          code: null,
          data: existing,
          ...(offlineContext === null
            ? {}
            : {
                sync: {
                  status: "already-synced" as const,
                  offlineLocalId: offlineContext.localId,
                  invoiceNo: existing.invoiceNo,
                  saleId: existing.saleId,
                  soldAt: existing.soldAt,
                  tenderedAmount: null,
                  recordedAmount: existing.totalAmount,
                  differenceAmount: "0.00",
                  refusedLines: [],
                  stockLevels: await readOfflineStockLevels(
                    input.lines.map((line) => line.productId),
                  ),
                  refusal: null,
                },
              }),
        };
      }

      const sale = await readValidatedSale(
        written.saleId,
        written.paymentMethod,
        written.loyaltyConversionAmount,
      );

      if (sale === null) {
        return { ok: false, code: "unknown", data: null };
      }

      return {
        ok: true,
        code: null,
        data: sale,
        ...(offlineContext === null
          ? {}
          : {
              sync: {
                status:
                  written.refusedLines.length > 0
                    ? ("partial" as const)
                    : ("synced" as const),
                offlineLocalId: offlineContext.localId,
                invoiceNo: written.invoiceNo,
                saleId: written.saleId,
                soldAt: written.soldAt,
                tenderedAmount:
                  written.offlineTenderedCents === null
                    ? null
                    : fromCents(written.offlineTenderedCents).toFixed(2),
                recordedAmount:
                  written.offlineRecordedCents === null
                    ? null
                    : fromCents(written.offlineRecordedCents).toFixed(2),
                differenceAmount:
                  written.offlineTenderedCents === null ||
                  written.offlineRecordedCents === null
                    ? null
                    : fromCents(
                        written.offlineTenderedCents -
                          written.offlineRecordedCents,
                      ).toFixed(2),
                refusedLines: written.refusedLines,
                stockLevels: await readOfflineStockLevels(
                  input.lines.map((line) => line.productId),
                ),
                refusal: null,
              },
            }),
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

      const syncRefusal =
        error instanceof SaleOperationError ? error.syncRefusal : null;

      return {
        ok: false,
        code: mapSaleError(error),
        data: null,
        /*
         * La **cause** du refus de conversion accompagne le refus (`C3`) :
         * elle atteint le caissier, qui n'a donc pas à deviner la cause d'un
         * refus qui n'est pas un refus de paiement.
         */
        ...(error instanceof SaleOperationError &&
        error.loyaltyConversionRefusal !== null
          ? { loyaltyConversionRefusal: error.loyaltyConversionRefusal }
          : {}),
        /*
         * Le refus de **synchronisation** porte sa cause propre (`FCT-903`,
         * `D4`, `D9`) : le poste sait donc pourquoi la vente n'a pas été
         * enregistrée, et peut la **rejouer** ou l'arrêter définitivement.
         */
        ...(offlineContext === null
          ? {}
          : {
              sync: buildRefusedSyncInfo(
                offlineContext.localId,
                syncRefusal ?? "server-refused",
              ),
            }),
      };
    }
  }

  return { ok: false, code: "sale-conflict", data: null };
}
