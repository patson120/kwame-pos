import { addDaysToCivilDate } from "@/lib/customers-debts";
import { parseMoneyToCents } from "@/lib/analytics-money";
import type { AnalyticsPaymentMethod } from "@/lib/analytics-types";

/**
 * Domaine **pur** des **graphiques** du tableau de bord — `FCT-803`,
 * `RG-014`, `RG-029`, décision `D3` de l'architecte (sous-lot `P4.4`).
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `recharts`.
 * Il est donc importable **des deux côtés** — serveur (calcul) et client
 * (rendu) — sans jamais mélanger les deux.
 *
 * ## Les graphiques sont des composants **clients** (`D2`)
 *
 * Les **données** sont calculées **côté serveur** et transmises **en
 * props**, déjà sérialisées. Aucun composant client ne requête la base, ne
 * `fetch` et n'écrit quoi que ce soit : le dashboard reste **0 écriture**.
 *
 * ## Les montants sont convertis en `number` **au dernier moment** (`RG-014`)
 *
 * Les agrégats sont lus en `Decimal @db.Decimal(12, 2)` et circulent en
 * **chaîne décimale exacte** (`"1250.00"`). Le tracé d'une courbe exige un
 * `number` : la conversion passe donc par les **centimes entiers**
 * (`parseMoneyToCents`), c'est-à-dire par une valeur **exacte**, et
 * jamais par une division de `Float` directe. Aucun montant n'est stocké,
 * comparé ou sommé en `Float` : seul l'affichage graphique est binaire, et
 * il ne sert qu'à **dessiner**.
 */

/** Point d'une série journalière de chiffre d'affaires. */
export interface DailyRevenuePoint {
  /** Date civile du point (`AAAA-MM-JJ`). */
  readonly date: string;
  /** Chiffre d'affaires du jour, en FCFA. */
  readonly value: number;
}

/** Point d'une répartition par **mode de paiement**. */
export interface PaymentSharePoint {
  /** Mode de paiement (`PaymentMethod` du schéma). */
  readonly method: AnalyticsPaymentMethod;
  /** Montant encaissé sur le mois, en FCFA. */
  readonly value: number;
  /** Nombre de paiements du mois. */
  readonly count: number;
}

/** Point d'une répartition par **catégorie de produit**. */
export interface CategorySharePoint {
  /** Identifiant de la catégorie (`Category.id`). */
  readonly categoryId: string;
  /** Libellé affiché, **déjà résolu** par le serveur (`I18N-04`). */
  readonly label: string;
  /** Marge de la catégorie, en FCFA. */
  readonly value: number;
}

/**
 * Convertit une chaîne décimale exacte en `number` pour le **tracé** d'un
 * graphique.
 *
 * La conversion passe par les **centimes entiers** : la valeur obtenue est
 * donc exacte au centime, et aucune division de `Float` n'intervient
 * (`RG-014`).
 *
 * @param value Chaîne décimale exacte (`"1250.00"`).
 * @returns La valeur en FCFA.
 */
export function decimalStringToChartNumber(value: string): number {
  const cents = parseMoneyToCents(value);

  return cents === null ? 0 : cents / 100;
}

/**
 * Construit une **série journalière** de chiffre d'affaires.
 *
 * ## Les bornes
 *
 * La série couvre **tous** les jours de l'intervalle, bornes incluses : un
 * jour **sans vente** vaut **zéro** (et non « absent »). Une courbe qui
 * sauterait les jours sans vente donnerait l'illusion d'une vente quotidienne.
 *
 * @param params Bornes de la série et totaux journaliers.
 * @returns La série, un point par jour.
 */
export function buildDailyRevenueSeries(params: {
  /** Date civile de début (`AAAA-MM-JJ`), incluse. */
  readonly startCivil: string;
  /** Date civile de fin (`AAAA-MM-JJ`), incluse. */
  readonly endCivil: string;
  /** Totaux journaliers, indexés par date civile. */
  readonly totals: ReadonlyMap<string, string>;
}): DailyRevenuePoint[] {
  const points: DailyRevenuePoint[] = [];

  let current = params.startCivil;

  while (current <= params.endCivil) {
    const total = params.totals.get(current) ?? "0.00";

    points.push({
      date: current,
      value: decimalStringToChartNumber(total),
    });

    const next = addDaysToCivilDate(current, 1);

    if (next === current) {
      break;
    }

    current = next;
  }

  return points;
}

/**
 * Formate une date civile pour un **axe** de graphique.
 *
 * Le format est `JJ/MM` : il est **indépendant** de la locale (un axe de
 * graphique ne se traduit pas) et reste lisible sur un écran étroit.
 *
 * @param civilDate Date civile (`AAAA-MM-JJ`).
 * @returns Le format court (`JJ/MM`).
 */
export function formatChartDate(civilDate: string): string {
  return `${civilDate.slice(8, 10)}/${civilDate.slice(5, 7)}`;
}

/**
 * Retient le **point maximal** d'une série journalière.
 *
 * @param points Série analysée.
 * @returns Le point maximal, ou `null` si la série est vide.
 */
export function findPeakRevenuePoint(
  points: readonly DailyRevenuePoint[],
): DailyRevenuePoint | null {
  let peak: DailyRevenuePoint | null = null;

  for (const point of points) {
    if (peak === null || point.value > peak.value) {
      peak = point;
    }
  }

  return peak;
}

/**
 * Somme les valeurs d'une série de répartition.
 *
 * @param points Série analysée.
 * @returns La somme des valeurs.
 */
export function sumShareValues(
  points: readonly (PaymentSharePoint | CategorySharePoint)[],
): number {
  let total = 0;

  for (const point of points) {
    total += point.value;
  }

  return total;
}
