import type {
  AnalyticsPeriod,
  AnalyticsPeriodKey,
} from "@/lib/analytics-periods";

/**
 * Types de **présentation** du tableau de bord — `FCT-802`, `D15`, `D19` de
 * l'architecte (sous-lot `P4.3`).
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types, aucune dépendance à Prisma ni à `next-intl`.
 *
 * ## Les montants circulent en **chaîne décimale exacte**
 *
 * Les agrégats du tableau de bord sont lus en `Decimal @db.Decimal(12, 2)`
 * (`RG-014`) : le serveur les sérialise en **chaîne décimale exacte**
 * (`"1250.00"`), que l'interface formate avec `formatFCFA()` (`RG-029`).
 * Aucun montant ne transite par un `Float`, ni même par un `number`.
 */

export type { AnalyticsPeriod, AnalyticsPeriodKey, AnalyticsPeriods } from "@/lib/analytics-periods";

/** Synthèse du **chiffre d'affaires** et des marges d'une période. */
export interface RevenuePeriodSummary {
  /** Période concernée. */
  readonly period: AnalyticsPeriod;
  /**
   * Chiffre d'affaires de la période, en chaîne décimale exacte.
   *
   * Il s'agit du **chiffre d'affaires** — la somme des ventes **validées**
   * (`PAID`) — et **non** de la trésorerie encaissée : une vente à crédit
   * livrée est un chiffre d'affaires même si l'argent n'est pas encore
   * encaissé (`D7`, `RG-026`).
   */
  readonly revenue: string;
  /** Nombre de ventes **validées** (`PAID`) de la période. */
  readonly saleCount: number;
  /** Marge brute de la période (`RG-026`). */
  readonly grossMargin: string;
  /** Remises de ticket des ventes de la période. */
  readonly discount: string;
  /** Coût de revient des ventes de la période. */
  readonly costOfGoods: string;
  /** Marge nette de la période (`RG-026`). */
  readonly netMargin: string;
}

/** Cause de perte de stock. */
export type LossCauseKey = "expired" | "damaged" | "stolen";

/**
 * Correspondance cause de perte → **clé de traduction** (namespace
 * `analytics`).
 *
 * La table est **explicite** : une cause nouvelle ne peut pas être traduite
 * par accident, et la clé reste vérifiable à la compilation.
 */
export const LOSS_CAUSE_LABEL_KEYS = {
  expired: "losses.expired",
  damaged: "losses.damaged",
  stolen: "losses.stolen",
} as const satisfies Record<LossCauseKey, string>;

/**
 * Correspondance période → **clé de traduction** (namespace `analytics`).
 *
 * Les trois périodes sont affichées **simultanément** (`D15`) : chacune porte
 * son propre libellé,jamais celui d'une autre.
 */
export const ANALYTICS_PERIOD_LABEL_KEYS = {
  day: "revenue.day",
  week: "revenue.week",
  month: "revenue.month",
} as const satisfies Record<AnalyticsPeriodKey, string>;

/** Pertes regroupées par **cause**. */
export interface LossCauseSummary {
  /** Cause de la perte. */
  readonly cause: LossCauseKey;
  /** Montant valorisé au **prix d'achat** (chaîne décimale exacte). */
  readonly amount: string;
  /** Nombre de mouvements de perte. */
  readonly occurrences: number;
  /** Quantité perdue. */
  readonly quantity: string;
}

/** Pertes d'une période. */
export interface LossesSummary {
  /** Total des pertes (chaîne décimale exacte). */
  readonly total: string;
  /** Pertes par cause. */
  readonly byCause: readonly LossCauseSummary[];
  /** Part des pertes dont le **motif** mentionne « ENEO » (`D10`). */
  readonly eneoAmount: string;
  /** Nombre de pertes dont le motif mentionne « ENEO ». */
  readonly eneoOccurrences: number;
}

/** Mode de paiement — `PaymentMethod` du schéma. */
export type AnalyticsPaymentMethod =
  | "CASH"
  | "MOMO"
  | "ORANGE_MONEY"
  | "CREDIT"
  | "SPLIT";

/**
 * Correspondance mode de paiement → **clé de traduction** (namespace
 * `analytics`).
 */
export const ANALYTICS_PAYMENT_METHOD_LABEL_KEYS = {
  CASH: "paymentMethodLabels.CASH",
  MOMO: "paymentMethodLabels.MOMO",
  ORANGE_MONEY: "paymentMethodLabels.ORANGE_MONEY",
  CREDIT: "paymentMethodLabels.CREDIT",
  SPLIT: "paymentMethodLabels.SPLIT",
} as const satisfies Record<AnalyticsPaymentMethod, string>;

/** Ventes regroupées par **mode de paiement** (`D11`). */
export interface PaymentMethodSummary {
  /** Mode de paiement. */
  readonly method: AnalyticsPaymentMethod;
  /** Montant encaissé (chaîne décimale exacte). */
  readonly amount: string;
  /** Nombre de paiements. */
  readonly count: number;
}

