import { Prisma, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/db";
import { isManagerAuthorizationThresholdExceeded } from "@/lib/manager-authorization";
import { CART_MAX_QUANTITY_MILLI } from "@/lib/pos-cart";
import {
  checkTicketDiscount,
  computeTicketLineAmounts,
  formatTicketInvoiceNo,
  mergeTicketNames,
  parseTicketInvoiceSequence,
  priceTicketLine,
  TICKET_AUDIT_ACTIONS,
  TICKET_MAX_NOTE_LENGTH,
  TICKET_INVOICE_SEQUENCE_DIGITS,
  TICKET_MAX_SEQUENCE,
  TICKET_SUSPENDED_INVOICE_PREFIX,
  ticketBusinessDayBounds,
  ticketBusinessDayKey,
  validateTicketName,
  type MergePreview,
  type MergePreviewLine,
  type ResumedTicket,
  type SuspendedAppliedLine,
  type SuspendedTicketLine,
  type SuspendedTicketSummary,
  type TicketActionResult,
  type TicketErrorCode,
  type TicketLineAmounts,
  type TicketLineInput,
  type TicketManagerAuthorization,
  type TicketSuspendPreview,
  type TicketSuspendResult,
} from "@/lib/pos-ticket";
import {
  isWholesaleIndicatorCoherent,
  toWholesaleMinQtyMilli,
} from "@/lib/pos-wholesale";
import type { Capability } from "@/server/auth/capabilities";

import {
  readDerogationTraces,
  type DerogationTrace,
} from "./derogation-trace";
import {
  readManagerAuthorizationSecret,
  verifyManagerAuthorizations,
  type ManagerAuthorizationGrant,
} from "./manager-authorization";
import { appendTicketAuditEntry } from "./ticket-audit";

/**
 * Service des **tickets suspendus** du terminal POS — `FCT-307`, `RG-013`,
 * `RG-020`, `RG-026`, `SEC-01`, et les décisions d'architecture `AD-18`,
 * `AD-19`, `AD-20`, `AD-21`.
 *
 * ## Une transaction par opération (`AD-20`)
 *
 * | Opération | Écritures dans la transaction |
 * | :--- | :--- |
 * | suspension | `Sale` (`OPEN`) + `SaleItem[]` + `AuditLog` |
 * | reprise | `AuditLog` (le panier est reconstruit **côté client**) |
 * | fusion | `SaleItem[]` ( regroupées) + `Sale` (totaux) + `AuditLog` |
 * | suppression | `Sale` (supprimée) + `AuditLog` |
 *
 * Une opération dont l'entrée de journal échouerait serait **annulée** : la
 * trace et l'écriture métier sont indissociables (`SEC-01`).
 *
 * ## Le serveur est l'autorité du **prix** (`AD-17.2`)
 *
 * Le client transmet les **données** du panier (produit, quantité, remise
 * effective, note) — **jamais** les prix. Le serveur relit le catalogue et
 * applique la règle `RG-008` : au-dessus du seuil de gros, c'est le **prix de
 * gros** qui est enregistré, quelle que soit la valeur transmise par le
 * client.
 *
 * ## Les montants sont calculés à partir des **milli-unités** (`AD-19`)
 *
 * `SaleItem.quantity` est un `Float` (§12) : la quantité y est stockée sous
 * forme binaire (`1.5` est exact, `0.1` ne l'est pas). Les **montants** ne
 * sont donc **jamais** recalculés à partir de cette valeur : ils sont calculés
 * à partir des **milli-unités entières** transmises, puis arrondis au centime
 * (arrondi commercial). Les montants sont donc exacts malgré la
 * représentation binaire du `Float`.
 *
 * ## Le numéro de ticket est **attribué**, jamais calculé (`AD-18.2`)
 *
 * Un `count(tickets du jour) + 1` est **invalide en concurrence** : deux
 * caisses qui suspendent au même instant obtiendraient le même numéro. Le
 * numéro est donc attribué par **tentative**, avec **reprise sur conflit
 * d'unicité** (`P2002`) : chaque reprise repart dans une **transaction
 * neuve**, et le rang du jour est relu. L'unicité est garantie par l'**index
 * unique** de `Sale.invoiceNo`, jamais par un calcul.
 *
 * ## Les trois corrections de la seconde passe (`D1`, `D2`, `D3`)
 *
 * | Correction | Garantie |
 * | :--- | :--- |
 * | `D1` | le prix **appliqué** est connu **avant** la confirmation : la prévisualisation et la suspension passent par la **même** fonction pure (`priceTicketLine`) |
 * | `D2` | le total fusionné ne peut **jamais** dépasser la somme des deux totaux : l'invariant est **vérifié côté serveur**, en centimes entiers, **avant** toute écriture |
 * | `D3` | le droit de suppression suit le **shift**, pas la personne : un ticket du shift courant est supprimable par tout caissier de la caisse |
 */

/** Nombre maximal de tentatives d'attribution du numéro de ticket. */
const TICKET_NUMBER_MAX_ATTEMPTS = 5;

/** Attente (ms) avant une nouvelle tentative d'attribution du numéro. */
const TICKET_NUMBER_RETRY_DELAY_MS = 15;

/** Nombre maximal de tickets listés par la liste « Tickets (N) ». */
const TICKET_LIST_LIMIT = 100;

/** Auteur d'une opération sur les tickets. */
export interface TicketActor {
  /** Identifiant interne de l'utilisateur authentifié. */
  readonly id: string;
  /** Nom affiché de l'utilisateur authentifié. */
  readonly name: string;
  /**
   * Permissions portées par la session — `FCT-116`.
   *
   * Elles sont lues **jamais** par le client : la suppression d'un ticket
   * d'un shift **clôturé** est réservée à un porteur de `management`
   * (correction `D3`).
   */
  readonly capabilities: readonly Capability[];
}

/** Entrée d'une **suspension** de ticket — `FCT-307`. */
export interface SuspendTicketInput {
  /** Shift courant (`RG-020`). */
  readonly shiftId: string;
  /** Nom du ticket — **obligatoire** (`FCT-307`). */
  readonly ticketName: string;
  /** Client associé (`null` si aucun) — `RG-013`. */
  readonly customerId: string | null;
  /**
   * Ticket **repris** dont la suspension remplace le contenu (`null` si le
   * panier a été composé normalement) — `AD-18.4`.
   */
  readonly sourceSaleId: string | null;
  /** Lignes du panier à suspendre. */
  readonly lines: readonly TicketLineInput[];
  /**
   * Remise **globale** du ticket, en **centimes entiers** — `FCT-308`.
   *
   * Elle s'applique **après** les remises de ligne et elle est **bornée** au
   * total : le serveur la ramène lui-même à ce plafond, le client ne peut
   * donc pas imposer un total négatif.
   */
  readonly ticketDiscountCents?: number;
  /**
   * Autorisations du **PIN Manager** présentées pour les remises qui
   * dépassent le seuil de `RG-009` — `A1`.
   *
   * Elles sont **vérifiées côté serveur** (signature, périmètre, expiration,
   * usage unique) : une autorisation absente, forgée ou expirée est refusée.
   */
  readonly managerAuthorizations?: readonly TicketManagerAuthorization[];
}

/**
 * Erreur métier du module tickets, porteuse d'un code applicatif.
 */
class TicketOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: TicketErrorCode) {
    super(code);
    this.name = "TicketOperationError";
  }
}

/**
 * Produit lu pour la tarification d'une ligne.
 */
type TicketProductRow = Prisma.ProductGetPayload<{
  select: {
    id: true;
    name: true;
    unit: true;
    barcode: true;
    costPrice: true;
    sellPrice: true;
    wholesalePrice: true;
    wholesaleMinQty: true;
  };
}>;

/**
 * Ligne préparée pour l'écriture — montants **exacts**.
 */
interface PreparedLine {
  /** Produit de la ligne. */
  readonly product: TicketProductRow;
  /** Quantité demandée, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /** Quantité stockée (`Float`, §12). */
  readonly quantity: number;
  /** Coût unitaire **figé** (`RG-026`). */
  readonly unitCost: Prisma.Decimal;
  /** Prix unitaire **appliqué** (`RG-008`). */
  readonly unitPrice: Prisma.Decimal;
  /**
   * Indicateur « prix de gros » **figé** (`CDC v2.10`).
   *
   * Il vaut `true` **si et seulement si** le prix appliqué est le prix de
   * gros : l'indicateur est donc écrit **au moment de la facturation** de la
   * ligne, et non déduit plus tard d'une comparaison de prix.
   */
  readonly isWholesale: boolean;
  /**
   * Indicateur « prix détail autorisé » **figé** (`CDC v2.13`).
   *
   * Il vaut `true` **si et seulement si** la ligne a été dérogée : les deux
   * indicateurs — « prix de gros » et « prix détail autorisé » — sont
   * **exclusifs**, et le contrôle de cohérence de `verify-db` l'exige.
   */
  readonly detailPriceAuthorized: boolean;
  /** Total brut de la ligne. */
  readonly subtotal: Prisma.Decimal;
  /** Remise effective de la ligne. */
  readonly discount: Prisma.Decimal;
  /** Total net de la ligne. */
  readonly total: Prisma.Decimal;
  /**
   * `true` si la remise de la ligne **dépasse 10 %** du total brut — `RG-009`.
   *
   * Une telle remise exige la validation du **PIN Manager** : elle n'est
   * acceptée que si une autorisation valide est présentée (`A5`).
   */
  readonly exceedsDiscountThreshold: boolean;
  /**
   * Dérogation « prix détail autorisé » (`RG-008`, dernière clause).
   *
   * Elle est **non nulle** lorsque la ligne a été dérogée : elle porte alors
   * la trace à écrire (`LINE_DETAIL_PRICE_AUTHORIZED`).
   */
  readonly detailPriceDerogation: PreparedLineDerogation | null;
}

/**
 * Dérogation « prix détail autorisé » **retenue** pour une ligne — `RG-008`.
 *
 * Elle porte le **responsable** qui a validé le geste et le **motif signé**
 * qu'il a saisi (`E1`) : c'est ce couple qui est écrit dans le journal
 * d'audit (`SEC-01`, `NFR-06`).
 *
 * Elle peut provenir de deux sources, **indistinguables** pour la ligne :
 *
 * - une **autorisation vivante**, présentée par le caissier et vérifiée côté
 *   serveur (signature, périmètre, expiration, usage unique) ;
 * - une **dérogation figée**, relue dans le ticket repris : la validation a
 *   déjà eu lieu, elle est tracée, et elle **survit** au ticket
 *   (`CDC v2.13`).
 */
interface LineDerogation {
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Motif **signé** de la validation (`E1`). */
  readonly reason: string;
}

/**
 * Dérogation « prix détail autorisé » retenue pour une ligne — `RG-008`.
 */
interface PreparedLineDerogation {
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Motif **signé** de la validation (`E1`). */
  readonly reason: string;
  /** Prix de gros de référence, en chaîne décimale exacte (`"0"` si absent). */
  readonly wholesaleUnitPrice: string;
}

/**
 * Résultat de la préparation d'une ligne de panier.
 */
type PreparedLineResult =
  | { readonly ok: true; readonly line: PreparedLine }
  | {
      readonly ok: false;
      readonly code: "invalid-discount" | "discount-requires-pin";
    };

