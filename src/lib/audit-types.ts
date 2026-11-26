/**
 * Types et helpers du **journal d'audit** et du **rapport d'anomalies** —
 * `FCT-805`, `SEC-01`, `SEC-04`, `RG-029`, `I18N-03`, `I18N-04`, décisions
 * `D4` à `D11` de l'architecte (sous-lot `P4.4`).
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types et des fonctions sans effet de bord, aucune dépendance à Prisma ni
 * à `next-intl`.
 *
 * ## Le journal est **en lecture seule** (`D5`)
 *
 * Aucun type de ce module ne décrit une écriture : le journal se consulte,
 * se filtre, se pagine et s'exporte — il ne se modifie **jamais**
 * (`SEC-01`).
 *
 * ## Les montants circulent en **chaîne décimale exacte**
 *
 * Comme pour le tableau de bord (`P4.3`), les montants lus en
 * `Decimal @db.Decimal(12, 2)` (`RG-014`) sont sérialisés en **chaîne
 * décimale exacte** (`"1250.00"`), que l'interface formate avec
 * `formatFCFA()` (`RG-029`).
 */

/** Décalage horaire du Cameroun par rapport à l'UTC, en minutes. */
export const CAMEROON_OFFSET_MINUTES = 60;

/**
 * Formate un instant en **date et heure civiles camerounaises**.
 *
 * Le journal est consulté par un gérant camerounais : l'heure affichée doit
 * être **son** heure, et non celle du serveur. Le décalage est appliqué à
 * l'instant, puis les composantes sont lues en UTC : aucune conversion
 * locale du serveur n'intervient.
 *
 * @param date Instant à formater.
 * @returns La date et l'heure (`AAAA-MM-JJ HH:MM`).
 */
export function formatCameroonDateTime(date: Date): string {
  const shifted = new Date(
    date.getTime() + CAMEROON_OFFSET_MINUTES * 60_000,
  ).toISOString();

  return `${shifted.slice(0, 10)} ${shifted.slice(11, 16)}`;
}

/** Nombre d'entrées de journal affichées par page — `D7`. */
export const AUDIT_PAGE_SIZE = 20;

/**
 * Filtres du journal — `D6`.
 *
 * Les trois filtres sont **cumulables** et appliqués **côté serveur** :
 * l'état des filtres vit dans l'**URL** (partageable), et la base ne reçoit
 * jamais plus que la page demandée.
 */
export interface AuditFilters {
  /**
   * Identifiant de l'utilisateur (`AuditLog.userId`).
   *
   * Le filtre porte sur l'**identifiant** : le nom affiché se lit par la
   * **relation** `user`, jamais par un champ stocké (`D6`).
   */
  readonly userId: string | null;
  /** Valeur **exacte** de `AuditLog.action`. */
  readonly action: string | null;
  /** Date civile de début (`AAAA-MM-JJ`), incluse. */
  readonly from: string | null;
  /** Date civile de fin (`AAAA-MM-JJ`), incluse. */
  readonly to: string | null;
}

/** Filtres **vides** — le journal reste consultable sans filtre (`D6`). */
export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  userId: null,
  action: null,
  from: null,
  to: null,
};

/** Entrée de journal affichée à l'écran. */
export interface AuditEntryView {
  /** Identifiant de l'entrée (`AuditLog.id`). */
  readonly id: string;
  /** Action tracée — vocabulaire `<DOMAINE>_<ACTION>`. */
  readonly action: string;
  /**
   * Détail de l'action, **en liste blanche** (`SEC-01`, `D14`).
   *
   * Le contenu est affiché **tel quel** : il ne contient ni PIN, ni mot de
   * passe, ni hash d'identifiant.
   */
  readonly details: string;
  /** Instant de l'action, sérialisé en ISO 8601. */
  readonly createdAt: string;
  /** Identifiant de l'auteur (`AuditLog.userId`). */
  readonly userId: string;
  /** Nom affiché de l'auteur, lu par la **relation** `user`. */
  readonly userName: string;
}

