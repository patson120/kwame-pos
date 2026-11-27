/**
 * Types partagés du module **clients** — `FCT-701`, `FCT-702`, `FCT-703`,
 * `RG-018`, `RG-029`, décisions `D1` à `D8` de l'architecte (sous-lot
 * `P4.1`).
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types et des listes de constantes, aucune dépendance à Prisma ni à
 * `next-intl`.
 *
 * ## Les montants sont transportés en **chaîne décimale exacte**
 *
 * Les plafonds, encours et restes dus sont stockés en `Decimal
 * @db.Decimal(12, 2)` (`RG-014`) : le serveur les sérialise donc en
 * **chaîne décimale exacte** (`"125000.00"`), que l'interface formate avec
 * `formatFCFA()` (`RG-029`). Les **centimes entiers** ne circulent qu'entre
 * le domaine pur et le service, jamais jusqu'à l'interface.
 */

import type {
  CreditGauge,
  CreditGaugeLevel,
  CustomerDebtLevel,
} from "@/lib/customers-debts";

export type { CreditGauge, CreditGaugeLevel, CustomerDebtLevel };

/**
 * Langue préférée d'un client — `FCT-701`, `I18N-03`.
 *
 * Elle est **distincte** de la langue de l'interface : elle sert à la
 * **relance WhatsApp** (`FCT-705`, `P4.2`), qui doit être rédigée dans la
 * langue du **client**.
 */
export type CustomerPreferredLang = "FR" | "EN";

/**
 * Liste blanche des langues préférées — `FCT-701`.
 */
export const CUSTOMER_PREFERRED_LANGS: readonly CustomerPreferredLang[] = [
  "FR",
  "EN",
];

/**
 * Vérifie qu'une valeur est une **langue préférée** connue.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la langue fait partie de la liste blanche.
 */
export function isCustomerPreferredLang(
  value: string,
): value is CustomerPreferredLang {
  return (CUSTOMER_PREFERRED_LANGS as readonly string[]).includes(value);
}

/**
 * Clés de **tri** du carnet de dettes — `FCT-703`, `D7`.
 *
 * | Clé | Tri |
 * | :--- | :--- |
 * | `default` | dettes **urgentes** (> 30 j) en tête, puis échéance croissante |
 * | `status` | statut le plus défavorable d'abord (🔴, 🟡, 🟢) |
 * | `amount` | reste dû décroissant |
 * | `dueDate` | échéance croissante |
 * | `name` | nom du client, alphabétique |
 */
export type CustomerDebtSortKey =
  | "default"
  | "status"
  | "amount"
  | "dueDate"
  | "name";

/**
 * Liste des clés de tri, dans l'ordre d'affichage.
 */
export const CUSTOMER_DEBT_SORT_KEYS: readonly CustomerDebtSortKey[] = [
  "default",
  "status",
  "amount",
  "dueDate",
  "name",
];

/**
 * Tri **par défaut** du carnet — `RG-018`.
 *
 * Le tri par défaut place **en tête** les dettes de **plus de 30 jours** de
 * retard (« urgentes »), puis les autres dettes par **échéance croissante**.
 */
export const DEFAULT_CUSTOMER_DEBT_SORT: CustomerDebtSortKey = "default";

/**
 * Vérifie qu'une valeur est une **clé de tri** connue.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la clé fait partie de la liste blanche.
 */
export function isCustomerDebtSortKey(
  value: string,
): value is CustomerDebtSortKey {
  return (CUSTOMER_DEBT_SORT_KEYS as readonly string[]).includes(value);
}

/**
 * Correspondance clé de tri → **clé de traduction** (namespace `customers`).
 */
export const CUSTOMER_DEBT_SORT_LABEL_KEYS = {
  default: "debts.sort.default",
  status: "debts.sort.status",
  amount: "debts.sort.amount",
  dueDate: "debts.sort.dueDate",
  name: "debts.sort.name",
} as const satisfies Record<CustomerDebtSortKey, string>;

/**
 * Correspondance statut calculé → **clé de traduction** (namespace
 * `customers`).
 */
export const CUSTOMER_DEBT_LEVEL_LABEL_KEYS = {
  onTrack: "debts.level.onTrack",
  dueSoon: "debts.level.dueSoon",
  overdue: "debts.level.overdue",
} as const satisfies Record<CustomerDebtLevel, string>;

/**
 * Correspondance niveau de jauge → **clé de traduction** (namespace
 * `customers`).
 */
export const CREDIT_GAUGE_LEVEL_LABEL_KEYS = {
  low: "gauge.level.low",
  medium: "gauge.level.medium",
  high: "gauge.level.high",
} as const satisfies Record<CreditGaugeLevel, string>;

