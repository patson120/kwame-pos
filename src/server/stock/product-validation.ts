import { Prisma } from "@prisma/client";

import {
  isProductUnit,
  isProductVisual,
} from "@/lib/product-options";
import type { ProductErrorCode } from "@/lib/product-messages";

/**
 * Validation des données d'un produit — `FCT-502`.
 *
 * Module **pur** : aucune base de données, aucun effet de bord. Toutes les
 * règles de saisie sont donc concentrées ici et **vérifiées côté serveur** :
 * l'interface ne fait que refléter les messages d'erreur renvoyés par la
 * Server Action.
 *
 * ## Règles appliquées
 *
 * | Champ | Règle | Code d'erreur |
 * | :--- | :--- | :--- |
 * | Nom | 2 à 120 caractères, au moins une lettre | `invalid-name` |
 * | Code-barres | facultatif, 4 à 32 caractères alphanumériques | `invalid-barcode` |
 * | Catégorie | renseignée (existence vérifiée en base) | `invalid-category` |
 * | Unité | vocabulaire fermé (`PRODUCT_UNITS`) | `invalid-unit` |
 * | Prix d'achat | entier `≥ 0`, en FCFA | `invalid-cost-price` |
 * | Prix de vente | entier `≥ 0`, en FCFA | `invalid-sell-price` |
 * | Prix de gros | facultatif, entier `≥ 0`, `≤ prix de vente` | `invalid-wholesale-price`, `wholesale-inconsistent` |
 * | Seuil de gros | facultatif, entier `≥ 1`, exigé si un prix de gros existe | `invalid-wholesale-min-qty` |
 * | Seuil d'alerte | quantité `≥ 0` | `invalid-alert-threshold` |
 * | Visuel 3D | facultatif, liste blanche (`PRODUCT_VISUALS`) | `invalid-visual` |
 * | Pack | `packSize > 0`, réservé à un pack parent | `invalid-pack-size`, `pack-incomplete` |
 * | Détail du pack | différent du produit lui-même | `invalid-child` |
 *
 * ## Les montants ne passent **jamais** par un `Float` — `RG-014`
 *
 * La saisie d'un montant est **entière** (FCFA sans décimales, `RG-029`) :
 * la chaîne est nettoyée de ses séparateurs de milliers, **contrôlée**, puis
 * handed au `Decimal` **depuis la chaîne** (`new Prisma.Decimal("3800")`) —
 * jamais depuis un `number`, qui introduirait un artefact de représentation
 * binaire flottante.
 */

/** Saisie brute d'un produit, telle que reçue d'un formulaire. */
export interface RawProductInput {
  /** Nom du produit. */
  readonly name: string;
  /** Code-barres (peut être vide). */
  readonly barcode: string;
  /** Identifiant de la catégorie. */
  readonly categoryId: string;
  /** Unité de vente. */
  readonly unit: string;
  /** Prix d'achat saisi (chaîne). */
  readonly costPrice: string;
  /** Prix de vente saisi (chaîne). */
  readonly sellPrice: string;
  /** Prix de gros saisi (chaîne, peut être vide). */
  readonly wholesalePrice: string;
  /** Seuil de gros saisi (chaîne, peut être vide). */
  readonly wholesaleMinQty: string;
  /** Seuil d'alerte saisi (chaîne). */
  readonly alertThreshold: string;
  /** Visuel 3D choisi (peut être vide). */
  readonly image3dUrl: string;
  /** `true` si le produit est un pack (carton parent). */
  readonly isParentPack: boolean;
  /** Identifiant du produit détail du pack (peut être vide). */
  readonly childProductId: string;
  /** Taille du pack (chaîne, peut être vide). */
  readonly packSize: string;
}

/** Données produit normalisées, prêtes pour la persistance. */
export interface NormalizedProductInput {
  /** Nom du produit, tel que saisi. */
  readonly name: string;
  /** Code-barres (`null` si le produit n'en a pas). */
  readonly barcode: string | null;
  /** Identifiant de la catégorie. */
  readonly categoryId: string;
  /** Unité de vente. */
  readonly unit: string;
  /** Prix d'achat (`Decimal` exact). */
  readonly costPrice: Prisma.Decimal;
  /** Prix de vente (`Decimal` exact). */
  readonly sellPrice: Prisma.Decimal;
  /** Prix de gros (`null` si absent). */
  readonly wholesalePrice: Prisma.Decimal | null;
  /** Seuil de gros (`null` si absent). */
  readonly wholesaleMinQty: number | null;
  /** Seuil d'alerte (quantité). */
  readonly alertThreshold: number;
  /** Visuel 3D (`null` si absent). */
  readonly image3dUrl: string | null;
  /** `true` si le produit est un pack (carton parent). */
  readonly isParentPack: boolean;
  /** Identifiant du produit détail du pack (`null` si absent). */
  readonly childProductId: string | null;
  /** Taille du pack (`null` si absent). */
  readonly packSize: number | null;
}

