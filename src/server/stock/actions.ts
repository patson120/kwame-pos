"use server";

import type { ProductActionResult, ProductErrorCode } from "@/lib/product-messages";
import { resolveActor } from "@/server/users/actor";

import { readProductForm, readTargetId } from "./product-form";
import {
  createProduct,
  deleteProduct,
  updateProduct,
  type ProductActor,
} from "./products";

/**
 * Server Actions du catalogue produit — `FCT-501`, `FCT-502`, `NFR-03`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`stock`** (`FCT-116`) : c'est la même
 *   permission que celle qui protège la route `/inventory` (§16.11), appliquée
 *   ici en défense de profondeur ;
 * - aucune réponse ne contient de donnée sensible : uniquement un code
 *   d'erreur applicatif, traduit par l'interface.
 */

/**
 * Résultat de la résolution de l'auteur de l'action.
 */
type ActorResolution =
  | { readonly ok: true; readonly actor: ProductActor }
  | { readonly ok: false; readonly code: ProductErrorCode };

/**
 * Résout l'auteur de l'action et vérifie sa permission d'écriture.
 *
 * @returns L'auteur, ou le code d'erreur correspondant.
 */
async function resolveStockActor(): Promise<ActorResolution> {
  const actor = await resolveActor();

  if (actor === null) {
    return { ok: false, code: "unauthenticated" };
  }

  if (!actor.capabilities.includes("stock")) {
    return { ok: false, code: "forbidden" };
  }

  return { ok: true, actor: { id: actor.id, name: actor.name } };
}

/**
 * Crée un produit — `FCT-502`.
 *
 * @param formData Données du formulaire de création.
 * @returns Le résultat de l'opération.
 */
export async function createProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  return createProduct(resolution.actor, readProductForm(formData));
}

/**
 * Modifie un produit — `FCT-502`, `SEC-01`.
 *
 * @param formData Données du formulaire de modification (`targetId` inclus).
 * @returns Le résultat de l'opération.
 */
export async function updateProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return updateProduct(resolution.actor, targetId, readProductForm(formData));
}

/**
 * Supprime un produit — `FCT-502`.
 *
 * La suppression est refusée si le produit possède un historique (ventes,
 * mouvements, lots, lignes de commande d'achat) : le message renvoyé est
 * explicite et traduit.
 *
 * @param formData Données du formulaire (`targetId`).
 * @returns Le résultat de l'opération.
 */
export async function deleteProductAction(
  formData: FormData,
): Promise<ProductActionResult> {
  const resolution = await resolveStockActor();

  if (!resolution.ok) {
    return { ok: false, code: resolution.code };
  }

  const targetId = readTargetId(formData);

  if (targetId.length === 0) {
    return { ok: false, code: "not-found" };
  }

  return deleteProduct(resolution.actor, targetId);
}
