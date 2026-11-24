import { BUSINESS_UTC_OFFSET_MINUTES } from "@/lib/purchase-reference";

/**
 * Domaine **pur** du **reçu de vente** — `FCT-407`, `I18N-03`, `RG-029`,
 * `§13.1`, `§13.2`, et les décisions de l'architecte `B1` à `B13` (sous-lot
 * `P3.8b`).
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - la **géométrie** du reçu : 42 colonnes (58 mm) ou 48 colonnes (80 mm),
 *   points de conduite, centrage, séparateurs (`§13.1`, `B1`, `B2`, `B3`) ;
 * - le **texte** du reçu, produit à partir d'une entrée **pure** ;
 * - le **flux ESC/POS**, dérivé du **même** texte (`B11`) ;
 * - la **normalisation du téléphone** et la **construction du lien `wa.me`**
 *   (`§13.2`, `B12`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * les **libellés** lui sont **passés en paramètre** (le serveur résout la
 * locale et passe les textes), et il ne produit **aucune** écriture. La
 * lecture de la vente en base appartient à `src/server/sales/receipt.ts`.
 *
 * ## Une **seule** source de vérité (`B10`, `B11`)
 *
 * Le texte et le flux ESC/POS dérivent de la **même** liste de lignes
 * (`buildReceiptBlocks`) : ils ne peuvent donc pas diverger. Un reçu
 * **rejoué** (réimprimé à partir de la base) et un reçu **affiché** juste
 * après la vente sont **strictement identiques**.
 *
 * ## Les montants sont des **centimes entiers** (`RG-014`, `RG-029`)
 *
 * Aucun montant n'est manipulé en flottant : les centimes sont des `bigint`,
 * l'arrondi est commercial « demi-supérieur » (comme `formatFCFA`), et le
 * séparateur de milliers est l'**espace insécable** (`U+00A0`).
 *
 * ## Le solde de fidélité est **figé** (`CDC v2.18`)
 *
 * Le solde de fidélité affiché sur le reçu est celui **figé sur la vente** :
 * il est fourni par le serveur (`Sale.loyaltyPointsBalanceAfter`) et n'est
 * **jamais** relu « en direct » chez le client. Une vente qui ne porte
 * **aucun** solde figé affiche la ligne de fidélité **sans** la parenthèse du
 * solde — le reçu reste alors **identique à lui-même**.
 */

/**
 * Largeur du reçu **58 mm** — 42 colonnes (`§13.1`, `B9`).
 */
export const RECEIPT_WIDTH_58MM = 42;

/**
 * Largeur du reçu **80 mm** — 48 colonnes (`§13.1`, `B9`).
 */
export const RECEIPT_WIDTH_80MM = 48;

/**
 * Largeur d'un reçu imprimable — `§13.1`.
 */
export type ReceiptWidth =
  | typeof RECEIPT_WIDTH_58MM
  | typeof RECEIPT_WIDTH_80MM;

/**
 * Séparateur de milliers du reçu : **espace insécable** (`U+00A0`) — `RG-029`.
 */
export const RECEIPT_THOUSANDS_SEPARATOR = "\u00A0";

/**
 * Suffixe de devise du reçu — `RG-029`.
 */
export const RECEIPT_CURRENCY = "FCFA";

/**
 * Nombre **minimal** de points de conduite entre un libellé et sa valeur —
 * `§13.1` règle 2, `B2`.
 */
export const RECEIPT_MIN_LEADER_DOTS = 3;

/**
 * Longueur **minimale** de la représentation d'un marqueur de ligne — `B5`.
 *
 * La forme minimale est `(…)` : **3 caractères**. Elle ne peut pas être
 * raccourcie davantage, afin que le lecteur du reçu voie toujours qu'un
 * marqueur était prévu (règle 3 de `§13.1`, `RG-008`, `RG-019`).
 */
export const RECEIPT_MIN_MARKER_LENGTH = 3;

/**
 * Décalage du **jour d'affaires** de la boutique — `UTC+01:00`, sans heure
 * d'été.
 *
 * La valeur est **partagée** avec le calcul du numéro de reçu
 * (`src/lib/pos-ticket.ts`) : la date imprimée est donc **la même** que celle
 * qui porte le numéro de reçu (`REC-AAAAmmjj-XXXX`) — les deux sont calculés
 * sur le fuseau de la boutique, à partir de la **même** constante.
 */
export const RECEIPT_SHOP_UTC_OFFSET_MINUTES = BUSINESS_UTC_OFFSET_MINUTES;

/**
 * Mode de paiement porté sur le reçu — `§13.1` (`{payments}`), `B7`.
 */
export type ReceiptPaymentMethod =
  | "CASH"
  | "MOMO"
  | "ORANGE_MONEY"
  | "CREDIT";

