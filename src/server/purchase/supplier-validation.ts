import type { PurchaseErrorCode } from "@/lib/purchase-messages";

/**
 * Validation **partagée** de l'identité d'un fournisseur — `FCT-601`,
 * `FCT-511`.
 *
 * ## Une seule règle, deux usages
 *
 * Le formulaire fournisseur (`src/server/purchase/forms.ts`) et l'**import
 * CSV** du référentiel (`src/server/purchase/supplier-csv.ts`) valident le
 * fournisseur de la **même** façon : l'import ne dispose donc **d'aucun**
 * chemin de validation plus laxiste que la saisie manuelle (décision `D7`).
 *
 * ## Ce que la validation couvre
 *
 * - le **nom** : 2 à 120 caractères, non vide ;
 * - le **téléphone** : 6 à 30 caractères, non vide ;
 * - la **société** et l'**adresse** : facultatives.
 *
 * Le **solde impayé** n'est **pas** validé ici : il ne relève pas de
 * l'identité du fournisseur, et l'import ne l'écrit **jamais** (une dette
 * ne se modifie que par le formulaire fournisseur et par les flux de bons de
 * commande — `FCT-603`, `RG-030`).
 *
 * Module **pur** : aucune base de données, aucun `next/*`.
 */

/** Longueur minimale du nom d'un fournisseur. */
const SUPPLIER_NAME_MIN_LENGTH = 2;

/** Longueur maximale du nom d'un fournisseur. */
const SUPPLIER_NAME_MAX_LENGTH = 120;

/** Longueur minimale du téléphone d'un fournisseur. */
const SUPPLIER_PHONE_MIN_LENGTH = 6;

/** Longueur maximale du téléphone d'un fournisseur. */
const SUPPLIER_PHONE_MAX_LENGTH = 30;

/** Identité d'un fournisseur — les champs **saisissables** du formulaire. */
export interface SupplierIdentityInput {
  /** Nom du fournisseur. */
  readonly name: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si vide). */
  readonly company: string | null;
  /** Adresse du fournisseur (`null` si vide). */
  readonly address: string | null;
}

/**
 * Identité **validée** d'un fournisseur.
 *
 * Elle est strictement contenue dans {@link SupplierIdentityInput} : aucune
 * donnée supplémentaire n'est acceptée, et aucune n'est inventée.
 */
export interface SupplierIdentity {
  /** Nom du fournisseur. */
  readonly name: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si vide). */
  readonly company: string | null;
  /** Adresse du fournisseur (`null` si vide). */
  readonly address: string | null;
}

/**
 * Résultat de la validation de l'identité d'un fournisseur.
 */
export type SupplierIdentityValidation =
  | { readonly ok: true; readonly value: SupplierIdentity }
  | { readonly ok: false; readonly code: PurchaseErrorCode };

/**
 * Valide l'identité d'un fournisseur — `FCT-601`.
 *
 * @param input Identité saisie (ou lue dans un fichier).
 * @returns L'identité validée, ou le code d'erreur correspondant.
 */
export function validateSupplierIdentity(
  input: SupplierIdentityInput,
): SupplierIdentityValidation {
  const name = input.name.trim();

  if (
    name.length < SUPPLIER_NAME_MIN_LENGTH ||
    name.length > SUPPLIER_NAME_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-name" };
  }

  const phone = input.phone.trim();

  if (
    phone.length < SUPPLIER_PHONE_MIN_LENGTH ||
    phone.length > SUPPLIER_PHONE_MAX_LENGTH
  ) {
    return { ok: false, code: "invalid-phone" };
  }

  const company = input.company?.trim() ?? "";
  const address = input.address?.trim() ?? "";

  return {
    ok: true,
    value: {
      name,
      phone,
      company: company.length > 0 ? company : null,
      address: address.length > 0 ? address : null,
    },
  };
}
