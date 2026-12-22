import { formatFCFA } from "@/lib/format";
import {
  applyRetailPricing,
  resolveLinePricing,
  toWholesaleMinQtyMilli,
} from "@/lib/pos-wholesale";
import {
  TICKET_MAX_NOTE_LENGTH,
  type ResumedTicket,
  type SuspendedAppliedLine,
  type SuspendedPriceChange,
  type SuspendedTicketLine,
} from "@/lib/pos-ticket";
import type { StockLevel } from "@/lib/stock-level";

/**
 * Panier du terminal POS — **domaine pur** — `FCT-301`, `FCT-304`, `FCT-305`,
 * `FCT-306`, `RG-008`, `RG-014`, `RG-003`, et les décisions d'architecture
 * `AD-03`, `AD-04`, `AD-05`, `AD-06`, `AD-17`.
 *
 * ## Ce module ne touche **jamais** la base
 *
 * Le panier est un **état client** (`AD-01`) : aucune écriture `Sale`,
 * `SaleItem`, `StockMovement` ou `AuditLog` n'est possible ici, et aucune
 * dépendance à Prisma n'est déclarée. Le module est donc **pur** : il
 * transforme un panier en un autre, sans effet de bord, ce qui le rend
 * testable unitairement et réutilisable par les sous-lots suivants
 * (`P3.3` prix de gros, `P3.8` encaissement).
 *
 * ## L'arithmétique monétaire est **entière** (`AD-05`)
 *
 * Aucun montant n'est calculé en `number` flottant :
 *
 * - les **prix** et les **remises en FCFA** sont manipulés en **centimes
 *   entiers** (`number` sûr) ;
 * - les **pourcentages** sont manipulés en **points de base** (`1 %` =
 *   `100` points de base) ;
 * - les **quantités** restent décimales (`RG-014`) et sont stockées en
 *   **milli-unités entières** (`1,5 kg` → `1 500`) : la conversion vers la
 *   chaîne décimale exacte (`"1.5"`) n'a lieu qu'aux frontières.
 *
 * Les seules multiplications utilisent `BigInt` : une remise de 10 % sur
 * `3 800,00 FCFA` ne peut donc pas produire `3 799,9999999999995`.
 *
 * ## Les totaux affichés passent par `formatFCFA()`
 *
 * {@link formatCartFCFA} est le **point d'entrée unique** d'affichage d'un
 * montant du panier : les centimes sont convertis en chaîne décimale exacte,
 * puis formatés (`RG-029`).
 *
 * ## Le prix de gros est **dérivé de la quantité** (`RG-008`, `AD-17`)
 *
 * Chaque ligne porte les **données de gros** du produit (prix de gros et
 * seuil de bascule) : le prix unitaire **appliqué** est recalculé à chaque
 * mutation de la quantité. Le panier ne mémorise donc jamais un « choix » de
 * prix : il ne mémorise que le **résultat** de la règle (`RG-008`), et le
 * badge « Prix gros appliqué » (`FCT-309`) en découle.
 *
 * ## Le retour au prix de détail passe par le **PIN Manager** (`RG-008`)
 *
 * `RG-008` n'autorise le retour au prix de détail qu'**avec** validation du
 * PIN Manager. La demande est donc refusée tant qu'aucune autorisation n'est
 * produite : le refus est **explicite** (`detail-price-requires-pin`).
 *
 * L'autorisation est **liée à la ligne** qu'elle a autorisée (produit **et**
 * quantité, `P3.4 bis`) : une dérogation vaut **uniquement** pour la
 * quantité sur laquelle le responsable a validé. Un changement de quantité
 * l'annule : la ligne retombe sur le prix de gros automatique, et
 * l'interface **le signale**.
 *
 * Le PIN Manager (`P3.4`) et son service (`P3.4 bis`) produisent cette
 * autorisation : le panier en consomme ici le **contrat**
 * ({@link DetailPriceAuthorization}), de sorte que le PIN Manager n'a plus
 * qu'à produire cet objet pour que le geste devienne possible — sans que la
 * règle de prix soit réécrite.
 *
 * ## La remise de ligne est **bornée au sous-total** de la ligne
 *
 * Une remise de ligne ne peut pas **dépasser** le sous-total de la ligne :
 * une remise qui rendrait le **total de la ligne négatif** est **refusée**
 * (`discount-exceeds-line`). Ce plafond est un **plafond de validité** — il
 * ne dit rien du seuil de `RG-009` (10 %), qui reste inchangé : une remise
 * comprise entre 10 % et 100 % du sous-total est **valide**, mais elle exige
 * toujours la validation du PIN Manager.
 *
 * Le plafond est décidé par **une seule porte de garde**
 * ({@link checkLineDiscountWithinSubtotal}), commune à **toutes** les voies
 * qui appliquent une remise de ligne (modale de ligne, swipe de remise
 * rapide, import d'un panier, API) : aucune de ces voies ne peut donc
 * produire un total de ligne négatif. L'invariant est **défensif** :
 * {@link lineDiscountCents} borne en outre la remise effective au sous-total,
 * si bien qu'un panier **importé** ou **restauré** ne peut pas non plus
 * afficher un total négatif.
 */

/** Échelle des quantités : milli-unités (`1` unité = `1 000` milli-unités). */
export const CART_QUANTITY_SCALE = 1000;

/** Nombre de centimes par unité monétaire (FCFA). */
export const CART_CENTS_PER_UNIT = 100;

/** Échelle des quantités en `BigInt` (multiplications exactes). */
const QUANTITY_SCALE_BIG = 1000n;

/** Échelle des points de base en `BigInt` (`100 %` = `10 000`). */
const BASIS_POINTS_SCALE_BIG = 10000n;

/** Plafond de quantité par ligne : 1 000 unités (`1 000 000` milli-unités). */
export const CART_MAX_QUANTITY_MILLI = 1_000_000;

/**
 * Plafond de remise de ligne : **10 %** (`RG-009`, décision `AD-04`).
 *
 * Exprimé en points de base : `1 000` points de base = `10 %`. Une remise
 * **exactement** égale à 10 % reste **autorisée** : `RG-009` vise « > 10 % ».
 */
export const CART_DISCOUNT_LIMIT_BASIS_POINTS = 1000;

/**
 * Numérateur du contrôle « remise ≤ 10 % » exprimé en FCFA.
 *
 * Le contrôle est `remise x 10 > sous-total` : une remise **exactement**
 * égale à 10 % du sous-total reste donc **autorisée** (`RG-009` vise
 * « > 10 % »).
 */
const CART_DISCOUNT_LIMIT_NUMERATOR = 10;

/** Longueur maximale d'une note de ligne (`FCT-305`). */
export const CART_MAX_NOTE_LENGTH = 240;

/** Motif d'un montant saisi (entier ou deux décimales, point ou virgule). */
const MONEY_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/** Motif d'une quantité saisie (jusqu'à trois décimales). */
const QUANTITY_PATTERN = /^\d+(?:[.,]\d{1,3})?$/;

/** Motif d'un pourcentage saisi (jusqu'à deux décimales). */
const PERCENT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Remise appliquée à une ligne du panier — `FCT-305`, `RG-009`.
 *
 * La remise est **soit** un montant en FCFA, **soit** un pourcentage : les
 * deux formes sont exigées par `FCT-305` (« remise ligne (FCFA ou %) »).
 */
export type CartLineDiscount =
  | { readonly kind: "amount"; readonly amountCents: number }
  | { readonly kind: "percent"; readonly basisPoints: number };

/**
 * Remise appliquée au **ticket** — `FCT-308`, `RG-009`.
 *
 * La remise de ticket est **soit** un montant en FCFA, **soit** un
 * pourcentage : les deux formes sont exigées par `FCT-308` (« remise globale
 * ticket (FCFA ou %) »), comme pour la remise de ligne (`FCT-305`).
 *
 * Elle s'applique **après** les remises de ligne : la base du seuil de
 * `RG-009` est donc le total **net** des lignes.
 */
export type CartTicketDiscount =
  | { readonly kind: "amount"; readonly amountCents: number }
  | { readonly kind: "percent"; readonly basisPoints: number };

/**
 * Données de **prix de gros** d'une ligne — `RG-008`, `CTX-09`.
 *
 * Elles proviennent du **catalogue** et suffisent à re-tarifier la ligne à
 * chaque changement de quantité (`AD-17.2`).
 */