/**
 * Indique si une exception est un **conflit à rejouer**.
 *
 * Deux codes sont concernés :
 *
 * - `P2002` : l'index unique de `Sale.invoiceNo` a été violé — c'est-à-dire
 *   qu'un autre ticket a obtenu le même numéro (mécanisme attendu en
 *   concurrence, `AD-18.2`) ;
 * - `P2034` : conflit de sérialisation — la transaction doit être rejouée
 *   (il se produirait si le niveau d'isolation était relevé à `Serializable`).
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
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapTicketError(error: unknown): TicketErrorCode {
  if (error instanceof TicketOperationError) {
    return error.code;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002" || error.code === "P2034") {
      return "ticket-number-conflict";
    }

    if (error.code === "P2025") {
      return "ticket-not-found";
    }
  }

  return "unknown";
}

/**
 * Attend un instant — utilisé entre deux tentatives d'attribution.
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
 * La conversion est **exacte** : la base décimale de Prisma ne souffre pas
 * de la représentation binaire du `Float`. Un montant qui ne serait pas
 * convertible en centimes entiers est une **anomalie de schéma** : elle est
 * signalée par un refus applicatif, jamais par un arrondi silencieux.
 *
 * @param value Montant stocké.
 * @returns Le montant, en centimes entiers.
 */
function toCents(value: Prisma.Decimal): number {
  const cents = value.mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  const asNumber = cents.toNumber();

  if (!Number.isSafeInteger(asNumber)) {
    throw new TicketOperationError("unknown");
  }

  return asNumber;
}

/**
 * Prépare une ligne de panier pour l'écriture en base.
 *
 * ## La tarification est **recalculée** (`AD-17.2`)
 *
 * Le prix appliqué est déduit du catalogue et de la **quantité** : le client
 * ne peut pas imposer un prix. La remise transmise est validée contre le
 * total de la ligne : une remise supérieure au total de la ligne est
 * **refusée**.
 *
 * ## La dérogation « prix détail autorisé » est **honorée** (`RG-008`)
 *
 * Lorsque la ligne porte une autorisation valide du PIN Manager (portée
 * `DETAIL_PRICE`), le prix appliqué est le **prix de détail courant** du
 * catalogue et l'indicateur « prix de gros » vaut `false` : il reste
 * **cohérent** avec le prix appliqué (`CDC v2.10`).
 *
 * ## La remise au-delà de 10 % est **exigée**, pas refusée d'emblée (`A5`)
 *
 * Le garde-fou `RG-009` est appliqué **côté serveur** : le client ne peut pas
 * imposer une remise supérieure à 10 % du total de la ligne en appelant
 * directement la Server Action. Une telle remise n'est refusée que si aucune
 * autorisation valide du PIN Manager n'est présentée : la ligne est alors
 * marquée comme **exigeant** une autorisation, et la suspension est refusée
 * si le responsable ne l'a pas validée.
 *
 * ## La tarification est **partagée** (correction `D1`)
 *
 * Le calcul passe par la fonction **pure** `priceTicketLine` : la
 * prévisualisation de la suspension et la suspension elle-même obtiennent
 * donc **exactement** les mêmes prix — l'aperçu ne peut pas diverger de
 * l'écriture.
 *
 * @param line Ligne transmise par le client.
 * @param product Produit lu en base.
 * @param derogation Dérogation « prix détail autorisé » retenue (`null` si
 *                   la ligne n'est pas dérogée).
 * @returns La ligne préparée, ou le code d'erreur du refus.
 */
function prepareLine(
  line: TicketLineInput,
  product: TicketProductRow,
  derogation: LineDerogation | null,
): PreparedLineResult {
  const detailUnitPriceCents = toCents(product.sellPrice);
  const wholesaleUnitPriceCents =
    product.wholesalePrice === null ? null : toCents(product.wholesalePrice);

  const pricing = priceTicketLine({
    detailUnitPriceCents,
    wholesaleUnitPriceCents,
    wholesaleMinQtyMilli: toWholesaleMinQtyMilli(product.wholesaleMinQty),
    quantityMilli: line.quantityMilli,
    discountCents: line.discountCents,
    derogation:
      derogation === null
        ? null
        : {
            quantityMilli: line.quantityMilli,
            detailUnitPriceCents,
          },
  });

  const refusal = checkTicketDiscount(
    pricing.subTotalCents,
    line.discountCents,
  );

  if (refusal === "invalid-discount") {
    return { ok: false, code: "invalid-discount" };
  }

  return {
    ok: true,
    line: {
      product,
      quantityMilli: line.quantityMilli,
      quantity: line.quantityMilli / 1000,
      unitCost: product.costPrice,
      unitPrice: new Prisma.Decimal(pricing.unitPriceCents).div(100),
      isWholesale: pricing.isWholesale,
      /*
       * L'indicateur « prix détail autorisé » est **figé** comme l'indicateur
       * « prix de gros » (`CDC v2.13`) : il est écrit **au moment de la
       * facturation** de la ligne, et jamais déduit plus tard d'une
       * comparaison de prix. Les deux indicateurs sont **exclusifs**.
       */
      detailPriceAuthorized: derogation !== null,
      subtotal: new Prisma.Decimal(pricing.subTotalCents).div(100),
      discount: new Prisma.Decimal(pricing.discountCents).div(100),
      total: new Prisma.Decimal(pricing.totalCents).div(100),
      exceedsDiscountThreshold: refusal === "discount-requires-pin",
      detailPriceDerogation:
        derogation === null
          ? null
          : {
              managerName: derogation.managerName,
              reason: derogation.reason,
              wholesaleUnitPrice:
                wholesaleUnitPriceCents === null
                  ? "0"
                  : new Prisma.Decimal(wholesaleUnitPriceCents).div(100).toString(),
            },
    },
  };
}

/**
 * Vérifie la dérogation « prix détail autorisé » d'une ligne — `RG-008`.
 *
 * ## Ce qui est vérifié
 *
 * L'autorisation présentée est **vérifiée côté serveur** : signature,
 * portée `DETAIL_PRICE`, expiration, usage unique, motif signé, et
 * **concordance** de la ligne (produit **et** quantité).
 *
 * ## Une dérogation **invalide** ne fait pas échouer l'opération
 *
 * La ligne est alors **re-tarifiée normalement** (prix de gros
 * automatique) : la suspension aboutit, aucune écriture partielle n'est
 * produite, et la ligne reste **cohérente** (`B4`).
 *
 * @param line Ligne transmise par le client.
 * @param product Produit lu en base.
 * @param consume Réserve le jeton lorsqu'elle vaut `true` (écriture).
 * @returns L'autorisation retenue, ou `null` si la ligne n'est pas dérogée.
 */
async function resolveLineDerogation(
  line: TicketLineInput,
  product: TicketProductRow,
  consume: boolean,
): Promise<LineDerogation | null> {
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
    consume,
    secret: readManagerAuthorizationSecret(),
  });

  const grant = verification.grants[0] ?? null;

  if (grant === null) {
    return null;
  }

  return { managerName: grant.managerName, reason: grant.reason };
}

/**
 * Lit les **dérogations figées** du ticket repris — `RG-008`, `CDC v2.13`.
 *
 * ## La dérogation **survit** au ticket (`CDC v2.13`)
 *
 * Une ligne dérogée est **figée** dans `SaleItem.detailPriceAuthorized` : le
 * fait est vérifiable en base, et il survit à la suspension, à la reprise et
 * à la fusion. Le responsable et le motif, eux, sont consignés dans le
 * journal d'audit (`SEC-01`) : ils sont relus **de la même** dérogation.
 *
 * ## Le ticket repris fait **foi** — le client ne peut pas l'imposer
 *
 * La dérogation n'est retenue que si la ligne **du ticket repris** est
 * elle-même dérogée, pour le **même produit** et la **même quantité** : un
 * changement de quantité annule de fait la dérogation (`RG-008`, `B3`). Le
 * client ne peut donc pas obtenir le prix de détail en le **revendiquant** :
 * c'est la base qui décide.
 *
 * @param sourceSaleId Ticket repris (`null` si le panier n'en est pas issu).
 * @param shiftId Shift de l'écriture (`null` si aucune caisse n'est ouverte).
 * @returns Les dérogations retenues, indexées par produit.
 */
export async function readFrozenLineDerogations(
  sourceSaleId: string | null,
  shiftId: string | null,
): Promise<ReadonlyMap<string, LineDerogation & { readonly quantityMilli: number }>> {
  const frozen = new Map<
    string,
    LineDerogation & { readonly quantityMilli: number }
  >();

  if (sourceSaleId === null) {
    return frozen;
  }

  const sale = await prisma.sale.findUnique({
    where: { id: sourceSaleId },
    select: {
      id: true,
      status: true,
      shiftId: true,
      items: {
        where: { detailPriceAuthorized: true },
        select: { productId: true, quantity: true },
      },
    },
  });

  /*
   * Seul un ticket **suspendu** du **shift de l'écriture** porte une
   * dérogation à reporter : un ticket supprimé, encaissé, inconnu ou
   * appartenant à un autre shift n'en porte aucune.
   */
  if (
    sale === null ||
    sale.status !== TicketStatus.OPEN ||
    shiftId === null ||
    sale.shiftId !== shiftId
  ) {
    return frozen;
  }

  const traces = await readDerogationTraces([sale.id]);
  const tracesForTicket =
    traces.get(sale.id) ?? new Map<string, DerogationTrace>();

  for (const item of sale.items) {
    const trace = tracesForTicket.get(item.productId);

    if (trace === undefined) {
      continue;
    }

    frozen.set(item.productId, {
      managerName: trace.managerName,
      reason: trace.reason,
      quantityMilli: Math.round(item.quantity * 1000),
    });
  }

  return frozen;
}

/**
 * Attribue le **numéro de ticket suspendu** du jour — `SUSP-YYYYMMDD-XXXX`
 * (`CDC v2.11`).
 *
 * ## La séquence `SUSP-` est **indépendante** de la séquence `REC-`
 *
 * Un ticket suspendu (`status = OPEN`) n'est **pas** encaissé : il ne peut
 * donc pas consommer un numéro de **reçu** (`REC-`), sous peine de trouer la
 * séquence des reçus (§13). La recherche du rang maximal ne porte donc que
 * sur les numéros `SUSP-` du jour : les ventes validées (`P3.8`) consomment
 * leur **propre** séquence.
 *
 * ## Le rang est **relu**, jamais compté
 *
 * Le rang du jour est le **maximum** des rangs déjà attribués, plus un. Le
 * maximum est relu dans la transaction : deux suspensions simultanées
 * peuvent donc lire le même rang, mais **une seule** peut l'ecrire — l'autre
 * est rejetée par l'index unique et **reprend** l'attribution dans une
 * transaction neuve (`AD-18.2`).
 *
 * ## Le rang n'est **jamais réutilisé** après une suppression
 *
 * Un ticket supprimé disparaît de la table `Sale` : lire le maximum des
 * seuls tickets existants pourrait alors **réutiliser** son rang. Le
 * journal d'audit, **append-only** (`SEC-01`), conserve l'historique des
 * numéros attribués : il est donc relu **en complément** des tickets
 * existants, et le rang supprimé reste définitivement **consommé**. La
 * lecture est **bornée au jour d'affaires** (`UTC+01:00`), elle ne parcourt
 * donc pas l'historique complet.
 *
 * @param tx Client de transaction Prisma.
 * @param dayKey Jour d'affaires (`AAAA-MM-JJ`).
 * @returns Le numéro attribué.
 */
