import { businessDayBounds } from "@/lib/purchase-reference";
import {
  resolveLinePricing,
  type DetailPriceDerogation,
} from "@/lib/pos-wholesale";

/**
 * Domaine **pur** des **tickets suspendus** du terminal POS — `FCT-307`,
 * `RG-013`, `RG-020`, `SEC-01`, et les décisions d'architecture `AD-18`,
 * `AD-19`, `AD-20`, `AD-21`.
 *
 * ## Ce que ce module contient
 *
 * - le **vocabulaire** du module : actions d'audit, codes d'erreur, types de
 *   vue échangés entre le serveur et le client ;
 * - les **règles de saisie** : nommage obligatoire du ticket, format du
 *   numéro de ticket ;
 * - la **construction du numéro** `SUSP-YYYYMMDD-XXXX` (ticket **suspendu**,
 *   `CDC v2.11`) et `REC-YYYYMMDD-XXXX` (vente **validée**, `P3.8`) ;
 * - la **tarification d'une ligne** ({@link priceTicketLine}), fonction pure
 *   **partagée** par la prévisualisation, la suspension et la fusion : le
 *   prix annoncé au caissier est donc **exactement** le prix enregistré.
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est importable par un composant client, par un Server Component et par
 * un test unitaire, sans effet de bord.
 *
 * ## Le numéro d'un ticket **suspendu** est un `SUSP-` (`CDC v2.11`)
 *
 * Un ticket suspendu (`status = OPEN`) n'est **pas** encaissé : il ne peut
 * donc **pas** consommer un numéro de **reçu** (`REC-`), sous peine de trouer
 * la séquence des reçus. Les deux séquences sont **indépendantes** :
 * `SUSP-YYYYMMDD-XXXX` pour la suspension, `REC-YYYYMMDD-XXXX` pour la vente
 * validée (`P3.8`) — le ticket reprend alors un **nouveau** numéro de reçu.
 *
 * ## Le jour d'affaires est celui de **Cameroon**
 *
 * Le jour porté par le numéro de ticket est calculé sur le fuseau **fixe** de
 * la boutique (`UTC+01:00`, sans heure d'été) : deux serveurs situés à des
 * fuseaux différents produisent donc le **même** numéro pour le même ticket.
 * Le calcul est **partagé** avec les références de bons de commande
 * (`src/lib/purchase-reference.ts`) : une seule implémentation du jour
 * d'affaires dans le projet.
 *
 * ## Les montants transitent en **chaîne décimale exacte** (`RG-014`)
 *
 * Aucun montant n'est transporté en `Float` : les vues portent des chaînes
 * (`"11500.00"`), que l'interface formate avec `formatFCFA()` (`RG-029`).
 */

/**
 * Préfixe du numéro d'un ticket **suspendu** (`SUSP-YYYYMMDD-XXXX`) —
 * `CDC v2.11`.
 *
 * Un ticket suspendu n'est pas encaissé : il ne consomme donc **aucun**
 * numéro de reçu.
 */
export const TICKET_SUSPENDED_INVOICE_PREFIX = "SUSP";

/**
 * Préfixe du numéro d'une vente **validée** (`REC-YYYYMMDD-XXXX`) — §13.
 *
 * La séquence est **distincte** de celle des tickets suspendus : elle n'est
 * consommée qu'au moment de la **validation** (`P3.8`).
 */
export const RECEIPT_INVOICE_PREFIX = "REC";

/**
 * Préfixes de numéro de ticket connus du module — `CDC v2.11`.
 */
export type TicketInvoicePrefix =
  | typeof TICKET_SUSPENDED_INVOICE_PREFIX
  | typeof RECEIPT_INVOICE_PREFIX;

/** Nombre de chiffres du rang du jour dans le numéro de ticket. */
export const TICKET_INVOICE_SEQUENCE_DIGITS = 4;

/** Rang maximal du jour, compatible avec le format à quatre chiffres. */
export const TICKET_MAX_SEQUENCE = 9_999;

/** Longueur minimale du nom d'un ticket suspendu (`FCT-307`). */
export const TICKET_NAME_MIN_LENGTH = 2;

/** Longueur maximale du nom d'un ticket suspendu. */
export const TICKET_NAME_MAX_LENGTH = 60;

/**
 * Longueur maximale de la **note d'une ligne** — `FCT-305`.
 *
 * La note est jointe lors d'une **fusion** de lignes de même produit : la
 * longueur est donc bornée pour que la note jointe reste affichable.
 */
export const TICKET_MAX_NOTE_LENGTH = 240;

/**
 * Échelle des quantités : milli-unités (`1` unité = `1 000` milli-unités) —
 * `AD-19`.
 */
export const TICKET_QUANTITY_SCALE = 1000;