/** Page de journal servie à l'écran. */
export interface AuditPage {
  /** Entrées de la page demandée. */
  readonly items: readonly AuditEntryView[];
  /** Nombre total d'entrées correspondant aux filtres. */
  readonly total: number;
  /** Page courante (1-based, bornée). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}

/** Utilisateur proposé dans le filtre « utilisateur ». */
export interface AuditUserOption {
  /** Identifiant de l'utilisateur (`User.id`). */
  readonly id: string;
  /** Nom affiché, **tel que stocké** (`I18N-04`). */
  readonly name: string;
}

/**
 * Famille d'anomalie du rapport hebdomadaire — `SEC-04`, `D8`.
 *
 * Les trois familles sont **exhaustives** : le rapport n'en cache aucune.
 */
export type AuditAnomalyFamily = "cashDifference" | "cancellation" | "discount";

/** Écart de caisse constaté sur la période — `SEC-04`, `D8`. */
export interface CashDifferenceAnomaly {
  /** Identifiant de la session de caisse (`Shift.id`). */
  readonly shiftId: string;
  /** Date civile de clôture (ou d'ouverture si la session est encore ouverte). */
  readonly date: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Montant attendu (peut être `null` en clôture à l'aveugle). */
  readonly expectedCash: string | null;
  /** Montant compté. */
  readonly actualCash: string | null;
  /** Écart constaté (chaîne décimale exacte, signée). */
  readonly difference: string;
}

/**
 * Comptage d'occurrences par **utilisateur** — `SEC-04`, `D8`.
 *
 * Le drapeau `isFrequent` porte le **seuil d'alerte** : au-delà du seuil,
 * l'utilisateur est **signalé** ; en dessous, il apparaît **quand même** dans
 * la liste complète — jamais de silence trompeur (`D8`).
 */
export interface UserAnomalyCount {
  /** Identifiant de l'utilisateur (`User.id`). */
  readonly userId: string;
  /** Nom affiché de l'utilisateur. */
  readonly userName: string;
  /** Nombre d'occurrences sur la période. */
  readonly count: number;
  /** `true` si le compte atteint le seuil d'alerte (`D8`). */
  readonly isFrequent: boolean;
}

/**
 * Rapport hebdomadaire des anomalies — `SEC-04`, `D8`.
 *
 * La période est une fenêtre **glissante** de sept jours, terminée par le
 * jour d'affaires courant.
 */
export interface AuditAnomalyReport {
  /** Date civile de début de la fenêtre (`AAAA-MM-JJ`). */
  readonly startCivil: string;
  /** Date civile de fin de la fenêtre (`AAAA-MM-JJ`). */
  readonly endCivil: string;
  /** Seuil d'alerte appliqué (nombre d'occurrences). */
  readonly threshold: number;
  /** Écarts de caisse de la période. */
  readonly cashDifferences: readonly CashDifferenceAnomaly[];
  /** Annulations par caissier (`CANCEL_SALE`, `VOID_ITEM`). */
  readonly cancellations: readonly UserAnomalyCount[];
  /** Remises excessives par caissier (`OVERRIDE_DISCOUNT`). */
  readonly excessiveDiscounts: readonly UserAnomalyCount[];
}

/**
 * Résultat d'un **export CSV** — `FCT-804`, `D9`.
 *
 * Le contenu est produit **côté serveur** : le client ne fait que le
 * télécharger (`D9`).
 */
export interface CsvExportResult {
  /** `true` si l'export a été produit. */
  readonly ok: boolean;
  /** Code d'erreur applicatif (`null` si l'export a réussi). */
  readonly code: CsvExportErrorCode | null;
  /** Nom du fichier téléchargé (`null` si l'export a échoué). */
  readonly filename: string | null;
  /** Contenu du fichier CSV (`null` si l'export a échoué). */
  readonly content: string | null;
}

/** Code d'erreur d'un export CSV. */
export type CsvExportErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise. */
  | "forbidden"
  /** L'export n'a pas pu être produit. */
  | "unavailable";