async function allocateInvoiceNo(
  tx: Prisma.TransactionClient,
  dayKey: string,
): Promise<string> {
  const dayDigits = dayKey.replaceAll("-", "");
  const prefix = `${TICKET_SUSPENDED_INVOICE_PREFIX}-${dayDigits}-`;
  const rows = await tx.sale.findMany({
    where: { invoiceNo: { startsWith: prefix } },
    select: { invoiceNo: true },
  });

  let highest = 0;

  for (const row of rows) {
    const sequence = parseTicketInvoiceSequence(row.invoiceNo);

    if (sequence !== null && sequence > highest) {
      highest = sequence;
    }
  }

  /*
   * Historique **append-only** des numéros attribués : il permet de ne
   * **jamais** réutiliser le rang d'un ticket supprimé (`SEC-01`).
   */
  const bounds = ticketBusinessDayBounds(new Date());
  const audits = await tx.auditLog.findMany({
    where: {
      action: { startsWith: "TICKET_" },
      createdAt: { gte: bounds.start, lt: bounds.end },
      details: { contains: prefix },
    },
    select: { details: true },
  });

  const pattern = new RegExp(
    `${TICKET_SUSPENDED_INVOICE_PREFIX}-${dayDigits}-([0-9]{${String(TICKET_INVOICE_SEQUENCE_DIGITS)}})`,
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
    throw new TicketOperationError("ticket-number-conflict");
  }

  return formatTicketInvoiceNo(dayKey, sequence);
}

/**
 * Normalise la note libre d'une ligne — `FCT-305`.
 *
 * Une note **vide** est enregistrée comme `null` : le champ ne porte ainsi
 * que la seule information réellement saisie.
 *
 * @param note Note transmise par le client.
 * @returns La note normalisée, ou `null`.
 */
function normalizeNote(note: string | undefined): string | null {
  const trimmed = (note ?? "").trim();

  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Vérifie qu'un **client** existe — `RG-013`.
 *
 * @param customerId Identifiant du client (`null` si aucun).
 * @returns `true` si le client existe ou si aucun client n'est demandé.
 */
async function checkCustomerExists(
  customerId: string | null,
): Promise<boolean> {
  if (customerId === null) {
    return true;
  }

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true },
  });

  return customer !== null;
}

/**
 * Contenu d'une suspension **préparé** — tarification faite, écritures à
 * venir.
 */
interface PreparedSuspension {
  /** Lignes préparées, dans l'ordre du panier. */
  readonly lines: readonly PreparedLine[];
  /** Sous-total du ticket. */
  readonly subTotal: Prisma.Decimal;
  /** Remise totale du ticket (remises de ligne + remise globale). */
  readonly discountAmount: Prisma.Decimal;
  /** Total du ticket. */
  readonly totalAmount: Prisma.Decimal;
  /** Remise **globale** du ticket (`FCT-308`). */
  readonly ticketDiscount: Prisma.Decimal;
  /** Lignes dont la remise dépasse le seuil de `RG-009`. */
  readonly linesRequiringAuthorization: readonly PreparedLine[];
  /** `true` si la remise globale dépasse le seuil de `RG-009`. */
  readonly ticketDiscountRequiresAuthorization: boolean;
  /** Autorisation du PIN Manager retenue, si le seuil est dépassé. */
  readonly authorization: ManagerAuthorizationGrant | null;
}

/**
 * Valide et **tarifie** le contenu d'une suspension — `FCT-307`, `RG-008`,
 * `RG-009`.
 *
 * ## Cette préparation est **partagée** (correction `D1`)
 *
 * La **prévisualisation** de la suspension et la **suspension** elle-même
 * passent toutes deux par cette fonction : le prix annoncé au caissier
 * **avant** confirmation est donc **exactement** le prix enregistré. Aucune
 * écriture n'est faite ici : la fonction se borne à **lire** le catalogue et
 * à **calculer**.
 *
 * ## Le **nom** n'est pas de son ressort
 *
 * Le nommage est une règle de **saisie** (`FCT-307`), vérifiée par la
 * suspension elle-même : la prévisualisation porte donc sur les **prix**, et
 * n'exige aucun nom.
 *
 * ## Ce qui est contrôlé
 *
 * - la **quantité** et la **remise** de chaque ligne — lisibles et bornées ;
 * - l'**existence** du client (`RG-013`) et des produits ;
 * - la **remise de ligne** — bornée à 10 % du total brut de la ligne
 *   (`RG-009`), sauf autorisation valide du PIN Manager ;
 * - la **remise globale** du ticket — bornée au total, et au-delà de 10 %
 *   seulement avec une autorisation valide (`FCT-308`) ;
 * - les **autorisations** présentées — signature, périmètre, expiration et
 *   usage unique sont vérifiés **côté serveur** (`A1`).
 *
 * @param input Contenu du panier à suspendre.
 * @param options Mode de préparation : `consume` réserve les autorisations
 *                (écriture), son absence les vérifie seulement (aperçu).
 * @returns La préparation, ou le code d'erreur du refus.
 */
async function prepareSuspension(
  input: Pick<
    SuspendTicketInput,
    "customerId" | "lines" | "ticketDiscountCents" | "managerAuthorizations"
  > & {
    readonly sourceSaleId?: string | null;
    readonly shiftId?: string | null;
  },
  options: { readonly consume: boolean },
): Promise<
  | { readonly ok: true; readonly data: PreparedSuspension }
  | { readonly ok: false; readonly code: TicketErrorCode }
> {
  if (input.lines.length === 0) {
    return { ok: false, code: "empty-cart" };
  }

  for (const line of input.lines) {
    if (
      !Number.isSafeInteger(line.quantityMilli) ||
      line.quantityMilli <= 0 ||
      line.quantityMilli > CART_MAX_QUANTITY_MILLI
    ) {
      return { ok: false, code: "invalid-quantity" };
    }

    if (!Number.isSafeInteger(line.discountCents) || line.discountCents < 0) {
      return { ok: false, code: "invalid-discount" };
    }
  }

  const requestedTicketDiscount = input.ticketDiscountCents ?? 0;

  if (
    !Number.isSafeInteger(requestedTicketDiscount) ||
    requestedTicketDiscount < 0
  ) {
    return { ok: false, code: "invalid-ticket-discount" };
  }

  if (!(await checkCustomerExists(input.customerId))) {
    return { ok: false, code: "unknown-customer" };
  }

  const productIds = [...new Set(input.lines.map((line) => line.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      name: true,
      unit: true,
      barcode: true,
      costPrice: true,
      sellPrice: true,
      wholesalePrice: true,
      wholesaleMinQty: true,
    },
  });

  if (products.length !== productIds.length) {
    return { ok: false, code: "unknown-product" };
  }

  const productsById = new Map(products.map((product) => [product.id, product]));
  const prepared: PreparedLine[] = [];

  /*
   * Les dérogations **figées** du ticket repris (`CDC v2.13`) : la ligne
   * dérogée reste dérogée, et le fait est relu **en base** — jamais
   * revendiqué par le client.
   */
  const frozenDerogations = await readFrozenLineDerogations(
    input.sourceSaleId ?? null,
    input.shiftId ?? null,
  );

  for (const line of input.lines) {
    const product = productsById.get(line.productId);

    if (product === undefined) {
      return { ok: false, code: "unknown-product" };
    }

    /*
     * La dérogation « prix détail autorisé » (`RG-008`) est **vérifiée
     * avant** la tarification : c'est elle qui détermine le prix appliqué.
     * Une dérogation invalide ne fait **pas** échouer l'opération : la
     * ligne est re-tarifiée normalement (`B4`).
     *
     * L'autorisation **vivante** prime sur la dérogation **figée** : c'est
     * la plus récente des deux validations qui fait foi.
     */
    const liveDerogation = await resolveLineDerogation(
      line,
      product,
      options.consume,
    );

    const frozen = frozenDerogations.get(line.productId) ?? null;

    const derogation: LineDerogation | null =
      liveDerogation ??
      (frozen !== null && frozen.quantityMilli === line.quantityMilli
        ? { managerName: frozen.managerName, reason: frozen.reason }
        : null);

    const preparedLine = prepareLine(line, product, derogation);

    if (!preparedLine.ok) {
      return { ok: false, code: preparedLine.code };
    }

    prepared.push(preparedLine.line);
  }

  const subTotal = prepared.reduce(
    (total, line) => total.plus(line.subtotal),
    new Prisma.Decimal(0),
  );
  const lineDiscountAmount = prepared.reduce(
    (total, line) => total.plus(line.discount),
    new Prisma.Decimal(0),
  );
  const lineTotalAmount = prepared.reduce(
    (total, line) => total.plus(line.total),
    new Prisma.Decimal(0),
  );

  /*
   * La remise **globale** du ticket est **bornée** au total net des lignes :
   * le total ne peut donc jamais être négatif (`FCT-308`).
   */
  const baseCents = toCents(lineTotalAmount);
  const ticketDiscountCents = Math.min(requestedTicketDiscount, baseCents);

  const linesRequiringAuthorization = prepared.filter(
    (line) => line.exceedsDiscountThreshold,
  );
  const ticketDiscountRequiresAuthorization =
    isManagerAuthorizationThresholdExceeded(ticketDiscountCents, baseCents);

  let authorization: ManagerAuthorizationGrant | null = null;

  if (
    linesRequiringAuthorization.length > 0 ||
    ticketDiscountRequiresAuthorization
  ) {
    /*
     * Une remise au-delà du seuil exige une **autorisation valide** du PIN
     * Manager : elle est vérifiée **côté serveur** (signature, périmètre,
     * expiration, usage unique). Aucune autorisation, une autorisation
     * forgée, expirée, déjà utilisée ou de mauvais périmètre → refus
     * explicite (`A1`, `A5`).
     *
     * Le **motif** est **scellé** dans l'autorisation (`E1`) : le motif
     * présenté ici doit être **identique** au motif signé, sinon l'action
     * est refusée **sans aucune écriture**.
     */
    const verification = await verifyManagerAuthorizations({
      entries: input.managerAuthorizations ?? [],
      scope: "DISCOUNT",
      consume: options.consume,
      secret: readManagerAuthorizationSecret(),
    });

    if (verification.grants.length === 0) {
      return { ok: false, code: "discount-requires-pin" };
    }

    authorization = verification.grants[0] ?? null;
  }

  const ticketDiscount = new Prisma.Decimal(ticketDiscountCents).div(100);
  const discountAmount = lineDiscountAmount.plus(ticketDiscount);
  const totalAmount = lineTotalAmount.minus(ticketDiscount);

  return {
    ok: true,
    data: {
      lines: prepared,
      subTotal,
      discountAmount,
      totalAmount,
      ticketDiscount,
      linesRequiringAuthorization,
      ticketDiscountRequiresAuthorization,
      authorization,
    },
  };
}

/**
 * Projette une ligne préparée vers la vue **appliquée** (`FCT-307`).
 *
 * @param line Ligne préparée.
 * @returns La vue appliquée.
 */
