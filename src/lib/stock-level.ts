/**
 * État de stock d'un produit — `RG-003`, `FCT-501`, `FCT-502`.
 *
 * Module **pur** : aucun accès à la base, aucun effet de bord. La règle de
 * calcul est donc partagée entre le serveur (qui la applique à la lecture du
 * catalogue) et l'interface (qui l'affiche), sans jamais pouvoir diverger.
 *
 * ## La règle — `RG-003`
 *
 * | Condition | État | Badge |
 * | :--- | :--- | :---: |
 * | `currentStock <= 0` | `out-of-stock` | 🔴 « Rupture » |
 * | `0 < currentStock ≤ alertThreshold` | `low-stock` | 🟡 « Stock limite » |
 * | `currentStock > alertThreshold` | `in-stock` | 🟢 « En stock » |
 *
 * La règle est **volontairement** appliquée au niveau **unitaire** : le CDC
 * (`RG-003`) compare le stock au **seuil d'alerte du produit**, et non à un
 * seuil global.
 *
 * Le stock **nul** est un cas particulier du seuil : un produit en rupture
 * est nécessairement « `≤ seuil d'alerte` », mais il doit porter le badge
 * **🔴 « Rupture »** et non 🟡 — l'ordre des tests est donc significatif.
 *
 * ## Le grisé en caisse
 *
 * `RG-003` demande en outre que le produit en rupture soit **visuellement
 * grisé en caisse** (mais reste visible). Le **grisé** lui-même est rendu par
 * l'écran de caisse (`P3.1`) ; le présent module fournit **l'état** que ce
 * rendu consommera — il n'est donc **pas** du ressort de `P2.1`.
 */

/** État de stock d'un produit — `RG-003`. */
export type StockLevel = "in-stock" | "low-stock" | "out-of-stock";

/**
 * Correspondance état de stock → clé de traduction de son libellé
 * (namespace `products`).
 *
 * L'**emoji** du badge est décoratif (`aria-hidden`) : l'information est
 * portée par le libellé textuel, traduit (`I18N-03`).
 */
export const STOCK_LEVEL_LABEL_KEYS = {
  "in-stock": "badges.inStock",
  "low-stock": "badges.lowStock",
  "out-of-stock": "badges.outOfStock",
} as const satisfies Record<StockLevel, string>;

/**
 * Détermine l'état de stock d'un produit — `RG-003`.
 *
 * @param currentStock Stock courant du produit (quantité, `Float` en base).
 * @param alertThreshold Seuil d'alerte du produit (quantité, `Float` en base).
 * @returns L'état de stock correspondant.
 */
export function computeStockLevel(
  currentStock: number,
  alertThreshold: number,
): StockLevel {
  if (currentStock <= 0) {
    return "out-of-stock";
  }

  if (currentStock <= alertThreshold) {
    return "low-stock";
  }

  return "in-stock";
}