/**
 * Marqueur porté par une ligne de reçu — `B5`.
 *
 * - `wholesale` : la ligne est au **prix de gros** (`RG-008`) ;
 * - `credit` : une part de la ligne a été payée en **crédit** (`RG-019`) ;
 * - `detail-price` : la ligne a été dérogée au **prix de détail** avec
 *   l'accord du PIN Manager (`RG-008`, dernière clause).
 *
 * Les trois marqueurs sont **mutuellement exclusifs** : le marqueur « prix de
 * gros » est prioritaire (règle 3 de `§13.1` : le libellé « Prix gros » doit
 * être visible), puis vient le marqueur « crédit », enfin le marqueur « prix
 * détail autorisé ».
 *
 * ## Les libellés des marqueurs (`B5`)
 *
 * | Marqueur | Français | Anglais |
 * | :--- | :--- | :--- |
 * | prix de gros | `(Prix gros)` | `(Wholesale price)` |
 * | crédit | `(Crédit)` | `(Credit)` |
 * | prix détail autorisé | `(Prix détail autorisé)` | `(Authorized retail price)` |
 *
 * ## L'ordre de sacrifice du libellé (`B3`, `B5`)
 *
 * Le **marqueur** porte une information **exigible** — `RG-008` et la règle
 * 3 de `§13.1` (« le libellé `Prix gros` est affiché entre parenthèses
 * après le nom du produit »), `RG-015` et `RG-019` : il passe donc
 * **avant** les points de conduite, qui ne sont qu'un **ornement**.
 *
 * 1. le **nom** du produit est tronqué (avec `…`) pour que le **marqueur
 *    entier** tienne ;
 * 2. si le nom est **entièrement sacrifié** (il ne reste plus une seule
 *    place pour lui) et que le marqueur entier ne tient toujours pas : les
 *    **points de conduite** descendent de 3 à 0, puis la **séparation** passe
 *    de deux espaces à un seul ;
 * 3. **ensuite seulement**, le marqueur est **tronqué** (avec `…`) — **jamais
 *    supprimé** : un marqueur absent du reçu imprimé rend la ligne
 *    **intraçable** (impossible de distinguer une ligne au prix de gros
 *    d'une ligne sous le seuil, une ligne dérogée d'une ligne ordinaire) ;
 * 4. la **queue** (`q x PU = total`) n'est **jamais** tronquée : les montants
 *    sont intangibles ;
 * 5. en dernier ressort — et **uniquement** si le marqueur ne peut pas
 *    cohabiter avec la queue sur le papier — la ligne est rendue **valeur
 *    seule** : la **géométrie** du reçu (règle 2 de `§13.1`, bord droit
 *    unique à la colonne 42) passe alors avant le libellé.
 *
 * ## La représentation minimale du marqueur (`B5`)
 *
 * Un marqueur tronqué **reste entre parenthèses** et **suffixé d'une
 * ellipse** (`(Prix détail auto…)`) : jamais moins de **3 caractères**
 * (`(…)`), afin que le lecteur voie qu'un marqueur était prévu.
 */
export type ReceiptLineMarker = "wholesale" | "credit" | "detail-price";

/**
 * Libellés du reçu — **résolus par le serveur** (`B10`).
 *
 * Le domaine ne connaît **ni** `next-intl`, **ni** la locale : il reçoit les
 * textes déjà traduits. `shopLine` vaut `null` lorsque la boutique n'a
 * **ni** quartier **ni** téléphone : la ligne est alors **omise** (`B8`).
 */
export interface ReceiptLabels {
  /** Nom de repli de l'application, quand la boutique n'a pas de nom (`B8`). */
  readonly appName: string;
  /** Ligne de boutique (« quartier — Tél : téléphone »), ou `null` (`B8`). */
  readonly shopLine: string | null;
  /** Libellé du numéro de reçu. */
  readonly ticket: string;
  /** Libellé de la date de vente. */
  readonly date: string;
  /** Libellé du caissier. */
  readonly cashier: string;
  /** Libellé du sous-total. */
  readonly subtotal: string;
  /** Libellé de la remise. */
  readonly discount: string;
  /** Libellé du total. */
  readonly total: string;
  /** Libellé de la ligne de paiement. */
  readonly payment: string;
  /** Libellé de la monnaie rendue. */
  readonly change: string;
  /** Libellé des points de fidélité. */
  readonly loyalty: string;
  /**
   * Solde de fidélité **après** la vente (« Total : 47 ») (`B6`).
   *
   * Le libellé est **nul** lorsque la vente ne porte **aucun** solde figé
   * (`CDC v2.18`) : la ligne de fidélité s'affiche alors **sans** la
   * parenthèse du solde.
   */
  readonly loyaltyTotal: string | null;
  /** Libellé du marqueur « prix de gros ». */
  readonly wholesalePrice: string;
  /**
   * Libellé du marqueur de la dérogation — « Prix détail autorisé » /
   * « Authorized retail price ».
   *
   * Les parenthèses sont ajoutées par le rendu : le marqueur fait donc
   * **22 caractères** parenthèses comprises.
   */
  readonly detailPrice: string;
  /** Libellé du marqueur « crédit ». */
  readonly creditMarker: string;
  /** Pied de page bilingue (`§13.1` règle 6). */
  readonly footer: string;
  /** Libellé du mode « espèces » sur le reçu. */
  readonly cashMode: string;
  /** Libellé du mode « MTN MoMo » sur le reçu. */
  readonly momoMode: string;
  /** Libellé du mode « Orange Money » sur le reçu. */
  readonly orangeMode: string;
  /** Libellé du mode « crédit » sur le reçu. */
  readonly creditMode: string;
}

/**
 * Ligne de vente portée sur le reçu — `{items}` (`§13.1`).
 */