/**
 * Correspondance langue préférée → **clé de traduction** (namespace
 * `customers`).
 */
export const CUSTOMER_LANGUAGE_LABEL_KEYS = {
  FR: "form.languages.FR",
  EN: "form.languages.EN",
} as const satisfies Record<CustomerPreferredLang, string>;

/**
 * Fiche client affichée dans la liste — `FCT-701`.
 */
export interface CustomerListItem {
  /** Identifiant du client (`Customer.id`). */
  readonly id: string;
  /** Nom du client, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Téléphone canonique (9 chiffres). */
  readonly phone: string;
  /** Quartier / adresse (`null` si non renseigné). */
  readonly address: string | null;
  /** Langue préférée du client. */
  readonly preferredLang: CustomerPreferredLang;
  /** Plafond de crédit (chaîne décimale exacte). */
  readonly creditLimit: string;
  /** Points de fidélité **courants** (lecture seule — `D2`). */
  readonly loyaltyPoints: number;
  /** Encours du client (chaîne décimale exacte) — `D6`. */
  readonly outstanding: string;
  /** Nombre de dettes **non soldées** du client. */
  readonly debtCount: number;
  /**
   * Statut **calculé** agrégé du client (le plus défavorable) — `D7`.
   *
   * `null` si le client n'a **aucune** dette non soldée.
   */
  readonly level: CustomerDebtLevel | null;
  /** Jauge du plafond consommé — `D8`. */
  readonly gauge: CreditGauge;
  /**
   * `true` si le client porte un **historique** (ventes ou dettes) : sa
   * suppression est alors **refusée** (`D2`, précédent `FCT-601`).
   */
  readonly hasHistory: boolean;
  /** Date de création du client (format ISO). */
  readonly createdAt: string;
}

/**
 * Ligne du **carnet de dettes** — `FCT-703`, `D7`.
 */
export interface CustomerDebtView {
  /** Identifiant de la dette (`Debt.id`). */
  readonly id: string;
  /** Identifiant du client débiteur. */
  readonly customerId: string;
  /** Nom du client, tel que stocké (`I18N-04`). */
  readonly customerName: string;
  /** Téléphone canonique du client. */
  readonly customerPhone: string;
  /** Montant total de la dette (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Montant déjà réglé (chaîne décimale exacte). */
  readonly paidAmount: string;
  /** Reste dû (chaîne décimale exacte). */
  readonly remainingAmount: string;
  /** Échéance (date civile `AAAA-MM-JJ`). */
  readonly dueDate: string;
  /** Statut **calculé** de la dette — `D7`. */
  readonly level: CustomerDebtLevel;
  /** Nombre de jours de retard (0 si l'échéance n'est pas dépassée). */
  readonly daysLate: number;
  /** `true` si la dette est **urgente** (plus de 30 jours de retard). */
  readonly isUrgent: boolean;
  /**
   * Statut **persistant** de la dette (`DebtStatus`).
   *
   * Il est affiché à titre **informatif** : le statut affiché à l'écran est
   * le statut **calculé** (`level`), qui tient compte de l'échéance.
   */
  readonly persistedStatus: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";
  /**
   * **Encours total** du client débiteur (chaîne décimale exacte) — `D6`.
   *
   * C'est la somme des restes dus de **toutes** les dettes non soldées du
   * client — et non le seul reste dû de la ligne : la jauge du plafond
   * consommé porte sur l'**encours du client** (`RG-015`).
   */
  readonly outstanding: string;
  /** Plafond de crédit du client débiteur (chaîne décimale exacte). */
  readonly creditLimit: string;
  /**
   * Jauge du **plafond consommé** du client débiteur — `FCT-703`, `RG-015`.
   *
   * Elle est calculée par le serveur, par {@link computeCreditGauge} : le
   * composant ne fait que la rendre (`CreditGaugeView`).
   */
  readonly gauge: CreditGauge;
}

/**
 * Résultat de la lecture paginée des clients — `D12`.
 */
export interface CustomerListResult {
  /** Clients de la page demandée. */
  readonly items: readonly CustomerListItem[];
  /** Nombre total de clients correspondant à la recherche. */
  readonly total: number;
  /** Page courante (1-based). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}

/**
 * Résultat de la lecture du **carnet de dettes** — `FCT-703`.
 */
export interface CustomerDebtListResult {
  /** Dettes non soldées, triées. */
  readonly debts: readonly CustomerDebtView[];
  /** Nombre total de dettes non soldées. */
  readonly total: number;
  /** Total des restes dus (chaîne décimale exacte). */
  readonly totalOutstanding: string;
}