export interface CartLineWholesale {
  /** Prix de gros du produit, en centimes entiers. */
  readonly unitPriceCents: number;
  /** Seuil de bascule, en milli-unités entières. */
  readonly minQtyMilli: number;
}

/**
 * Autorisation délivrée par le **PIN Manager** — `RG-008`, `RG-009`,
 * `FCT-308`.
 *
 * ## Ce que ce contrat apporte à `P3.4`
 *
 * Le PIN Manager (`P3.4`) est le seul habilité à produire cet objet : il
 * valide le code PIN du responsable, puis le transmet au geste qu'il
 * autorise. Le panier ne fait donc que **consommer** l'autorisation — il ne
 * sait ni la produire, ni la falsifier.
 *
 * ## Les deux gestes encadrés par `RG-008` et `RG-009`
 *
 * | Geste | Règle | Effet de l'autorisation |
 * | :--- | :--- | :--- |
 * | retour au prix de détail | `RG-008` | la ligne passe au prix de détail |
 * | remise de ligne > 10 % | `RG-009` | la remise est acceptée |
 *
 * ## Ce que le panier **n'en fait pas**
 *
 * Le panier est un **état client** (`AD-01`) : l'autorisation n'y est qu'un
 * **contrat d'appel**. Elle ne dispense d'aucune trace : le journal d'audit
 * (`SEC-01`) et la validation **serveur** des gestes autorises relèvent de
 * `P3.4`.
 */
export interface PinManagerAuthorization {
  /** Identifiant du responsable qui a validé le geste. */
  readonly managerId: string;
  /** Motif de la validation — obligatoire, il est journalisé (`SEC-01`). */
  readonly reason: string;
}

/**
 * Dérogation « prix détail autorisé » — `RG-008` (dernière clause).
 *
 * ## Ce que la dérogation porte
 *
 * - le **jeton signé** du PIN Manager : il est présenté au serveur au moment
 *   de la suspension, qui le revérifie (signature, périmètre, expiration,
 *   usage unique, concordance de la ligne) ;
 * - le **motif signé** : il est écrit dans le journal d'audit ;
 * - la **quantité** pour laquelle la dérogation a été accordée : un
 *   changement de quantité l'annule (`B3`) ;
 * - le **prix de détail appliqué** : c'est le tarif **courant** au moment de
 *   l'autorisation ; le serveur rejoue la dérogation sur le **tarif courant**
 *   au moment de la suspension — le serveur fait foi (`AD-17.2`).
 */
export interface DetailPriceAuthorization extends PinManagerAuthorization {
  /** Jeton signé du PIN Manager (`v1.<charge utile>.<signature>`). */
  readonly token: string;
  /** Produit visé par l'autorisation. */
  readonly productId: string;
  /** Quantité visée par l'autorisation, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Prix de détail appliqué, en centimes entiers. */
  readonly detailUnitPriceCents: number;
}

/**
 * Dérogation « prix détail autorisé » **conservée sur la ligne** — `RG-008`.
 *
 * Elle est conservée **avec** la quantité qu'elle a autorisée : c'est cette
 * quantité qui permet de savoir si la dérogation **vaut encore**. Un
 * changement de quantité laisse donc la dérogation **visible** — mais
 * **inapplicable** : l'interface signale alors que l'autorisation n'est
 * plus valable.
 */
export interface CartDetailPriceAuthorization {
  /** Jeton signé (`null` si l'autorisation n'est pas liée à un jeton). */
  readonly token: string | null;
  /** Motif **signé** de la validation. */
  readonly reason: string;
  /** Nom du responsable qui a validé le geste. */
  readonly managerName: string;
  /** Produit visé par l'autorisation. */
  readonly productId: string;
  /** Quantité visée par l'autorisation, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Prix de détail appliqué, en centimes entiers. */
  readonly detailUnitPriceCents: number;
}

/**
 * Ligne du panier — `FCT-304`, `FCT-305`, `RG-014`, `RG-008`.
 */
export interface CartLine {
  /** Identifiant du produit (`Product.id`) — clé d'unicité de la ligne. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Unité de vente, telle que stockée (`kg`, `L`, `pièce`…). */
  readonly unit: string;
  /** Code-barres du produit (`null` si le produit n'en a pas). */
  readonly barcode: string | null;
  /**
   * Prix unitaire **appliqué** à la ligne, en **centimes entiers** (`AD-05`).
   *
   * C'est le prix de détail **ou** le prix de gros, selon la quantité
   * (`RG-008`). Il est toujours recalculé par {@link priceCartLine}.
   */
  readonly unitPriceCents: number;
  /**
   * Prix unitaire de **détail** du produit, en centimes entiers.
   *
   * Il est conservé pour que le panier puisse re-tarifier la ligne après un
   * changement de quantité (`AD-17.2`).
   */
  readonly detailUnitPriceCents: number;
  /**
   * Données de prix de gros du produit (`null` si le produit n'en a pas).
   */
  readonly wholesale: CartLineWholesale | null;
  /**
   * `true` si le **prix de gros** est appliqué à la ligne (`RG-008`,
   * `FCT-309`) : c'est l'indicateur qui porte le badge « Prix gros appliqué ».
   */
  readonly isWholesale: boolean;
  /**
   * Dérogation « prix détail autorisé » (`RG-008`, dernière clause).
   *
   * Elle est **non nulle** lorsqu'un responsable a validé le retour au prix
   * de détail de la ligne. Elle reste attachée à la ligne même après un
   * changement de quantité : c'est alors la **quantité** qu'elle porte qui
   * indique qu'elle n'est **plus valable** (l'interface le signale).
   */
  readonly detailPriceAuthorization: CartDetailPriceAuthorization | null;
  /** Quantité, en **milli-unités entières** (`1 500` = `1,5`) (`RG-014`). */
  readonly quantityMilli: number;
  /** Remise appliquée à la ligne (`null` si aucune remise). */
  readonly discount: CartLineDiscount | null;
  /** Note libre de la ligne (`FCT-305`, `AD-06`). */
  readonly note: string;
  /**
   * État de stock du produit au moment de l'ajout (`RG-003`).
   *
   * `null` si l'état n'a pas pu être observé (produit hors page courante,
   * état inconnu) : la ligne reste alors **utilisable**, et la vente
   * effective — qui, elle, décrémente le stock — relève de `P3.8`.
   */
  readonly stockLevel: StockLevel | null;
}

/**
 * Panier — **état client** (`AD-01`).
 */
export interface CartState {
  /** Lignes du panier, dans l'ordre d'ajout. */
  readonly lines: readonly CartLine[];
  /**
   * Client associé au panier (`null` si aucun) — `FCT-310`, `RG-013`.
   *
   * La **sélection** du client relève de `P3.8` ; le champ existe dès
   * aujourd'hui parce qu'un ticket suspendu doit **conserver** son client
   * (`RG-013`) : la suspension l'enregistre, la reprise le restaure.
   */
  readonly customerId?: string | null;
  /**
   * Ticket suspendu dont ce panier est **issu** (`null` si le panier a été
   * composé normalement) — `FCT-307`, `AD-18.4`.
   *
   * Une nouvelle suspension **réutilise** alors ce ticket : son numéro
   * (`SUSP-YYYYMMDD-XXXX`, `CDC v2.11`) est conservé, aucune double
   * numérotation n'a lieu (`AD-18.2`).
   */
  readonly sourceTicketId?: string | null;
  /**
   * Remise **globale** du ticket — `FCT-308`, `RG-009`.
   *
   * Elle s'applique **après** les remises de ligne et elle est **bornée** au
   * total : le total du panier ne peut donc jamais être négatif.
   *
   * La remise est conservée dans le **panier client** : elle survit donc à la
   * suspension du ticket (champ `Sale.discountAmount`, §12) comme à sa
   * reprise.
   */
  readonly ticketDiscount?: CartTicketDiscount | null;
}

/**
 * Produit à ajouter au panier — `FCT-304`, `RG-008`.
 */
export interface CartProductInput {
  /** Identifiant du produit (`Product.id`). */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Code-barres (`null` si absent). */
  readonly barcode: string | null;
  /** Prix de vente **de détail** unitaire, en centimes entiers. */
  readonly unitPriceCents: number;
  /**
   * Prix de **gros** unitaire, en centimes entiers (`null` si le produit
   * n'a pas de prix de gros).
   */
  readonly wholesaleUnitPriceCents?: number | null;
  /**
   * Seuil de bascule du prix de gros, en **milli-unités entières** (`null`
   * si le produit n'a pas de seuil).
   */
  readonly wholesaleMinQtyMilli?: number | null;
  /** État de stock au moment de l'ajout (`null` si inconnu). */
  readonly stockLevel: StockLevel | null;
}