export interface ReceiptLineInput {
  /** Nom du produit, **tel que stocké** (`Product.name`) — `I18N-04`. */
  readonly name: string;
  /** Quantité affichée (« 2 », « 1,5 »). */
  readonly quantityLabel: string;
  /** Prix unitaire **appliqué**, en centimes entiers. */
  readonly unitPriceCents: bigint;
  /** Total **brut** de la ligne (`quantité × prix unitaire`), en centimes (`B4`). */
  readonly grossTotalCents: bigint;
  /**
   * Part de la ligne dans le **total** de la vente, en centimes : le total
   * brut **diminué de la remise de ligne**.
   *
   * C'est cette part qui sert de base à la **répartition du crédit** (`B5`) :
   * le crédit couvre le montant **dû**, pas le montant affiché. Une ligne
   * remisée n'absorbe donc pas plus de crédit qu'elle ne contribue au total.
   */
  readonly netTotalCents: bigint;
  /** `true` si la ligne est au **prix de gros** (`RG-008`). */
  readonly isWholesale: boolean;
  /** `true` si la ligne a été dérogée au prix de détail (`RG-008`). */
  readonly detailPriceAuthorized: boolean;
}

/**
 * Ligne de paiement portée sur le reçu — `{payments}` (`§13.1`, `B7`).
 */
export interface ReceiptPaymentInput {
  /** Mode de paiement de la ligne. */
  readonly method: ReceiptPaymentMethod;
  /** Montant **net** de la ligne, en centimes entiers. */
  readonly amountCents: bigint;
}

/**
 * Entrée du rendu du reçu — `B10`.
 *
 * Elle est produite par le serveur à partir de la vente **écrite en base** :
 * aucun montant n'est transmis par le client.
 */
export interface ReceiptInput {
  /** Largeur du reçu (`B9`). */
  readonly width: ReceiptWidth;
  /** Nom de la boutique (`ShopSettings.shopName`), ou `null`. */
  readonly shopName: string | null;
  /** Libellé de boutique déjà résolu, ou `null` si la ligne est omise (`B8`). */
  readonly labels: ReceiptLabels;
  /** Numéro de reçu (`REC-AAAAmmjj-XXXX`). */
  readonly invoiceNo: string;
  /** Date de **vente** (`Sale.soldAt`). */
  readonly soldAt: Date;
  /** Nom du caissier (`User.name`). */
  readonly cashierName: string;
  /** Lignes de la vente, dans l'ordre de la vente. */
  readonly lines: readonly ReceiptLineInput[];
  /** Sous-total brut du ticket, en centimes. */
  readonly subTotalCents: bigint;
  /** Remise totale du ticket, en centimes. */
  readonly discountCents: bigint;
  /** Total de la vente, en centimes. */
  readonly totalCents: bigint;
  /** Lignes de paiement, dans l'ordre du plan. */
  readonly payments: readonly ReceiptPaymentInput[];
  /** Monnaie rendue, en centimes. */
  readonly changeCents: bigint;
  /** Points de fidélité gagnés par la vente (`B6`). */
  readonly loyaltyPointsEarned: number;
  /**
   * Solde de fidélité du client **après** la vente, **figé** sur la vente
   * (`CDC v2.18`), ou `null` si la vente n'en porte pas.
   *
   * Le solde est un fait **constaté au moment de la vente** : il n'est
   * **jamais** relu « en direct » chez le client. Un reçu réimprimé affiche
   * donc **exactement** le solde du jour de la vente.
   */
  readonly customerLoyaltyPoints: number | null;
}

/**
 * Bloc de reçu — une ligne **rendue**, avec sa nature (`B11`).
 *
 * Le bloc `total` est celui qui reçoit la **double hauteur / double largeur**
 * en ESC/POS (`§13.1` règle 4).
 */
export interface ReceiptBlock {
  /** Nature du bloc. */
  readonly kind: "text" | "total";
  /** Texte rendu. */
  readonly content: string;
}

/**
 * Réception du reçu — texte et flux ESC/POS (`B11`).
 */
export interface PosReceiptRender {
  /** Texte du reçu, prêt à être imprimé ou partagé. */
  readonly text: string;
  /** Flux ESC/POS dérivé du **même** texte. */
  readonly escPos: Uint8Array;
}

/** Commandes ESC/POS utilisées par le reçu (`B11`). */

/** Initialisation de l'imprimante (`ESC @`). */
export const ESCPOS_INIT = [0x1b, 0x40] as const;

/** Gras activé (`ESC E 1`). */
export const ESCPOS_BOLD_ON = [0x1b, 0x45, 0x01] as const;

/** Gras désactivé (`ESC E 0`). */
export const ESCPOS_BOLD_OFF = [0x1b, 0x45, 0x00] as const;

/** Double hauteur **et** double largeur (`GS ! 0x11`) — `§13.1` règle 4. */
export const ESCPOS_DOUBLE_SIZE = [0x1d, 0x21, 0x11] as const;

/** Taille normale (`GS ! 0x00`). */
export const ESCPOS_NORMAL_SIZE = [0x1d, 0x21, 0x00] as const;

/** Coupe du papier (`GS V B`). */
export const ESCPOS_CUT = [0x1d, 0x56, 0x42] as const;

/**
 * Insère le séparateur de milliers (espace insécable) tous les trois chiffres.
 *
 * @param digits Suite de chiffres, sans signe.
 * @returns La suite groupée.
 */
function groupThousands(digits: string): string {
  let grouped = "";
  let count = 0;

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    grouped = digits.charAt(index) + grouped;
    count += 1;

    if (count % 3 === 0 && index > 0) {
      grouped = RECEIPT_THOUSANDS_SEPARATOR + grouped;
    }
  }

  return grouped;
}

