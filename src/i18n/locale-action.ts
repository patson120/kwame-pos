/**
 * Sélection de la langue — logique **pure**, partagée entre le client et le
 * serveur (`I18N-02`).
 *
 * Ce module ne dépend ni de `next/headers` ni de React : il peut donc être
 * importé indistinctement par un composant client et par la Server Action
 * `setLocaleAction` (`src/i18n/actions.ts`).
 *
 * Il porte le **contrat de rejet** : une locale non supportée n'est jamais
 * appliquée au cookie — elle est refusée explicitement, avec un motif
 * exploitable par l'appelant.
 */

import type { Locale } from "./config";
import { normalizeLocale } from "./resolve";

/** Motifs de refus d'une sélection de langue. */
export type LocaleSelectionError = "unsupported-locale";

/** Résultat d'une sélection de langue. */
export interface LocaleSelectionResult {
  /** `true` si la locale demandée est supportée et a été retenue. */
  readonly ok: boolean;
  /** Locale retenue, ou `null` si la demande a été refusée. */
  readonly locale: Locale | null;
  /** Motif du refus, ou `null` en cas de succès. */
  readonly error: LocaleSelectionError | null;
}

/**
 * Normalise et valide une locale demandée par l'utilisateur.
 *
 * Les variantes usuelles sont acceptées (`fr`, `fr-FR`, `FR`) ; toute autre
 * valeur est **refusée** (aucune locale arbitraire ne peut être injectée
 * dans le cookie).
 *
 * @param requested Locale demandée (brute).
 * @returns Le résultat de la sélection.
 */
export function selectLocale(requested: string): LocaleSelectionResult {
  const locale = normalizeLocale(requested);

  if (locale === null) {
    return { ok: false, locale: null, error: "unsupported-locale" };
  }

  return { ok: true, locale, error: null };
}