/**
 * Montants d'une ligne de ticket — **centimes entiers**.
 *
 * Les montants ne transitent **jamais** par un flottant : ils sont calculés
 * en centimes entiers, puis convertis en chaîne décimale exacte à la
 * frontière (`RG-014`).
 */
export interface TicketLineAmounts {
  /** Total **brut** de la ligne, en centimes. */
  readonly subTotalCents: number;
  /** Remise **effective** de la ligne, en centimes. */
  readonly discountCents: number;
  /** Total **net** de la ligne, en centimes. */
  readonly totalCents: number;
}

/**
 * Calcule les montants d'une ligne à partir d'un prix unitaire **appliqué** —
 * `AD-19`.
 *
 * ## L'arithmétique est **entière** (`BigInt`)
 *
 * Le total brut est `prix unitaire × quantité`, la quantité étant exprimée
 * en **milli-unités**. La division par `1 000` est donc exacte, et l'arrondi
 * commercial est appliqué **au centime** (demi-supérieur) — jamais au
 * flottant.
 *
 * ## La remise est **bornée** au total brut
 *
 * Une remise ne peut pas dépasser le total brut de la ligne : elle est donc
 * ramenée à ce plafond. Cette borne est **défensive** — le refus applicatif
 * est posé par {@link checkTicketDiscount}, avant l'appel.
 *
 * @param input Prix unitaire appliqué, quantité et remise demandée.
 * @returns Les montants de la ligne, en centimes entiers.
 */
export function computeTicketLineAmounts(input: {
  /** Prix unitaire **appliqué**, en centimes entiers. */
  readonly unitPriceCents: number;
  /** Quantité, en **milli-unités entières**. */
  readonly quantityMilli: number;
  /** Remise demandée, en centimes entiers. */
  readonly discountCents: number;
}): TicketLineAmounts {
  const quantity = BigInt(Math.trunc(input.quantityMilli));
  const unitPrice = BigInt(Math.trunc(input.unitPriceCents));
  const scale = BigInt(TICKET_QUANTITY_SCALE);

  /*
   * Arrondi commercial (demi-supérieur) au centime : `(prix × quantité) / 1 000`
   * est exact en `BigInt`, l'arrondi n'est donc appliqué qu'une seule fois.
   */
  const gross = (unitPrice * quantity + scale / 2n) / scale;
  const requested = BigInt(Math.trunc(input.discountCents));
  const discount = requested < 0n ? 0n : requested > gross ? gross : requested;

  return {
    subTotalCents: Number(gross),
    discountCents: Number(discount),
    totalCents: Number(gross - discount),
  };
}

/**
 * Tarification d'une ligne de ticket — `RG-008`, `CTX-09`.
 *
 * ## Une **seule** fonction pure sert les trois chemins
 *
 * La **prévisualisation** de la suspension, la **suspension** elle-même et la
 * **fusion** de tickets passent toutes par cette fonction : il n'y a donc
 * aucune divergence possible entre le prix annoncé au caissier et le prix
 * **enregistré**.
 *
 * ## La règle de bascule est celle du **domaine de gros**
 *
 * Le prix de gros s'applique si et seulement si le produit en porte un, que
 * le seuil est atteint (seuil **inclusif**) et que la quantité de la ligne
 * est celle demandée : la fonction ne connaît ni le panier, ni la base — elle
 * ne manipule que des **centimes** et des **milli-unités**.
 *
 * @param input Données de tarification de la ligne.
 * @returns Le prix appliqué, l'indicateur « prix de gros » et les montants.
 */
export function priceTicketLine(input: {
  /** Prix unitaire de **détail**, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** Prix unitaire de **gros**, en centimes entiers (`null` si absent). */
  readonly wholesaleUnitPriceCents: number | null;
  /** Seuil de bascule, en milli-unités (`null` si absent). */
  readonly wholesaleMinQtyMilli: number | null;
  /** Quantité de la ligne, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Remise demandée, en centimes entiers. */
  readonly discountCents: number;
  /**
   * Dérogation « prix détail autorisé » (`RG-008`, dernière clause).
   *
   * Elle est **absente** pour une ligne non dérogée : la règle `RG-008`
   * s'applique alors normalement (prix de gros automatique).
   */
  readonly derogation?: DetailPriceDerogation | null;
}): TicketLineAmounts & {
  /** Prix unitaire **appliqué**, en centimes entiers. */
  readonly unitPriceCents: number;
  /** `true` si le prix de gros est appliqué (`RG-008`). */
  readonly isWholesale: boolean;
  /** `true` si la dérogation « prix détail autorisé » est appliquée. */
  readonly isDerogated: boolean;
} {
  const pricing = resolveLinePricing({
    detailUnitPriceCents: input.detailUnitPriceCents,
    wholesaleUnitPriceCents: input.wholesaleUnitPriceCents,
    wholesaleMinQtyMilli: input.wholesaleMinQtyMilli,
    quantityMilli: input.quantityMilli,
    derogation: input.derogation ?? null,
  });

  return {
    unitPriceCents: pricing.appliedUnitPriceCents,
    isWholesale: pricing.isWholesale,
    isDerogated: pricing.isDerogated,
    ...computeTicketLineAmounts({
      unitPriceCents: pricing.appliedUnitPriceCents,
      quantityMilli: input.quantityMilli,
      discountCents: input.discountCents,
    }),
  };
}

