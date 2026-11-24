/**
 * Domaine **pur** du **carnet de dettes** et de la **jauge de plafond** —
 * `FCT-703`, `RG-018`, `RG-015`, `RG-029`, décisions `D6`, `D7` et `D8` de
 * l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que ce module contient
 *
 * - le **jour d'affaires camerounais** (`UTC+01:00`) et les helpers de date
 *   civile (`AAAA-MM-JJ`) ;
 * - le **statut calculé** d'une dette : 🟢 en cours · 🟡 échéance proche ·
 *   🔴 en retard ;
 * - le calcul de l'**encours** d'un client (dettes **non soldées**) ;
 * - la **jauge** du plafond consommé (trois états + cas « plafond = 0 ») ;
 * - le **tri** du carnet, dont le tri **par défaut** qui remonte en tête les
 *   dettes de **plus de 30 jours** de retard (`RG-018`).
 *
 * ## Les statuts sont **calculés**, jamais écrits (`D7`)
 *
 * `OVERDUE` n'est **pas** écrit en base à chaque consultation : c'est un
 * **état calculé**, à partir de l'échéance et de la date du jour. La base
 * conserve le statut **persistant** de la dette (`PENDING`, `PARTIAL`,
 * `PAID`) ; l'état d'échéance est recalculé à chaque lecture. Une dette
 * n'est donc **jamais** « mise à jour » par la simple consultation d'un
 * écran — et le statut `OVERDUE` du modèle reste disponible pour les
 * écritures ultérieures (`P4.2`).
 *
 * ## Les dates de référence sont **injectées**
 *
 * Toutes les fonctions de calcul reçoivent la **date du jour** en
 * paramètre : aucun test ne dépend donc de « aujourd'hui », et le même code
 * peut rejouer un carnet à une date donnée.
 *
 * ## Les montants sont manipulés en **centimes entiers**
 *
 * Aucun montant n'est converti en `Float` (`RG-014`) : les sommes sont des
 * entiers de centimes, et les pourcentages sont calculés en arithmétique
 * entière.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

/** Décalage horaire du **jour d'affaires camerounais** (`UTC+01:00`). */
export const CAMEROON_UTC_OFFSET_MINUTES = 60;

/**
 * Durée d'un jour, en millisecondes.
 */
const DAY_IN_MS = 86_400_000;

/**
 * Seuil d'**échéance proche** (en jours) — `D7`.
 *
 * Le CDC ne fixe pas ce seuil : il est arrêté par l'architecte à **7 jours**
 * (une semaine avant l'échéance). Le seuil est **documenté** et **testé**.
 */
export const DEBT_DUE_SOON_DAYS = 7;

/**
 * Seuil d'**urgence** d'une dette (en jours de retard) — `RG-018`.
 *
 * `RG-018` : « > 30 jours → urgente, remontée en tête de liste ». Le seuil
 * est donc **strictement** supérieur à 30 jours : une dette en retard de
 * exactement 30 jours n'est pas encore « urgente ».
 */
export const DEBT_URGENT_DAYS = 30;

/**
 * Statut **calculé** d'une dette — `FCT-703`, `D7`.
 *
 * | Valeur | Affichage | Règle |
 * | :--- | :--- | :--- |
 * | `onTrack` | 🟢 En cours | non soldée et échéance ≥ jour courant |
 * | `dueSoon` | 🟡 Échéance proche | non soldée et échéance ≤ jour + 7 j |
 * | `overdue` | 🔴 En retard | non soldée et échéance < jour courant |
 */
export type CustomerDebtLevel = "onTrack" | "dueSoon" | "overdue";

/**
 * Niveau de la **jauge de plafond** — `D8`.
 *
 * | Valeur | Condition | Affichage |
 * | :--- | :--- | :--- |
 * | `low` | < 75 % | 🟢 |
 * | `medium` | 75 % ≤ x < 100 % | 🟡 |
 * | `high` | ≥ 100 % | 🔴 (crédit bloqué, `RG-015`) |
 */
export type CreditGaugeLevel = "low" | "medium" | "high";

/**
 * Jauge du **plafond consommé** — `D8`.
 */
export interface CreditGauge {
  /** Niveau de la jauge (trois états distincts). */
  readonly level: CreditGaugeLevel;
  /** Part consommée, en pourcentage entier (0 à 100 et au-delà). */
  readonly percent: number;
  /** Encours, en centimes. */
  readonly consumedCents: number;
  /** Plafond de crédit, en centimes. */
  readonly limitCents: number;
  /** Crédit restant, en centimes (négatif si le plafond est dépassé). */
  readonly remainingCents: number;
  /**
   * `false` lorsque le plafond vaut **zéro** : le ratio est alors indéfini
   * (aucune division par zéro n'est effectuée) et l'interface affiche
   * « aucun plafond ».
   */
  readonly hasLimit: boolean;
  /** `true` lorsque l'encours dépasse (ou atteint) le plafond. */
  readonly isExceeded: boolean;
}