/**
 * Totaux du panier — `FCT-304`, `RG-029`.
 */
export interface CartTotals {
  /** Somme des totaux **bruts** des lignes (avant remise), en centimes. */
  readonly subtotalCents: number;
  /**
   * Somme des remises **effectives** des lignes, en centimes.
   *
   * Chaque remise effective est **bornée au sous-total** de sa ligne : le
   * total d'une ligne ne peut donc jamais être négatif.
   */
  readonly lineDiscountCents: number;
  /**
   * Remise **globale** du ticket, en centimes (`FCT-308`).
   *
   * Elle s'applique après les remises de ligne et elle est bornée au total
   * restant : le total du panier ne peut jamais être négatif.
   */
  readonly ticketDiscountCents: number;
  /** Somme de **toutes** les remises (lignes + ticket), en centimes. */
  readonly discountCents: number;
  /** Total à payer, en centimes. */
  readonly totalCents: number;
  /** Nombre de lignes du panier. */
  readonly lineCount: number;
}

/**
 * Codes d'erreur du panier — refus **explicites** (`AD-04`, `AD-17.4`).
 *
 * - `discount-requires-pin` : remise **> 10 %**, validation PIN Manager
 *   requise (`RG-009`, `AD-04`) ;
 * - `detail-price-requires-pin` : retour au prix de détail refusé, validation
 *   PIN Manager requise (`RG-008`, `AD-17.4`) ;
 * - `discount-exceeds-line` : remise supérieure au total de la ligne —
 *   **plafond de validité** : le total d'une ligne ne peut jamais être
 *   négatif ;
 * - `invalid-discount` : remise illisible (montant ou pourcentage) ;
 * - `invalid-ticket-discount` : remise **globale** illisible (`FCT-308`) ;
 * - `invalid-quantity` : quantité négative ou hors plafond ;
 * - `unknown-line` : la ligne visée n'existe plus ;
 * - `invalid-price` : prix du produit illisible : ligne non ajoutée.
 */
export type CartErrorCode =
  | "discount-requires-pin"
  | "detail-price-requires-pin"
  | "detail-price-authorization-invalid"
  | "discount-exceeds-line"
  | "invalid-discount"
  | "invalid-ticket-discount"
  | "invalid-quantity"
  | "unknown-line"
  | "invalid-price";

/**
 * Erreur du panier, rattachée à la ligne concernée (`null` si globale).
 */
export interface CartError {
  /** Code de l'erreur. */
  readonly code: CartErrorCode;
  /** Identifiant de la ligne concernée (`null` si l'erreur est globale). */
  readonly productId: string | null;
}

/**
 * Résultat d'une mutation du panier.
 */
export type CartMutationResult =
  | { readonly ok: true; readonly state: CartState }
  | { readonly ok: false; readonly error: CartErrorCode };

/** Panier vide — état initial du module. */
export const EMPTY_CART: CartState = { lines: [] };

/**
 * Convertit un montant décimal en **centimes entiers** — `AD-05`.
 *
 * @param raw Montant saisi ou transporté (`"3800"`, `"3800.5"`, `"3800,50"`).
 * @returns Le montant en centimes, ou `null` si la saisie est illisible.
 */
export function parseCents(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");

  if (!MONEY_PATTERN.test(normalized)) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const cents =
    BigInt(integerPart) * BigInt(CART_CENTS_PER_UNIT) +
    BigInt(fractionPart.padEnd(2, "0"));

  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }

  return Number(cents);
}

/**
 * Convertit des **centimes entiers** en **chaîne décimale exacte** — `AD-05`.
 *
 * C'est la **frontière** vers le monde extérieur (`P3.8` : écriture en base,
 * reçu imprimé) : le montant quitte le panier sous forme de chaîne `"3800.00"`,
 * jamais sous forme de flottant.
 *
 * @param cents Montant en centimes.
 * @returns Le montant au format décimal exact.
 */
export function centsToDecimalString(cents: number): string {
  const negative = cents < 0;
  const absolute = BigInt(Math.abs(Math.trunc(cents)));
  const units = absolute / BigInt(CART_CENTS_PER_UNIT);
  const fraction = absolute % BigInt(CART_CENTS_PER_UNIT);
  const sign = negative ? "-" : "";

  return `${sign}${units.toString()}.${fraction.toString().padStart(2, "0")}`;
}

/**
 * Formate un montant du panier en FCFA — `RG-029`.
 *
 * @param cents Montant en centimes.
 * @returns Le montant formaté (`"3 800 FCFA"`).
 */
export function formatCartFCFA(cents: number): string {
  return formatFCFA(centsToDecimalString(cents));
}

/**
 * Convertit une quantité saisie en **milli-unités entières** — `RG-014`.
 *
 * Les quantités décimales sont autorisées (`1.5 kg`, `0.5 L`) : la saisie
 * accepte le point **et** la virgule comme séparateur décimal, jusqu'à trois
 * décimales.
 *
 * @param raw Quantité saisie.
 * @returns La quantité en milli-unités, ou `null` si la saisie est illisible
 *          ou dépasse le plafond.
 */
export function parseQuantityMilli(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");

  if (!QUANTITY_PATTERN.test(normalized)) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const milli =
    BigInt(integerPart) * QUANTITY_SCALE_BIG +
    BigInt(fractionPart.padEnd(3, "0"));

  if (milli > BigInt(CART_MAX_QUANTITY_MILLI)) {
    return null;
  }

  return Number(milli);
}

/**
 * Formate une quantité pour l'affichage — `RG-014`.
 *
 * @param milli Quantité en milli-unités.
 * @param locale Langue active (`fr`, `en`).
 * @returns La quantité formattée (`"1,5"` en français, `"1.5"` en anglais).
 */
export function formatQuantityMilli(milli: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 3,
  }).format(milli / CART_QUANTITY_SCALE);
}

/**
 * Convertit un pourcentage saisi en **points de base** entiers — `AD-04`.
 *
 * @param raw Pourcentage saisi (`"5"`, `"7,5"`, `"10"`).
 * @returns Le pourcentage en points de base (`500` = 5 %), ou `null` si la
 *          saisie est illisible.
 */
export function parseBasisPoints(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");

  if (!PERCENT_PATTERN.test(normalized)) {
    return null;
  }

  const [integerPart = "0", fractionPart = ""] = normalized.split(".");
  const basisPoints =
    BigInt(integerPart) * BigInt(CART_CENTS_PER_UNIT) +
    BigInt(fractionPart.padEnd(2, "0"));

  if (basisPoints > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }

  return Number(basisPoints);
}

/**
 * Total **brut** d'une ligne (avant remise) — `AD-05`.
 *
 * Le calcul passe par `BigInt` : une quantité décimale multipliée par un prix
 * en centimes ne transite jamais par un flottant.
 *
 * @param line Ligne du panier.
 * @returns Le total brut, en centimes.
 */
export function lineSubtotalCents(line: CartLine): number {
  const product = BigInt(line.unitPriceCents) * BigInt(line.quantityMilli);

  return Number((product + QUANTITY_SCALE_BIG / 2n) / QUANTITY_SCALE_BIG);
}

/**
 * Calcule la remise **effective** d'un couple (sous-total, remise) — `AD-05`.
 *
 * ## La forme de la remise
 *
 * - **montant** : la remise vaut le montant demandé ;
 * - **pourcentage** : la remise vaut le pourcentage du sous-total, arrondi au
 *   centime (le calcul passe par `BigInt`, jamais par un flottant).
 *
 * ## La fonction ne **borne** rien
 *
 * Elle calcule, et c'est tout : le **plafond de validité** de la remise est
 * l'affaire de la porte de garde unique ({@link checkLineDiscountWithinSubtotal})
 * et de l'invariant de {@link lineDiscountCents}.
 *
 * @param subtotalCents Sous-total brut de la ligne, en centimes.
 * @param discount Remise demandée (montant ou pourcentage).
 * @returns La remise effective, en centimes.
 */
function computeLineDiscountCents(
  subtotalCents: number,
  discount: CartLineDiscount,
): number {
  if (discount.kind === "amount") {
    return discount.amountCents;
  }

  const scaled = BigInt(subtotalCents) * BigInt(discount.basisPoints);

  return Number((scaled + BASIS_POINTS_SCALE_BIG / 2n) / BASIS_POINTS_SCALE_BIG);
}