function toAppliedLine(line: PreparedLine): SuspendedAppliedLine {
  return {
    productId: line.product.id,
    name: line.product.name,
    quantityMilli: line.quantityMilli,
    unitPrice: line.unitPrice.toString(),
    isWholesale: line.isWholesale,
    isDetailPriceAuthorized: line.detailPriceAuthorized,
    detailPriceManagerName: line.detailPriceDerogation?.managerName ?? null,
    discountAmount: line.discount.toString(),
    subTotal: line.subtotal.toString(),
    totalAmount: line.total.toString(),
  };
}

/**
 * **Prévisualise** la suspension d'un ticket — correction `D1`.
 *
 * ## Ce que le caissier voit **avant** de confirmer
 *
 * Le **prix qui sera enregistré** pour chaque ligne (avec son badge « prix de
 * gros »), le total de ligne, et les totaux du ticket. Si un prix diffère du
 * prix affiché dans le panier, l'écart est **constaté** par l'interface, qui
 * l'affiche avant la validation.
 *
 * ## L'opération est **en lecture seule**
 *
 * Aucune écriture, aucune trace d'audit, aucun numéro de ticket consommé :
 * la prévisualisation ne modifie rien et ne **bloque jamais** la vente.
 *
 * ## L'aperçu ne peut pas **diverger** de l'écriture
 *
 * La préparation est **partagée** avec la suspension ({@link prepareSuspension})
 * : les prix affichés sont donc **exactement** ceux qui seront enregistrés.
 *
 * @param input Contenu du panier à suspendre.
 * @returns L'aperçu de la suspension.
 */
export async function previewTicketSuspension(
  input: Pick<
    SuspendTicketInput,
    "customerId" | "lines" | "ticketDiscountCents" | "managerAuthorizations"
  > & {
    readonly sourceSaleId?: string | null;
    readonly shiftId?: string | null;
  },
): Promise<TicketActionResult<TicketSuspendPreview>> {
  /*
   * L'aperçu **vérifie** les autorisations sans les **consommer** : un jeton
   * reste donc utilisable pour l'écriture réelle qui suivra.
   */
  const preparation = await prepareSuspension(input, { consume: false });

  if (!preparation.ok) {
    return { ok: false, code: preparation.code, data: null };
  }

  const { lines, subTotal, discountAmount, totalAmount } = preparation.data;

  return {
    ok: true,
    code: null,
    data: {
      lines: lines.map(toAppliedLine),
      subTotal: subTotal.toString(),
      discountAmount: discountAmount.toString(),
      totalAmount: totalAmount.toString(),
    },
  };
}

/**
 * Suspendre le panier courant — `FCT-307`, `RG-013`, `RG-020`.
 *
 * ## Ce que fait l'opération
 *
 * 1. le **nom** du ticket est validé — il est **obligatoire** (`FCT-307`) ;
 * 2. les **lignes** sont re-tarifiées par le serveur (`AD-17.2`) ;
 * 3. la **vente** est créée avec `status = OPEN`, `paymentMethod = null` et
 *    `soldAt = null` : un ticket suspendu n'est **pas** encaissé
 *    (`CDC v2.9`, `CDC v2.11`) ;
 * 4. les **lignes** sont écrites avec leur coût **figé** (`RG-026`) ;
 * 5. l'opération est **tracée** (`SEC-01`).
 *
 * ## Le serveur renvoie les **lignes appliquées**
 *
 * Le tarif du catalogue peut avoir changé entre l'ajout de la ligne au
 * panier et la suspension : le prix **réellement enregistré** peut donc
 * différer du prix **affiché** au caissier. Le résultat renvoie les lignes
 * **appliquées** et les totaux : l'interface peut ainsi **comparer** les deux
 * et **signaler** explicitement l'écart, au lieu de le laisser passer
 * inaperçu.
 *
 * ## Le panier est vidé par le client
 *
 * Le serveur ne touche pas au panier : c'est l'interface qui le vide une fois
 * la suspension **confirmée** (`AD-18.3`).
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Contenu du panier à suspendre.
 * @returns Le résultat de l'opération.
 */
export async function suspendTicket(
  actor: TicketActor,
  input: SuspendTicketInput,
): Promise<TicketSuspendResult> {
  const name = validateTicketName(input.ticketName);

  if (!name.ok) {
    return { ok: false, code: name.code, data: null };
  }

  const preparation = await prepareSuspension(input, { consume: true });

  if (!preparation.ok) {
    return { ok: false, code: preparation.code, data: null };
  }

  const {
    lines: prepared,
    subTotal,
    discountAmount,
    totalAmount,
    ticketDiscount,
    linesRequiringAuthorization,
    ticketDiscountRequiresAuthorization,
    authorization,
  } = preparation.data;

  for (let attempt = 1; attempt <= TICKET_NUMBER_MAX_ATTEMPTS; attempt += 1) {
    try {
      const written = await prisma.$transaction(async (tx) => {
        const shift = await tx.shift.findUnique({
          where: { id: input.shiftId },
          select: {
            id: true,
            registerId: true,
            closedAt: true,
            register: { select: { name: true } },
          },
        });

        if (shift === null) {
          throw new TicketOperationError("shift-required");
        }

        if (shift.closedAt !== null) {
          throw new TicketOperationError("shift-closed");
        }

        let saleId = "";
        let invoiceNo = "";

        if (input.sourceSaleId !== null) {
          /*
           * Le panier provient d'un ticket **repris** : le ticket est
           * réécrit sur place, son **numéro est conservé** — il n'y a donc
           * aucune double numérotation (`AD-18.2`).
           */
          const existing = await tx.sale.findUnique({
            where: { id: input.sourceSaleId },
            select: { id: true, invoiceNo: true, status: true, shiftId: true },
          });

          if (
            existing === null ||
            existing.status !== TicketStatus.OPEN ||
            existing.shiftId !== shift.id
          ) {
            throw new TicketOperationError("ticket-not-found");
          }

          await tx.saleItem.deleteMany({ where: { saleId: existing.id } });

          await tx.saleItem.createMany({
            data: prepared.map((line, index) => ({
              saleId: existing.id,
              productId: line.product.id,
              quantity: line.quantity,
              unitCost: line.unitCost,
              unitPrice: line.unitPrice,
              isWholesale: line.isWholesale,
              /*
               * L'indicateur « prix détail autorisé » est **figé** comme
               * l'indicateur « prix de gros » (`CDC v2.13`) : la ligne
               * dérogée reste identifiable en base, après la suspension
               * comme après la reprise.
               */
              detailPriceAuthorized: line.detailPriceAuthorized,
              discount: line.discount,
              totalPrice: line.total,
              note: normalizeNote(input.lines[index]?.note),
            })),
          });

          await tx.sale.update({
            where: { id: existing.id },
            data: {
              ticketName: name.value,
              customerId: input.customerId,
              subTotal,
              discountAmount,
              totalAmount,
            },
          });

          saleId = existing.id;
          invoiceNo = existing.invoiceNo;
        } else {
          invoiceNo = await allocateInvoiceNo(
            tx,
            ticketBusinessDayKey(new Date()),
          );

          const created = await tx.sale.create({
            data: {
              invoiceNo,
              registerId: shift.registerId,
              shiftId: shift.id,
              cashierId: actor.id,
              customerId: input.customerId,
              status: TicketStatus.OPEN,
              ticketName: name.value,
              /*
               * La date de **vente** reste **nulle** tant que le ticket est
               * suspendu (`CDC v2.11`) : elle sera renseignée à la
               * validation (`P3.8`), qui attribue aussi le numéro `REC-`.
               */
              soldAt: null,
              subTotal,
              discountAmount,
              totalAmount,
              paymentMethod: null,
              amountTendered: new Prisma.Decimal(0),
              changeGiven: new Prisma.Decimal(0),
            },
            select: { id: true },
          });

          await tx.saleItem.createMany({
            data: prepared.map((line, index) => ({
              saleId: created.id,
              productId: line.product.id,
              quantity: line.quantity,
              unitCost: line.unitCost,
              unitPrice: line.unitPrice,
              isWholesale: line.isWholesale,
              /*
               * L'indicateur « prix détail autorisé » est **figé** comme
               * l'indicateur « prix de gros » (`CDC v2.13`) : la ligne
               * dérogée reste identifiable en base, après la suspension
               * comme après la reprise.
               */
              detailPriceAuthorized: line.detailPriceAuthorized,
              discount: line.discount,
              totalPrice: line.total,
              note: normalizeNote(input.lines[index]?.note),
            })),
          });

          saleId = created.id;
        }

        await appendTicketAuditEntry(
          tx,
          actor.id,
          TICKET_AUDIT_ACTIONS.SUSPEND,
          {
            ticketId: saleId,
            invoiceNo,
            ticketName: name.value,
            shiftId: shift.id,
            registerId: shift.registerId,
            registerName: shift.register.name,
            cashierName: actor.name,
            lineCount: prepared.length,
            subTotal: subTotal.toString(),
            discountAmount: discountAmount.toString(),
            totalAmount: totalAmount.toString(),
            occurredAt: new Date().toISOString(),
          },
        );

        /*
         * **Remises au-delà du seuil de `RG-009`** : la trace porte le
         * **motif signé** et le nom du responsable (`SEC-01`, `NFR-06`,
         * `E1`). Elle est écrite dans la **même** transaction que l'écriture
         * métier : une trace impossible annule l'opération entière.
         */
        for (const line of linesRequiringAuthorization) {
          await appendTicketAuditEntry(
            tx,
            actor.id,
            TICKET_AUDIT_ACTIONS.LINE_DISCOUNT_AUTHORIZED,
            {
              ticketId: saleId,
              invoiceNo,
              ticketName: name.value,
              shiftId: shift.id,
              cashierName: actor.name,
              productId: line.product.id,
              productName: line.product.name,
              discountAmount: line.discount.toString(),
              reason: authorization?.reason ?? "",
              managerName: authorization?.managerName ?? "",
              occurredAt: new Date().toISOString(),
            },
          );
        }

        if (ticketDiscountRequiresAuthorization) {
          await appendTicketAuditEntry(
            tx,
            actor.id,
            TICKET_AUDIT_ACTIONS.TICKET_DISCOUNT_APPLIED,
            {
              ticketId: saleId,
              invoiceNo,
              ticketName: name.value,
              shiftId: shift.id,
              cashierName: actor.name,
              discountAmount: ticketDiscount.toString(),
              reason: authorization?.reason ?? "",
              managerName: authorization?.managerName ?? "",
              occurredAt: new Date().toISOString(),
            },
          );
        }

        /*
         * **Retour au prix de détail autorisé** (`RG-008`, dernière clause) :
         * la trace porte le **motif signé**, le nom du responsable et les
         * prix de référence (`SEC-01`, `NFR-06`, `E1`). Elle est écrite dans
         * la **même** transaction que l'écriture métier : une trace
         * impossible annule l'opération entière.
         */
        for (const line of prepared) {
          if (line.detailPriceDerogation === null) {
            continue;
          }

          await appendTicketAuditEntry(
            tx,
            actor.id,
            TICKET_AUDIT_ACTIONS.LINE_DETAIL_PRICE_AUTHORIZED,
            {
              ticketId: saleId,
              invoiceNo,
              ticketName: name.value,
              shiftId: shift.id,
              productId: line.product.id,
              productName: line.product.name,
              quantity: line.quantity.toString(),
              unitPrice: line.unitPrice.toString(),
              wholesalePrice: line.detailPriceDerogation.wholesaleUnitPrice,
              managerName: line.detailPriceDerogation.managerName,
              reason: line.detailPriceDerogation.reason,
              /*
               * La ligne est **figée comme dérogée** (`CDC v2.13`) : le fait
               * est donc tracé, au même titre que le prix appliqué.
               */
              detailPriceAuthorized: true,
              occurredAt: new Date().toISOString(),
            },
          );
        }

        return { saleId, invoiceNo };
      });

      /*
       * Les lignes **appliquées** sont renvoyées : l'interface les compare
       * aux montants **affichés** dans le panier et signale tout écart
       * (changement de tarif du catalogue entre l'ajout et la suspension).
       */
      const appliedLines: SuspendedAppliedLine[] = prepared.map(toAppliedLine);

      return {
        ok: true,
        code: null,
        data: {
          saleId: written.saleId,
          invoiceNo: written.invoiceNo,
          lines: appliedLines,
          subTotal: subTotal.toString(),
          discountAmount: discountAmount.toString(),
          totalAmount: totalAmount.toString(),
        },
      };
    } catch (error) {
      if (isRetryableConflict(error) && attempt < TICKET_NUMBER_MAX_ATTEMPTS) {
        /*
         * Trace **technique** du mécanisme de reprise : le conflit d'unicité
         * est attendu en concurrence (deux suspensions simultanées). Il est
         * journalisé pour que l'architecte puisse constater que le mécanisme
         * joue son rôle — aucun montant, aucun numéro de ticket n'y figure.
         */
        console.warn(
          `tickets suspendus — conflit d'unicité sur le numéro de ticket, reprise (tentative ${String(attempt)})`,
        );
        await delay(TICKET_NUMBER_RETRY_DELAY_MS * attempt);

        continue;
      }

      return { ok: false, code: mapTicketError(error), data: null };
    }
  }

  return { ok: false, code: "ticket-number-conflict", data: null };
}