/**
 * Dette **ramenée à un instantané** — utilisé par le calcul d'encours.
 */
export interface OutstandingDebtSnapshot {
  /** Montant total de la dette, en centimes. */
  readonly totalAmountCents: number;
  /** Montant déjà réglé, en centimes. */
  readonly paidAmountCents: number;
  /** Statut **persistant** de la dette (`DebtStatus`). */
  readonly status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";
}

/**
 * Format d'une **date civile** : `AAAA-MM-JJ`.
 */
export const CIVIL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Convertit un instant en **date civile camerounaise** — `D7`.
 *
 * La conversion se fait sur le **jour d'affaires** (`UTC+01:00`) : une
 * dette échue la veille au soir n'est donc pas encore en retard au petit
 * matin, et une dette échue dans la journée ne l'est pas non plus.
 *
 * @param date Instant à convertir.
 * @returns La date civile (`AAAA-MM-JJ`) de cet instant.
 */
export function toCameroonCivilDate(date: Date): string {
  const shifted = new Date(
    date.getTime() + CAMEROON_UTC_OFFSET_MINUTES * 60_000,
  );

  return shifted.toISOString().slice(0, 10);
}

/**
 * Renvoie la **date du jour** du jour d'affaires camerounais.
 *
 * @param now Instant de référence (par défaut : l'instant présent).
 * @returns La date civile (`AAAA-MM-JJ`) du jour d'affaires.
 */
export function cameroonBusinessDate(now: Date = new Date()): string {
  return toCameroonCivilDate(now);
}

/**
 * Vérifie qu'une valeur est une **date civile valide** — `AAAA-MM-JJ`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la date existe dans le calendrier.
 */