/**
 * Remise **effective** d'une ligne, en centimes — `AD-05`.
 *
 * ## La remise est **bornée au sous-total** de la ligne
 *
 * Le total d'une ligne ne peut **jamais** être négatif : la remise effective
 * est donc ramenée au sous-total de la ligne, quelle que soit sa forme
 * (montant ou pourcentage) et quelle que soit la voie par laquelle elle a été
 * appliquée — modale de ligne, swipe de remise rapide, import d'un panier,
 * reprise d'un ticket suspendu. Un panier **importé** ou **restauré** ne peut
 * donc pas, lui non plus, afficher un total négatif.
 *
 * @param line Ligne du panier.
 * @returns La remise effective, en centimes.
 */
export function lineDiscountCents(line: CartLine): number {
  const discount = line.discount;

  if (discount === null) {
    return 0;
  }

  const subtotal = lineSubtotalCents(line);
  const effective = computeLineDiscountCents(subtotal, discount);

  return Math.max(0, Math.min(effective, subtotal));
}

/**
 * Total **net** d'une ligne (remise déduite) — `AD-05`.
 *
 * ## Le total d'une ligne n'est **jamais négatif**
 *
 * La remise effective est bornée au sous-total ({@link lineDiscountCents}) :
 * le total de la ligne est donc toujours **négatif ou nul** — quelle que soit
 * la voie par laquelle la remise a été appliquée.
 *
 * @param line Ligne du panier.
 * @returns Le total net, en centimes.
 */
export function lineTotalCents(line: CartLine): number {
  return lineSubtotalCents(line) - lineDiscountCents(line);
}

/**
 * Calcule les totaux du panier — `FCT-304`, `FCT-308`.
 *
 * ## La remise de ticket s'applique **après** les remises de ligne
 *
 * L'ordre est celui de `FCT-308` : les remises de ligne sont d'abord
 * déduites, la remise **globale** du ticket est ensuite appliquée sur le
 * total **net** des lignes. Le total ne peut jamais être négatif : la
 * remise de ticket est **bornée** au total restant.
 *
 * @param state Panier courant.
 * @returns Les totaux (sous-total, remises, total, nombre de lignes).
 */
export function computeCartTotals(state: CartState): CartTotals {
  let subtotalCents = 0;
  let lineDiscountTotalCents = 0;
  let totalCents = 0;

  for (const line of state.lines) {
    subtotalCents += lineSubtotalCents(line);
    lineDiscountTotalCents += lineDiscountCents(line);
    totalCents += lineTotalCents(line);
  }

  const ticketDiscountCents = computeCartTicketDiscountCents(
    state,
    totalCents,
  );

  return {
    subtotalCents,
    lineDiscountCents: lineDiscountTotalCents,
    ticketDiscountCents,
    discountCents: lineDiscountTotalCents + ticketDiscountCents,
    totalCents: totalCents - ticketDiscountCents,
    lineCount: state.lines.length,
  };
}

/**
 * Calcule la remise **globale** du ticket — `FCT-308`, `RG-009`.
 *
 * ## La remise est **bornée** au total
 *
 * Une remise de ticket ne peut pas dépasser le total net des lignes : elle
 * est donc ramenée à ce plafond. Le total du panier ne peut ainsi jamais
 * devenir négatif.
 *
 * @param state Panier courant.
 * @param baseCents Total net des lignes (base de la remise), en centimes.
 * @returns La remise effective du ticket, en centimes.
 */
export function computeCartTicketDiscountCents(
  state: CartState,
  baseCents?: number,
): number {
  const discount = state.ticketDiscount ?? null;

  if (discount === null) {
    return 0;
  }

  const base =
    baseCents ??
    state.lines.reduce(
      (total, line) => total + lineTotalCents(line),
      0,
    );

  if (base <= 0) {
    return 0;
  }

  if (discount.kind === "amount") {
    return Math.max(0, Math.min(discount.amountCents, base));
  }

  const scaled = BigInt(base) * BigInt(discount.basisPoints);
  const computed = Number(
    (scaled + BASIS_POINTS_SCALE_BIG / 2n) / BASIS_POINTS_SCALE_BIG,
  );

  return Math.max(0, Math.min(computed, base));
}

/**
 * Recalcule le **prix appliqué** d'une ligne — `RG-008`, `AD-17.2`.
 *
 * ## La tarification est une **conséquence** de la quantité
 *
 * La fonction ne se souvient d'aucun choix : elle relit le seuil et le prix
 * de gros de la ligne, et applique la règle :
 *
 * - quantité **≥** seuil → **prix de gros** (`isWholesale = true`) ;
 * - sinon → **prix de détail**.
 *
 * Le seuil est **inclusif** : une quantité exactement égale au seuil déclenche
 * la bascule.
 *
 * ## La dérogation « prix détail autorisé » **prime** (`RG-008`)
 *
 * Lorsque la ligne porte une dérogation **valide** — c'est-à-dire dont la
 * quantité autorisée est **exactement** celle de la ligne — le prix de
 * détail est appliqué et l'indicateur « prix de gros » vaut `false` : il
 * reste **cohérent** avec le prix appliqué (`CDC v2.10`).
 *
 * Une dérogation dont la quantité ne correspond **plus** est **inapplicable**
 * : la ligne retombe sur le prix de gros automatique. La dérogation est
 * alors **conservée** sur la ligne — l'interface signale ainsi que
 * l'autorisation n'est plus valable.
 *
 * @param line Ligne à re-tarifier.
 * @returns La ligne, avec son prix appliqué et son indicateur de gros.
 */
export function priceCartLine(line: CartLine): CartLine {
  const authorization = line.detailPriceAuthorization;

  const pricing = resolveLinePricing({
    detailUnitPriceCents: line.detailUnitPriceCents,
    wholesaleUnitPriceCents: line.wholesale?.unitPriceCents ?? null,
    wholesaleMinQtyMilli: line.wholesale?.minQtyMilli ?? null,
    quantityMilli: line.quantityMilli,
    derogation:
      authorization === null
        ? null
        : {
            quantityMilli: authorization.quantityMilli,
            detailUnitPriceCents: authorization.detailUnitPriceCents,
          },
  });

  return {
    ...line,
    unitPriceCents: pricing.appliedUnitPriceCents,
    isWholesale: pricing.isWholesale,
  };
}

/**
 * Indique si la dérogation « prix détail autorisé » **vaut encore** —
 * `RG-008`.
 *
 * La dérogation est liée à la **quantité** pour laquelle elle a été
 * accordée : elle cesse donc d'être valable dès que la quantité de la ligne
 * change.
 *
 * @param line Ligne du panier.
 * @returns `true` si la dérogation est encore applicable.
 */
export function isDetailPriceAuthorizationApplicable(line: CartLine): boolean {
  const authorization = line.detailPriceAuthorization;

  return (
    authorization !== null &&
    authorization.productId === line.productId &&
    authorization.quantityMilli === line.quantityMilli
  );
}

/**
 * Ajoute un produit au panier — `FCT-304`, `RG-008`.
 *
 * ## Produit déjà présent → **incrémentation**
 *
 * La ligne conserve son identité (le produit), sa remise et sa note : seule la
 * quantité est incrémentée d'une unité, et le prix appliqué est **recalculé**
 * — la ligne peut donc basculer en prix de gros (`AD-17.2`).
 *
 * @param state Panier courant.
 * @param product Produit ajouté.
 * @returns Le nouveau panier.
 */