/**
 * Formate un montant en FCFA pour le reçu — `RG-029`.
 *
 * ## Les règles
 *
 * - **sans décimales** : l'arrondi est commercial « demi-supérieur », comme
 *   `formatFCFA()` (3 800,50 FCFA → `3 801`) ;
 * - **séparateur de milliers** : espace insécable (`11 900`) ;
 * - **suffixe** : ` FCFA`, absent des montants de ligne et de la monnaie.
 *
 * @param cents Montant en centimes entiers.
 * @param options Suffixe de devise (`withCurrency`, `true` par défaut).
 * @returns Le montant formaté.
 */
export function formatReceiptAmount(
  cents: bigint,
  options: { readonly withCurrency?: boolean } = {},
): string {
  const withCurrency = options.withCurrency ?? true;
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const units = absolute / 100n;
  const remainder = absolute % 100n;
  const rounded = remainder >= 50n ? units + 1n : units;
  const sign = rounded === 0n || !negative ? "" : "-";
  const grouped = groupThousands(rounded.toString());

  return withCurrency
    ? `${sign}${grouped} ${RECEIPT_CURRENCY}`
    : `${sign}${grouped}`;
}

/**
 * Formate la date de vente au format `JJ/MM/AAAA HH:MM` — `§13.1`.
 *
 * La date est calculée sur le **fuseau de la boutique** (`UTC+01:00`) : elle
 * est donc cohérente avec le jour d'affaires qui porte le numéro de reçu.
 *
 * @param date Date de vente.
 * @returns La date formatée.
 */
