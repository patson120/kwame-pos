import { addDaysToCivilDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";
import type { UserAnomalyCount } from "@/lib/audit-types";

/**
 * Domaine **pur** du rapport hebdomadaire des anomalies — `SEC-04`, `FCT-805`,
 * décision `D8` de l'architecte (sous-lot `P4.4`).
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 *
 * ## Les trois familles d'anomalies (`D8`)
 *
 * 1. les **écarts de caisse** — les sessions dont l'écart n'est pas nul ;
 * 2. les **annulations fréquentes par caissier** ;
 * 3. les **remises excessives** — les remises validées au-delà du seuil par
 *    le PIN Manager (`RG-009`).
 *
 * ## Le seuil « fréquent » est une **constante** (`D8`)
 *
 * `ANOMALY_FREQUENCY_THRESHOLD = 3` occurrences sur sept jours glissants.
 * Au-delà (c'est-à-dire **à partir de** trois occurrences), l'utilisateur
 * est **signalé** ; en dessous, il apparaît **quand même** dans la liste
 * complète — un caissier sous le seuil n'est pas « sain », il est
 * simplement **en dessous** du seuil d'alerte. La distinction est
 * explicite à l'écran et lisible **sans la couleur** (`NFR-07`).
 *
 * ## Le vocabulaire d'audit retenu (`D8`)
 *
 * Le CDC v2.12 a **ouvert** le vocabulaire des actions d'audit : la
 * convention est `<DOMAINE>_<ACTION>`, et le §12 cite `CANCEL_SALE`,
 * `VOID_ITEM` et `OVERRIDE_DISCOUNT` comme actions sensibles.
 *
 * L'application, livrée jusqu'ici, écrit les formes **préfixées** de cette
 * même convention : `TICKET_ITEM_CANCELLED` (annulation d'un article),
 * `TICKET_DISCOUNT_APPLIED` (remise globale au-delà du seuil) et
 * `LINE_DISCOUNT_AUTHORIZED` (remise de ligne au-delà du seuil, PIN
 * Manager). Les deux écritures sont donc retenues : les noms du §12
 * (`D8`) **et** les noms réellement écrits par l'application — sinon le
 * rapport serait **vide**, c'est-à-dire trompeur (`D8`).
 */

/** Durée de la fenêtre d'anomalies, en jours glissants — `D8`. */
export const ANOMALY_WINDOW_DAYS = 7;

/**
 * Seuil « fréquent » — nombre d'occurrences sur la fenêtre — `D8`.
 *
 * Constante **documentée et testée** : trois occurrences sur sept jours
 * glissants signalent l'utilisateur.
 */
export const ANOMALY_FREQUENCY_THRESHOLD = 3;

/**
 * Actions d'audit considérées comme des **annulations** — `D8`.
 *
 * - `CANCEL_SALE` et `VOID_ITEM` : actions sensibles citées par le §12 du
 *   CDC (v2.12) ;
 * - `TICKET_ITEM_CANCELLED` : annulation d'un article de ticket, action
 *   **réellement écrite** par l'application (`P3.2`, `RG-010`).
 */
export const CANCELLATION_AUDIT_ACTIONS: readonly string[] = [
  "CANCEL_SALE",
  "VOID_ITEM",
  "TICKET_ITEM_CANCELLED",
];

/**
 * Actions d'audit considérées comme des **remises excessives** — `D8`,
 * `RG-009`.
 *
 * - `OVERRIDE_DISCOUNT` : action sensible citée par le §12 du CDC (v2.12) ;
 * - `TICKET_DISCOUNT_APPLIED` : remise **globale** du ticket au-delà du
 *   seuil (`FCT-308`) ;
 * - `LINE_DISCOUNT_AUTHORIZED` : remise de **ligne** au-delà du seuil,
 *   validée par le PIN Manager (`RG-009`).
 */
export const EXCESSIVE_DISCOUNT_AUDIT_ACTIONS: readonly string[] = [
  "OVERRIDE_DISCOUNT",
  "TICKET_DISCOUNT_APPLIED",
  "LINE_DISCOUNT_AUTHORIZED",
];

/**
 * Fenêtre d'analyse des anomalies — sept jours glissants.
 */
export interface AnomalyWindow {
  /** Date civile de début (`AAAA-MM-JJ`), incluse. */
  readonly startCivil: string;
  /** Date civile de fin (`AAAA-MM-JJ`), incluse. */
  readonly endCivil: string;
  /** Instant de début (inclus). */
  readonly start: Date;
  /** Instant de fin (**exclusif**). */
  readonly end: Date;
}

/**
 * Calcule la fenêtre glissante de sept jours terminée par le jour donné.
 *
 * La fenêtre couvre les **sept derniers jours, jour courant compris** :
 * `[today − 6 jours, today + 1 jour[`.
 *
 * @param todayCivil Jour d'affaires de référence (`AAAA-MM-JJ`).
 * @returns La fenêtre d'analyse.
 */
export function computeAnomalyWindow(todayCivil: string): AnomalyWindow {
  const endCivil = todayCivil;
  const startCivil = addDaysToCivilDate(todayCivil, -(ANOMALY_WINDOW_DAYS - 1));

  return {
    startCivil,
    endCivil,
    start: civilDateToInstant(startCivil),
    end: civilDateToInstant(addDaysToCivilDate(todayCivil, 1)),
  };
}

/**
 * Indique si un compte d'occurrences atteint le seuil d'alerte — `D8`.
 *
 * @param count Nombre d'occurrences.
 * @returns `true` si l'utilisateur doit être signalé.
 */
export function isFrequentAnomaly(count: number): boolean {
  return count >= ANOMALY_FREQUENCY_THRESHOLD;
}

/** Occurrence d'anomalie, réduite à son auteur. */
export interface AnomalyOccurrence {
  /** Identifiant de l'auteur (`User.id`). */
  readonly userId: string;
  /** Nom affiché de l'auteur. */
  readonly userName: string;
}

/**
 * Agrège les occurrences d'anomalie **par utilisateur** — `D8`.
 *
 * ## Le classement
 *
 * Les occurrences sont classées par **nombre décroissant**, l'égalité étant
 * tranchée par le **nom** : le classement est donc déterministe.
 *
 * ## Le drapeau
 *
 * `isFrequent` vaut `true` dès que le compte atteint
 * `ANOMALY_FREQUENCY_THRESHOLD`. Un utilisateur **en dessous** du seuil
 * reste dans la liste : il n'est pas « sain », il est simplement en dessous
 * du seuil d'alerte.
 *
 * @param occurrences Occurrences relevées sur la fenêtre.
 * @returns Le compte par utilisateur.
 */
export function summarizeUserAnomalies(
  occurrences: readonly AnomalyOccurrence[],
): UserAnomalyCount[] {
  const counts = new Map<
    string,
    { userName: string; count: number }
  >();

  for (const occurrence of occurrences) {
    const existing = counts.get(occurrence.userId);

    if (existing === undefined) {
      counts.set(occurrence.userId, {
        userName: occurrence.userName,
        count: 1,
      });

      continue;
    }

    existing.count += 1;
  }

  return [...counts.entries()]
    .map(([userId, value]) => ({
      userId,
      userName: value.userName,
      count: value.count,
      isFrequent: isFrequentAnomaly(value.count),
    }))
    .sort((left, right) => {
      if (left.count !== right.count) {
        return right.count - left.count;
      }

      return left.userName.localeCompare(right.userName);
    });
}