/**
 * Liste les **tickets suspendus** — `FCT-307`, `AD-18.7`.
 *
 * ## Le périmètre de la liste
 *
 * La liste contient :
 *
 * - les tickets `OPEN` du **shift courant** — ils sont **reprenables** ;
 * - les tickets `OPEN` d'un shift **clôturé** — ils restent **visibles**
 *   (traçabilité) mais ne sont **plus reprenables**.
 *
 * ## Les lignes et leur badge « prix de gros » (`FCT-309`)
 *
 * Chaque ticket est résumé **avec ses lignes** et l'indicateur « prix de
 * gros » **figé** de chaque ligne (`CDC v2.10`) : la liste affiche donc le
 * badge « Prix gros appliqué » sans jamais reconstituer l'indicateur par
 * comparaison de prix.
 *
 * ## La dérogation « prix détail » est **figée** elle aussi (`CDC v2.13`)
 *
 * L'indicateur `SaleItem.detailPriceAuthorized` est **relu tel quel** : la
 * liste affiche donc le badge « Prix détail appliqué (autorisé) » et nomme
 * le **responsable** qui a validé la dérogation. La ligne dérogée reste
 * ainsi identifiable dans la liste « Tickets (N) », exactement comme la
 * ligne au prix de gros.
 *
 * ## Le ticket porte son **auteur** et son **heure**
 *
 * Le ticket suspendu appartient à la **caisse**, pas à la personne : la
 * liste n'est **pas** filtrée par caissier. Un caissier qui reprend le
 * ticket d'un collègue doit pourtant savoir **de qui** et **depuis quand** il
 * le reprend : le résumé porte donc le nom du caissier d'origine et
 * l'horodatage de suspension.
 *
 * @param shiftId Shift courant (`null` si aucune caisse n'est ouverte).
 * @returns La liste des tickets suspendus.
 */
export async function listSuspendedTickets(
  shiftId: string | null,
): Promise<TicketActionResult<readonly SuspendedTicketSummary[]>> {
  const sales = await prisma.sale.findMany({
    where: {
      status: TicketStatus.OPEN,
      ...(shiftId === null
        ? { shift: { closedAt: { not: null } } }
        : {
            OR: [
              { shiftId },
              { shift: { closedAt: { not: null } } },
            ],
          }),
    },
    orderBy: { createdAt: "desc" },
    take: TICKET_LIST_LIMIT,
    select: {
      id: true,
      invoiceNo: true,
      ticketName: true,
      createdAt: true,
      totalAmount: true,
      discountAmount: true,
      shiftId: true,
      cashier: { select: { name: true } },
      shift: { select: { closedAt: true } },
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          discount: true,
          note: true,
          isWholesale: true,
          detailPriceAuthorized: true,
          product: { select: { name: true } },
        },
      },
    },
  });

  /*
   * Les **traces de dérogation** sont relues pour les seuls tickets qui
   * portent une ligne dérogée : le responsable est ainsi nommé, sans que
   * la liste ait à parcourir le journal d'audit en entier.
   */
  const derogatedSaleIds = sales
    .filter((sale) => sale.items.some((item) => item.detailPriceAuthorized))
    .map((sale) => sale.id);

  const traces = await readDerogationTraces(derogatedSaleIds);

  return {
    ok: true,
    code: null,
    data: sales.map((sale) => {
      const tracesForTicket =
        traces.get(sale.id) ?? new Map<string, DerogationTrace>();

      return {
        id: sale.id,
        invoiceNo: sale.invoiceNo,
        ticketName: sale.ticketName ?? "",
        cashierName: sale.cashier.name,
        createdAt: sale.createdAt.toISOString(),
        totalAmount: sale.totalAmount.toString(),
        ticketDiscountAmount: sale.discountAmount
          .minus(
            sale.items.reduce(
              (total, item) => total.plus(item.discount),
              new Prisma.Decimal(0),
            ),
          )
          .toString(),
        lineCount: sale.items.length,
        lines: sale.items.map((item) => ({
          productId: item.productId,
          name: item.product.name,
          quantityMilli: Math.round(item.quantity * 1000),
          unitPrice: item.unitPrice.toString(),
          discountAmount: item.discount.toString(),
          note: item.note ?? "",
          isWholesale: item.isWholesale,
          isDetailPriceAuthorized: item.detailPriceAuthorized,
          detailPriceManagerName:
            tracesForTicket.get(item.productId)?.managerName ?? null,
        })),
        shiftId: sale.shiftId,
        resumable: sale.shift.closedAt === null,
      };
    }),
  };
}

/**
 * Charge un **ticket suspendu** pour le reprendre — `RG-013`, `AD-21`,
 * `CDC v2.10`.
 *
 * ## L'état restauré
 *
 * La charge utile porte le **prix figé** de chaque ligne
 * (`SaleItem.unitPrice`) : c'est ce prix que le panier restaure. Les données
 * de catalogue (prix de détail, prix de gros, seuil) sont également
 * transmises : un changement de quantité ultérieur re-tarifie alors la ligne
 * selon `AD-17.2`.
 *
 * ## L'indicateur « prix de gros » est **figé**, pas reconstitué
 *
 * L'indicateur est lu **depuis `SaleItem.isWholesale`** (figé à la
 * suspension, `CDC v2.10`) : c'est lui qui porte le badge « Prix gros
 * appliqué » et le libellé « (Prix gros) » du reçu (§13, règle 3). Un
 * **changement de tarif du catalogue** entre la suspension et la reprise ne
 * peut donc **pas** faire disparaître l'indicateur d'une vente réellement faite
 * au prix de gros.
 *
 * ## La dérogation « prix détail » **survit** au ticket (`CDC v2.13`)
 *
 * L'indicateur `SaleItem.detailPriceAuthorized` est **relu tel quel** : la
 * ligne dérogée reste identifiable après la reprise, et le panier restitue
 * donc le badge « Prix détail appliqué (autorisé) » ainsi que le nom du
 * **responsable** qui a validé la dérogation — celui-ci étant relu dans le
 * journal d'audit (`SEC-01`).
 *
 * ## Le contrôle de cohérence
 *
 * L'écart entre l'indicateur figé et le tarif **courant** du catalogue est
 * **constaté et signalé** (`incoherentLines` + trace technique) : il n'est
 * **jamais** silencieusement réécrit.
 *
 * @param saleId Identifiant du ticket (`OPEN`).
 * @returns Le ticket, prêt à être restauré dans le panier.
 */
export async function loadResumedTicket(
  saleId: string,
): Promise<TicketActionResult<ResumedTicket>> {
  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    select: {
      id: true,
      invoiceNo: true,
      ticketName: true,
      customerId: true,
      subTotal: true,
      discountAmount: true,
      totalAmount: true,
      status: true,
      cashier: { select: { name: true } },
      shift: { select: { id: true, closedAt: true, registerId: true } },
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          isWholesale: true,
          detailPriceAuthorized: true,
          discount: true,
          note: true,
          product: {
            select: {
              name: true,
              unit: true,
              barcode: true,
              sellPrice: true,
              wholesalePrice: true,
              wholesaleMinQty: true,
            },
          },
        },
      },
    },
  });

  if (sale === null || sale.status !== TicketStatus.OPEN) {
    return { ok: false, code: "ticket-not-found", data: null };
  }

  if (sale.shift.closedAt !== null) {
    return { ok: false, code: "ticket-not-resumable", data: null };
  }

  /*
   * Les **traces de dérogation** sont relues : le responsable et le motif
   * signé ne sont consignés que dans le journal d'audit (`SEC-01`,
   * append-only).
   */
  const traces = await readDerogationTraces([sale.id]);
  const tracesForTicket =
    traces.get(sale.id) ?? new Map<string, DerogationTrace>();

  const lines: SuspendedTicketLine[] = sale.items.map((item) => {
    const trace = tracesForTicket.get(item.productId) ?? null;

    return {
      productId: item.productId,
      name: item.product.name,
      unit: item.product.unit,
      barcode: item.product.barcode,
      quantityMilli: Math.round(item.quantity * 1000),
      unitPrice: item.unitPrice.toString(),
      discountAmount: item.discount.toString(),
      note: item.note ?? "",
      // Indicateur **figé** : c'est lui qui fait foi (CDC v2.10).
      isWholesale: item.isWholesale,
      // Indicateur **figé** de dérogation (CDC v2.13) : les deux indicateurs
      // sont **exclusifs**.
      isDetailPriceAuthorized: item.detailPriceAuthorized,
      detailPriceManagerName: trace?.managerName ?? null,
      detailPriceReason: trace?.reason ?? null,
      sellPrice: item.product.sellPrice.toString(),
      wholesalePrice:
        item.product.wholesalePrice === null
          ? null
          : item.product.wholesalePrice.toString(),
      wholesaleMinQty: item.product.wholesaleMinQty,
    };
  });

  /*
   * **Contrôle de cohérence** (CDC v2.10) : l'indicateur figé est comparé au
   * tarif **courant** du catalogue. Un écart signale un changement de tarif
   * entre la suspension et la reprise : il est **constaté et signalé**, et
   * l'indicateur figé n'est **jamais** réécrit.
   */
  const incoherentLines = sale.items.filter((item) => {
    const wholesaleCents =
      item.product.wholesalePrice === null
        ? null
        : item.product.wholesalePrice.mul(100).toNumber();

    return !isWholesaleIndicatorCoherent(
      item.isWholesale,
      item.unitPrice.mul(100).toNumber(),
      wholesaleCents,
    );
  }).length;

  if (incoherentLines > 0) {
    console.warn(
      `tickets suspendus — ${String(incoherentLines)} ligne(s) dont l'indicateur « prix de gros » figé contredit le tarif courant du catalogue (ticket ${sale.invoiceNo}) : l'indicateur figé est conservé`,
    );
  }

  /*
   * La remise **globale** du ticket est la part de `Sale.discountAmount` qui
   * n'est pas portée par les lignes (`FCT-308`) : elle est restituée avec le
   * panier à la reprise (`RG-013`).
   */
  const ticketDiscountAmount = sale.discountAmount.minus(
    sale.items.reduce(
      (total, item) => total.plus(item.discount),
      new Prisma.Decimal(0),
    ),
  );

  return {
    ok: true,
    code: null,
    data: {
      id: sale.id,
      invoiceNo: sale.invoiceNo,
      ticketName: sale.ticketName ?? "",
      cashierName: sale.cashier.name,
      customerId: sale.customerId,
      shiftId: sale.shift.id,
      registerId: sale.shift.registerId,
      subTotal: sale.subTotal.toString(),
      discountAmount: sale.discountAmount.toString(),
      ticketDiscountAmount: ticketDiscountAmount.toString(),
      totalAmount: sale.totalAmount.toString(),
      lines,
      incoherentLines,
    },
  };
}