export function formatReceiptDateTime(date: Date): string {
  const shifted = new Date(
    date.getTime() + RECEIPT_SHOP_UTC_OFFSET_MINUTES * 60_000,
  );

  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const year = String(shifted.getUTCFullYear());
  const hours = String(shifted.getUTCHours()).padStart(2, "0");
  const minutes = String(shifted.getUTCMinutes()).padStart(2, "0");

  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

/**
 * Tronque un libellé à une largeur donnée, avec l'ellipse `…` (`U+2026`).
 *
 * Le libellé rendu fait **au plus** `room` caractères ; lorsqu'il est tronqué,
 * il occupe exactement `room` caractères (l'ellipse comprise).
 *
 * @param text Libellé à tronquer.
 * @param room Largeur maximale disponible.
 * @returns Le libellé tronqué.
 */
function truncateReceiptLabel(text: string, room: number): string {
  if (room <= 0) {
    return "";
  }

  if (text.length <= room) {
    return text;
  }

  return `${text.slice(0, room - 1)}…`;
}

/**
 * Tronque un **marqueur** de ligne à une largeur donnée — `B5`.
 *
 * ## Les règles
 *
 * - le marqueur est **entier** s'il tient dans la place disponible ;
 * - tronqué, il **reste entre parenthèses** et **suffixé d'une ellipse** :
 *   `(Prix détail auto…)` ;
 * - sa représentation **minimale** est `(…)` — **3 caractères**
 *   (`RECEIPT_MIN_MARKER_LENGTH`) : le marqueur n'est **jamais** supprimé,
 *   car une ligne sans marqueur est **intraçable** (`RG-008`, `RG-019`) ;
 * - si la place disponible est **inférieure** à cette représentation
 *   minimale, la fonction rend une chaîne **vide** : l'appelant décide alors
 *   de céder la géométrie (points de conduite, séparation) ou, à défaut, de
 *   rendre la **valeur seule**.
 *
 * ## La place réservée par l'appelant
 *
 * L'appelant (`composeDottedLine`) ne réserve plus que la place d'**un**
 * caractère séparateur au-delà de la longueur du marqueur : la troncature
 * n'intervient donc **qu'en dernier ressort**, une fois les points de
 * conduite réduits à 0 et la séparation ramenée à un seul espace. Le
 * marqueur **entier** est ainsi toujours préféré au marqueur tronqué.
 *
 * @param marker Marqueur rendu (« (Prix gros) »…).
 * @param room Largeur maximale disponible.
 * @returns Le marqueur — entier, tronqué, ou `""` s'il ne tient pas.
 */
function truncateReceiptMarker(marker: string, room: number): string {
  if (room < RECEIPT_MIN_MARKER_LENGTH) {
    return "";
  }

  if (marker.length <= room) {
    return marker;
  }

  const parenthesized =
    marker.startsWith("(") && marker.endsWith(")") && marker.length >= 2;

  if (!parenthesized) {
    /*
     * Filet de sécurité : un marqueur non parenthésé est tronqué comme un
     * libellé ordinaire — il reste **présent**, jamais supprimé.
     */
    return `${marker.slice(0, room - 1)}…`;
  }

  if (room === RECEIPT_MIN_MARKER_LENGTH) {
    return "(…)";
  }

  /*
   * La forme tronquée est `(début…)` : l'ellipse remplace le caractère
   * perdu, la parenthèse fermante reste visible.
   */
  const inner = marker.slice(1, -1);

  return `(${inner.slice(0, room - 3)}…)`;
}

/**
 * Calcule le **séparateur** qui relie un libellé à sa valeur — `§13.1`
 * règle 2, `B2`, `B3`.
 *
 * ## La place disponible
 *
 * ```
 * room = largeur − len(valeur)   // place totale pour le libellé et son séparateur
 * ```
 *
 * Le séparateur est composé d'un espace, des **points de conduite**, puis
 * d'un espace :
 *
 * - `room − len(libellé) − 2 ≥ 3` : `libellé ……… valeur` (points normaux) ;
 * - `room − len(libellé) − 2 = 2 ou 1` : la place manque, les points
 *   diminuent, les deux espaces restent ;
 * - `room − len(libellé) − 2 = 0` : plus aucun point — `libellé  valeur` ;
 * - `room − len(libellé) − 2 = −1` : un seul espace — `libellé valeur`.
 *
 * ## Le prérequis
 *
 * Le libellé appelant doit tenir dans `room − 1` caractères : c'est la
 * condition pour qu'un séparateur, même réduit à un seul espace, subsiste.
 * Le libellé ne **déborde donc jamais** du papier — l'**invariant** de la
 * règle 2 de `§13.1`.
 *
 * @param label Libellé rendu.
 * @param room Place disponible, hors valeur.
 * @returns Le séparateur.
 */
function fitReceiptLabel(label: string, room: number): string {
  const dots = room - label.length - 2;

  if (dots >= 0) {
    return ` ${".".repeat(dots)} `;
  }

  return " ";
}

/**
 * Compose une ligne « libellé … points … valeur », les points de conduite
 * remplissant l'espace jusqu'à la colonne finale — `§13.1` règle 2, `B2`,
 * `B3`.
 *
 * ## L'ordre de sacrifice est **strict** (`B3`, `B5`)
 *
 * 1. le **nom** du produit est tronqué (`…`) pour que le **marqueur entier**
 *    tienne ;
 * 2. si le nom est **entièrement sacrifié** (il ne reste plus une seule
 *    place pour lui) et que le marqueur entier ne tient toujours pas : les
 *    **points de conduite** descendent de 3 à 0, puis la **séparation** passe
 *    de deux espaces à un seul ;
 * 3. **ensuite seulement**, le marqueur est **tronqué** (`…`) — **jamais
 *    supprimé** ;
 * 4. la **queue** `q x PU = total` n'est **jamais** tronquée ;
 * 5. si même un marqueur **minimal** (`(…)`) ne tient pas, la ligne est
 *    rendue **valeur seule** : la **géométrie** du papier (règle 2 de
 *    `§13.1` — bord droit unique à la colonne 42) passe alors avant le
 *    libellé.
 *
 * ## Le marqueur **entier** passe avant les points de conduite
 *
 * Le marqueur qualifie le **prix appliqué** : son absence silencieuse
 * rendrait la ligne **intraçable** (une ligne au prix de gros serait
 * indiscernable d'une ligne sous le seuil, une ligne dérogée d'une ligne
 * ordinaire). Il porte une information **exigible** (`RG-008` et la règle 3
 * de `§13.1`, `RG-015`, `RG-019`), là où les points de conduite ne sont
 * qu'un ornement : le marqueur **entier** est donc préféré à un marqueur
 * tronqué, et les points de conduite sont réduits (3 → 0, puis la
 * séparation 2 → 1) **avant** toute troncature du marqueur.
 *
 * ## La ligne ne **dépasse jamais** la largeur du papier
 *
 * C'est une **invariant** du rendu : aucune ligne imprimée ne peut être plus
 * large que le papier, sous peine de voir le bord droit du reçu rompu par un
 * retour à la ligne de l'imprimante thermique. Le libellé rendu tient donc
 * toujours dans `room − 1` caractères — il reste au moins un caractère
 * séparateur.
 *
 * ## L'arithmétique
 *
 * ```
 * room         = largeur − len(queue)
 * roomAtThreeDots = room − 2 (séparation) − 3 (points de conduite minimum)
 * ```
 *
 * Le libellé (nom + marqueur) doit tenir dans `roomAtThreeDots` ; lorsqu'il
 * ne tient pas, c'est le **nom** qui est tronqué à
 * `roomAtThreeDots − len(marqueur)` caractères (troncature comprise), de
 * sorte que le libellé occupe exactement `roomAtThreeDots` et que les points
 * de conduite restent au nombre de 3.
 *
 * Si le nom n'a **plus une seule place** (`roomAtThreeDots − len(marqueur) <
 * 1`), il est **entièrement sacrifié** : le marqueur passe alors en tête de
 * ligne et la place disponible pour lui est `room − 1` — la place d'**un**
 * caractère séparateur. Le marqueur n'est **tronqué** que s'il ne tient pas
 * dans cette place.
 *
 * @param name Nom du produit (ou libellé de la ligne, sans marqueur).
 * @param markerPart Partie de marqueur (« (Prix gros) »…), ou `""`.
 * @param value Valeur alignée à droite.
 * @param width Largeur du reçu.
 * @returns La ligne rendue.
 */
function composeDottedLine(
  name: string,
  markerPart: string,
  value: string,
  width: number,
): string {
  const room = width - value.length;

  /*
   * La valeur seule dépasse le papier : aucune ligne ne peut alors être
   * composée — la valeur est rendue seule (le cas n'est pas atteignable avec
   * les montants `Decimal(12, 2)` du modèle).
   */
  if (room < 1) {
    return value;
  }

  const marker = markerPart.trimStart();

  if (marker.length === 0) {
    /*
     * Aucun marqueur : le libellé est composé dans la place qui préserve les
     * **trois points de conduite** (la norme).
     */
    const label = truncateReceiptLabel(
      name,
      Math.max(room - 2 - RECEIPT_MIN_LEADER_DOTS, 0),
    );

    return `${label}${fitReceiptLabel(label, room)}${value}`;
  }

  /*
   * ## 1. Le nom (tronqué au besoin) et le marqueur **entier**
   *
   * La place est celle qui préserve les **trois points de conduite** (la
   * norme) : le nom cède d'abord la place qui manque au marqueur.
   */
  const roomAtThreeDots = room - 2 - RECEIPT_MIN_LEADER_DOTS;

  if (name.length + markerPart.length <= roomAtThreeDots) {
    const label = `${name}${markerPart}`;

    return `${label}${fitReceiptLabel(label, room)}${value}`;
  }

  const nameRoom = roomAtThreeDots - markerPart.length;

  if (nameRoom >= 1) {
    /* Le nom est tronqué pour faire tenir le marqueur **entier**. */
    const label = `${truncateReceiptLabel(name, nameRoom)}${markerPart}`;

    return `${label}${fitReceiptLabel(label, room)}${value}`;
  }

  /*
   * ## 2. Le nom est **entièrement sacrifié**
   *
   * Le marqueur **entier** passe alors avant les points de conduite : ceux-ci
   * descendent de 3 à 0 (`fitReceiptLabel` remplit la place disponible), puis
   * la séparation passe de deux espaces à un seul. La place du marqueur est
   * donc `room − 1` — la place d'**un** caractère séparateur.
   */
  if (marker.length <= room - 1) {
    const label = marker;

    return `${label}${fitReceiptLabel(label, room)}${value}`;
  }

  /*
   * ## 3. Le marqueur entier ne tient pas : il est **tronqué**
   *
   * La troncature intervient **après** la réduction des points de conduite :
   * le marqueur est amputé pour tenir dans `room − 1`. Il n'est **jamais
   * supprimé** (`B5`) : un marqueur absent rendrait la ligne intraçable.
   */
  const truncated = truncateReceiptMarker(marker, room - 1);

  if (truncated === "") {
    /*
     * Cas dégénéré : aucun marqueur, même minimal, ne tient sur le papier —
     * la **géométrie** passe avant le libellé (règle 2 de `§13.1`) : la ligne
     * porte la valeur seule. Le cas est **inatteignable** en pratique (nom de
     * produit et queue réalistes).
     */
    return value;
  }

  return `${truncated}${fitReceiptLabel(truncated, room)}${value}`;
}

/**
 * Centre une ligne dans la largeur du reçu — `B1`.
 *
 * Le remplissage est calculé à gauche (`⌊(largeur − longueur) / 2⌋`) et
 * **aucun** espace n'est ajouté à droite.
 *
 * @param text Texte à centrer.
 * @param width Largeur du reçu.
 * @returns La ligne centrée.
 */
function centered(text: string, width: number): string {
  if (text.length >= width) {
    return `${text.slice(0, width - 1)}…`;
  }

  return " ".repeat(Math.floor((width - text.length) / 2)) + text;
}

/**
 * Résout le marqueur d'une ligne — `B5`.
 *
 * ## La priorité
 *
 * 1. **« Prix gros »** : la règle 3 de `§13.1` impose que le libellé « Prix
 *    gros » soit visible — il prime donc sur les autres marqueurs ;
 * 2. **« Crédit »** : la ligne dont une part a été payée en crédit ;
 * 3. **« Détail »** : la ligne dérogée avec l'accord du PIN Manager.
 *
 * Les trois marqueurs sont **mutuellement exclusifs**.
 *
 * @param line Ligne de vente.
 * @param credited `true` si une part de la ligne a été payée en crédit.
 * @returns Le marqueur de la ligne, ou `null`.
 */
function resolveMarker(
  line: ReceiptLineInput,
  credited: boolean,
): ReceiptLineMarker | null {
  if (line.isWholesale) {
    return "wholesale";
  }

  if (credited) {
    return "credit";
  }

  if (line.detailPriceAuthorized) {
    return "detail-price";
  }

  return null;
}

/**
 * Rend le libellé d'un marqueur de ligne — `B5`.
 *
 * @param marker Marqueur de la ligne.
 * @param labels Libellés du reçu.
 * @returns Le marqueur entre parenthèses, ou `null`.
 */
function markerLabel(
  marker: ReceiptLineMarker | null,
  labels: ReceiptLabels,
): string | null {
  switch (marker) {
    case "wholesale":
      return `(${labels.wholesalePrice})`;
    case "credit":
      return `(${labels.creditMarker})`;
    case "detail-price":
      return `(${labels.detailPrice})`;
    case null:
      return null;
  }
}

/**
 * Répartit la part créditée sur les lignes, **dans l'ordre de la vente** —
 * `B5`.
 *
 * Le crédit est une dette de la **vente** (`PaymentDetail`), pas des lignes :
 * la part créditée d'une ligne est donc définie par une **répartition en
 * cascade**, la première ligne absorbant le crédit avant la suivante.
 *
 * ## La base de répartition : la part **réelle** de la ligne
 *
 * La cascade absorbe le crédit sur le **total net** de chaque ligne (le
 * montant **dû**, remise de ligne déduite) et non sur son montant **brut**
 * affiché : le crédit ne couvre jamais plus que ce que la ligne contribue
 * réellement au total de la vente. Une ligne dont la remise absorberait une
 * part du crédit ne peut donc pas se voir attribuer un crédit **supérieur** à
 * sa contribution.
 *
 * @param lines Lignes de la vente.
 * @param creditCents Part créditée de la vente, en centimes.
 * @returns Un indicateur par ligne : la ligne est-elle créditée ?
 */
function allocateCreditShares(
  lines: readonly ReceiptLineInput[],
  creditCents: bigint,
): boolean[] {
  const shares = lines.map((): boolean => false);
  let remaining = creditCents;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (line === undefined || remaining <= 0n) {
      break;
    }

    const share =
      remaining < line.netTotalCents ? remaining : line.netTotalCents;

    if (share > 0n) {
      shares[index] = true;
      remaining -= share;
    }
  }

  return shares;
}