/**
 * Contrôle la **remise** d'une ligne de ticket — `RG-009`.
 *
 * ## Les deux refus
 *
 * - une remise **négative** ou **supérieure au total brut** de la ligne est
 *   **invalide** (`invalid-discount`) ;
 * - une remise **supérieure à 10 %** du total brut exige la validation du
 *   **PIN Manager** (`discount-requires-pin`, `P3.4` / `FCT-308`).
 *
 * ## Le seuil est **inclusif**
 *
 * Une remise **exactement** égale à 10 % du total brut reste **autorisée** :
 * `RG-009` vise « > 10 % ».
 *
 * @param subTotalCents Total brut de la ligne, en centimes.
 * @param discountCents Remise demandée, en centimes.
 * @returns Le code de refus, ou `null` si la remise est acceptable.
 */
export function checkTicketDiscount(
  subTotalCents: number,
  discountCents: number,
): "invalid-discount" | "discount-requires-pin" | null {
  if (discountCents < 0 || discountCents > subTotalCents) {
    return "invalid-discount";
  }

  if (discountCents * 10 > subTotalCents) {
    return "discount-requires-pin";
  }

  return null;
}

/**
 * Actions de journalisation du module **tickets** — `SEC-01`, `AD-18.6`.
 *
 * Le vocabulaire est **figé** : ces chaînes constituent le journal d'audit et
 * ne sont jamais construites dynamiquement.
 */
export const TICKET_AUDIT_ACTIONS = {
  /** Suspension d'un ticket (création d'une vente `OPEN`). */
  SUSPEND: "TICKET_SUSPEND",
  /** Reprise d'un ticket suspendu par le panier. */
  RESUME: "TICKET_RESUME",
  /** Fusion de deux tickets suspendus. */
  MERGE: "TICKET_MERGE",
  /** Suppression d'un ticket suspendu. */
  DELETE: "TICKET_DELETE",
  /**
   * Remise **globale** du ticket au-delà du seuil de `RG-009` — `FCT-308`,
   * `SEC-01`.
   */
  TICKET_DISCOUNT_APPLIED: "TICKET_DISCOUNT_APPLIED",
  /**
   * Remise de **ligne** au-delà du seuil de `RG-009`, autorisée par le PIN
   * Manager — `RG-009`, `SEC-01`.
   */
  LINE_DISCOUNT_AUTHORIZED: "LINE_DISCOUNT_AUTHORIZED",
  /**
   * Retour au **prix de détail** d'une ligne, autorisé par le PIN Manager —
   * `RG-008` (dernière clause), `SEC-01`.
   */
  LINE_DETAIL_PRICE_AUTHORIZED: "LINE_DETAIL_PRICE_AUTHORIZED",
  /**
   * Annulation d'un **article** d'un ticket suspendu — `RG-010`, `SEC-01`.
   */
  TICKET_ITEM_CANCELLED: "TICKET_ITEM_CANCELLED",
} as const;

/** Action de journalisation du module tickets. */
export type TicketAuditAction =
  (typeof TICKET_AUDIT_ACTIONS)[keyof typeof TICKET_AUDIT_ACTIONS];

/**
 * Codes d'erreur du module **tickets**.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (message attendu par le caissier) et ne contiennent jamais de
 * trace SQL ni de donnée de paiement.
 */