export function addProductToCart(
  state: CartState,
  product: CartProductInput,
): CartState {
  const existing = state.lines.find((line) => line.productId === product.productId);

  if (existing !== undefined) {
    return {
      ...state,
      lines: state.lines.map((line) =>
        line.productId === product.productId
          ? priceCartLine({
              ...line,
              detailUnitPriceCents: product.unitPriceCents,
              wholesale:
                product.wholesaleUnitPriceCents !== undefined &&
                product.wholesaleUnitPriceCents !== null &&
                product.wholesaleMinQtyMilli !== undefined &&
                product.wholesaleMinQtyMilli !== null
                  ? {
                      unitPriceCents: product.wholesaleUnitPriceCents,
                      minQtyMilli: product.wholesaleMinQtyMilli,
                    }
                  : line.wholesale,
              quantityMilli: line.quantityMilli + CART_QUANTITY_SCALE,
              stockLevel: product.stockLevel ?? line.stockLevel,
            })
          : line,
      ),
    };
  }

  const line: CartLine = {
    productId: product.productId,
    name: product.name,
    unit: product.unit,
    barcode: product.barcode,
    unitPriceCents: product.unitPriceCents,
    detailUnitPriceCents: product.unitPriceCents,
    wholesale:
      product.wholesaleUnitPriceCents !== undefined &&
      product.wholesaleUnitPriceCents !== null &&
      product.wholesaleMinQtyMilli !== undefined &&
      product.wholesaleMinQtyMilli !== null
        ? {
            unitPriceCents: product.wholesaleUnitPriceCents,
            minQtyMilli: product.wholesaleMinQtyMilli,
          }
        : null,
    isWholesale: false,
    detailPriceAuthorization: null,
    quantityMilli: CART_QUANTITY_SCALE,
    discount: null,
    note: "",
    stockLevel: product.stockLevel,
  };

  return {
    ...state,
    lines: [...state.lines, priceCartLine(line)],
  };
}

/**
 * Renvoie le panier **vide** après la suspension d'un ticket — `FCT-307`,
 * `AD-18.3`.
 *
 * La suspension **prend en charge** le contenu du panier : celui-ci est donc
 * vidé une fois l'opération confirmée. Le panier vidé ne porte plus ni ligne,
 * ni client, ni ticket d'origine : une suspension ultérieure repart donc d'un
 * ticket **neuf** (et non d'une réécriture du ticket précédent).
 *
 * @returns Le panier vide.
 */
export function cartAfterSuspension(): CartState {
  return { lines: [], customerId: null, sourceTicketId: null, ticketDiscount: null };
}

/**
 * Compare les lignes **appliquées** par le serveur aux lignes **affichées**
 * du panier — transparence de la suspension (`P3.3`).
 *
 * ## Pourquoi cette comparaison
 *
 * Le serveur est l'autorité du prix (`AD-17.2`) : il **re-tarifie** chaque
 * ligne depuis le catalogue au moment de la suspension. Si le tarif du
 * catalogue a changé entre l'ajout de la ligne au panier et la suspension,
 * le prix **réellement enregistré** diffère du prix **affiché** au caissier.
 * L'écart doit être **visible**, jamais passer inaperçu.
 *
 * ## La comparaison est **exacte**
 *
 * Les deux montants sont convertis en **centimes entiers** avant d'être
 * comparés : la comparaison ne dépend donc d'aucun flottant.
 *
 * @param cartLines Lignes **affichées** dans le panier.
 * @param appliedLines Lignes **appliquées** par le serveur.
 * @returns Les écarts constatés, ligne par ligne.
 */
export function compareAppliedPrices(
  cartLines: readonly CartLine[],
  appliedLines: readonly SuspendedAppliedLine[],
): readonly SuspendedPriceChange[] {
  const changes: SuspendedPriceChange[] = [];
  const cartByProduct = new Map(
    cartLines.map((line) => [line.productId, line] as const),
  );

  for (const applied of appliedLines) {
    const cartLine = cartByProduct.get(applied.productId);

    if (cartLine === undefined) {
      continue;
    }

    const appliedCents = parseCents(applied.unitPrice);

    if (appliedCents === null || appliedCents === cartLine.unitPriceCents) {
      continue;
    }

    changes.push({
      productId: applied.productId,
      name: applied.name,
      displayedUnitPrice: centsToDecimalString(cartLine.unitPriceCents),
      appliedUnitPrice: applied.unitPrice,
      isWholesale: applied.isWholesale,
    });
  }

  return changes;
}

/**
 * Retire une ligne du panier — `FCT-304`, `FCT-306`.
 *
 * Le retrait d'une ligne du **panier ouvert** ne demande **aucune** validation
 * PIN Manager (`AD-03`) : rien n'est persisté, aucun stock n'est décrémenté,
 * aucune vente n'existe. L'annulation d'un article **déjà saisi** (vente
 * persistée) relève de `RG-010` et de `P3.4`.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne à retirer.
 * @returns Le nouveau panier.
 */
export function removeLineFromCart(
  state: CartState,
  productId: string,
): CartState {
  return {
    ...state,
    lines: state.lines.filter((line) => line.productId !== productId),
  };
}

/**
 * Modifie la quantité d'une ligne — `FCT-305`, `RG-014`.
 *
 * ## Règle de quantité
 *
 * - quantité **négative** → refus (`invalid-quantity`) ;
 * - quantité **nulle** → la ligne est **retirée** (équivalent du geste
 *   « swipe gauche », `FCT-306`) ;
 * - quantité **positive** → la ligne est mise à jour, décimales comprises.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param quantityMilli Nouvelle quantité, en milli-unités.
 * @returns Le résultat de la mutation.
 */
export function setLineQuantity(
  state: CartState,
  productId: string,
  quantityMilli: number,
): CartMutationResult {
  const line = state.lines.find((entry) => entry.productId === productId);

  if (line === undefined) {
    return { ok: false, error: "unknown-line" };
  }

  if (quantityMilli < 0) {
    return { ok: false, error: "invalid-quantity" };
  }

  if (quantityMilli === 0) {
    return { ok: true, state: removeLineFromCart(state, productId) };
  }

  return {
    ok: true,
    state: {
      ...state,
      lines: state.lines.map((entry) =>
        entry.productId === productId
          ? priceCartLine({ ...entry, quantityMilli })
          : entry,
      ),
    },
  };
}

/**
 * Demande le **retour au prix de détail** d'une ligne — `RG-008`, `AD-17.4`.
 *
 * ## Le refus est **explicite**
 *
 * `RG-008` n'autorise le retour au prix de détail qu'**avec** validation du
 * PIN Manager. Sans autorisation, la demande est **refusée**, avec un code
 * d'erreur qui nomme la validation manquante (`detail-price-requires-pin`).
 * Aucun état n'est modifié : la ligne conserve son prix de gros.
 *
 * ## L'autorisation débloque le geste
 *
 * Quand le PIN Manager (`P3.4`, `FCT-308`) a validé le geste, il transmet son
 * autorisation ({@link DetailPriceAuthorization}) : la ligne passe alors au
 * **prix de détail** et perd son badge « Prix gros appliqué » — elle porte
 * alors le badge « Prix détail appliqué (autorisé) » (`B2`).
 *
 * ## L'autorisation est **liée à la ligne** (`RG-008`)
 *
 * Une autorisation qui vise une autre ligne, ou une autre quantité, est
 * **refusée** (`detail-price-authorization-invalid`) : la dérogation ne peut
 * donc pas être reportée sur une ligne qui n'a pas été validée.
 *
 * ## La ligne déjà au prix de détail
 *
 * Une ligne qui n'est pas au prix de gros n'a rien à changer : la demande
 * est alors **sans effet** et le panier est rendu **inchangé**.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param authorization Autorisation PIN Manager (`null` si elle n'a pas été
 *                      produite).
 * @returns Le résultat de la mutation.
 */
export function requestDetailUnitPrice(
  state: CartState,
  productId: string,
  authorization: PinManagerAuthorization | DetailPriceAuthorization | null,
): CartMutationResult {
  const line = state.lines.find((entry) => entry.productId === productId);

  if (line === undefined) {
    return { ok: false, error: "unknown-line" };
  }

  if (!line.isWholesale) {
    return { ok: true, state };
  }

  if (authorization === null) {
    return { ok: false, error: "detail-price-requires-pin" };
  }

  const derogation = readDetailPriceAuthorization(authorization, line);

  if (derogation === null) {
    return { ok: false, error: "detail-price-authorization-invalid" };
  }

  return {
    ok: true,
    state: {
      ...state,
      lines: state.lines.map((entry) =>
        entry.productId === productId
          ? {
              ...entry,
              /*
               * Le prix appliqué est celui du **catalogue courant** quand
               * l'autorisation est liée à un jeton : le panier ne l'impose
               * jamais (`AD-17.2`). L'autorisation **historique** (sans
               * jeton) applique le prix de détail de la ligne.
               */
              ...(derogation.token === null
                ? applyRetailPricing(entry)
                : {
                    unitPriceCents: derogation.detailUnitPriceCents,
                    isWholesale: false,
                  }),
              detailPriceAuthorization: derogation,
            }
          : entry,
      ),
    },
  };
}