/**
 * Rend le libellé d'un mode de paiement — `B7`.
 *
 * @param method Mode de paiement.
 * @param labels Libellés du reçu.
 * @returns Le libellé du mode.
 */
function modeLabel(
  method: ReceiptPaymentMethod,
  labels: ReceiptLabels,
): string {
  switch (method) {
    case "CASH":
      return labels.cashMode;
    case "MOMO":
      return labels.momoMode;
    case "ORANGE_MONEY":
      return labels.orangeMode;
    case "CREDIT":
      return labels.creditMode;
  }
}

/**
 * Rend la ligne de paiement — `B7`.
 *
 * Les modes sont énumérés dans l'**ordre du plan**, séparés par ` | `, avec
 * leur montant : **espèces reçues** pour la caisse (la monnaie est affichée
 * à part), montant **net** pour les paiements mobiles et le crédit. La monnaie
 * n'apparaît que si elle est **non nulle**.
 *
 * @param input Entrée du reçu.
 * @param labels Libellés du reçu.
 * @returns La ligne de paiement.
 */
function buildPaymentLine(
  input: ReceiptInput,
  labels: ReceiptLabels,
): string {
  const parts = input.payments.map(
    (payment): string =>
      `${modeLabel(payment.method, labels)} ${formatReceiptAmount(payment.amountCents, { withCurrency: false })}`,
  );

  if (parts.length === 0) {
    return labels.payment;
  }

  let line = `${labels.payment} : ${parts.join(" | ")}`;

  if (input.changeCents > 0n) {
    line += ` | ${labels.change} : ${formatReceiptAmount(input.changeCents, { withCurrency: false })}`;
  }

  return line;
}

