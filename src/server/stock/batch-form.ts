import type { BatchErrorCode } from "@/lib/batch-messages";
import { isLossType, type LossType } from "@/lib/batch-types";

/**
 * Lecture des formulaires « Réception de lot » et « Sorties par perte » —
 * `FCT-504`, `FCT-505`, `RG-004`.
 *
 * ## Règles
 *
 * - la saisie est **reinterpretée** par le serveur : le client ne décide
 *   jamais de la validityité d'une donnée métier ;
 * - une quantité est **strictement positive** et **finie** (`RG-014` : les
 *   quantités décimales sont autorisées) ;
 * - une date de péremption est lue au format `AAAA-MM-JJ` et **vérifiée**
 *   (un `31 février` est refusé) ;
 * - la date de péremption du **stock existant** (lot d'ouverture) est lue de
 *   la même façon, mais n'est **obligatoire** que lorsque le service constate
 *   que le produit ne porte **aucun lot** et qu'il a du stock ;
 * - un type de perte hors de la liste blanche est **refusé**.
 */

/** Motif d'une quantité saisie (entier ou décimal, séparateur point ou virgule). */
const QUANTITY_PATTERN = /^\d+(?:[.,]\d+)?$/;

/** Motif d'une date de péremption saisie. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Données de réception de lot, lues du formulaire.
 */
export interface BatchFormInput {
  /** Identifiant du produit reçu. */
  readonly productId: string;
  /** Quantité reçue. */
  readonly quantity: number;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Date de péremption (minuit local). */
  readonly expirationDate: Date;
  /**
   * Date de péremption du **stock existant** (minuit local), `null` si le
   * champ n'a pas été saisi.
   *
   * Elle n'est **obligatoire** que pour la réception qui crée un **lot
   * d'ouverture** (produit sans lot et stock non nul) : le service refuse
   * alors la réception (`missing-opening-expiration-date`).
   */
  readonly openingExpirationDate: Date | null;
  /** Motif saisi (facultatif). */
  readonly reason: string | null;
}

/**
 * Données de sortie par perte, lues du formulaire.
 */
export interface LossFormInput {
  /** Identifiant du produit concerné. */
  readonly productId: string;
  /** Quantité sortie. */
  readonly quantity: number;
  /** Type de perte appliqué. */
  readonly type: LossType;
  /** Motif — **obligatoire** (`RG-004`). */
  readonly reason: string;
}

/**
 * Résultat de la lecture d'un formulaire : données normalisées, ou code
 * d'erreur applicatif.
 */
export type FormRead<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: BatchErrorCode };

/**
 * Lit un champ texte du formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, réduite (espaces de bord supprimés).
 */
function readText(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value.trim() : "";
}

/**
 * Analyse une quantité saisie.
 *
 * @param raw Valeur brute.
 * @returns La quantité, ou `null` si elle est invalide.
 */
export function parseQuantity(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");

  if (!QUANTITY_PATTERN.test(normalized)) {
    return null;
  }

  const value = Number(normalized);

  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  return value;
}

/**
 * Analyse une date de péremption saisie au format `AAAA-MM-JJ`.
 *
 * @param raw Valeur brute.
 * @returns La date (minuit local), ou `null` si elle est invalide.
 */
export function parseExpirationDate(raw: string): Date | null {
  const match = DATE_PATTERN.exec(raw.trim());

  if (match === null) {
    return null;
  }

  const year = Number(match[1] ?? "");
  const month = Number(match[2] ?? "");
  const day = Number(match[3] ?? "");
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

/**
 * Lit le formulaire de **réception de lot** — `FCT-505`, `RG-005`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readBatchForm(formData: FormData): FormRead<BatchFormInput> {
  const productId = readText(formData, "productId");

  if (productId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const quantity = parseQuantity(readText(formData, "quantity"));

  if (quantity === null) {
    return { ok: false, code: "invalid-quantity" };
  }

  const batchNumber = readText(formData, "batchNumber");

  if (batchNumber.length === 0) {
    return { ok: false, code: "invalid-batch-number" };
  }

  const expirationDate = parseExpirationDate(
    readText(formData, "expirationDate"),
  );

  if (expirationDate === null) {
    return { ok: false, code: "invalid-expiration-date" };
  }

  const reason = readText(formData, "reason");

  // La date de péremption du **stock existant** n'est saisie que pour un
  // produit sans lot et au stock non nul (lot d'ouverture). Elle est
  // **lue** ici — donc **validée** — mais son caractère **obligatoire** est
  // décidé par le service, qui connaît l'état du produit.
  const openingRaw = readText(formData, "openingExpirationDate");
  let openingExpirationDate: Date | null = null;

  if (openingRaw.length > 0) {
    const parsed = parseExpirationDate(openingRaw);

    if (parsed === null) {
      return { ok: false, code: "invalid-opening-expiration-date" };
    }

    openingExpirationDate = parsed;
  }

  return {
    ok: true,
    value: {
      productId,
      quantity,
      batchNumber,
      expirationDate,
      openingExpirationDate,
      reason: reason.length === 0 ? null : reason,
    },
  };
}

/**
 * Lit le formulaire de **sortie par perte** — `FCT-504`, `RG-004`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readLossForm(formData: FormData): FormRead<LossFormInput> {
  const productId = readText(formData, "productId");

  if (productId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const quantity = parseQuantity(readText(formData, "quantity"));

  if (quantity === null) {
    return { ok: false, code: "invalid-quantity" };
  }

  const type = readText(formData, "type");

  if (!isLossType(type)) {
    return { ok: false, code: "invalid-loss-type" };
  }

  const reason = readText(formData, "reason");

  if (reason.length === 0) {
    return { ok: false, code: "missing-reason" };
  }

  return { ok: true, value: { productId, quantity, type, reason } };
}
