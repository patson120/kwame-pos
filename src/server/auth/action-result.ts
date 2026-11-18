import type { AuthErrorCode } from "@/lib/auth-messages";

/**
 * Résultat d'une Server Action d'authentification.
 *
 * Module de **types uniquement** : il est importé par les Server Actions
 * (serveur) et par les composants clients, sans jamais être compilé comme du
 * code exécutable.
 */
export interface AuthActionResult {
  /** `true` si l'authentification a réussi. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: AuthErrorCode | null;
  /**
   * Secondes restantes avant un nouvel essai (uniquement pour le code
   * `rate-limited`), `null` sinon.
   */
  readonly retryAfterSeconds: number | null;
}