export type TicketErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise (`checkout`). */
  | "forbidden"
  /** Aucun shift ouvert : la suspension est impossible (`RG-020`). */
  | "shift-required"
  /** Le shift visé est clôturé. */
  | "shift-closed"
  /** Le nom du ticket est obligatoire (`FCT-307`). */
  | "ticket-name-required"
  /** Le panier est vide : rien à suspendre. */
  | "empty-cart"
  /** Le ticket visé n'existe pas (ou n'est plus suspendu). */
  | "ticket-not-found"
  /** Le ticket appartient à un shift clôturé : il n'est plus reprenable. */
  | "ticket-not-resumable"
  /** Les deux tickets à fusionner ne sont pas distincts. */
  | "ticket-merge-invalid"
  /** Une quantité de ligne est illisible ou hors plafond. */
  | "invalid-quantity"
  /** Une remise de ligne est illisible ou supérieure au total de la ligne. */
  | "invalid-discount"
  /**
   * Une remise de ligne dépasse la limite de 10 % (`RG-009`) : la validation
   * du PIN Manager est requise.
   */
  | "discount-requires-pin"
  /**
   * Le retour au **prix de détail** d'une ligne exige la validation du PIN
   * Manager (`RG-008`, dernière clause) : aucune autorisation n'a été
   * présentée.
   */
  | "detail-price-requires-pin"
  /**
   * L'autorisation de retour au prix de détail est **invalide** : elle est
   * forgée, expirée, déjà utilisée, de mauvais périmètre, ou liée à une autre
   * ligne ou à une autre quantité (`RG-008`, `SEC-02`).
   */
  | "detail-price-authorization-invalid"
  /** Un produit du panier n'existe plus au catalogue. */
  | "unknown-product"
  /** Le client associé au ticket n'existe plus. */
  | "unknown-customer"
  /**
   * La suppression d'un ticket d'un **shift clôturé** est réservée à un
   * porteur de la permission `management` (arbitrage de l'architecte,
   * `P3.3`, correction `D3`).
   */
  | "ticket-delete-forbidden"
  /**
   * La fusion produirait un total **supérieur** à la somme des deux tickets :
   * elle est **refusée** et **aucune** écriture n'est faite (correction
   * `D2`).
   */
  | "ticket-merge-total-increase"
  /**
   * L'autorisation du PIN Manager est **absente**, **forgée**, **expirée**,
   * **déjà utilisée** ou de **mauvais périmètre** : l'action sensible est
   * refusée (`A1`).
   */
  | "manager-authorization-invalid"
  /**
   * Le **motif** de l'action sensible est obligatoire (`NFR-06`, `RG-010`).
   */
  | "reason-required"
  /**
   * L'article visé n'existe pas dans le ticket (`RG-010`).
   */
  | "ticket-item-not-found"
  /**
   * La vente est **encaissée** : son annulation relève d'un **remboursement**
   * (`FCT-408`, `P3.8`) et non d'une annulation d'article (`RG-010`).
   */
  | "sale-cancellation-requires-refund"
  /**
   * La remise **globale** du ticket est illisible (`FCT-308`).
   */
  | "invalid-ticket-discount"
  /** Le numéro de ticket n'a pas pu être attribué (conflit répété). */
  | "ticket-number-conflict"
  /** Échec inattendu. */
  | "unknown";

/**
 * Résultat d'une opération sur les tickets suspendus.
 *
 * @typeParam T Type de la charge utile renvoyée en cas de succès.
 */
export interface TicketActionResult<T> {
  /** `true` si l'opération a réussi. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: TicketErrorCode | null;
  /** Charge utile de l'opération, `null` en cas d'échec. */
  readonly data: T | null;
}

/**
 * Ligne **appliquée** par le serveur lors d'une suspension — `FCT-307`.
 *
 * Le serveur est l'autorité du prix (`AD-17.2`) : il renvoie les montants
 * **réellement enregistrés**, afin que l'interface puisse les **comparer** à
 * ceux affichés dans le panier et signaler tout écart (changement de tarif
 * du catalogue entre l'ajout de la ligne et la suspension).
 */
export interface SuspendedAppliedLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /** Prix unitaire **appliqué**, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** `true` si le prix de gros a été appliqué (`RG-008`, `FCT-309`). */
  readonly isWholesale: boolean;
  /**
   * `true` si le **prix de détail autorisé** a été appliqué à la ligne
   * (`RG-008`, dernière clause).
   *
   * L'interface affiche alors le badge « Prix détail appliqué (autorisé) »
   * **à la place** du badge « Prix gros appliqué » : la ligne a été dérogée
   * par un responsable.
   *
   * Le champ est **optionnel** : une vue produite par une version
   * antérieure de l'application ne le porte pas.
   */
  readonly isDetailPriceAuthorized?: boolean;
  /**
   * Nom du **responsable** qui a dérogé la ligne (`null` si la ligne n'est
   * pas dérogée) — `RG-008`, `SEC-01`.
   *
   * Il permet à l'interface de nommer le responsable : la ligne dérogée est
   * donc **attribuée**, jamais anonyme.
   */
  readonly detailPriceManagerName?: string | null;
  /** Remise **effective** de la ligne, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total **brut** de la ligne, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Total **net** de la ligne, en chaîne décimale exacte. */
  readonly totalAmount: string;
}

/** Charge utile d'une **suspension** de ticket — `FCT-307`. */
export interface TicketSuspendData {
  /** Identifiant de la vente `OPEN` créée. */
  readonly saleId: string;
  /** Numéro du ticket (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`). */
  readonly invoiceNo: string;
  /** Lignes **appliquées** par le serveur (tarif de l'instant). */
  readonly lines: readonly SuspendedAppliedLine[];
  /** Sous-total du ticket, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total du ticket, en chaîne décimale exacte. */
  readonly totalAmount: string;
}

