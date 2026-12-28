import { parseMoneyInput } from "@/lib/money-input";
import type { PurchaseErrorCode } from "@/lib/purchase-messages";
import {
  isSupplierPaymentMethod,
  type SupplierPaymentMethodValue,
} from "@/lib/supplier-debt-types";

import { parseExpirationDate, parseQuantity } from "../stock/batch-form";

import { validateSupplierIdentity } from "./supplier-validation";

/**
 * Lecture des formulaires du module **achats** — `FCT-601`, `FCT-602`,
 * `FCT-603`.
 *
 * ## Règles
 *
 * - la saisie est **réinterprétée** par le serveur : le client ne décide
 *   jamais de la validité d'une donnée métier ;
 * - un montant saisi est lu comme une **chaîne décimale** et normalisé avant
 *   d'atteindre la base : il ne transite jamais par un `Float` (`RG-014`) ;
 * - les lignes d'un bon de commande sont **indexées** (`productId_0`,
 *   `quantity_0`, `unitCost_0`…) : leur nombre est annoncé par le champ
 *   `lineCount`, et le serveur ne lit **jamais** plus de lignes que ça.
 */

/**
 * Résultat de la lecture d'un formulaire : données normalisées, ou code
 * d'erreur applicatif.
 */
export type PurchaseFormRead<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: PurchaseErrorCode };

/**
 * Données du formulaire fournisseur — `FCT-601`.
 */
export interface SupplierFormInput {
  /** Nom du fournisseur. */
  readonly name: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si vide). */
  readonly company: string | null;
  /** Adresse du fournisseur (`null` si vide). */
  readonly address: string | null;
  /** Solde impayé (chaîne décimale exacte). */
  readonly unpaidBalance: string;
}

/**
 * Ligne de bon de commande saisie — `FCT-602`.
 */
export interface PurchaseOrderLineInput {
  /** Identifiant du produit commandé. */
  readonly productId: string;
  /** Quantité commandée. */
  readonly quantity: number;
  /** Coût unitaire convenu (chaîne décimale exacte). */
  readonly unitCost: string;
}

/**
 * Données du formulaire de création d'un bon de commande — `FCT-602`.
 */
export interface PurchaseOrderFormInput {
  /** Identifiant du fournisseur. */
  readonly supplierId: string;
  /** Lignes du bon de commande. */
  readonly lines: readonly PurchaseOrderLineInput[];
}

/**
 * Ligne de réception saisie — `FCT-602`.
 */
export interface PurchaseOrderReceiptLineInput {
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Date de péremption du lot (minuit local). */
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
}

/**
 * Données du formulaire de réception d'un bon de commande — `FCT-602`.
 */
export interface PurchaseOrderReceiptInput {
  /** Identifiant du bon de commande reçu. */
  readonly purchaseOrderId: string;
  /** Lot reçu pour chaque ligne du bon. */
  readonly lines: readonly PurchaseOrderReceiptLineInput[];
}

/**
 * Données du formulaire de paiement d'un bon de commande — `FCT-603`.
 */
export interface PurchaseOrderPaymentInput {
  /** Identifiant du bon de commande payé. */
  readonly purchaseOrderId: string;
  /** Montant payé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode de règlement (liste blanche fournisseurs). */
  readonly method: SupplierPaymentMethodValue;
  /** Référence de la transaction (`null` pour un règlement en espèces). */
  readonly reference: string | null;
}

/**
 * Données du formulaire de règlement d'une dette fournisseur — `FCT-603`.
 */
export interface SupplierDebtPaymentInput {
  /** Identifiant de la dette réglée. */
  readonly debtId: string;
  /** Montant réglé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode de règlement (liste blanche fournisseurs). */
  readonly method: SupplierPaymentMethodValue;
  /** Référence de la transaction (`null` pour un règlement en espèces). */
  readonly reference: string | null;
}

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
 * Lit un champ texte optionnel du formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou `null` si le champ est absent ou vide.
 */
function readOptionalText(formData: FormData, name: string): string | null {
  const value = readText(formData, name);

  return value.length > 0 ? value : null;
}

