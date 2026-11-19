import type {
  PurchaseActionResult,
  PurchaseErrorCode,
} from "@/lib/purchase-messages";

/**
 * Erreur métier du module **achats** — `FCT-601`, `FCT-602`, `FCT-603`.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération (`RG-001`).
 *
 * Une seule classe est partagée par les trois services du module
 * (`suppliers`, `orders`, `debts`) : le vocabulaire d'erreur est donc
 * homogène, et le refus est toujours rendu par le même code applicatif.
 */
export class PurchaseError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: PurchaseErrorCode) {
    super(code);
    this.name = "PurchaseError";
  }
}

/** Réponse d'échec d'une opération du module achats. */
export function purchaseFailure(code: PurchaseErrorCode): PurchaseActionResult {
  return { ok: false, code, targetId: null };
}

/**
 * Traduit une exception en résultat d'opération du module achats.
 *
 * Seule une `PurchaseError` produit un code applicatif : toute autre
 * exception est une **défaillance** et est rendue par le code `unknown`,
 * sans rien laisser fuir de la technique (`SEC-01`).
 *
 * @param error Exception capturée.
 * @returns Le résultat de l'opération.
 */
export function toPurchaseFailure(error: unknown): PurchaseActionResult {
  if (error instanceof PurchaseError) {
    return purchaseFailure(error.code);
  }

  return purchaseFailure("unknown");
}
