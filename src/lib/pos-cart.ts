import { formatFCFA } from "@/lib/format";
import type { StockLevel } from "@/lib/stock-level";

/**
 * Panier du terminal POS — **domaine pur** — `FCT-301`, `FCT-304`, `FCT-305`,
 * `FCT-306`, `RG-014`, `RG-003`, et les décisions d'architecture `AD-03`,
 * `AD-04`, `AD-05`, `AD-06`.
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
 * Ligne du panier — `FCT-304`, `FCT-305`, `RG-014`.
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
  /** Prix de vente unitaire, en **centimes entiers** (`AD-05`). */
  readonly unitPriceCents: number;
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
}

/**
 * Produit à ajouter au panier — `FCT-304`.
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
  /** Prix de vente unitaire, en **centimes entiers**. */
  readonly unitPriceCents: number;
  /** État de stock au moment de l'ajout (`null` si inconnu). */
  readonly stockLevel: StockLevel | null;
}

/**
 * Totaux du panier — `FCT-304`, `RG-029`.
 */
export interface CartTotals {
  /** Somme des totaux **bruts** des lignes (avant remise), en centimes. */
  readonly subtotalCents: number;
  /** Somme des remises **effectives** des lignes, en centimes. */
  readonly discountCents: number;
  /** Total à payer, en centimes. */
  readonly totalCents: number;
  /** Nombre de lignes du panier. */
  readonly lineCount: number;
}

/**
 * Codes d'erreur du panier — refus **explicites** (`AD-04`).
 *
 * - `discount-requires-pin` : remise **> 10 %**, validation PIN Manager
 *   requise (`RG-009`, `AD-04`) ;
 * - `discount-exceeds-line` : remise supérieure au total de la ligne ;
 * - `invalid-discount` : remise illisible (montant ou pourcentage) ;
 * - `invalid-quantity` : quantité négative ou hors plafond ;
 * - `unknown-line` : la ligne visée n'existe plus ;
 * - `invalid-price` : prix du produit illisible : ligne non ajoutée.
 */
export type CartErrorCode =
  | "discount-requires-pin"
  | "discount-exceeds-line"
  | "invalid-discount"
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
 * Remise **effective** d'une ligne, en centimes — `AD-05`.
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

  if (discount.kind === "amount") {
    return Math.min(discount.amountCents, subtotal);
  }

  const scaled = BigInt(subtotal) * BigInt(discount.basisPoints);

  return Number((scaled + BASIS_POINTS_SCALE_BIG / 2n) / BASIS_POINTS_SCALE_BIG);
}

/**
 * Total **net** d'une ligne (remise déduite) — `AD-05`.
 *
 * @param line Ligne du panier.
 * @returns Le total net, en centimes.
 */
export function lineTotalCents(line: CartLine): number {
  return lineSubtotalCents(line) - lineDiscountCents(line);
}

/**
 * Calcule les totaux du panier — `FCT-304`.
 *
 * @param state Panier courant.
 * @returns Les totaux (sous-total, remises, total, nombre de lignes).
 */
export function computeCartTotals(state: CartState): CartTotals {
  let subtotalCents = 0;
  let discountCents = 0;
  let totalCents = 0;

  for (const line of state.lines) {
    subtotalCents += lineSubtotalCents(line);
    discountCents += lineDiscountCents(line);
    totalCents += lineTotalCents(line);
  }

  return {
    subtotalCents,
    discountCents,
    totalCents,
    lineCount: state.lines.length,
  };
}