/**
 * Résultat d'une **suspension** de ticket — `FCT-307`.
 */
export type TicketSuspendResult = TicketActionResult<TicketSuspendData>;

/**
 * Écart de tarif **constaté** entre le panier affiché et l'écriture réelle —
 * transparence de la suspension (`P3.3`).
 *
 * L'écart est **informationnel** : la suspension reste possible — le serveur
 * fait foi — mais il est **visible**, jamais passé inaperçu.
 */
export interface SuspendedPriceChange {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Prix unitaire **affiché** dans le panier avant la suspension. */
  readonly displayedUnitPrice: string;
  /** Prix unitaire **appliqué** par le serveur. */
  readonly appliedUnitPrice: string;
  /** `true` si le prix de gros a été appliqué (`RG-008`). */
  readonly isWholesale: boolean;
}

/**
 * Résultat d'une suspension, **augmenté** des écarts de tarif constatés.
 */
export interface TicketSuspendOutcome extends TicketSuspendResult {
  /** Écarts de tarif entre le panier affiché et l'écriture réelle. */
  readonly priceChanges: readonly SuspendedPriceChange[];
}

/**
 * **Prévisualisation** de la suspension — prix qui sera **enregistré**.
 *
 * ## Ce que la prévisualisation apporte
 *
 * Le caissier connaît le prix **appliqué** par le serveur **avant** de
 * confirmer la suspension : la prévisualisation est donc produite par la
 * **même fonction pure** que la suspension, et ne peut donc pas en diverger.
 *
 * ## L'opération est **en lecture seule**
 *
 * Aucune écriture, aucune trace d'audit : la prévisualisation ne consomme
 * aucun numéro de ticket et ne modifie rien.
 */
export interface TicketSuspendPreview {
  /** Lignes **appliquées** par le serveur (tarif de l'instant). */
  readonly lines: readonly SuspendedAppliedLine[];
  /** Sous-total du ticket, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total du ticket, en chaîne décimale exacte. */
  readonly totalAmount: string;
}

/**
 * Résultat de la **prévisualisation** de la suspension : l'aperçu serveur et
 * les écarts avec les prix **affichés** dans le panier.
 */
export interface TicketSuspendPreviewOutcome {
  /** Aperçu du serveur. */
  readonly preview: TicketSuspendPreview;
  /** Écarts entre le prix affiché dans le panier et le prix appliqué. */
  readonly priceChanges: readonly SuspendedPriceChange[];
}

/**
 * Ligne **résultante** d'une fusion de tickets — aperçu avant confirmation.
 */
export interface MergePreviewLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité **cumulée**, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /** Prix unitaire **appliqué** après cumul, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** `true` si le prix de gros s'applique à la quantité cumulée (`RG-008`). */
  readonly isWholesale: boolean;
  /** Remise **effective** de la ligne cumulée, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total **brut** de la ligne cumulée, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Total **net** de la ligne cumulée, en chaîne décimale exacte. */
  readonly totalAmount: string;
}

/**
 * Aperçu d'une fusion de tickets — **calculé par le serveur**.
 *
 * L'aperçu est produit par **exactement** les mêmes règles que la fusion
 * réelle : il n'y a donc **aucune divergence** possible entre ce que le
 * caissier valide et ce qui est écrit.
 */
export interface MergePreview {
  /** Lignes résultantes de la fusion, une par produit. */
  readonly lines: readonly MergePreviewLine[];
  /** Sous-total du ticket fusionné, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket fusionné, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Total du ticket fusionné, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Total du premier ticket, avant fusion, en chaîne décimale exacte. */
  readonly firstTotalAmount: string;
  /** Total du second ticket, avant fusion, en chaîne décimale exacte. */
  readonly secondTotalAmount: string;
  /**
   * Total des **deux** tickets avant fusion, en chaîne décimale exacte.
   *
   * C'est la référence qui rend **visible** l'effet de la fusion : la fusion
   * cumule les quantités et re-tarife les lignes cumulées sur le catalogue
   * courant, elle ne peut donc pas laisser le caissier valider à l'aveugle.
   */
  readonly combinedTotalAmount: string;
  /**
   * `true` si le total fusionné **dépasserait** la somme des deux tickets.
   *
   * L'invariant « le total fusionné ne peut jamais augmenter le total » est
   * une **garantie serveur** : le serveur **refuse** alors la fusion
   * (`ticket-merge-total-increase`, correction `D2`). L'aperçu **indique**
   * donc le dépassement au lieu d'annoncer un total supérieur — il ne peut
   * jamais laisser le caissier valider à l'aveugle un total impossible.
   */
  readonly totalIncreaseDetected: boolean;
}

/**
 * Ligne d'un ticket suspendu, lue en base — sérialisable.
 */