/**
 * Trace la **reprise** d'un ticket suspendu — `SEC-01`.
 *
 * La reprise ne modifie **rien** dans le métier : le ticket reste `OPEN`
 * jusqu'à son encaissement (`P3.8`). Seule la **trace** est écrite, afin que
 * la chaîne « suspension → reprise » soit reconstituable.
 *
 * ## La trace nomme **qui reprend**
 *
 * L'entrée de journal porte le **nom du caissier qui reprend** le ticket
 * (`resumedByName`) **et** celui du **caissier d'origine** qui l'avait
 * suspendu (`originCashierName`) : la chaîne est donc reconstituable, et
 * aucune reprise n'est attribuée à la mauvaise personne.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param ticket Ticket repris.
 */
export async function traceTicketResume(
  actor: TicketActor,
  ticket: ResumedTicket,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const shift = await tx.shift.findUnique({
      where: { id: ticket.shiftId },
      select: { id: true, registerId: true, register: { select: { name: true } } },
    });

    await appendTicketAuditEntry(
      tx,
      actor.id,
      TICKET_AUDIT_ACTIONS.RESUME,
      {
        ticketId: ticket.id,
        invoiceNo: ticket.invoiceNo,
        ticketName: ticket.ticketName,
        shiftId: ticket.shiftId,
        registerId: ticket.registerId,
        registerName: shift?.register.name,
        cashierName: actor.name,
        resumedByName: actor.name,
        originCashierName: ticket.cashierName,
        lineCount: ticket.lines.length,
        subTotal: ticket.subTotal,
        discountAmount: ticket.discountAmount,
        totalAmount: ticket.totalAmount,
        occurredAt: new Date().toISOString(),
      },
    );
  });
}

/**
 * Ligne d'un ticket suspendu, lue en base — projection de l'écriture.
 */
interface MergedItemRow {
  /** Produit de la ligne. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité stockée (`Float`, §12). */
  readonly quantity: number;
  /** Coût unitaire figé (`RG-026`). */
  readonly unitCost: Prisma.Decimal;
  /** Prix unitaire figé (`RG-026`). */
  readonly unitPrice: Prisma.Decimal;
  /** Indicateur « prix de gros » figé (`CDC v2.10`). */
  readonly isWholesale: boolean;
  /**
   * Indicateur « prix détail autorisé » figé (`CDC v2.13`).
   *
   * Il est **exclusif** de l'indicateur « prix de gros » : une ligne dérogée
   * ne porte jamais les deux.
   */
  readonly detailPriceAuthorized: boolean;
  /** Remise effective de la ligne. */
  readonly discount: Prisma.Decimal;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string | null;
}

/**
 * Ligne **fusionnée** — une ligne par produit.
 */
interface MergedLine {
  /** Produit de la ligne. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité cumulée, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /** Quantité cumulée, en unités (`Float`, §12). */
  readonly quantity: number;
  /** Coût unitaire figé (`RG-026`). */
  readonly unitCost: Prisma.Decimal;
  /** Prix unitaire appliqué. */
  readonly unitPrice: Prisma.Decimal;
  /** Indicateur « prix de gros » (`CDC v2.10`). */
  readonly isWholesale: boolean;
  /**
   * Indicateur « prix détail autorisé » (`CDC v2.13`).
   *
   * Il ne survit qu'aux lignes **non cumulées** : une ligne dont la quantité
   * a été cumulée est re-tarifiée, et la dérogation ne vaut plus
   * (`RG-008`, `B3`).
   */
  readonly detailPriceAuthorized: boolean;
  /** Remise effective, cumulée et bornée au total brut. */
  readonly discount: Prisma.Decimal;
  /** Total **brut** de la ligne cumulée. */
  readonly subtotal: Prisma.Decimal;
  /** Total net de la ligne. */
  readonly totalPrice: Prisma.Decimal;
  /** Note jointe des lignes fusionnées (`null` si aucune note). */
  readonly note: string | null;
}

/**
 * Ticket suspendu candidat d'une **fusion** — projection de la lecture.
 */
interface MergeSaleRow {
  /** Identifiant de la vente `OPEN`. */
  readonly id: string;
  /** Numéro du ticket (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`). */
  readonly invoiceNo: string;
  /** Nom du ticket (`null` si absent). */
  readonly ticketName: string | null;
  /** Statut du ticket. */
  readonly status: TicketStatus;
  /** Total du ticket. */
  readonly totalAmount: Prisma.Decimal;
  /**
   * Remise totale du ticket (remises de ligne + remise globale) — `FCT-308`.
   */
  readonly discountAmount: Prisma.Decimal;
  /** Shift qui porte le ticket. */
  readonly shift: {
    readonly id: string;
    readonly closedAt: Date | null;
    readonly registerId: string;
    readonly register: { readonly name: string };
  };
  /** Lignes du ticket. */
  readonly items: readonly MergedItemRow[];
}

/**
 * Ligne de catalogue nécessaire au calcul des lignes fusionnées.
 */
interface MergeProductRow {
  /** Identifiant du produit. */
  readonly id: string;
  /** Prix de détail du catalogue. */
  readonly sellPrice: Prisma.Decimal;
  /** Prix de gros du catalogue (`null` si absent). */
  readonly wholesalePrice: Prisma.Decimal | null;
  /** Seuil de bascule du catalogue (`null` si absent). */
  readonly wholesaleMinQty: number | null;
}

/**
 * Calcule les lignes **fusionnées** — une ligne par produit.
 *
 * ## La fonction est **pure** et **partagée**
 *
 * La fusion réelle et son **aperçu** passent tous deux par cette fonction :
 * il n'y a donc **aucune divergence** possible entre ce que le caissier
 * valide dans la boîte de confirmation et ce qui est réellement écrit.
 *
 * ## Les lignes d'un même produit sont **cumulées**
 *
 * Le panier identifie une ligne par son **produit** : la fusion produit donc
 * **une seule ligne par produit**, dont la quantité est la somme des quantités
 * fusionnées. Sans ce cumul, la reprise du ticket fusionné produirait un
 * panier dont deux lignes porteraient le même produit — le panier perdrait
 * alors son invariant d'unicité (`RG-013`).
 *
 * ## Le prix **figé** est conservé quand la ligne est unique
 *
 * Une ligne fusionnée seule conserve son prix figé et son indicateur « prix de
 * gros » figé (`RG-026`, `CDC v2.10`) : la fusion ne re-tarifie rien.
 *
 * ## Le prix est **re-tarifié** quand la quantité est cumulée
 *
 * La quantité d'une ligne cumulée a changé : le prix figé ne peut plus être
 * conservé tel quel. La ligne est alors re-tarifiée selon la règle `RG-008`,
 * sur la **quantité cumulée** et d'après le **catalogue courant** — le
 * serveur étant l'autorité du prix (`AD-17.2`). Le panier de reprise
 * applique exactement la même règle : ticket et panier portent donc toujours
 * le même prix.
 *
 * ## La remise est **bornée** au total brut
 *
 * La remise fusionnée est la somme des remises des lignes cumulées. Elle ne
 * peut pas dépasser le total brut de la ligne cumulée : elle est donc
 * ramenée à ce plafond, comme le fait le panier (`AD-05`).
 *
 * @param items Lignes des deux tickets fusionnés.
 * @param productsById Catalogue courant, indexé par produit.
 * @returns Les lignes fusionnées, une par produit.
 */
function computeMergedLines(
  items: readonly MergedItemRow[],
  productsById: ReadonlyMap<string, MergeProductRow>,
): MergedLine[] {
  const groups = new Map<string, MergedItemRow[]>();

  for (const item of items) {
    const group = groups.get(item.productId);

    if (group === undefined) {
      groups.set(item.productId, [item]);
    } else {
      group.push(item);
    }
  }

  const merged: MergedLine[] = [];

  for (const [productId, group] of groups) {
    const product = productsById.get(productId);

    if (product === undefined) {
      throw new TicketOperationError("unknown-product");
    }

    const first = group[0];

    if (first === undefined) {
      // Impossible : un groupe est créé à partir d'au moins une ligne.
      throw new Error("groupe de lignes fusionnées vide");
    }

    const quantityMilli = group.reduce(
      (total, item) => total + Math.round(item.quantity * 1000),
      0,
    );
    /*
     * La quantité est reprise en **milli-unités entières** : les montants
     * sont donc calculés sur la division **exacte** par 1 000, exactement
     * comme à la suspension — jamais sur une valeur binaire (`AD-19`).
     */
    const summedDiscountCents = group.reduce(
      (total, item) => total + toCents(item.discount),
      0,
    );

    let unitPrice: Prisma.Decimal;
    let isWholesale: boolean;
    let detailPriceAuthorized: boolean;
    let amounts: TicketLineAmounts;

    if (group.length > 1) {
      /*
       * La quantité est cumulée : la ligne est **re-tarifiée** par la même
       * fonction pure que la suspension et la prévisualisation (`D1`) — le
       * prix appliqué est donc exactement celui qu'annoncerait une
       * suspension du même contenu.
       */
      const pricing = priceTicketLine({
        detailUnitPriceCents: toCents(product.sellPrice),
        wholesaleUnitPriceCents:
          product.wholesalePrice === null
            ? null
            : toCents(product.wholesalePrice),
        wholesaleMinQtyMilli: toWholesaleMinQtyMilli(product.wholesaleMinQty),
        quantityMilli,
        discountCents: summedDiscountCents,
      });

      unitPrice = new Prisma.Decimal(pricing.unitPriceCents).div(100);
      isWholesale = pricing.isWholesale;
      /*
       * La quantité a été cumulée : la dérogation ne vaut plus (`RG-008`,
       * `B3`). La ligne est donc écrite comme **non dérogée**.
       */
      detailPriceAuthorized = false;
      amounts = pricing;
    } else {
      /*
       * Ligne unique : le prix **figé** et l'indicateur **figé** sont
       * conservés (`RG-026`, `CDC v2.10`) — la fusion ne re-tarifie rien.
       */
      unitPrice = first.unitPrice;
      isWholesale = first.isWholesale;
      /*
       * La ligne est **unique** : son prix figé et ses indicateurs figés sont
       * conservés tels quels (`CDC v2.10`, `CDC v2.13`).
       */
      detailPriceAuthorized = first.detailPriceAuthorized;
      amounts = computeTicketLineAmounts({
        unitPriceCents: toCents(first.unitPrice),
        quantityMilli,
        discountCents: summedDiscountCents,
      });
    }

    const subtotal = new Prisma.Decimal(amounts.subTotalCents).div(100);
    const discount = new Prisma.Decimal(amounts.discountCents).div(100);

    const notes = group
      .map((item) => (item.note ?? "").trim())
      .filter((note) => note.length > 0)
      .join(" / ")
      .slice(0, TICKET_MAX_NOTE_LENGTH);

    merged.push({
      productId,
      name: first.name,
      quantityMilli,
      quantity: quantityMilli / 1000,
      unitCost: first.unitCost,
      unitPrice,
      isWholesale,
      detailPriceAuthorized,
      discount,
      subtotal,
      totalPrice: new Prisma.Decimal(amounts.totalCents).div(100),
      note: notes.length === 0 ? null : notes,
    });
  }

  return merged;
}