/** Produit du **top 5** (classé par marge) — `D12`. */
export interface TopProductSummary {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité vendue sur la période. */
  readonly quantity: string;
  /** Marge du produit, remise de ticket répartie (chaîne décimale exacte). */
  readonly margin: string;
}

/** Totaux des dettes — **clients** et **fournisseurs** (`RG-030`). */
export interface DebtsSummary {
  /** Total des dettes **clients** (encours non soldé). */
  readonly customerTotal: string;
  /** Nombre de dettes clients non soldées. */
  readonly customerDebtCount: number;
  /** Total des dettes **fournisseurs** (grand livre `SupplierDebt`). */
  readonly supplierTotal: string;
  /** Nombre de dettes fournisseurs non soldées. */
  readonly supplierDebtCount: number;
}

/** Écart de caisse récent — `D14`. */
export interface CashDifferenceSummary {
  /** Identifiant de la session de caisse (`Shift.id`). */
  readonly shiftId: string;
  /** Date de clôture (ou d'ouverture si la session est encore ouverte). */
  readonly date: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Montant attendu (peut être `null` en clôture à l'aveugle). */
  readonly expectedCash: string | null;
  /** Montant compté. */
  readonly actualCash: string | null;
  /** Écart constaté. */
  readonly difference: string;
  /** Note de clôture. */
  readonly notes: string | null;
}

/** Charges de la période, réparties par nature. */
export interface ExpensesSummary {
  /** Charges **fixes** (loyer, ENEO, Camwater) — `D9`. */
  readonly fixed: string;
  /** Charges **variables** (transport, ration, salaires, divers). */
  readonly variable: string;
  /** Charges de **catégorie inconnue** (dépense déjà enregistrée hors liste). */
  readonly other: string;
  /** Total des charges de la période. */
  readonly total: string;
}

/** Seuil de rentabilité — `RG-027`, `D9`. */
export interface BreakEvenSummary {
  /** Chiffre d'affaires de la période. */
  readonly revenue: string;
  /** Marge brute de la période. */
  readonly grossMargin: string;
  /** Taux de marge brute (chaîne décimale, ex. `"0.143478"`). */
  readonly marginRate: string | null;
  /** Charges fixes de la période (les **seules** retenues par le seuil). */
  readonly fixedCosts: string;
  /**
   * **Total** des charges de la période — fixes, variables et autres
   * catégories (chaîne décimale exacte).
   *
   * Le seuil ne retient que les **charges fixes** (`D9`) : ce total est
   * affiché **à côté** du seuil pour que le gérant voie l'**ensemble** des
   * charges du mois — les charges variables restant déduites du bénéfice net
   * (`RG-028`).
   */
  readonly totalCharges: string;
  /** Seuil de rentabilité (`null` si le chiffre d'affaires est nul). */
  readonly threshold: string | null;
  /**
   * Raison de l'**indéfinissabilité** du seuil (`null` si le seuil est
   * défini).
   *
   * - `noRevenue` : le chiffre d'affaires de la période est nul — le taux de
   *   marge brute n'existe pas, donc le seuil non plus (`D9`) ;
   * - `noMargin` : le taux de marge brute n'est **pas positif** — le seuil
   *   n'a pas de sens économique.
   */
  readonly undefinedReason: BreakEvenUndefinedReason | null;
}

/** Raison pour laquelle le seuil de rentabilité est **indéfini**. */
export type BreakEvenUndefinedReason = "noRevenue" | "noMargin";

/** Bénéfice net — `RG-028`, `D8`. */
export interface NetProfitSummary {
  /** Marge nette de la période. */
  readonly netMargin: string;
  /** Pertes de la période. */
  readonly losses: string;
  /** Dépenses de la période. */
  readonly expenses: string;
  /** Bénéfice net. */
  readonly netProfit: string;
}

/** Tableau de bord complet — `FCT-802`. */
export interface AnalyticsDashboard {
  /** Chiffre d'affaires et marges du **jour**. */
  readonly day: RevenuePeriodSummary;
  /** Chiffre d'affaires et marges de la **semaine**. */
  readonly week: RevenuePeriodSummary;
  /** Chiffre d'affaires et marges du **mois**. */
  readonly month: RevenuePeriodSummary;
  /** Pertes de la période mensuelle. */
  readonly losses: LossesSummary;
  /** Charges de la période mensuelle. */
  readonly expenses: ExpensesSummary;
  /** Seuil de rentabilité mensuel. */
  readonly breakEven: BreakEvenSummary;
  /** Bénéfice net du mois. */
  readonly netProfit: NetProfitSummary;
  /** Top 5 produits par marge (mois). */
  readonly topProducts: readonly TopProductSummary[];
  /** Ventes par mode de paiement (mois). */
  readonly paymentMethods: readonly PaymentMethodSummary[];
  /** Dettes clients et dettes fournisseurs, **séparées** (`RG-030`). */
  readonly debts: DebtsSummary;
  /** Écarts de caisse récents. */
  readonly cashDifferences: readonly CashDifferenceSummary[];
}