/**
 * Normalise l'autorisation du PIN Manager en **dérogation de ligne** —
 * `RG-008`.
 *
 * ## L'autorisation **sans jeton** reste acceptée
 *
 * Le contrat historique du panier ({@link PinManagerAuthorization}) ne porte
 * pas de jeton : la dérogation est alors **liée** à la ligne et à la
 * quantité courantes, mais **ne peut pas** être présentée au serveur — elle ne
 * produit donc **aucune** dérogation écrite.
 *
 * ## L'autorisation **liée** est vérifiée
 *
 * Le produit et la quantité visés doivent être **exactement** ceux de la
 * ligne : une autorisation émise pour une autre ligne, ou pour une autre
 * quantité, est **rejetée**.
 *
 * @param authorization Autorisation transmise par le PIN Manager.
 * @param line Ligne visée par le geste.
 * @returns La dérogation normalisée, ou `null` si l'autorisation est
 *          inexploitable.
 */
function readDetailPriceAuthorization(
  authorization: PinManagerAuthorization | DetailPriceAuthorization,
  line: CartLine,
): CartDetailPriceAuthorization | null {
  if (!("token" in authorization) || typeof authorization.token !== "string") {
    /*
     * Autorisation **historique** : elle n'est pas liée à un jeton signé. La
     * dérogation est donc bornée à la ligne et à la quantité courantes, et
     * elle ne produit aucune écriture côté serveur.
     */
    return {
      token: null,
      reason: authorization.reason,
      managerName: authorization.managerId,
      productId: line.productId,
      quantityMilli: line.quantityMilli,
      detailUnitPriceCents: line.detailUnitPriceCents,
    };
  }

  if (
    authorization.productId !== line.productId ||
    authorization.quantityMilli !== line.quantityMilli
  ) {
    return null;
  }

  return {
    token: authorization.token,
    reason: authorization.reason,
    managerName: authorization.managerId,
    productId: authorization.productId,
    quantityMilli: authorization.quantityMilli,
    detailUnitPriceCents: authorization.detailUnitPriceCents,
  };
}

/**
 * Reconstruit un panier à partir d'un **ticket suspendu** — `RG-013`,
 * `AD-21`, `CDC v2.10`.
 *
 * ## L'état restauré est **exact**
 *
 * La reprise restitue :
 *
 * - les **articles** et leurs quantités (en milli-unités exactes) ;
 * - le **prix appliqué** — celui **figé** dans `SaleItem.unitPrice`, donc le
 *   prix de gros si c'est celui qui avait été appliqué (`AD-21`) ;
 * - l'**indicateur « prix de gros »** — celui **figé** dans
 *   `SaleItem.isWholesale` (`CDC v2.10`) : c'est lui qui porte le badge
 *   « Prix gros appliqué » (`FCT-309`). Il n'est **pas** reconstitué par
 *   comparaison de prix, afin qu'un **changement de tarif du catalogue**
 *   entre la suspension et la reprise ne fasse pas disparaître l'indicateur
 *   d'une vente réellement faite au prix de gros ;
 * - les **remises de ligne** (montant effectif) ;
 * - la **remise globale** du ticket (`FCT-308`) ;
 * - les **notes** de ligne ;
 * - le **client** associé (`RG-013`).
 *
 * Les données de **catalogue** (prix de détail, prix de gros, seuil) sont
 * également restaurées : un changement de quantité ultérieur re-tarifie donc
 * la ligne selon `AD-17.2` — et l'indicateur suit alors **la règle** (il
 * redevient ce que la nouvelle quantité impliquera).
 *
 * ## Les lignes d'un même produit sont **cumulées**
 *
 * Le panier identifie une ligne par son **produit** : deux lignes du même
 * produit ne peuvent donc pas coexister. La fusion de deux tickets (`FCT-307`)
 * cumule les quantités d'un même produit sur une **seule** ligne : la
 * restauration ne fait donc que **regrouper** les lignes homonymes, en
 * conservant le prix figé lorsqu'elles portent toutes le même prix.
 *
 * @param ticket Ticket suspendu, lu en base.
 * @returns Le panier restauré.
 */
export function buildCartFromSuspendedTicket(ticket: ResumedTicket): CartState {
  const groups = new Map<string, SuspendedTicketLine[]>();

  for (const line of ticket.lines) {
    const group = groups.get(line.productId);

    if (group === undefined) {
      groups.set(line.productId, [line]);
    } else {
      group.push(line);
    }
  }

  const lines: CartLine[] = [];

  for (const group of groups.values()) {
    lines.push(buildCartLine(group));
  }

  /*
   * La remise **globale** du ticket est restaurée avec le reste de l'état
   * (`RG-013`, `FCT-308`) : le ticket suspendu conserve ses remises, la
   * reprise restitue donc l'état exact.
   */
  const ticketDiscountCents = parseCents(ticket.ticketDiscountAmount ?? "0") ?? 0;

  return {
    lines,
    customerId: ticket.customerId,
    ticketDiscount:
      ticketDiscountCents > 0
        ? { kind: "amount", amountCents: ticketDiscountCents }
        : null,
  };
}

/**
 * Reconstruit **une** ligne de panier à partir des lignes suspendues d'un
 * même produit.
 *
 * ## Le prix figé est **conservé** quand il est unanime
 *
 * Toutes les lignes du groupe portent le même prix : ce prix est celui qui
 * a été **figé** à la suspension, il est donc restauré tel quel, et
 * l'indicateur « prix de gros » l'est également (jamais reconstitué par
 * comparaison de prix, `CDC v2.10`).
 *
 * ## La dérogation « prix détail » **survit** au ticket (`CDC v2.13`)
 *
 * Une ligne dérogée porte l'indicateur figé `detailPriceAuthorized` : le
 * panier la restaure donc comme **dérogée**, avec le responsable qui l'a
 * validée et le motif qu'il a saisi. Le badge « Prix détail appliqué
 * (autorisé) » est donc **restitué** après la reprise (`RG-008`).
 *
 * L'autorisation **vivante** n'est, elle, pas rendue : le jeton signé a été
 * **consommé** à la suspension. La dérogation restaurée est donc liée à la
 * ligne et à sa quantité : un changement de quantité l'annule, comme
 * toute dérogation (`B3`).
 *
 * ## Le prix est **re-tarifié** quand les prix divergent
 *
 * Des lignes de même produit portent des prix **différents** (fusion de deux
 * tickets dont l'un est au prix de gros et l'autre au prix de détail) : le
 * prix figé ne peut alors plus être conservé tel quel, la quantité ayant
 * changé. La ligne est donc re-tarifiée selon la règle `RG-008`, sur la
 * quantité cumulée — le serveur de la fusion procède de même, si bien que le
 * panier et le ticket portent toujours le même prix.
 *
 * @param group Lignes suspendues d'un même produit.
 * @returns La ligne de panier correspondante.
 */
function buildCartLine(group: readonly SuspendedTicketLine[]): CartLine {
  const first = group[0];

  if (first === undefined) {
    throw new Error("groupe de lignes suspendues vide");
  }

  const quantityMilli = group.reduce(
    (total, line) => total + line.quantityMilli,
    0,
  );

  const unitPriceCents = parseCents(first.unitPrice) ?? 0;
  const detailUnitPriceCents = parseCents(first.sellPrice) ?? 0;
  const wholesaleUnitPriceCents =
    first.wholesalePrice === null ? null : parseCents(first.wholesalePrice);
  const minQtyMilli = toWholesaleMinQtyMilli(first.wholesaleMinQty);

  const wholesale: CartLineWholesale | null =
    wholesaleUnitPriceCents !== null && minQtyMilli !== null
      ? { unitPriceCents: wholesaleUnitPriceCents, minQtyMilli }
      : null;

  const unanimous = group.every(
    (line) => parseCents(line.unitPrice) === unitPriceCents,
  );

  const discountCents = group.reduce(
    (total, line) => total + (parseCents(line.discountAmount) ?? 0),
    0,
  );

  const notes = group
    .map((line) => line.note.trim())
    .filter((note) => note.length > 0)
    .join(" / ");

  /*
   * La dérogation **figée** est restaurée : elle est liée à la quantité
   * **d'origine** de la ligne, c'est donc elle qui détermine si la
   * dérogation **vaut encore** (`B3`).
   */
  const derogated = group.every((line) => line.isDetailPriceAuthorized === true);

  const base: CartLine = {
    productId: first.productId,
    name: first.name,
    unit: first.unit,
    barcode: first.barcode,
    unitPriceCents,
    detailUnitPriceCents,
    wholesale,
    isWholesale: false,
    /*
     * Une ligne reprise d'un ticket suspendu ne porte **aucune** autorisation
     * **vivante** : le jeton signé a été consommé à la suspension
     * (`RG-008`). Elle porte en revanche la **dérogation figée** — sans
     * jeton — lorsque la ligne a été dérogée (`CDC v2.13`) : la ligne reste
     * ainsi identifiable, et le panier restitue le badge « Prix détail
     * appliqué (autorisé) » ainsi que le nom du responsable.
     */
    detailPriceAuthorization: derogated
      ? {
          token: null,
          reason: first.detailPriceReason ?? "",
          managerName: first.detailPriceManagerName ?? "",
          productId: first.productId,
          quantityMilli: first.quantityMilli,
          detailUnitPriceCents,
        }
      : null,
    quantityMilli,
    discount:
      discountCents > 0 ? { kind: "amount", amountCents: discountCents } : null,
    note: notes.slice(0, TICKET_MAX_NOTE_LENGTH),
    stockLevel: null,
  };

  if (unanimous) {
    /*
     * Prix **figé** restauré tel quel : il n'est **pas** re-tarifié
     * (`AD-21`). L'indicateur « prix de gros » l'est également : il est lu
     * depuis le champ **figé** `SaleItem.isWholesale` (`CDC v2.10`) et n'est
     * **jamais** reconstitué par comparaison de prix.
     */
    return {
      ...base,
      isWholesale: group.every((line) => line.isWholesale),
    };
  }

  return priceCartLine(base);
}