export function isValidCivilDate(value: string): boolean {
  if (!CIVIL_DATE_PATTERN.test(value)) {
    return false;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Convertit une date civile en **numéro de jour** depuis l'époque Unix.
 *
 * @param value Date civile (`AAAA-MM-JJ`).
 * @returns Le numéro de jour, ou `null` si la date est illisible.
 */
function civilDateToDayNumber(value: string): number | null {
  if (!isValidCivilDate(value)) {
    return null;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  return Math.floor(Date.UTC(year, month - 1, day) / DAY_IN_MS);
}

/**
 * Ajoute un nombre de jours à une **date civile**.
 *
 * @param value Date de départ (`AAAA-MM-JJ`).
 * @param days Nombre de jours à ajouter (négatif pour retirer).
 * @returns La date résultante, ou la date initiale si elle est illisible.
 */
export function addDaysToCivilDate(value: string, days: number): string {
  const dayNumber = civilDateToDayNumber(value);

  if (dayNumber === null) {
    return value;
  }

  const shifted = new Date((dayNumber + days) * DAY_IN_MS);

  return shifted.toISOString().slice(0, 10);
}

/**
 * Calcule le nombre de **jours de retard** d'une dette.
 *
 * Le résultat est **positif** lorsque l'échéance est dépassée, **nul** le
 * jour de l'échéance, et **négatif** avant l'échéance.
 *
 * @param dueDateIso Échéance (`AAAA-MM-JJ`).
 * @param todayIso Date du jour (`AAAA-MM-JJ`).
 * @returns Le nombre de jours de retard.
 */
export function computeDebtDaysLate(
  dueDateIso: string,
  todayIso: string,
): number {
  const dueDay = civilDateToDayNumber(dueDateIso);
  const todayDay = civilDateToDayNumber(todayIso);

  if (dueDay === null || todayDay === null) {
    return 0;
  }

  return todayDay - dueDay;
}

/**
 * Calcule le **statut calculé** d'une dette — `FCT-703`, `D7`.
 *
 * ## Les règles
 *
 * - échéance **antérieure** au jour courant → 🔴 `overdue` (`RG-018`) ;
 * - échéance ** comprise** entre le jour courant et le jour courant + 7 jours
 *   → 🟡 `dueSoon` (l'échéance **du jour** est donc « proche », et non
 *   « en retard ») ;
 * - échéance au-delà → 🟢 `onTrack`.
 *
 * @param dueDateIso Échéance (`AAAA-MM-JJ`).
 * @param todayIso Date du jour (`AAAA-MM-JJ`).
 * @returns Le statut calculé de la dette.
 */
export function computeDebtLevel(
  dueDateIso: string,
  todayIso: string,
): CustomerDebtLevel {
  const daysLate = computeDebtDaysLate(dueDateIso, todayIso);

  if (daysLate > 0) {
    return "overdue";
  }

  const dueSoonLimit = addDaysToCivilDate(todayIso, DEBT_DUE_SOON_DAYS);

  return dueDateIso <= dueSoonLimit ? "dueSoon" : "onTrack";
}

/**
 * Indique si une dette est **urgente** — plus de 30 jours de retard.
 *
 * @param daysLate Nombre de jours de retard.
 * @returns `true` si la dette est urgente (`RG-018`).
 */
export function isUrgentDebt(daysLate: number): boolean {
  return daysLate > DEBT_URGENT_DAYS;
}

/**
 * Calcule l'**encours** d'un client — `D6`.
 *
 * ## La règle
 *
 * ```
 * encours = Σ (total - réglé)  sur les dettes NON soldées
 * ```
 *
 * Les dettes `PAID` sont **exclues** : elles ne sont plus dues. Les dettes
 * `PENDING`, `PARTIAL` et `OVERDUE` sont **non soldées** : une dette échue
 * reste due et continue donc de peser sur le plafond (`RG-015`).
 *
 * Une vente **remboursée** (`P3.8c`) a soldé sa dette : elle ne figure
 * donc plus dans l'encours.
 *
 * Un reste dû négatif (dette surpayée) est ramené à **zéro** : il ne
 * compense pas les autres dettes.
 *
 * @param debts Dettes du client, ramenées à des centimes entiers.
 * @returns L'encours, en centimes.
 */
export function computeCustomerOutstandingCents(
  debts: readonly OutstandingDebtSnapshot[],
): number {
  let outstandingCents = 0;

  for (const debt of debts) {
    if (debt.status === "PAID") {
      continue;
    }

    const remainingCents = debt.totalAmountCents - debt.paidAmountCents;

    if (remainingCents > 0) {
      outstandingCents += remainingCents;
    }
  }

  return outstandingCents;
}

/**
 * Agrège les statuts d'un client : le statut affiché est le **plus
 * défavorable** — `D7`.
 *
 * @param levels Statuts calculés des dettes du client.
 * @returns Le statut agrégé, ou `null` si le client n'a aucune dette.
 */
export function aggregateCustomerDebtLevel(
  levels: readonly CustomerDebtLevel[],
): CustomerDebtLevel | null {
  if (levels.length === 0) {
    return null;
  }

  if (levels.includes("overdue")) {
    return "overdue";
  }

  if (levels.includes("dueSoon")) {
    return "dueSoon";
  }

  return "onTrack";
}

/**
 * Calcule la **jauge** du plafond consommé — `D8`.
 *
 * ## Les trois états
 *
 * - 🟢 `low` : moins de 75 % du plafond consommés ;
 * - 🟡 `medium` : de 75 % à 99 % ;
 * - 🔴 `high` : 100 % ou plus — le crédit est alors **bloqué** (`RG-015`).
 *
 * ## Le cas « plafond = 0 »
 *
 * Un plafond nul rend le ratio **indéfini** : aucune division par zéro
 * n'est effectuée. Le niveau est alors `high` si le client a un encours
 * (le plafond est de fait dépassé), `low` sinon, et `hasLimit` vaut
 * `false` : l'interface affiche « aucun plafond » plutôt qu'un pourcentage
 * trompeur.
 *
 * @param input Encours et plafond, en centimes.
 * @returns La jauge calculée.
 */
export function computeCreditGauge(input: {
  /** Encours du client, en centimes. */
  readonly consumedCents: number;
  /** Plafond de crédit du client, en centimes. */
  readonly limitCents: number;
}): CreditGauge {
  const consumedCents = Math.max(0, Math.trunc(input.consumedCents));
  const limitCents = Math.max(0, Math.trunc(input.limitCents));
  const hasLimit = limitCents > 0;

  /*
   * Le ratio est calculé en **arithmétique entière exacte** (`BigInt`) :
   * la colonne `Decimal(12, 2)` admet jusqu'à 10^12 FCFA, soit 10^14
   * centimes — le produit par 100 exceede alors l'entier sûr de JavaScript.
   * Aucun passage par un flottant n'est donc possible (`RG-014`).
   */
  const consumed = BigInt(consumedCents);
  const limit = BigInt(limitCents);

  const percent = hasLimit
    ? Number((consumed * 100n + limit / 2n) / limit)
    : consumed > 0n
      ? 100
      : 0;

  /*
   * Les comparaisons de seuil sont faites en **arithmétique entière**
   * (`consumed × 100` vs `limit × seuil`) : le niveau ne dépend donc pas
   * du pourcentage **arrondi** — 74,99 % reste bien « faible ».
   */
  const level: CreditGaugeLevel =
    consumed <= 0n
      ? "low"
      : !hasLimit
        ? "high"
        : consumed * 100n < limit * 75n
          ? "low"
          : consumed < limit
            ? "medium"
            : "high";

  return {
    level,
    percent,
    consumedCents,
    limitCents,
    remainingCents: limitCents - consumedCents,
    hasLimit,
    isExceeded: hasLimit ? consumed >= limit : consumed > 0n,
  };
}