export interface SuspendedTicketLine {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Code-barres du produit (`null` si absent). */
  readonly barcode: string | null;
  /** Quantité, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /**
   * Prix unitaire **figé** au moment de la suspension (`SaleItem.unitPrice`),
   * en chaîne décimale exacte — c'est ce prix que la reprise restaure
   * (`AD-21`).
   */
  readonly unitPrice: string;
  /** Remise **effective** de la ligne, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string;
  /**
   * Indicateur « prix de gros » **figé** à la suspension
   * (`SaleItem.isWholesale`, CDC v2.10).
   *
   * C'est **lui** qui fait foi à la reprise : le badge « Prix gros appliqué »
   * (`FCT-309`) et le libellé « (Prix gros) » (§13, règle 3) s'appuient sur
   * cette valeur, **jamais** sur le tarif du catalogue au moment de la
   * lecture — un changement de tarif ne peut donc pas faire disparaître
   * l'indicateur d'une vente réellement faite au prix de gros.
   */
  readonly isWholesale: boolean;
  /**
   * `true` si la ligne a été vendue au **prix de détail sur dérogation**
   * (`SaleItem.detailPriceAuthorized`, `CDC v2.13`).
   *
   * L'indicateur est **figé à la suspension**, comme `isWholesale`,
   * `unitPrice` et `unitCost` (`RG-026`) : la dérogation **survit** à la
   * suspension et à la reprise, et reste **auditable**. Les deux indicateurs
   * sont **exclusifs** : une ligne dérogée ne porte jamais l'indicateur «
   * prix de gros ».
   */
  readonly isDetailPriceAuthorized?: boolean;
  /**
   * Nom du **responsable** qui a dérogé la ligne (`null` si la ligne n'est
   * pas dérogée) — `RG-008`, `SEC-01`.
   *
   * Il est relu dans le journal d'audit (`LINE_DETAIL_PRICE_AUTHORIZED`) :
   * la ligne dérogée est donc **attribuée**, et l'interface peut nommer le
   * responsable.
   *
   * Le champ est **optionnel** : une ligne écrite avant `CDC v2.13` ne le
   * porte pas.
   */
  readonly detailPriceManagerName?: string | null;
  /**
   * Motif **signé** de la dérogation (`null` si la ligne n'est pas dérogée) —
   * `E1`, `NFR-06`.
   *
   * Le champ est **optionnel** : une ligne écrite avant `CDC v2.13` ne le
   * porte pas.
   */
  readonly detailPriceReason?: string | null;
  /** Prix de détail du catalogue — sert à la re-tarification (`AD-17.2`). */
  readonly sellPrice: string;
  /** Prix de gros du catalogue (`null` si absent). */
  readonly wholesalePrice: string | null;
  /** Seuil de bascule du catalogue (`null` si absent). */
  readonly wholesaleMinQty: number | null;
}

/**
 * Ticket suspendu, repris dans le panier — `RG-013`, `AD-21`.
 */
export interface ResumedTicket {
  /** Identifiant de la vente `OPEN`. */
  readonly id: string;
  /** Numéro du ticket (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`). */
  readonly invoiceNo: string;
  /** Nom du ticket. */
  readonly ticketName: string;
  /**
   * Nom du **caissier d'origine** — celui qui a suspendu le ticket.
   *
   * Un caissier qui reprend le ticket d'un collègue doit savoir **de qui** il
   * le reprend (`P3.3`, transparence de la reprise).
   */
  readonly cashierName: string;
  /** Client associé (`null` si aucun) — `RG-013`. */
  readonly customerId: string | null;
  /** Identifiant du shift qui porte le ticket. */
  readonly shiftId: string;
  /** Identifiant de la caisse qui porte le ticket. */
  readonly registerId: string;
  /** Sous-total du ticket, en chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise totale du ticket, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /**
   * Remise **globale** du ticket, en chaîne décimale exacte — `FCT-308`.
   *
   * C'est la part **globale** de `Sale.discountAmount` : elle s'applique
   * après les remises de ligne et elle est bornée au total. Elle est
   * restaurée avec le panier lors de la reprise (`RG-013`).
   *
   * Le champ est **optionnel** : une vue produite par une version
   * antérieure de l'application ne le porte pas, et le panier la traite
   * alors comme une remise **nulle**.
   */
  readonly ticketDiscountAmount?: string;
  /** Total du ticket, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Lignes du ticket, dans leur ordre de création. */
  readonly lines: readonly SuspendedTicketLine[];
  /**
   * Nombre de lignes dont l'indicateur figé **contredit** le tarif du
   * catalogue — **contrôle de cohérence** (CDC v2.10).
   *
   * Un tel écart signale un **changement de tarif du catalogue** entre la
   * suspension et la reprise : il est **constaté et signalé**, l'indicateur
   * figé n'est **jamais** réécrit.
   */
  readonly incoherentLines: number;
}