/**
 * Construit les lignes **fusionnées** de deux tickets suspendus.
 *
 * ## Les lignes d'un même produit sont **cumulées**
 *
 * Le panier identifie une ligne par son **produit** : la fusion produit donc
 * **une seule ligne par produit**, dont la quantité est la somme des quantités
 * fusionnées. Sans ce cumul, la reprise du ticket fusionné produirait un
 * panier dont deux lignes porteraient le même produit — le panier perdrait
 * alors son invariant d'unicité (`RG-013`).
 *
 * ## Le prix **figé** est conservé quand la ligne est unique
 *
 * Une ligne fusionnée seule conserve son prix figé et son indicateur « prix
 * de gros » figé (`RG-026`, `CDC v2.10`) : la fusion ne re-tarifie rien.
 *
 * ## Le prix est **re-tarifié** quand la quantité est cumulée
 *
 * La quantité d'une ligne cumulée a changé : le prix figé ne peut plus être
 * conservé tel quel. La ligne est alors re-tarifiée selon la règle `RG-008`,
 * sur la **quantité cumulée** et d'après le **catalogue courant** — le
 * serveur étant l'autorité du prix (`AD-17.2`). Le panier de reprise
 * applique exactement la même règle : ticket et panier portent donc toujours
 * le même prix.
 *
 * ## La remise est **bornée** au total brut
 *
 * La remise fusionnée est la somme des remises des lignes cumulées. Elle ne
 * peut pas dépasser le total brut de la ligne cumulée : elle est donc
 * ramenée à ce plafond, comme le fait le panier (`AD-05`).
 *
 * @param tx Client de transaction Prisma.
 * @param items Lignes des deux tickets fusionnés.
 * @returns Les lignes fusionnées, une par produit.
 */
async function buildMergedLines(
  tx: Prisma.TransactionClient,
  items: readonly MergedItemRow[],
): Promise<MergedLine[]> {
  const productIds = [...new Set(items.map((item) => item.productId))];

  if (productIds.length === 0) {
    return [];
  }

  const products = await tx.product.findMany({
    where: { id: { in: productIds } },
    select: {
      id: true,
      sellPrice: true,
      wholesalePrice: true,
      wholesaleMinQty: true,
    },
  });
  const productsById = new Map(products.map((product) => [product.id, product]));

  return computeMergedLines(items, productsById);
}

/**
 * Extrait la remise **globale** d'un ticket — `FCT-308`.
 *
 * La remise globale est la part de `Sale.discountAmount` qui n'est pas
 * portée par les lignes : elle est donc **déduite** des remises de ligne.
 *
 * @param sale Ticket lu en base.
 * @returns La remise globale du ticket.
 */
function globalDiscountOf(sale: MergeSaleRow): Prisma.Decimal {
  const lineDiscounts = sale.items.reduce(
    (total, item) => total.plus(item.discount),
    new Prisma.Decimal(0),
  );

  return sale.discountAmount.minus(lineDiscounts);
}

/**
 * Retient le **plus petit** de deux montants décimaux.
 *
 * @param left Premier montant.
 * @param right Second montant.
 * @returns Le plus petit des deux.
 */
function minDecimal(left: Prisma.Decimal, right: Prisma.Decimal): Prisma.Decimal {
  return left.lessThanOrEqualTo(right) ? left : right;
}

/**
 * Calcule les totaux d'un ticket **fusionné** — remises globales comprises.
 *
 * ## Les remises globales sont **conservées** (`FCT-308`, `A4`)
 *
 * La fusion **additionne** les remises globales des deux tickets : elle ne
 * peut donc pas les perdre. La remise globale fusionnée est **bornée** au
 * total net des lignes fusionnées : le total ne peut jamais être négatif.
 *
 * ## L'invariant de fusion reste **vrai**
 *
 * Le total fusionné vaut `total des lignes fusionnées − remises globales`.
 * Les deux termes de l'invariant (`total A + total B`) sont construits de la
 * même manière : la comparaison reste donc **équitable** — le total fusionné
 * ne peut pas dépasser la somme des deux totaux.
 *
 * @param mergedLines Lignes fusionnées.
 * @param first Premier ticket.
 * @param second Second ticket.
 * @returns Les totaux du ticket fusionné.
 */
function computeMergedTotals(
  mergedLines: readonly MergedLine[],
  first: MergeSaleRow,
  second: MergeSaleRow,
): {
  readonly subTotal: Prisma.Decimal;
  readonly discountAmount: Prisma.Decimal;
  readonly totalAmount: Prisma.Decimal;
  readonly ticketDiscount: Prisma.Decimal;
} {
  const subTotal = mergedLines.reduce(
    (total, line) => total.plus(line.subtotal),
    new Prisma.Decimal(0),
  );
  const lineDiscount = mergedLines.reduce(
    (total, line) => total.plus(line.discount),
    new Prisma.Decimal(0),
  );
  const lineTotal = mergedLines.reduce(
    (total, line) => total.plus(line.totalPrice),
    new Prisma.Decimal(0),
  );

  const ticketDiscount = minDecimal(
    globalDiscountOf(first).plus(globalDiscountOf(second)),
    lineTotal,
  );

  return {
    subTotal,
    discountAmount: lineDiscount.plus(ticketDiscount),
    totalAmount: lineTotal.minus(ticketDiscount),
    ticketDiscount,
  };
}

/**
 * Fusionne deux **tickets suspendus** — `FCT-307`, `AD-18.5`.
 *
 * ## Ce que fait l'opération
 *
 * Les **lignes** des deux tickets sont **cumulées** par produit sur un seul
 * ticket, les **totaux** sont recalculés, et l'autre ticket est **supprimé**.
 * Le ticket conservé garde son **numéro** : il n'y a donc aucune double
 * numérotation.
 *
 * ## Les prix sont **conservés**, sauf quantité cumulée
 *
 * Une ligne unique conserve son prix **figé**, son coût **figé** et son
 * indicateur « prix de gros » **figé** : la fusion ne re-tarifie rien
 * (`AD-21`, `RG-026`, `CDC v2.10`). Une ligne dont la quantité est cumulée
 * est re-tarifiée selon `RG-008` — voir {@link buildMergedLines}.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param firstSaleId Ticket conservé.
 * @param secondSaleId Ticket fusionné puis supprimé.
 * @returns Le résultat de l'opération.
 */
export async function mergeSuspendedTickets(
  actor: TicketActor,
  firstSaleId: string,
  secondSaleId: string,
): Promise<TicketActionResult<{ readonly invoiceNo: string; readonly lineCount: number }>> {
  if (firstSaleId === secondSaleId) {
    return { ok: false, code: "ticket-merge-invalid", data: null };
  }

  try {
    const data = await prisma.$transaction(async (tx) => {
      const candidates = await loadMergeCandidates(tx, firstSaleId, secondSaleId);

      if (candidates === null) {
        throw new TicketOperationError("ticket-not-found");
      }

      const { first, second } = candidates;

      assertMergeable(first, second);

      const items = [...first.items, ...second.items];
      const mergedLines = await buildMergedLines(tx, items);

      /*
       * Les totaux sont recalculés à partir des **lignes fusionnées** : ils
       * restent donc exacts (`AD-19`). Les **remises globales** des deux
       * tickets sont conservées (`FCT-308`).
       */
      const { subTotal, discountAmount, totalAmount } = computeMergedTotals(
        mergedLines,
        first,
        second,
      );

      /*
       * **Invariant de fusion** (correction `D2`) : le total fusionné ne peut
       * **jamais** dépasser la somme des deux totaux. La garantie est vérifiée
       * **ici**, côté serveur, **avant** toute écriture : si elle était
       * violée, la transaction serait annulée **sans** avoir rien écrit.
       */
      assertMergeTotalNotIncreased(
        toCents(totalAmount),
        toCents(first.totalAmount),
        toCents(second.totalAmount),
      );

      /*
       * Les lignes des **deux** tickets sont supprimées avant d'être
       * réécrites : le ticket conservé ne doit porter que les lignes
       * fusionnées, et non ses lignes initiales doublées.
       */
      await tx.saleItem.deleteMany({
        where: { saleId: { in: [first.id, second.id] } },
      });
      await tx.sale.delete({ where: { id: second.id } });

      await tx.saleItem.createMany({
        data: mergedLines.map((line) => ({
          saleId: first.id,
          productId: line.productId,
          quantity: line.quantity,
          unitCost: line.unitCost,
          unitPrice: line.unitPrice,
          // L'indicateur « prix de gros » suit le prix appliqué (CDC v2.10).
          isWholesale: line.isWholesale,
          /*
           * L'indicateur « prix détail autorisé » suit lui aussi le prix
           * appliqué (`CDC v2.13`) : les deux indicateurs sont **exclusifs**.
           */
          detailPriceAuthorized: line.detailPriceAuthorized,
          discount: line.discount,
          totalPrice: line.totalPrice,
          note: line.note,
        })),
      });

      const mergedName = mergeTicketNames(
        first.ticketName ?? "",
        second.ticketName ?? "",
      );

      await tx.sale.update({
        where: { id: first.id },
        data: {
          ticketName: mergedName,
          subTotal,
          discountAmount,
          totalAmount,
        },
      });

      await appendTicketAuditEntry(
        tx,
        actor.id,
        TICKET_AUDIT_ACTIONS.MERGE,
        {
          ticketId: first.id,
          invoiceNo: first.invoiceNo,
          ticketName: mergedName,
          shiftId: first.shift.id,
          registerId: first.shift.registerId,
          registerName: first.shift.register.name,
          cashierName: actor.name,
          lineCount: mergedLines.length,
          subTotal: subTotal.toString(),
          discountAmount: discountAmount.toString(),
          totalAmount: totalAmount.toString(),
          sourceInvoiceNo: second.invoiceNo,
          mergedInvoiceNo: first.invoiceNo,
          occurredAt: new Date().toISOString(),
        },
      );

      return { invoiceNo: first.invoiceNo, lineCount: mergedLines.length };
    });

    return { ok: true, code: null, data };
  } catch (error) {
    return { ok: false, code: mapTicketError(error), data: null };
  }
}

/**
 * Charge les deux tickets candidats d'une **fusion**.
 *
 * La lecture est **partagée** par la fusion réelle et par son **aperçu** :
 * les deux opérations voient donc exactement les mêmes données.
 *
 * @param client Client de lecture Prisma.
 * @param firstSaleId Ticket conservé.
 * @param secondSaleId Ticket fusionné puis supprimé.
 * @returns Les deux tickets, ou `null` si l'un des deux est introuvable.
 */