/**
 * Porte de garde **unique** de la remise de ligne — `FCT-305`, `RG-009`.
 *
 * ## Ce que la porte de garde décide
 *
 * Une remise de ligne est **valide** lorsqu'elle laisse un total de ligne
 * **non négatif** : elle ne peut donc pas **dépasser le sous-total** de la
 * ligne. Une remise qui le dépasserait est **refusée**, avec le code
 * `discount-exceeds-line` — le code **existant**, celui que la saisie en
 * FCFA produit déjà et que l'interface affiche déjà.
 *
 * ## Pourquoi **une seule** porte de garde
 *
 * Toutes les voies qui appliquent une remise de ligne — la modale de ligne,
 * le swipe de remise rapide, l'import d'un panier, l'API — convergent vers
 * cette fonction : il n'existe donc **qu'un seul** endroit où la validité
 * mathématique d'une remise est décidée. Une correction **ponctuelle**,
 * appliquée à une seule voie, laisserait les autres produire un total
 * négatif.
 *
 * ## Ce que la porte de garde ne décide pas
 *
 * Le seuil de **10 %** (`RG-009`) et la validation du PIN Manager (`SEC-02`)
 * restent **inchangés** : une remise comprise entre 10 % et 100 % du
 * sous-total est **valide**, mais elle **exige** l'autorisation du
 * responsable. La porte de garde ne tranche qu'un **plafond de validité** —
 * elle ne déplace aucun seuil.
 *
 * @param subtotalCents Sous-total brut de la ligne, en centimes.
 * @param discountCents Remise effective demandée, en centimes.
 * @returns Le code de refus, ou `null` si la remise est valide.
 */
function checkLineDiscountWithinSubtotal(
  subtotalCents: number,
  discountCents: number,
): "discount-exceeds-line" | null {
  if (discountCents > subtotalCents) {
    return "discount-exceeds-line";
  }

  return null;
}

/**
 * Indique si la remise demandée **exige** l'autorisation du PIN Manager —
 * `RG-009`, `AD-04`.
 *
 * ## Le seuil est **inchangé**
 *
 * Une remise de ligne supérieure à **10 %** du sous-total exige la validation
 * du responsable. Le seuil est **inclusif** : une remise de 10 % exactement
 * reste autorisée (`RG-009` vise « > 10 % »).
 *
 * ## La mesure se fait sur la remise **demandée**
 *
 * - **pourcentage** : le seuil porte sur le pourcentage demandé (10 % = 1 000
 *   points de base) ;
 * - **montant** : le seuil porte sur le rapport du montant au sous-total
 *   (`remise × 10 > sous-total`).
 *
 * @param discount Remise demandée.
 * @param subtotalCents Sous-total brut de la ligne, en centimes.
 * @returns `true` si l'autorisation du PIN Manager est requise.
 */
function requiresManagerAuthorization(
  discount: CartLineDiscount,
  subtotalCents: number,
): boolean {
  if (discount.kind === "percent") {
    return discount.basisPoints > CART_DISCOUNT_LIMIT_BASIS_POINTS;
  }

  return discount.amountCents * CART_DISCOUNT_LIMIT_NUMERATOR > subtotalCents;
}

/**
 * Remplace la remise d'une ligne — `FCT-305`.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param discount Remise portée par la ligne (`null` pour la retirer).
 * @returns Le nouveau panier.
 */
function withLineDiscount(
  state: CartState,
  productId: string,
  discount: CartLineDiscount | null,
): CartState {
  return {
    ...state,
    lines: state.lines.map((entry) =>
      entry.productId === productId ? { ...entry, discount } : entry,
    ),
  };
}

/**
 * Applique une remise à une ligne — **chemin unique** du domaine.
 *
 * ## Toutes les voies passent par ici
 *
 * La modale de ligne (`applyLineDiscount`), le swipe de remise rapide
 * (`applyQuickPercentDiscount`) et toute autre voie d'application convergent
 * vers cette fonction : la **validité** de la remise et le **seuil**
 * `RG-009` y sont donc décidés **une seule fois**.
 *
 * ## L'ordre des contrôles
 *
 * 1. **plafond de validité** — une remise qui dépasse le sous-total de la
 *    ligne est **refusée** (`discount-exceeds-line`) : c'est un refus
 *    **mathématique**, plus précis que le garde-fou `RG-009` ;
 * 2. **seuil `RG-009`** — une remise supérieure à 10 % exige l'autorisation
 *    du PIN Manager (`discount-requires-pin`), sauf si une autorisation a été
 *    produite.
 *
 * @param state Panier courant.
 * @param line Ligne visée par la remise.
 * @param discount Remise demandée.
 * @param authorization Autorisation PIN Manager (`null` si elle n'a pas été
 *                      produite).
 * @returns Le résultat de la mutation.
 */
function applyLineDiscountToLine(
  state: CartState,
  line: CartLine,
  discount: CartLineDiscount,
  authorization: PinManagerAuthorization | null,
): CartMutationResult {
  const subtotal = lineSubtotalCents(line);
  const effective = computeLineDiscountCents(subtotal, discount);

  const refusal = checkLineDiscountWithinSubtotal(subtotal, effective);

  if (refusal !== null) {
    return { ok: false, error: refusal };
  }

  if (
    authorization === null &&
    requiresManagerAuthorization(discount, subtotal)
  ) {
    return { ok: false, error: "discount-requires-pin" };
  }

  return {
    ok: true,
    state: withLineDiscount(state, line.productId, discount),
  };
}

/**
 * Applique une remise de ligne — `FCT-305`, `RG-009`, `AD-04`.
 *
 * ## Le garde-fou `RG-009`
 *
 * Une remise **supérieure à 10 %** est **refusée**, avec un code d'erreur
 * explicite (`discount-requires-pin`) : la validation du PIN Manager, livrée
 * en `P3.4`, est **requise** pour aller au-delà. Une remise **exactement**
 * égale à 10 % reste autorisée (`RG-009` vise « > 10 % »).
 *
 * ## L'autorisation **débloque** le geste (`P3.4`)
 *
 * Quand le PIN Manager a validé le geste, l'autorisation est transmise au
 * panier : la remise est alors acceptée, et elle sera **tracée** côté
 * serveur (`SEC-01`). L'autorisation n'est qu'un **contrat d'appel** : le
 * serveur revérifie le jeton signé avant d'écrire quoi que ce soit.
 *
 * ## Ordre des contrôles
 *
 * 1. **illisible** → `invalid-discount` ;
 * 2. **supérieure au total de la ligne** → `discount-exceeds-line` (refus
 *    mathématique, plus précis que le garde-fou `RG-009`) ;
 * 3. **supérieure à 10 %** → `discount-requires-pin`, sauf si une
 *    autorisation a été produite.
 *
 * ## La remise est **bornée au sous-total** de la ligne
 *
 * Une remise qui rendrait le total de la ligne **négatif** est **refusée**,
 * quel que soit le nombre de points de base demandé et **qu'il y ait ou non**
 * une autorisation du PIN Manager : le plafond est un **plafond de validité**,
 * il ne déplace pas le seuil de `RG-009`. La remise **exactement** égale au
 * sous-total reste acceptée : le total de la ligne vaut alors zéro.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param input Remise demandée, en FCFA ou en pourcentage.
 * @param authorization Autorisation PIN Manager (`null` si elle n'a pas été
 *                      produite).
 * @returns Le résultat de la mutation.
 */