/**
 * Ajoute un produit au panier — `FCT-304`.
 *
 * ## Produit déjà présent → **incrémentation**
 *
 * La ligne conserve son identité (le produit), sa remise et sa note : seul le
 * prix unitaire est rafraîchi (le prix appliqué au moment du clic), et la
 * quantité est incrémentée d'une unité.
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
      lines: state.lines.map((line) =>
        line.productId === product.productId
          ? {
              ...line,
              unitPriceCents: product.unitPriceCents,
              quantityMilli: line.quantityMilli + CART_QUANTITY_SCALE,
              stockLevel: product.stockLevel ?? line.stockLevel,
            }
          : line,
      ),
    };
  }

  return {
    lines: [
      ...state.lines,
      {
        productId: product.productId,
        name: product.name,
        unit: product.unit,
        barcode: product.barcode,
        unitPriceCents: product.unitPriceCents,
        quantityMilli: CART_QUANTITY_SCALE,
        discount: null,
        note: "",
        stockLevel: product.stockLevel,
      },
    ],
  };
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
      lines: state.lines.map((entry) =>
        entry.productId === productId ? { ...entry, quantityMilli } : entry,
      ),
    },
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
 * ## Ordre des contrôles
 *
 * 1. **illisible** → `invalid-discount` ;
 * 2. **supérieure au total de la ligne** → `discount-exceeds-line` (refus
 *    mathématique, plus précis que le garde-fou `RG-009`) ;
 * 3. **supérieure à 10 %** → `discount-requires-pin`.
 *
 * @param state Panier courant.
 * @param productId Identifiant du produit de la ligne.
 * @param input Remise demandée, en FCFA ou en pourcentage.
 * @returns Le résultat de la mutation.
 */
export function applyLineDiscount(
  state: CartState,
  productId: string,
  input: CartDiscountInput,
): CartMutationResult {
  const line = state.lines.find((entry) => entry.productId === productId);

  if (line === undefined) {
    return { ok: false, error: "unknown-line" };
  }

  const subtotal = lineSubtotalCents(line);

  if (input.kind === "percent") {
    const basisPoints = parseBasisPoints(input.value);

    if (basisPoints === null) {
      return { ok: false, error: "invalid-discount" };
    }

    if (basisPoints > CART_DISCOUNT_LIMIT_BASIS_POINTS) {
      return { ok: false, error: "discount-requires-pin" };
    }

    return {
      ok: true,
      state: {
        lines: state.lines.map((entry) =>
          entry.productId === productId
            ? {
                ...entry,
                discount:
                  basisPoints === 0
                    ? null
                    : { kind: "percent", basisPoints },
              }
            : entry,
        ),
      },
    };
  }

  const amountCents = parseCents(input.value);

  if (amountCents === null) {
    return { ok: false, error: "invalid-discount" };
  }

  if (amountCents > subtotal) {
    return { ok: false, error: "discount-exceeds-line" };
  }

  if (amountCents * CART_DISCOUNT_LIMIT_NUMERATOR > subtotal) {
    return { ok: false, error: "discount-requires-pin" };
  }

  return {
    ok: true,
    state: {
      lines: state.lines.map((entry) =>
        entry.productId === productId
          ? {
              ...entry,
              discount:
                amountCents === 0 ? null : { kind: "amount", amountCents },
            }
          : entry,
      ),
    },
  };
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
  const scaled = BigInt(subtotal) * BigInt(basisPoints);
  const candidate = Number(
    (scaled + BASIS_POINTS_SCALE_BIG / 2n) / BASIS_POINTS_SCALE_BIG,
  );

  if (lineDiscountCents(line) >= candidate) {
    return { ok: true, state };
  }

  return {
    ok: true,
    state: {
      lines: state.lines.map((entry) =>
        entry.productId === productId
          ? { ...entry, discount: { kind: "percent", basisPoints } }
          : entry,
      ),
    },
  };
}

/**
 * Renseigne (ou efface) la note libre d'une ligne — `FCT-305`, `AD-06`.
 *
 * La note est conservée dans le **panier client** : le modèle `SaleItem`
 * (`CDC §12`) ne porte aujourd'hui **aucun** champ `note`, le report de la
 * note sur la vente relève de `P3.8` (amendement du CDC à préparer par
 * l'architecte).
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
    lines: state.lines.map((entry) =>
      entry.productId === productId ? { ...entry, stockLevel } : entry,
    ),
  };
}