async function loadMergeCandidates(
  client: Prisma.TransactionClient,
  firstSaleId: string,
  secondSaleId: string,
): Promise<{
  readonly first: MergeSaleRow;
  readonly second: MergeSaleRow;
} | null> {
  const sales = await client.sale.findMany({
    where: { id: { in: [firstSaleId, secondSaleId] } },
    select: {
      id: true,
      invoiceNo: true,
      ticketName: true,
      status: true,
      totalAmount: true,
      discountAmount: true,
      shift: {
        select: {
          id: true,
          closedAt: true,
          registerId: true,
          register: { select: { name: true } },
        },
      },
      items: {
        select: {
          productId: true,
          quantity: true,
          unitCost: true,
          unitPrice: true,
          isWholesale: true,
          detailPriceAuthorized: true,
          discount: true,
          note: true,
          product: { select: { name: true } },
        },
      },
    },
  });

  const first = sales.find((sale) => sale.id === firstSaleId);
  const second = sales.find((sale) => sale.id === secondSaleId);

  if (first === undefined || second === undefined) {
    return null;
  }

  return {
    first: { ...first, items: first.items.map(toMergedItemRow) },
    second: { ...second, items: second.items.map(toMergedItemRow) },
  };
}

/**
 * Projette une ligne lue en base vers la ligne de fusion.
 *
 * @param item Ligne lue en base.
 * @returns La ligne de fusion.
 */
function toMergedItemRow(item: {
  readonly productId: string;
  readonly quantity: number;
  readonly unitCost: Prisma.Decimal;
  readonly unitPrice: Prisma.Decimal;
  readonly isWholesale: boolean;
  readonly detailPriceAuthorized: boolean;
  readonly discount: Prisma.Decimal;
  readonly note: string | null;
  readonly product: { readonly name: string };
}): MergedItemRow {
  return {
    productId: item.productId,
    name: item.product.name,
    quantity: item.quantity,
    unitCost: item.unitCost,
    unitPrice: item.unitPrice,
    isWholesale: item.isWholesale,
    detailPriceAuthorized: item.detailPriceAuthorized,
    discount: item.discount,
    note: item.note,
  };
}

/**
 * **Invariant de fusion** : le total fusionné ne peut **jamais** dépasser la
 * somme des deux totaux — correction `D2`.
 *
 * ## La garantie est **vérifiée**, pas affichée
 *
 * L'écart entre le prix affiché et le prix appliqué était jusqu'ici constaté
 * par l'interface ; il est désormais **garanti** par le serveur. La
 * comparaison se fait en **centimes entiers** : elle ne dépend donc d'aucun
 * flottant.
 *
 * ## Le refus est un **garde-fou**
 *
 * La re-tarification `RG-008` ne peut qu'abaisser le prix unitaire et les
 * remises sont bornées au total brut : le dépassement ne devrait donc pas
 * se produire. Il **peut** toutefois se produire si le tarif du catalogue a
 * **augmenté** entre la suspension des deux tickets : la fusion est alors
 * refusée, **sans aucune écriture**.
 *
 * @param mergedTotalCents Total du ticket fusionné, en centimes.
 * @param firstTotalCents Total du premier ticket, en centimes.
 * @param secondTotalCents Total du second ticket, en centimes.
 */
function assertMergeTotalNotIncreased(
  mergedTotalCents: number,
  firstTotalCents: number,
  secondTotalCents: number,
): void {
  if (mergedTotalCents > firstTotalCents + secondTotalCents) {
    throw new TicketOperationError("ticket-merge-total-increase");
  }
}

/**
 * Vérifie que deux tickets **peuvent** être fusionnés.
 *
 * @param first Premier ticket.
 * @param second Second ticket.
 */
function assertMergeable(first: MergeSaleRow, second: MergeSaleRow): void {  if (first.status !== TicketStatus.OPEN || second.status !== TicketStatus.OPEN) {
    throw new TicketOperationError("ticket-not-found");
  }

  if (
    first.shift.closedAt !== null ||
    second.shift.closedAt !== null ||
    first.shift.id !== second.shift.id
  ) {
    throw new TicketOperationError("ticket-not-resumable");
  }
}

/**
 * Calcule l'**aperçu** d'une fusion de tickets suspendus — transparence.
 *
 * ## L'aperçu est **produit par le serveur**
 *
 * L'aperçu est calculé par **exactement** la même fonction que la fusion
 * réelle ({@link computeMergedLines}) : il n'y a donc **aucune divergence**
 * entre ce que le caissier valide et ce qui est écrit.
 *
 * ## L'aperçu rend **visible** l'effet de la fusion
 *
 * Il porte les **lignes résultantes** (produit, quantité cumulée, prix
 * unitaire appliqué, badge « Prix gros appliqué », total de ligne), le
 * **total général** du ticket fusionné, et le **total des deux tickets**
 * avant fusion : le caissier voit ainsi que la fusion **cumule** les lignes
 * et **re-tarife** les lignes cumulées sur le catalogue courant.
 *
 * ## L'aperçu ne **modifie rien**
 *
 * L'opération est purement **read-only** : aucune écriture, aucune trace.
 *
 * @param firstSaleId Ticket conservé.
 * @param secondSaleId Ticket fusionné puis supprimé.
 * @returns L'aperçu de la fusion.
 */
export async function previewSuspendedTicketMerge(
  firstSaleId: string,
  secondSaleId: string,
): Promise<TicketActionResult<MergePreview>> {
  if (firstSaleId === secondSaleId) {
    return { ok: false, code: "ticket-merge-invalid", data: null };
  }

  try {
    const candidates = await loadMergeCandidates(prisma, firstSaleId, secondSaleId);

    if (candidates === null) {
      return { ok: false, code: "ticket-not-found", data: null };
    }

    const { first, second } = candidates;

    assertMergeable(first, second);

    const mergedLines = await buildMergedLines(prisma, [
      ...first.items,
      ...second.items,
    ]);

    const { subTotal, discountAmount, totalAmount } = computeMergedTotals(
      mergedLines,
      first,
      second,
    );

    const lines: MergePreviewLine[] = mergedLines.map((line) => ({
      productId: line.productId,
      name: line.name,
      quantityMilli: line.quantityMilli,
      unitPrice: line.unitPrice.toString(),
      isWholesale: line.isWholesale,
      discountAmount: line.discount.toString(),
      subTotal: line.subtotal.toString(),
      totalAmount: line.totalPrice.toString(),
    }));

    /*
     * **Invariant de fusion** (correction `D2`) : l'aperçu **indique** le
     * dépassement au lieu d'annoncer un total supérieur. La fusion serait
     * alors refusée par le serveur — l'aperçu ne peut donc pas laisser le
     * caissier valider à l'aveugle un total impossible.
     */
    const totalIncreaseDetected =
      toCents(totalAmount) >
      toCents(first.totalAmount) + toCents(second.totalAmount);

    return {
      ok: true,
      code: null,
      data: {
        lines,
        subTotal: subTotal.toString(),
        discountAmount: discountAmount.toString(),
        totalAmount: totalAmount.toString(),
        firstTotalAmount: first.totalAmount.toString(),
        secondTotalAmount: second.totalAmount.toString(),
        combinedTotalAmount: first.totalAmount
          .plus(second.totalAmount)
          .toString(),
        totalIncreaseDetected,
      },
    };
  } catch (error) {
    return { ok: false, code: mapTicketError(error), data: null };
  }
}

/**
 * Supprime un **ticket suspendu** — `FCT-307`, `AD-18.6`, `SEC-01`.
 *
 * La suppression est **tracée** : l'entrée de journal porte le numéro, le
 * nom, le nombre de lignes et le total du ticket supprimé. Le journal
 * d'audit reste **append-only** : la suppression porte sur la vente, jamais
 * sur une entrée de journal.
 *
 * ## Qui peut supprimer un ticket (correction `D3`)
 *
 * Le droit de suppression suit le **shift**, pas la **personne** : un ticket
 * appartient à la **caisse**, et la traçabilité passe par le journal d'audit
 * (`SEC-01`), pas par un verrou de propriété.
 *
 * - un ticket du **shift ouvert courant** est supprimable par **tout
 *   caissier** qui travaille dans ce shift (permission `checkout`) — y
 *   compris un ticket suspendu par un collègue, ou le ticket qu'il vient de
 *   produire en **fusionnant** deux tickets ;
 * - un ticket d'un shift **clôturé** ne peut être supprimé que par un
 *   porteur de la permission **`management`** (`ADMIN` / `MANAGER`).
 *
 * Le contrôle est appliqué **côté serveur** : le client ne peut pas contourner
 * la Server Action. Le refus porte le code applicatif explicite
 * `ticket-delete-forbidden`.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param saleId Identifiant du ticket (`OPEN`).
 * @returns Le résultat de l'opération.
 */
export async function deleteSuspendedTicket(
  actor: TicketActor,
  saleId: string,
): Promise<TicketActionResult<{ readonly invoiceNo: string }>> {
  try {
    const data = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        select: {
          id: true,
          invoiceNo: true,
          ticketName: true,
          status: true,
          shift: {
            select: {
              id: true,
              registerId: true,
              closedAt: true,
              register: { select: { name: true } },
            },
          },
          _count: { select: { items: true } },
        },
      });

      if (sale === null || sale.status !== TicketStatus.OPEN) {
        throw new TicketOperationError("ticket-not-found");
      }

      /*
       * **Shift ouvert courant** : il est résolu **côté serveur**, sur la
       * caisse qui porte le ticket (`Shift` / `Register`). Le ticket
       * appartient à la caisse : c'est ce shift — et non son auteur — qui
       * détermine le droit de suppression.
       */
      const currentShift = await tx.shift.findFirst({
        where: { registerId: sale.shift.registerId, closedAt: null },
        orderBy: { openedAt: "desc" },
        select: { id: true },
      });

      const belongsToCurrentShift =
        currentShift !== null && currentShift.id === sale.shift.id;

      /*
       * Un ticket du shift courant est supprimable par tout caissier de la
       * caisse ; un ticket d'un shift **clôturé** exige un responsable. Aucun
       * filtre par `cashierId` n'est appliqué : la traçabilité est assurée
       * par la trace d'audit, qui nomme l'auteur de la suppression.
       */
      if (
        !belongsToCurrentShift &&
        !actor.capabilities.includes("management")
      ) {
        throw new TicketOperationError("ticket-delete-forbidden");
      }

      await tx.sale.delete({ where: { id: sale.id } });

      await appendTicketAuditEntry(
        tx,
        actor.id,
        TICKET_AUDIT_ACTIONS.DELETE,
        {
          ticketId: sale.id,
          invoiceNo: sale.invoiceNo,
          ticketName: sale.ticketName ?? "",
          shiftId: sale.shift.id,
          registerId: sale.shift.registerId,
          registerName: sale.shift.register.name,
          cashierName: actor.name,
          lineCount: sale._count.items,
          occurredAt: new Date().toISOString(),
        },
      );

      return { invoiceNo: sale.invoiceNo };
    });

    return { ok: true, code: null, data };
  } catch (error) {
    return { ok: false, code: mapTicketError(error), data: null };
  }
}