/**
 * Nombre maximal de lignes d'un bon de commande.
 *
 * La borne protège la transaction d'un formulaire surdimensionné : au-delà,
 * la saisie est **refusée** — et jamais **tronquée** en silence, ce qui
 * donnerait au commerçant un bon de commande différent de celui qu'il a
 * saisi.
 */
export const MAX_PURCHASE_ORDER_LINES = 50;

/**
 * Lit le nombre de lignes annoncé par le formulaire.
 *
 * @param formData Données du formulaire.
 * @returns Le nombre de lignes, ou `null` si le champ est absent ou
 *          invalide.
 */
function readLineCount(formData: FormData): number | null {
  const raw = readText(formData, "lineCount");
  const parsed = Number.parseInt(raw, 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

/**
 * Lit le formulaire **fournisseur** — `FCT-601`.
 *
 * La validation de l'identité (nom, téléphone) est celle de
 * `validateSupplierIdentity()` : c'est **la même** règle que celle appliquée
 * par l'import CSV du référentiel (`FCT-511`) — l'import ne dispose donc
 * d'aucun chemin de validation plus laxiste que la saisie manuelle.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readSupplierForm(formData: FormData): PurchaseFormRead<SupplierFormInput> {
  const identity = validateSupplierIdentity({
    name: readText(formData, "name"),
    phone: readText(formData, "phone"),
    company: readOptionalText(formData, "company"),
    address: readOptionalText(formData, "address"),
  });

  if (!identity.ok) {
    return { ok: false, code: identity.code };
  }

  const unpaidBalance = parseMoneyInput(readText(formData, "unpaidBalance"));

  if (unpaidBalance === null) {
    return { ok: false, code: "invalid-balance" };
  }

  return {
    ok: true,
    value: { ...identity.value, unpaidBalance },
  };
}

/**
 * Lit le formulaire de **création d'un bon de commande** — `FCT-602`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readPurchaseOrderForm(
  formData: FormData,
): PurchaseFormRead<PurchaseOrderFormInput> {
  const supplierId = readText(formData, "supplierId");

  if (supplierId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const lineCount = readLineCount(formData);

  if (lineCount === null) {
    return { ok: false, code: "empty-lines" };
  }

  if (lineCount > MAX_PURCHASE_ORDER_LINES) {
    return { ok: false, code: "invalid-line" };
  }

  const lines: PurchaseOrderLineInput[] = [];

  for (let index = 0; index < lineCount; index += 1) {
    const productId = readText(formData, `productId_${String(index)}`);

    if (productId.length === 0) {
      return { ok: false, code: "invalid-line" };
    }

    const quantity = parseQuantity(readText(formData, `quantity_${String(index)}`));

    if (quantity === null) {
      return { ok: false, code: "invalid-line" };
    }

    const unitCost = parseMoneyInput(readText(formData, `unitCost_${String(index)}`));

    if (unitCost === null) {
      return { ok: false, code: "invalid-line" };
    }

    lines.push({ productId, quantity, unitCost });
  }

  return { ok: true, value: { supplierId, lines } };
}

/**
 * Lit le formulaire de **réception d'un bon de commande** — `FCT-602`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readPurchaseOrderReceiptForm(
  formData: FormData,
): PurchaseFormRead<PurchaseOrderReceiptInput> {
  const purchaseOrderId = readText(formData, "purchaseOrderId");

  if (purchaseOrderId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const lineCount = readLineCount(formData);

  if (lineCount === null) {
    return { ok: false, code: "empty-lines" };
  }

  if (lineCount > MAX_PURCHASE_ORDER_LINES) {
    return { ok: false, code: "invalid-line" };
  }

  const lines: PurchaseOrderReceiptLineInput[] = [];

  for (let index = 0; index < lineCount; index += 1) {
    const batchNumber = readText(formData, `batchNumber_${String(index)}`);

    if (batchNumber.length === 0) {
      return { ok: false, code: "invalid-batch-number" };
    }

    const expirationDate = parseExpirationDate(
      readText(formData, `expirationDate_${String(index)}`),
    );

    if (expirationDate === null) {
      return { ok: false, code: "invalid-expiration-date" };
    }

    const openingRaw = readText(formData, `openingExpirationDate_${String(index)}`);
    let openingExpirationDate: Date | null = null;

    if (openingRaw.length > 0) {
      const parsed = parseExpirationDate(openingRaw);

      if (parsed === null) {
        return { ok: false, code: "invalid-expiration-date" };
      }

      openingExpirationDate = parsed;
    }

    lines.push({ batchNumber, expirationDate, openingExpirationDate });
  }

  return { ok: true, value: { purchaseOrderId, lines } };
}

/**
 * Lit le mode de règlement saisi.
 *
 * Le mode est **borné par le serveur** : seuls `CASH`, `MOMO` et
 * `ORANGE_MONEY` sont des modes de règlement **fournisseur**. `CREDIT` (le
 * fournisseur accorde un délai) et `SPLIT` (paiement fractionné d'une
 * **vente**) appartiennent à la caisse : ils sont **refusés**, et ne sont
 * jamais exposés à l'interface.
 *
 * @param formData Données du formulaire.
 * @returns Le mode, ou le code d'erreur correspondant.
 */
function readPaymentMethod(
  formData: FormData,
): PurchaseFormRead<SupplierPaymentMethodValue> {
  const raw = readText(formData, "method");

  // Un mode **absent** vaut « espèces » : le règlement par défaut du
  // commerçant.
  if (raw.length === 0) {
    return { ok: true, value: "CASH" };
  }

  if (!isSupplierPaymentMethod(raw)) {
    return { ok: false, code: "invalid-payment-method" };
  }

  return { ok: true, value: raw };
}

/**
 * Lit la référence de la transaction saisie.
 *
 * @param formData Données du formulaire.
 * @param method Mode de règlement.
 * @returns La référence (`null` si elle est vide), ou le code d'erreur
 *          correspondant.
 */
function readPaymentReference(
  formData: FormData,
  method: SupplierPaymentMethodValue,
): PurchaseFormRead<string | null> {
  const reference = readOptionalText(formData, "reference");

  // Une transaction Mobile Money porte **toujours** une référence : sans
  // elle, le règlement n'est pas traçable.
  if (method !== "CASH" && reference === null) {
    return { ok: false, code: "missing-payment-reference" };
  }

  return { ok: true, value: reference };
}

/**
 * Lit le formulaire de **paiement d'un bon de commande** — `FCT-603`.
 *
 * @param formData Données du formulaire.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readPurchaseOrderPaymentForm(
  formData: FormData,
): PurchaseFormRead<PurchaseOrderPaymentInput> {
  const purchaseOrderId = readText(formData, "purchaseOrderId");

  if (purchaseOrderId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  const amount = parseMoneyInput(readText(formData, "amount"));

  if (amount === null) {
    return { ok: false, code: "invalid-amount" };
  }

  const method = readPaymentMethod(formData);

  if (!method.ok) {
    return { ok: false, code: method.code };
  }

  const reference = readPaymentReference(formData, method.value);

  if (!reference.ok) {
    return { ok: false, code: reference.code };
  }

  return {
    ok: true,
    value: {
      purchaseOrderId,
      amount,
      method: method.value,
      reference: reference.value,
    },
  };
}

/**
 * Lit le formulaire de **règlement d'une dette fournisseur** — `FCT-603`.
 *
 * @param formData Données du formulaire de règlement.
 * @returns Les données normalisées, ou le code d'erreur correspondant.
 */
export function readSupplierDebtPaymentForm(
  formData: FormData,
): PurchaseFormRead<SupplierDebtPaymentInput> {
  const debtId = readText(formData, "debtId");

  if (debtId.length === 0) {
    return { ok: false, code: "debt-not-found" };
  }

  const amount = parseMoneyInput(readText(formData, "amount"));

  if (amount === null) {
    return { ok: false, code: "invalid-amount" };
  }

  const method = readPaymentMethod(formData);

  if (!method.ok) {
    return { ok: false, code: method.code };
  }

  const reference = readPaymentReference(formData, method.value);

  if (!reference.ok) {
    return { ok: false, code: reference.code };
  }

  return {
    ok: true,
    value: { debtId, amount, method: method.value, reference: reference.value },
  };
}