/**
 * Ligne d'un **ticket suspendu**, résumé pour la liste « Tickets (N) » —
 * `FCT-307`, `FCT-309`.
 */
export interface SuspendedTicketLineSummary {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
  /** Prix unitaire **figé** à la suspension, en chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Remise **effective** de la ligne, en chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string;
  /**
   * Indicateur « prix de gros » **figé** à la suspension (`CDC v2.10`) : c'est
   * lui qui porte le badge « Prix gros appliqué » (`FCT-309`) dans la liste.
   */
  readonly isWholesale: boolean;
  /**
   * `true` si la ligne a été vendue au **prix de détail sur dérogation**
   * (`SaleItem.detailPriceAuthorized`, `CDC v2.13`).
   *
   * L'indicateur est **figé à la suspension** : la liste « Tickets (N) »
   * affiche donc le badge « Prix détail appliqué (autorisé) » sans jamais
   * reconstituer la dérogation par comparaison de prix.
   */
  readonly isDetailPriceAuthorized?: boolean;
  /**
   * Nom du **responsable** qui a dérogé la ligne (`null` si la ligne n'est
   * pas dérogée) — `RG-008`, `SEC-01`.
   *
   * Le champ est **optionnel** : une ligne écrite avant `CDC v2.13` ne le
   * porte pas.
   */
  readonly detailPriceManagerName?: string | null;
}

/**
 * Résumé d'un ticket suspendu, affiché dans la liste « Tickets (N) » —
 * `FCT-307`.
 */
export interface SuspendedTicketSummary {
  /** Identifiant de la vente `OPEN`. */
  readonly id: string;
  /** Numéro du ticket (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`). */
  readonly invoiceNo: string;
  /** Nom du ticket. */
  readonly ticketName: string;
  /**
   * Nom du **caissier d'origine** — celui qui a suspendu le ticket.
   *
   * Le ticket suspendu appartient à la **caisse**, pas à la personne : il
   * n'est donc **pas filtré** par caissier, mais le caissier qui le reprend
   * doit savoir **de qui** et **depuis quand** il le reprend (`P3.3`).
   */
  readonly cashierName: string;
  /** Horodatage de suspension — ISO 8601. */
  readonly createdAt: string;
  /** Total du ticket, en chaîne décimale exacte. */
  readonly totalAmount: string;
  /**
   * Remise **globale** du ticket, en chaîne décimale exacte — `FCT-308`.
   *
   * Le champ est **optionnel** : une vue produite par une version
   * antérieure de l'application ne le porte pas.
   */
  readonly ticketDiscountAmount?: string;
  /** Nombre de lignes du ticket. */
  readonly lineCount: number;
  /**
   * Lignes du ticket, avec leur indicateur « prix de gros » **figé** : la
   * liste affiche donc le badge « Prix gros appliqué » (`FCT-309`) sur la
   * ligne concernée, sans reconstituer l'indicateur par comparaison de prix.
   */
  readonly lines: readonly SuspendedTicketLineSummary[];
  /** Identifiant du shift qui porte le ticket. */
  readonly shiftId: string;
  /**
   * `true` si le ticket peut être repris (son shift est encore ouvert) —
   * `AD-18.7`.
   */
  readonly resumable: boolean;
}

/**
 * Autorisation du **PIN Manager** présentée à une action sensible — `A1`.
 *
 * Le jeton est **signé par le serveur** : il ne peut être ni fabriqué ni
 * modifié par le client. Le motif l'accompagne : il est écrit dans le
 * journal d'audit avec l'action (`NFR-06`).
 */
export interface TicketManagerAuthorization {
  /** Jeton signé (`v1.<charge utile>.<signature>`). */
  readonly token: string;
  /** Motif de l'action sensible — obligatoire. */
  readonly reason: string;
}

/**
 * Autorisation de retour au **prix de détail** présentée pour une ligne —
 * `RG-008` (dernière clause).
 *
 * Le jeton est **lié à la ligne** : il porte, dans sa charge utile signée,
 * le produit et la quantité **au moment de la validation**. Le serveur
 * revérifie cette concordance avant d'honorer la dérogation.
 */
export interface TicketLineDetailPriceAuthorization {
  /** Jeton signé (`v1.<charge utile>.<signature>`). */
  readonly token: string;
  /** Motif **signé** de la validation — obligatoire (`NFR-06`). */
  readonly reason: string;
}

/**
 * Ligne de panier transmise au serveur pour une suspension — `AD-19`,
 * `AD-20`.
 *
 * Le client transmet les **données du panier**, jamais les prix : le serveur
 * **re-tarife** chaque ligne à partir du catalogue et de la quantité
 * (`AD-17.2`), et recalcule les totaux. La remise est transmise sous sa
 * forme **effective** (montant), que le serveur valide contre le total de la
 * ligne.
 */
