import {
  CAMEROON_UTC_OFFSET_MINUTES,
  addDaysToCivilDate,
  isValidCivilDate,
} from "@/lib/customers-debts";

/**
 * Domain **pur** des **périodes** du tableau de bord — `FCT-802`, `D15` de
 * l'architecte (sous-lot `P4.3`).
 *
 * ## Les périodes sont **civiles camerounaises**
 *
 * Le jour d'affaires camerounais est décalé d'**une heure** par rapport à
 * l'UTC (`UTC+01:00`) : une vente encaissée à 23 h 30 le 30 novembre
 * appartient au **30 novembre** pour le gérant, pas au 1er décembre. Les
 * périodes sont donc calculées sur le **jour d'affaires** — la même référence
 * que le carnet de dettes (`P4.1`).
 *
 * | Période | Bornes |
 * | :--- | :--- |
 * | `day` | aujourd'hui |
 * | `week` | **lundi** → aujourd'hui (semaine civile) |
 * | `month` | 1er du mois → dernier jour du mois (mois civil en cours) |
 *
 * Les bornes sont exprimées en **instants UTC** : une borne est le minuit
 * camerounais de la date civile, translaté en UTC. C'est ce qui permet
 * d'interroger la base avec `gte` / `lt` sans recalculer le jour d'affaires
 * côté SQL.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/** Clé d'une période du tableau de bord. */
export type AnalyticsPeriodKey = "day" | "week" | "month";

/**
 * Période d'agrégation — bornes **inclusives** à gauche, **exclusives** à
 * droite.
 */
export interface AnalyticsPeriod {
  /** Identifiant de la période. */
  readonly key: AnalyticsPeriodKey;
  /** Date civile de début (`AAAA-MM-JJ`). */
  readonly startCivil: string;
  /** Date civile de fin, **inclusive** (`AAAA-MM-JJ`). */
  readonly endCivil: string;
  /** Instant de début (inclus). */
  readonly start: Date;
  /** Instant de fin (**exclusif**). */
  readonly end: Date;
}

/** Les trois périodes du tableau de bord. */
export interface AnalyticsPeriods {
  /** Aujourd'hui. */
  readonly day: AnalyticsPeriod;
  /** La semaine civile (lundi → aujourd'hui). */
  readonly week: AnalyticsPeriod;
  /** Le mois civil en cours. */
  readonly month: AnalyticsPeriod;
}

/**
 * Convertit une date civile (`AAAA-MM-JJ`) en **minuit camerounais**.
 *
 * L'instant retourné est l'UTC correspondant à 00 h 00 heure de **Douala** :
 * une date civile et son instant ne se confondent jamais.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns L'instant du minuit camerounais de cette date.
 */
export function civilDateToInstant(civil: string): Date {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));
  const day = Number(civil.slice(8, 10));

  return new Date(
    Date.UTC(year, month - 1, day) -
      CAMEROON_UTC_OFFSET_MINUTES * 60_000,
  );
}

/**
 * Nombre de jours écoulés depuis le **lundi** pour une date civile.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns Le décalage en jours (0 pour un lundi, 6 pour un dimanche).
 */
function daysSinceMonday(civil: string): number {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));
  const day = Number(civil.slice(8, 10));

  // `getUTCDay()` : 0 = dimanche. Le lundi de la semaine est donc
  // `(jour + 6) % 7` jours avant.
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  return (weekday + 6) % 7;
}

/**
 * Calcule le **premier jour** du mois civil d'une date.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns Le 1er du mois (`AAAA-MM-01`).
 */
function firstDayOfMonth(civil: string): string {
  return `${civil.slice(0, 7)}-01`;
}

/**
 * Calcule le **dernier jour** du mois civil d'une date.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns Le dernier jour du mois (`AAAA-MM-JJ`).
 */
function lastDayOfMonth(civil: string): string {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return `${civil.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

/**
 * Calcule le **premier jour du mois suivant** d'une date civile.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns Le 1er du mois suivant (`AAAA-MM-01`).
 */
function firstDayOfNextMonth(civil: string): string {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));

  if (month === 12) {
    return `${String(year + 1)}-01-01`;
  }

  return `${String(year)}-${String(month + 1).padStart(2, "0")}-01`;
}

/**
 * Calcule les trois périodes du tableau de bord — `D15`.
 *
 * ## Les bornes
 *
 * - **jour** : `[aujourd'hui, demain)` ;
 * - **semaine** : `[lundi, demain)` — la semaine civile court du **lundi** et
 *   va jusqu'à aujourd'hui ;
 * - **mois** : `[1er du mois, 1er du mois suivant)` — le mois civil en cours,
 *   **entier**.
 *
 * Le mois est borné au mois **civil complet** (et non à « aujourd'hui ») : une
 * charge saisie en fin de mois reste donc imputée au mois qu'elle concerne,
 * même si elle est enregistrée le jour même.
 *
 * @param todayCivil Date du jour d'affaires (`AAAA-MM-JJ`).
 * @returns Les trois périodes.
 */
export function computeAnalyticsPeriods(
  todayCivil: string,
): AnalyticsPeriods {
  const today = isValidCivilDate(todayCivil) ? todayCivil : "1970-01-01";
  const tomorrow = addDaysToCivilDate(today, 1);
  const monday = addDaysToCivilDate(today, -daysSinceMonday(today));
  const monthStart = firstDayOfMonth(today);
  const monthEnd = lastDayOfMonth(today);

  const dayStart = civilDateToInstant(today);
  const dayEnd = civilDateToInstant(tomorrow);

  return {
    day: {
      key: "day",
      startCivil: today,
      endCivil: today,
      start: dayStart,
      end: dayEnd,
    },
    week: {
      key: "week",
      startCivil: monday,
      endCivil: today,
      start: civilDateToInstant(monday),
      end: dayEnd,
    },
    month: {
      key: "month",
      startCivil: monthStart,
      endCivil: monthEnd,
      start: civilDateToInstant(monthStart),
      // Le mois suivant, à minuit camerounais : la borne droite est
      // **exclusive**, ce qui inclut la dernière seconde du mois.
      end: civilDateToInstant(firstDayOfNextMonth(monthStart)),
    },
  };
}