/**
 * Rend la ligne de fidélité — `B6`.
 *
 * La ligne n'est imprimée que si la vente a **produit** des points. Le solde
 * annoncé est celui **figé sur la vente** (`CDC v2.18`) : il ne s'affiche
 * que si la vente porte ce solde.
 *
 * ## Aucun solde n'est **reconstitué**
 *
 * Lorsque la vente ne porte **aucun** solde figé, la ligne affiche les seuls
 * points gagnés — « Points fidélité : +11 » — sans la parenthèse du solde.
 * Aucun solde n'est relu « en direct » chez le client : le reçu réimprimé
 * reste **rigoureusement identique** à celui du jour de la vente.
 *
 * @param input Entrée du reçu.
 * @param labels Libellés du reçu.
 * @returns La ligne de fidélité, ou `null` si aucun point n'a été gagné.
 */
function buildLoyaltyLine(
  input: ReceiptInput,
  labels: ReceiptLabels,
): string | null {
  if (input.loyaltyPointsEarned <= 0) {
    return null;
  }

  const earned = String(input.loyaltyPointsEarned);
  const line = `${labels.loyalty} : +${earned}`;

  if (input.customerLoyaltyPoints === null || labels.loyaltyTotal === null) {
    return line;
  }

  return `${line} (${labels.loyaltyTotal})`;
}

/**
 * Construit les **blocs** du reçu — l'unique source du texte et du flux
 * ESC/POS (`B11`).
 *
 * @param input Entrée du reçu.
 * @returns Les blocs, dans l'ordre d'impression.
 */
export function buildReceiptBlocks(input: ReceiptInput): ReceiptBlock[] {
  const { width, labels } = input;
  const blocks: ReceiptBlock[] = [];
  const rule = (character: string): string => character.repeat(width);

  blocks.push({ kind: "text", content: rule("=") });

  const shopName = (input.shopName ?? "").trim();

  blocks.push({
    kind: "text",
    content: centered(shopName.length > 0 ? shopName : labels.appName, width),
  });

  if (labels.shopLine !== null && labels.shopLine.length > 0) {
    blocks.push({ kind: "text", content: centered(labels.shopLine, width) });
  }

  blocks.push({ kind: "text", content: rule("=") });
  blocks.push({
    kind: "text",
    content: `${labels.ticket} : ${input.invoiceNo}`,
  });
  blocks.push({
    kind: "text",
    content: `${labels.date} : ${formatReceiptDateTime(input.soldAt)} | ${labels.cashier} : ${input.cashierName}`,
  });
  blocks.push({ kind: "text", content: rule("-") });

  const creditCents = input.payments
    .filter((payment) => payment.method === "CREDIT")
    .reduce((total, payment) => total + payment.amountCents, 0n);
  const credited = allocateCreditShares(input.lines, creditCents);

  input.lines.forEach((line, index) => {
    const marker = markerLabel(
      resolveMarker(line, credited[index] === true),
      labels,
    );
    /*
     * Le marqueur est passé **séparément** du nom : la règle de troncature
     * coupe le nom, jamais le marqueur (`B3` amendé).
     */
    const markerPart = marker === null ? "" : ` ${marker}`;
    const tail = `${line.quantityLabel} x ${formatReceiptAmount(line.unitPriceCents, { withCurrency: false })} = ${formatReceiptAmount(line.grossTotalCents, { withCurrency: false })}`;

    blocks.push({
      kind: "text",
      content: composeDottedLine(line.name, markerPart, tail, width),
    });
  });

  blocks.push({ kind: "text", content: rule("-") });
  blocks.push({
    kind: "text",
    content: composeDottedLine(
      labels.subtotal,
      "",
      formatReceiptAmount(input.subTotalCents),
      width,
    ),
  });
  blocks.push({
    kind: "text",
    content: composeDottedLine(
      labels.discount,
      "",
      input.discountCents > 0n
        ? `-${formatReceiptAmount(input.discountCents)}`
        : formatReceiptAmount(input.discountCents),
      width,
    ),
  });
  blocks.push({
    kind: "total",
    content: composeDottedLine(
      labels.total,
      "",
      formatReceiptAmount(input.totalCents),
      width,
    ),
  });
  blocks.push({ kind: "text", content: buildPaymentLine(input, labels) });

  const loyalty = buildLoyaltyLine(input, labels);

  if (loyalty !== null) {
    blocks.push({ kind: "text", content: loyalty });
  }

  blocks.push({ kind: "text", content: rule("-") });
  blocks.push({ kind: "text", content: centered(labels.footer, width) });
  blocks.push({ kind: "text", content: rule("=") });

  return blocks;
}

