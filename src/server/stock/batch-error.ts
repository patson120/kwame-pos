import type { BatchErrorCode } from "@/lib/batch-messages";

/**
 * Erreur métier du moteur de lots et de pertes — `FCT-504`, `FCT-505`,
 * `RG-004`, `RG-001`.
 *
 * Elle est levée **à l'intérieur** de la transaction : son traitement
 * provoque le **rollback** de l'intégralité de l'opération (aucune écriture
 * partielle, aucun mouvement orphelin, aucune entrée de journal isolée).
 */
export class BatchOperationError extends Error {
  /**
   * @param code Code d'erreur applicatif renvoyé à l'interface.
   */
  constructor(readonly code: BatchErrorCode) {
    super(code);
    this.name = "BatchOperationError";
  }
}
