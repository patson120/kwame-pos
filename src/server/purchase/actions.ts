"use server";

import type { PurchaseActionResult } from "@/lib/purchase-messages";

import { resolvePurchaseActor } from "./actor";
import { paySupplierDebt } from "./debts";
import {
  readPurchaseOrderForm,
  readPurchaseOrderPaymentForm,
  readPurchaseOrderReceiptForm,
  readSupplierDebtPaymentForm,
  readSupplierForm,
} from "./forms";
import {
  createPurchaseOrder,
  payPurchaseOrder,
  receivePurchaseOrder,
} from "./orders";
import { createSupplier, deleteSupplier, updateSupplier } from "./suppliers";

/**
 * Server Actions du module **achats** — `FCT-601`, `FCT-602`, `FCT-603`,
 * `NFR-03`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`purchases`** : c'est la même permission
 *   que celle qui protège la route `/suppliers` (§16.11), appliquée ici en
 *   défense de profondeur ;
 * - chaque opération est **atomique** : tout ou rien (`RG-001`) ;
 * - aucune réponse ne contient de donnée sensible : uniquement un code
 *   d'erreur applicatif, traduit par l'interface.
 */

/**
 * Lit l'identifiant de la ressource visée par le formulaire.
 *
 * @param formData Données du formulaire.
 * @returns L'identifiant, ou une chaîne vide.
 */
function readTargetId(formData: FormData): string {
  const value = formData.get("targetId");

  return typeof value === "string" ? value.trim() : "";
}

/**
 * Crée un fournisseur — `FCT-601`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readSupplierForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return createSupplier(resolution.actor, form.value);
}

/**
 * Modifie un fournisseur — `FCT-601`, `SEC-01`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  const form = readSupplierForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return updateSupplier(resolution.actor, targetId, form.value);
}

/**
 * Supprime un fournisseur — `FCT-601`, `SEC-01`.
 *
 * La suppression est refusée si le fournisseur porte un historique (bons de
 * commande ou produits) : la traçabilité des achats et des dettes doit rester
 * intacte.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteSupplierAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found", targetId: null };
  }

  return deleteSupplier(resolution.actor, targetId);
}

/**
 * Crée un bon de commande — `FCT-602`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createPurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return createPurchaseOrder(resolution.actor, form.value);
}

/**
 * Reçoit un bon de commande — `FCT-602`, `RG-001`.
 *
 * @param formData Données du formulaire de réception.
 * @returns Le résultat de l'opération.
 */
export async function receivePurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderReceiptForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return receivePurchaseOrder(
    resolution.actor,
    form.value.purchaseOrderId,
    form.value.lines,
  );
}

/**
 * Paie un bon de commande — `FCT-603`, `RG-030`.
 *
 * Le flux est un **cas particulier** du règlement d'une dette : la dette du
 * bon est résolue dans le grand livre, puis réglée.
 *
 * @param formData Données du formulaire de paiement.
 * @returns Le résultat de l'opération.
 */
export async function payPurchaseOrderAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readPurchaseOrderPaymentForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return payPurchaseOrder(
    resolution.actor,
    form.value.purchaseOrderId,
    form.value.amount,
    form.value.method,
    form.value.reference,
  );
}

/**
 * Règle une dette fournisseur — `FCT-603`, `RG-030`.
 *
 * Le règlement peut viser **n'importe quelle dette** du grand livre : le
 * solde d'ouverture ou la dette d'un bon de commande.
 *
 * @param formData Données du formulaire de règlement.
 * @returns Le résultat de l'opération.
 */
export async function paySupplierDebtAction(
  formData: FormData,
): Promise<PurchaseActionResult> {
  const resolution = await resolvePurchaseActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, targetId: null };
  }

  const form = readSupplierDebtPaymentForm(formData);

  if (!form.ok) {
    return { ok: false, code: form.code, targetId: null };
  }

  return paySupplierDebt(resolution.actor, form.value);
}