/**
 * Rend le **texte** du reçu — `§13.1`, `B1` à `B9`.
 *
 * @param input Entrée du reçu.
 * @returns Le texte du reçu, lignes séparées par un retour à la ligne.
 */
export function renderReceiptText(input: ReceiptInput): string {
  return buildReceiptBlocks(input)
    .map((block) => block.content)
    .join("\n");
}

/**
 * Rend le **flux ESC/POS** du reçu — `B11`.
 *
 * Le flux dérive du **même** texte que l'écran : l'initialisation (`ESC @`),
 * le gras et la double hauteur / double largeur de la ligne `TOTAL`
 * (`GS ! 0x11`), puis la coupe du papier (`GS V B`). Le texte est encodé en
 * **UTF-8** : les caractères accentués du reçu (« KWAMÉ », « Tél ») sont
 * ainsi conservés.
 *
 * @param input Entrée du reçu.
 * @returns Les octets du flux ESC/POS.
 */
export function renderReceiptEscPos(input: ReceiptInput): Uint8Array {
  const encoder = new TextEncoder();
  const bytes: number[] = [...ESCPOS_INIT];

  for (const block of buildReceiptBlocks(input)) {
    if (block.kind === "total") {
      bytes.push(...ESCPOS_DOUBLE_SIZE, ...ESCPOS_BOLD_ON);
      bytes.push(...encoder.encode(block.content));
      bytes.push(0x0a);
      bytes.push(...ESCPOS_BOLD_OFF, ...ESCPOS_NORMAL_SIZE);

      continue;
    }

    bytes.push(...encoder.encode(block.content));
    bytes.push(0x0a);
  }

  bytes.push(...ESCPOS_CUT);

  return Uint8Array.from(bytes);
}

/**
 * Rend le reçu **complet** — texte et flux ESC/POS (`B11`).
 *
 * @param input Entrée du reçu.
 * @returns Le texte et le flux ESC/POS.
 */
export function renderPosReceipt(input: ReceiptInput): PosReceiptRender {
  return {
    text: renderReceiptText(input),
    escPos: renderReceiptEscPos(input),
  };
}

/**
 * Normalise un téléphone en **format international** — `§13.2`, `B12`.
 *
 * ## Les règles
 *
 * - les espaces, points, tirets et parenthèses sont **supprimés** ;
 * - le préfixe `00` est converti en `237` (Cameroun) ;
 * - un numéro local camerounais (`6XXXXXXXX` ou `2XXXXXXXX`) reçoit le
 *   préfixe `237` ;
 * - le numéro final est **validé** : il doit valoir exactement
 *   `237` suivi de `2XXXXXXXX` ou `6XXXXXXXX` (`§13.2`, « nombre de
 *   chiffres ») ; tout autre numéro est **invalide** : aucun lien n'est alors
 *   construit.
 *
 * @param raw Téléphone brut, tel qu'enregistré.
 * @returns Le numéro international, ou `null` si le numéro est invalide.
 */
export function normalizeReceiptPhone(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }

  const digits = raw.replace(/\D/g, "");

  if (digits.length === 0) {
    return null;
  }

  let candidate: string;

  if (digits.startsWith("00")) {
    const rest = digits.slice(2);

    candidate = rest.startsWith("237") ? rest : `237${rest}`;
  } else if (digits.startsWith("237")) {
    candidate = digits;
  } else if (/^[26]\d{8}$/.test(digits)) {
    candidate = `237${digits}`;
  } else {
    return null;
  }

  /*
   * Le numéro final est **validé** : un préfixe `00` mal saisi (`00`, `00237`)
   * ou un indicatif incomplet ne doit produire **aucun** lien `wa.me`.
   */
  return /^237[26]\d{8}$/.test(candidate) ? candidate : null;
}

/**
 * Construit le lien de partage **WhatsApp** — `§13.2`, `B12`.
 *
 * @param phone Téléphone du destinataire (client, à défaut boutique).
 * @param message Message à partager (le reçu).
 * @returns Le lien `wa.me`, ou `null` si le numéro est invalide.
 */
export function buildReceiptWhatsAppLink(
  phone: string | null,
  message: string,
): string | null {
  const number = normalizeReceiptPhone(phone);

  if (number === null) {
    return null;
  }

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
