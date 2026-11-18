import type { Prisma } from "@prisma/client";

import { formatFCFA } from "@/lib/format";
import type { ProductAuditAction } from "@/lib/product-messages";

/**
 * Journal d'audit du catalogue produit — `SEC-01`, `FCT-502`.
 *
 * ## Actions tracées
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `PRODUCT_CREATE` | Création d'un produit |
 * | `PRODUCT_UPDATE` | Modification d'un produit (champs non tarifaires) |
 * | `PRICE_CHANGE` | Modification d'un prix (achat, vente, gros) |
 * | `PRODUCT_DELETE` | Suppression d'un produit |
 *
 * `PRICE_CHANGE` est **explicitement prévue** par le commentaire du modèle
 * `AuditLog` (§12) : toute modification de prix est tracée, **une ligne par
 * prix modifié**, avec l'ancien et le nouveau montant.
 *
 * ## Append-only — `SEC-01`
 *
 * Le journal est **strictement append-only** : ce module n'expose qu'une
 * opération d'**écriture** (`appendProductAuditEntry`). Aucune fonction de
 * mise à jour ni de suppression n'existe dans le code applicatif.
 *
 * ## Aucun secret dans le journal
 *
 * Le contenu de `details` est construit à partir d'une **liste blanche** de
 * champs non sensibles (identité du produit, champs modifiés, ancien → nouveau
 * prix). Aucune donnée d'authentification, aucun hachage, aucune donnée
 * personnelle n'y figure.
 *
 * ## Les montants sont exacts
 *
 * Les prix sont journalisés **deux fois** : en **chaîne décimale exacte**
 * (`"3200.00"`, exploitable par un rapport) et en **montant formaté**
 * (`"3 200 FCFA"`, lisible par un humain — `RG-029`). Le formatage passe par
 * `formatFCFA()` : aucun montant ne transite par un `Float`.
 */

/** Champs tarifaires journalisables — `PRICE_CHANGE`. */
export type ProductPriceField = "costPrice" | "sellPrice" | "wholesalePrice";

/**
 * Détail d'une création ou d'une suppression de produit.
 */
export interface ProductAuditDetails {
  /** Identifiant du produit visé. */
  readonly productId: string;
  /** Nom du produit, tel que stocké. */
  readonly productName: string;
  /** Code-barres (`null` si absent). */
  readonly barcode?: string | null;
  /** Identifiant de la catégorie. */
  readonly categoryId?: string;
  /** Unité de vente. */
  readonly unit?: string;
  /** Prix d'achat (chaîne décimale exacte). */
  readonly costPrice?: string;
  /** Prix de vente (chaîne décimale exacte). */
  readonly sellPrice?: string;
  /** Prix de gros (chaîne décimale exacte, `null` si absent). */
  readonly wholesalePrice?: string | null;
  /** Seuil d'alerte. */
  readonly alertThreshold?: number;
  /** Visuel 3D (`null` si absent). */
  readonly image3dUrl?: string | null;
  /** `true` si le produit est un pack. */
  readonly isParentPack?: boolean;
  /** Taille du pack (`null` si absent). */
  readonly packSize?: number | null;
  /** Identifiant du produit détail du pack (`null` si absent). */
  readonly childProductId?: string | null;
  /** Champs modifiés (triés, pour une lecture stable du journal). */
  readonly changedFields?: readonly string[];
}

/**
 * Détail d'une modification de prix — `PRICE_CHANGE`.
 */
export interface ProductPriceChangeDetails {
  /** Identifiant du produit visé. */
  readonly productId: string;
  /** Nom du produit, tel que stocké. */
  readonly productName: string;
  /** Prix modifié. */
  readonly field: ProductPriceField;
  /** Ancien prix (chaîne décimale exacte, `null` si le prix n'existait pas). */
  readonly from: string | null;
  /** Nouveau prix (chaîne décimale exacte, `null` si le prix a été retiré). */
  readonly to: string | null;
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée de création
 * ou de modification.
 *
 * @param details Détail de l'action (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildProductAuditDetails(
  details: ProductAuditDetails,
): string {
  const payload: Record<string, unknown> = {
    productId: details.productId,
    productName: details.productName,
  };

  if (details.barcode !== undefined) {
    payload["barcode"] = details.barcode;
  }

  if (details.categoryId !== undefined) {
    payload["categoryId"] = details.categoryId;
  }

  if (details.unit !== undefined) {
    payload["unit"] = details.unit;
  }

  if (details.costPrice !== undefined) {
    payload["costPrice"] = details.costPrice;
    payload["costPriceFcfa"] = formatFCFA(details.costPrice);
  }

  if (details.sellPrice !== undefined) {
    payload["sellPrice"] = details.sellPrice;
    payload["sellPriceFcfa"] = formatFCFA(details.sellPrice);
  }

  if (details.wholesalePrice !== undefined) {
    payload["wholesalePrice"] = details.wholesalePrice;
    payload["wholesalePriceFcfa"] =
      details.wholesalePrice === null
        ? null
        : formatFCFA(details.wholesalePrice);
  }

  if (details.alertThreshold !== undefined) {
    payload["alertThreshold"] = details.alertThreshold;
  }

  if (details.image3dUrl !== undefined) {
    payload["image3dUrl"] = details.image3dUrl;
  }

  if (details.isParentPack !== undefined) {
    payload["isParentPack"] = details.isParentPack;
  }

  if (details.packSize !== undefined) {
    payload["packSize"] = details.packSize;
  }

  if (details.childProductId !== undefined) {
    payload["childProductId"] = details.childProductId;
  }

  if (details.changedFields !== undefined) {
    payload["changedFields"] = [...details.changedFields].sort();
  }

  return JSON.stringify(payload);
}

/**
 * Construit le contenu textuel (`AuditLog.details`) d'une entrée de
 * modification de prix — `PRICE_CHANGE`.
 *
 * @param details Détail de la modification (liste blanche).
 * @returns Le contenu JSON de l'entrée de journal.
 */
export function buildPriceChangeAuditDetails(
  details: ProductPriceChangeDetails,
): string {
  return JSON.stringify({
    productId: details.productId,
    productName: details.productName,
    field: details.field,
    from: details.from,
    to: details.to,
    fromFcfa: details.from === null ? null : formatFCFA(details.from),
    toFcfa: details.to === null ? null : formatFCFA(details.to),
    currency: "FCFA",
  });
}

/**
 * Ajoute une entrée au journal — **append-only** (`SEC-01`).
 *
 * L'écriture passe par le client de transaction fourni par l'appelant :
 * l'entrée de journal est donc **atomique** avec l'écriture métier qu'elle
 * trace (une modification de produit qui n'écrirait pas son entrée de
 * journal serait **annulée** par le rollback).
 *
 * @param tx Client de transaction Prisma.
 * @param actorId Identifiant de l'auteur de l'action.
 * @param action Action tracée.
 * @param details Contenu JSON de l'entrée.
 */
export async function appendProductAuditEntry(
  tx: Prisma.TransactionClient,
  actorId: string,
  action: ProductAuditAction,
  details: string,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: actorId,
      action,
      details,
    },
  });
}