/** Résultat de la validation d'une saisie produit. */
export type ProductValidationResult =
  | { readonly ok: true; readonly value: NormalizedProductInput }
  | { readonly ok: false; readonly code: ProductErrorCode };

/** Longueur minimale du nom d'un produit. */
export const PRODUCT_NAME_MIN_LENGTH = 2;

/** Longueur maximale du nom d'un produit. */
export const PRODUCT_NAME_MAX_LENGTH = 120;

/** Longueur minimale d'un code-barres. */
export const PRODUCT_BARCODE_MIN_LENGTH = 4;

/** Longueur maximale d'un code-barres. */
export const PRODUCT_BARCODE_MAX_LENGTH = 32;

/** Motif d'un nom de produit : au moins une lettre (accentuée ou non). */
const LETTER_PATTERN = /\p{L}/u;

/** Motif d'un code-barres : caractères alphanumériques usuels. */
const BARCODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Séparateurs de milliers acceptés en saisie (espace, insécable, apostrophe). */
const THOUSANDS_SEPARATORS_PATTERN = /[\s\u00A0\u202F']/g;

/** Motif d'un montant : chiffres uniquement (aucune décimale). */
const AMOUNT_PATTERN = /^\d{1,12}$/;

/** Motif d'une quantité : nombre décimal positif ou nul. */
const QUANTITY_PATTERN = /^\d{1,9}(?:[.,]\d{1,3})?$/;

/** Quantité maximale acceptée (garde-fou de saisie). */
const MAX_QUANTITY = 1_000_000_000;

/**
 * Nettoie une chaîne de montant : suppression des séparateurs de milliers et
 * espaces.
 *
 * @param raw Valeur saisie.
 * @returns La chaîne nettoyée.
 */
function stripThousandsSeparators(raw: string): string {
  return raw.replace(THOUSANDS_SEPARATORS_PATTERN, "");
}

/**
 * Analyse un montant saisi **entier** en FCFA.
 *
 * @param raw Valeur saisie.
 * @returns La chaîne de chiffres, ou `null` si la saisie est invalide.
 */
export function parseFcfaAmount(raw: string): string | null {
  const cleaned = stripThousandsSeparators(raw.trim());

  if (!AMOUNT_PATTERN.test(cleaned)) {
    return null;
  }

  return cleaned;
}

/**
 * Analyse une quantité saisie (seuil d'alerte, taille de pack).
 *
 * @param raw Valeur saisie.
 * @returns La quantité, ou `null` si la saisie est invalide.
 */
export function parseQuantity(raw: string): number | null {
  const cleaned = stripThousandsSeparators(raw.trim()).replace(",", ".");

  if (!QUANTITY_PATTERN.test(cleaned)) {
    return null;
  }

  const value = Number(cleaned);

  if (!Number.isFinite(value) || value < 0 || value > MAX_QUANTITY) {
    return null;
  }

  return value;
}

/**
 * Analyse un seuil de gros (quantité entière `≥ 1`).
 *
 * @param raw Valeur saisie.
 * @returns Le seuil, ou `null` si la saisie est invalide.
 */
export function parseWholesaleMinQty(raw: string): number | null {
  const cleaned = stripThousandsSeparators(raw.trim());

  if (!/^\d{1,9}$/.test(cleaned)) {
    return null;
  }

  const value = Number(cleaned);

  if (!Number.isFinite(value) || value < 1 || value > MAX_QUANTITY) {
    return null;
  }

  return value;
}

/**
 * Analyse un nom de produit.
 *
 * @param raw Valeur saisie.
 * @returns Le nom normalisé, ou `null` si la saisie est invalide.
 */
export function parseProductName(raw: string): string | null {
  const name = raw.trim();

  if (
    name.length < PRODUCT_NAME_MIN_LENGTH ||
    name.length > PRODUCT_NAME_MAX_LENGTH ||
    !LETTER_PATTERN.test(name)
  ) {
    return null;
  }

  return name;
}

/**
 * Analyse un code-barres (facultatif).
 *
 * @param raw Valeur saisie.
 * @returns Le code-barres (`null` si vide), ou `undefined` si la saisie est
 *          invalide.
 */
export function parseProductBarcode(
  raw: string,
): string | null | undefined {
  const barcode = raw.trim();

  if (barcode.length === 0) {
    return null;
  }

  if (
    barcode.length < PRODUCT_BARCODE_MIN_LENGTH ||
    barcode.length > PRODUCT_BARCODE_MAX_LENGTH ||
    !BARCODE_PATTERN.test(barcode)
  ) {
    return undefined;
  }

  return barcode;
}

/**
 * Contexte de validation : l'identité du produit en cours d'édition.
 */
export interface ProductValidationContext {
  /**
   * Identifiant du produit en cours de modification (`null` en création).
   *
   * Il permet d'interdire qu'un produit soit **son propre** détail de pack.
   */
  readonly selfId?: string | null;
}

/**
 * Valide et normalise une saisie produit — `FCT-502`.
 *
 * @param input Saisie brute du formulaire.
 * @param context Contexte de validation (produit en cours d'édition).
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function validateProductInput(
  input: RawProductInput,
  context: ProductValidationContext = {},
): ProductValidationResult {
  const name = parseProductName(input.name);

  if (name === null) {
    return { ok: false, code: "invalid-name" };
  }

  const barcode = parseProductBarcode(input.barcode);

  if (barcode === undefined) {
    return { ok: false, code: "invalid-barcode" };
  }

  const categoryId = input.categoryId.trim();

  if (categoryId.length === 0) {
    return { ok: false, code: "invalid-category" };
  }

  if (!isProductUnit(input.unit)) {
    return { ok: false, code: "invalid-unit" };
  }

  const costPriceDigits = parseFcfaAmount(input.costPrice);

  if (costPriceDigits === null) {
    return { ok: false, code: "invalid-cost-price" };
  }

  const sellPriceDigits = parseFcfaAmount(input.sellPrice);

  if (sellPriceDigits === null) {
    return { ok: false, code: "invalid-sell-price" };
  }

  const costPrice = new Prisma.Decimal(costPriceDigits);
  const sellPrice = new Prisma.Decimal(sellPriceDigits);

  const hasWholesalePrice = input.wholesalePrice.trim().length > 0;
  const hasWholesaleMinQty = input.wholesaleMinQty.trim().length > 0;

  let wholesalePrice: Prisma.Decimal | null = null;
  let wholesaleMinQty: number | null = null;

  if (hasWholesalePrice) {
    const digits = parseFcfaAmount(input.wholesalePrice);

    if (digits === null) {
      return { ok: false, code: "invalid-wholesale-price" };
    }

    wholesalePrice = new Prisma.Decimal(digits);

    if (wholesalePrice.gt(sellPrice)) {
      return { ok: false, code: "wholesale-inconsistent" };
    }
  }

  if (hasWholesaleMinQty) {
    wholesaleMinQty = parseWholesaleMinQty(input.wholesaleMinQty);

    if (wholesaleMinQty === null) {
      return { ok: false, code: "invalid-wholesale-min-qty" };
    }
  }

  // Le prix de gros et son seuil sont indissociables : l'un sans l'autre
  // ne décrit pas un prix de gros exploitable (`RG-008`).
  if (wholesalePrice !== null && wholesaleMinQty === null) {
    return { ok: false, code: "invalid-wholesale-min-qty" };
  }

  if (wholesalePrice === null && wholesaleMinQty !== null) {
    return { ok: false, code: "invalid-wholesale-price" };
  }

  const alertThreshold = parseQuantity(input.alertThreshold);

  if (alertThreshold === null) {
    return { ok: false, code: "invalid-alert-threshold" };
  }

  const image3dUrl = input.image3dUrl.trim();

  if (image3dUrl.length > 0 && !isProductVisual(image3dUrl)) {
    return { ok: false, code: "invalid-visual" };
  }

  const childProductId = input.childProductId.trim();
  const hasChild = childProductId.length > 0;

  if (hasChild && childProductId === (context.selfId ?? null)) {
    return { ok: false, code: "invalid-child" };
  }

  const hasPackSize = input.packSize.trim().length > 0;
  let packSize: number | null = null;

  if (hasPackSize) {
    packSize = parseQuantity(input.packSize);

    if (packSize === null || packSize <= 0) {
      return { ok: false, code: "invalid-pack-size" };
    }

    if (!input.isParentPack) {
      return { ok: false, code: "invalid-pack-size" };
    }
  }

  if (hasChild && !input.isParentPack) {
    return { ok: false, code: "pack-incomplete" };
  }

  if (hasChild && packSize === null) {
    return { ok: false, code: "pack-incomplete" };
  }

  return {
    ok: true,
    value: {
      name,
      barcode,
      categoryId,
      unit: input.unit,
      costPrice,
      sellPrice,
      wholesalePrice,
      wholesaleMinQty,
      alertThreshold,
      image3dUrl: image3dUrl.length > 0 ? image3dUrl : null,
      isParentPack: input.isParentPack,
      childProductId: hasChild ? childProductId : null,
      packSize,
    },
  };
}