export function applyLineDiscount(
  state: CartState,
  productId: string,
  input: CartDiscountInput,
  authorization: PinManagerAuthorization | null = null,
): CartMutationResult {
  const line = state.lines.find((entry) => entry.productId === productId);

  if (line === undefined) {
    return { ok: false, error: "unknown-line" };
  }

  if (input.kind === "percent") {
    const basisPoints = parseBasisPoints(input.value);

    if (basisPoints === null) {
      return { ok: false, error: "invalid-discount" };
    }

    if (basisPoints === 0) {
      return { ok: true, state: withLineDiscount(state, productId, null) };
    }

    return applyLineDiscountToLine(
      state,
      line,
      { kind: "percent", basisPoints },
      authorization,
    );
  }

  const amountCents = parseCents(input.value);

  if (amountCents === null) {
    return { ok: false, error: "invalid-discount" };
  }

  if (amountCents === 0) {
    return { ok: true, state: withLineDiscount(state, productId, null) };
  }

  return applyLineDiscountToLine(
    state,
    line,
    { kind: "amount", amountCents },
    authorization,
  );
}

/**
 * Applique une remise **globale** au ticket — `FCT-308`, `RG-009`.
 *
 * ## La remise s'applique **après** les remises de ligne
 *
 * La base de la remise est le total **net** des lignes : la remise globale
 * se cumule donc avec les remises de ligne, et non avec leur montant brut.
 *
 * ## Le seuil de `RG-009` s'applique aussi au ticket
 *
 * Sans autorisation du PIN Manager, la remise est **limitée à 10 %** du
 * total : au-delà, la demande est **refusée** (`discount-requires-pin`). Avec
 * l'autorisation, la remise est acceptée et sera **tracée** côté serveur.
 *
 * ## La remise est **bornée** au total
 *
 * Une remise de ticket ne peut pas dépasser le total : elle est ramenée à ce
 * plafond, et le total du panier ne peut donc jamais être négatif.
 *
 * @param state Panier courant.
 * @param input Remise demandée, en FCFA ou en pourcentage.
 * @param authorization Autorisation PIN Manager (`null` si elle n'a pas été
 *                      produite).
 * @returns Le résultat de la mutation.
 */
export function applyTicketDiscount(
  state: CartState,
  input: CartDiscountInput,
  authorization: PinManagerAuthorization | null = null,
): CartMutationResult {
  const baseCents = state.lines.reduce(
    (total, line) => total + lineTotalCents(line),
    0,
  );

  /*
   * Un panier **vide** ne porte aucune remise : la demande est sans effet
   * et l'état reste inchangé (aucune remise « à zéro » n'est mémorisée).
   */
  if (baseCents <= 0) {
    return { ok: true, state: { ...state, ticketDiscount: null } };
  }

  if (input.kind === "percent") {
    const basisPoints = parseBasisPoints(input.value);

    if (basisPoints === null) {
      return { ok: false, error: "invalid-ticket-discount" };
    }

    if (basisPoints === 0) {
      return {
        ok: true,
        state: { ...state, ticketDiscount: null },
      };
    }

    const scaled = BigInt(baseCents) * BigInt(basisPoints);
    const effective = Number(
      (scaled + BASIS_POINTS_SCALE_BIG / 2n) / BASIS_POINTS_SCALE_BIG,
    );

    if (
      effective * CART_DISCOUNT_LIMIT_NUMERATOR > baseCents &&
      authorization === null
    ) {
      return { ok: false, error: "discount-requires-pin" };
    }

    return {
      ok: true,
      state: {
        ...state,
        ticketDiscount: { kind: "percent", basisPoints },
      },
    };
  }

  const amountCents = parseCents(input.value);

  if (amountCents === null) {
    return { ok: false, error: "invalid-ticket-discount" };
  }

  if (amountCents === 0) {
    return {
      ok: true,
      state: { ...state, ticketDiscount: null },
    };
  }

  const effective = Math.min(amountCents, baseCents);

  if (
    effective * CART_DISCOUNT_LIMIT_NUMERATOR > baseCents &&
    authorization === null
  ) {
    return { ok: false, error: "discount-requires-pin" };
  }

  return {
    ok: true,
    state: {
      ...state,
      ticketDiscount: { kind: "amount", amountCents: effective },
    },
  };
}

/**
 * Retire la remise **globale** du ticket — `FCT-308`.
 *
 * @param state Panier courant.
 * @returns Le nouveau panier.
 */
export function removeTicketDiscount(state: CartState): CartState {
  return { ...state, ticketDiscount: null };
}

/**
 * Remise de ligne demandée — `FCT-305`.
 */
export type CartDiscountInput =
  | { readonly kind: "amount"; readonly value: string }
  | { readonly kind: "percent"; readonly value: string };

/**
 * Applique une **remise rapide** en pourcentage — `FCT-306` (swipe droit).
 *
 * ## Sémantique
 *
 * La remise rapide est **proportionnelle au total brut de la ligne**. Elle
 * **ne peut jamais augmenter le prix** : si la ligne porte déjà une remise
 * supérieure (ou égale), le panier est rendu **inchangé**. Les deux remises
 * rapides du CDC (−5 %, −10 %) sont dans la limite de `RG-009` (`AD-04`) :
 * une valeur supérieure à 10 % est refusée (`discount-requires-pin`).
 *
 * ## La voie passe par la **porte de garde unique**
 *
 * La remise rapide n'a pas de chemin propre : elle appelle le **chemin unique**
 * du domaine ({@link applyLineDiscountToLine}), comme la modale de ligne. Le
 * **plafond de validité** de la remise s'applique donc **aussi** à cette voie :
 * le swipe ne peut pas produire un total de ligne négatif.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param basisPoints Remise en points de base (`500` = 5 %, `1 000` = 10 %).
 * @returns Le résultat de la mutation.
 */
export function applyQuickPercentDiscount(
  state: CartState,
  productId: string,
  basisPoints: number,
): CartMutationResult {
  if (basisPoints > CART_DISCOUNT_LIMIT_BASIS_POINTS) {
    return { ok: false, error: "discount-requires-pin" };
  }

  const line = state.lines.find((entry) => entry.productId === productId);

  if (line === undefined) {
    return { ok: false, error: "unknown-line" };
  }

  const subtotal = lineSubtotalCents(line);
  const candidate = computeLineDiscountCents(subtotal, {
    kind: "percent",
    basisPoints,
  });

  if (lineDiscountCents(line) >= candidate) {
    return { ok: true, state };
  }

  return applyLineDiscountToLine(
    state,
    line,
    { kind: "percent", basisPoints },
    null,
  );
}

/**
 * Renseigne la note libre d'une ligne — `FCT-305`, `AD-06`.
 *
 * La note est conservée dans le **panier client**, puis **figée** dans
 * `SaleItem.note` à la suspension du ticket (`CDC v2.9`) : elle survit donc
 * au ticket suspendu comme à la vente validée (`P3.8`).
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param note Note libre saisie.
 * @returns Le nouveau panier.
 */
export function setLineNote(
  state: CartState,
  productId: string,
  note: string,
): CartState {
  const trimmed = note.trim().slice(0, CART_MAX_NOTE_LENGTH);

  return {
    ...state,
    lines: state.lines.map((entry) =>
      entry.productId === productId ? { ...entry, note: trimmed } : entry,
    ),
  };
}

/**
 * Renseigne l'état de stock d'une ligne — `RG-003`.
 *
 * L'état de stock peut être connu **après** l'ajout (produit scanné hors
 * page courante) : la ligne est alors mise à jour sans être reconstruite.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param stockLevel État de stock observé.
 * @returns Le nouveau panier.
 */
export function setLineStockLevel(
  state: CartState,
  productId: string,
  stockLevel: StockLevel,
): CartState {
  return {
    ...state,
    lines: state.lines.map((entry) =>
      entry.productId === productId ? { ...entry, stockLevel } : entry,
    ),
  };
}