export interface TicketLineInput {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Quantité, en **milli-unités entières**. */
  readonly quantityMilli: number;
  /** Remise **effective** de la ligne, en centimes entiers. */
  readonly discountCents: number;
  /** Note libre de la ligne (`FCT-305`). */
  readonly note: string;
  /**
   * Autorisation de retour au **prix de détail** de la ligne — `RG-008`.
   *
   * Elle est **absente** (ou `null`) lorsque la ligne n'est pas dérogée : le
   * serveur applique alors la règle `RG-008` (prix de gros automatique).
   */
  readonly detailPriceAuthorization?: TicketLineDetailPriceAuthorization | null;
}

/**
 * Valide le **nom** d'un ticket suspendu — `FCT-307`.
 *
 * ## Le nommage est **obligatoire**
 *
 * Un ticket suspendu sans nom serait impossible à retrouver dans la liste
 * « Tickets (N) » : le caissier ne saurait plus à quoi il correspond. Le nom
 * est donc **exigé**, et un nom trop court est **refusé** avec un code
 * d'erreur explicite.
 *
 * @param raw Nom saisi.
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateTicketName(raw: string):
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly code: "ticket-name-required" } {
  const trimmed = raw.trim().replace(/\s+/g, " ");

  if (trimmed.length < TICKET_NAME_MIN_LENGTH) {
    return { ok: false, code: "ticket-name-required" };
  }

  return {
    ok: true,
    value: trimmed.slice(0, TICKET_NAME_MAX_LENGTH),
  };
}

/**
 * Compose le **nom** d'un ticket issu d'une fusion — `AD-18.5`.
 *
 * @param firstName Nom du ticket conservé.
 * @param secondName Nom du ticket fusionné.
 * @returns Le nom résultant, borné à la longueur maximale.
 */
export function mergeTicketNames(firstName: string, secondName: string): string {
  return `${firstName} + ${secondName}`.slice(0, TICKET_NAME_MAX_LENGTH);
}

/**
 * Compose le **numéro de ticket** — `SUSP-YYYYMMDD-XXXX` (ticket suspendu,
 * `CDC v2.11`) ou `REC-YYYYMMDD-XXXX` (vente validée, `P3.8`).
 *
 * @param dayKey Jour d'affaires (`AAAA-MM-JJ`).
 * @param sequence Rang du ticket dans le jour (1-based).
 * @param prefix Préfixe de la séquence (`SUSP` par défaut).
 * @returns Le numéro du ticket.
 */
export function formatTicketInvoiceNo(
  dayKey: string,
  sequence: number,
  prefix: TicketInvoicePrefix = TICKET_SUSPENDED_INVOICE_PREFIX,
): string {
  const safeSequence =
    Number.isFinite(sequence) && sequence > 0 ? Math.trunc(sequence) : 1;

  return `${prefix}-${dayKey.replaceAll("-", "")}-${String(safeSequence).padStart(TICKET_INVOICE_SEQUENCE_DIGITS, "0")}`;
}

/**
 * Extrait le **rang du jour** d'un numéro de ticket.
 *
 * @param invoiceNo Numéro de ticket.
 * @param prefix Préfixe attendu (`SUSP` par défaut).
 * @returns Le rang, ou `null` si le numéro n'est pas au format attendu.
 */
export function parseTicketInvoiceSequence(
  invoiceNo: string,
  prefix: TicketInvoicePrefix = TICKET_SUSPENDED_INVOICE_PREFIX,
): number | null {
  const digits = String(TICKET_INVOICE_SEQUENCE_DIGITS);
  const pattern = new RegExp(
    `^${prefix}-([0-9]{8})-([0-9]{${digits}})$`,
  );
  const match = pattern.exec(invoiceNo);

  if (match === null || match[2] === undefined) {
    return null;
  }

  return Number.parseInt(match[2], 10);
}

/**
 * Calcule le **jour d'affaires** d'un instant — fuseau de la boutique.
 *
 * @param date Instant de référence.
 * @returns La clé du jour (`AAAA-MM-JJ`).
 */
export function ticketBusinessDayKey(date: Date): string {
  return businessDayBounds(date).key;
}

/**
 * Calcule les **bornes** du jour d'affaires — fuseau de la boutique.
 *
 * Les bornes servent à limiter la lecture du journal d'audit à la seule
 * journée concernée : le rang du jour est ainsi relu **sans** parcourir
 * l'historique complet.
 *
 * @param date Instant de référence.
 * @returns La clé du jour et ses bornes (inclusives à gauche, exclusives à
 *   droite).
 */
export function ticketBusinessDayBounds(date: Date): {
  readonly key: string;
  readonly start: Date;
  readonly end: Date;
} {
  const bounds = businessDayBounds(date);

  return { key: bounds.key, start: bounds.start, end: bounds.end };
}
