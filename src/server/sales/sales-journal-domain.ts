/**
 * Domaine **pur** du **journal des ventes** — `FCT-312`, `FCT-311`,
 * décisions `D1`→`D10` de l'architecte.
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - le **vocabulaire** du journal (statuts de vente, modes de paiement) ;
 * - la **lecture de l'état de filtration** dans l'URL ;
 * - la **pagination** (bornes de la page demandée) ;
 * - la **construction des URL** (journal, vue d'impression).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ni à
 * `next-intl` : il est donc importable par un composant client, par un Server
 * Component et par un test unitaire, sans effet de bord.
 *
 * ## L'état des filtres vit dans **l'URL**
 *
 * La consultation est **partageable** et **rechargeable** : les filtres sont
 * lus dans les paramètres d'URL, validés ici, puis appliqués **en base** par
 * le serveur (`FCT-312`). Le même état produit l'URL de la vue d'impression :
 * l'imprimé porte donc **exactement** les filtres affichés à l'écran.
 *
 * ## Les montants ne sont jamais des `Float` (`RG-014`, `RG-029`)
 *
 * Les montants circulent en **chaîne décimale exacte** (`"15000.00"`) :
 * l'affichage passe par `formatFCFA()` et l'export par `formatCsvAmount()`.
 * Aucun arrondi n'est appliqué ici.
 */

/**
 * Taille de page du journal des ventes.
 *
 * Vingt ventes par page : le journal est une **liste de consultation**, et
 * chaque ligne doit rester lisible sans défilement horizontal excessif.
 */
export const SALES_JOURNAL_PAGE_SIZE = 20;

/**
 * Nombre maximal de ventes **exportées** — garde-fou mémoire.
 *
 * Un rapport CSV est chargé **en mémoire** (il est ensuite téléchargé par le
 * client) : la lecture est donc bornée. La borne est très largement
 * supérieure au volume d'un journal de boutique sur une semaine.
 */
export const SALES_JOURNAL_EXPORT_LIMIT = 10_000;

/**
 * Nombre maximal de ventes **imprimées**.
 *
 * La vue d'impression est un document : une liasse de plusieurs centaines de
 * lignes n'est plus lisible. Au-delà, la page l'annonce et invite à resserrer
 * les filtres.
 */
export const SALES_JOURNAL_PRINT_LIMIT = 500;

/**
 * Statuts proposés par le filtre « statut » du journal.
 *
 * Les quatre statuts de `TicketStatus` (§12) sont proposés : une vente
 * **annulée** fait partie de l'historique d'une boutique et doit pouvoir être
 * isolée. Les trois statuts cités par le cahier des charges — encaissée,
 * remboursée, suspendue — sont donc accompagnée de l'annulation.
 */
export const SALES_JOURNAL_STATUSES = [
  "PAID",
  "REFUNDED",
  "OPEN",
  "CANCELLED",
] as const;

/** Statut de vente filtrable — `TicketStatus`. */
export type SalesJournalStatus = (typeof SALES_JOURNAL_STATUSES)[number];

/**
 * Modes de paiement proposés par le filtre « mode de paiement ».
 *
 * Les cinq modes de `PaymentMethod` (§12) sont proposés : le paiement
 * fractionné (`SPLIT`) est un mode à part entière — il porte plusieurs
 * encaissements, dont le détail est lu dans la fiche de la vente.
 */
export const SALES_JOURNAL_PAYMENT_METHODS = [
  "CASH",
  "MOMO",
  "ORANGE_MONEY",
  "CREDIT",
  "SPLIT",
] as const;

/** Mode de paiement filtrable — `PaymentMethod`. */
export type SalesJournalPaymentMethod =
  (typeof SALES_JOURNAL_PAYMENT_METHODS)[number];

/** Liste des statuts, widened pour la validation. */
const STATUS_VALUES: readonly string[] = SALES_JOURNAL_STATUSES;

/** Liste des modes de paiement, élargie pour la validation. */
const PAYMENT_METHOD_VALUES: readonly string[] =
  SALES_JOURNAL_PAYMENT_METHODS;

/**
 * Indique si une valeur est un **statut** de vente connu.
 *
 * @param value Valeur brute lue dans l'URL.
 * @returns `true` si la valeur est un statut connu.
 */
export function isSalesJournalStatus(
  value: string,
): value is SalesJournalStatus {
  return STATUS_VALUES.includes(value);
}

/**
 * Indique si une valeur est un **mode de paiement** connu.
 *
 * @param value Valeur brute lue dans l'URL.
 * @returns `true` si la valeur est un mode connu.
 */
export function isSalesJournalPaymentMethod(
  value: string,
): value is SalesJournalPaymentMethod {
  return PAYMENT_METHOD_VALUES.includes(value);
}

/**
 * Correspondance statut de vente → **clé de traduction** (namespace
 * `pos.report.sales`).
 *
 * La correspondance est **unique** : le statut affiché par l'écran, celui
 * du CSV et celui de la vue d'impression proviennent de la **même** clé — le
 * journal ne parle donc jamais de la même vente avec deux mots différents.
 */
const SALES_JOURNAL_STATUS_LABEL_KEYS = {
  /** Vente encaissée. */
  PAID: "statuses.paid",
  /** Vente remboursée. */
  REFUNDED: "statuses.refunded",
  /** Ticket suspendu. */
  OPEN: "statuses.suspended",
  /** Vente annulée. */
  CANCELLED: "statuses.cancelled",
} as const;

/**
 * Correspondance mode de paiement → **clé de traduction** (namespace
 * `pos.report.sales`).
 *
 * La clé « none » couvre le ticket suspendu : tant qu'il n'est pas encaissé,
 * il ne porte **aucun** mode de paiement (`CDC v2.9`).
 */
const SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS = {
  /** Espèces. */
  CASH: "methods.cash",
  /** MTN MoMo. */
  MOMO: "methods.momo",
  /** Orange Money. */
  ORANGE_MONEY: "methods.orange",
  /** Crédit. */
  CREDIT: "methods.credit",
  /** Paiement fractionné. */
  SPLIT: "methods.split",
  /** Aucun mode de paiement (ticket suspendu). */
  NONE: "methods.none",
} as const;

/** Clé de traduction du statut d'une vente. */
export type SalesJournalStatusLabelKey =
  (typeof SALES_JOURNAL_STATUS_LABEL_KEYS)[keyof typeof SALES_JOURNAL_STATUS_LABEL_KEYS];

/** Clé de traduction du mode de paiement d'une vente. */
export type SalesJournalPaymentMethodLabelKey =
  (typeof SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS)[keyof typeof SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS];

/**
 * Clé de traduction du **statut** d'une vente.
 *
 * @param status Statut brut (`TicketStatus`).
 * @returns La clé de traduction, relative au namespace `pos.report.sales`.
 */
export function salesJournalStatusLabelKey(
  status: string,
): SalesJournalStatusLabelKey {
  switch (status) {
    case "PAID":
      return SALES_JOURNAL_STATUS_LABEL_KEYS.PAID;
    case "REFUNDED":
      return SALES_JOURNAL_STATUS_LABEL_KEYS.REFUNDED;
    case "OPEN":
      return SALES_JOURNAL_STATUS_LABEL_KEYS.OPEN;
    default:
      return SALES_JOURNAL_STATUS_LABEL_KEYS.CANCELLED;
  }
}

/**
 * Clé de traduction du **mode de paiement** d'une vente.
 *
 * @param method Mode brut (`PaymentMethod`), `null` pour un ticket suspendu.
 * @returns La clé de traduction, relative au namespace `pos.report.sales`.
 */
export function salesJournalPaymentMethodLabelKey(
  method: string | null,
): SalesJournalPaymentMethodLabelKey {
  switch (method) {
    case "CASH":
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.CASH;
    case "MOMO":
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.MOMO;
    case "ORANGE_MONEY":
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.ORANGE_MONEY;
    case "CREDIT":
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.CREDIT;
    case "SPLIT":
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.SPLIT;
    default:
      return SALES_JOURNAL_PAYMENT_METHOD_LABEL_KEYS.NONE;
  }
}

/**
 * Filtres du journal des ventes — `FCT-312`.
 *
 * Les six filtres sont **cumulables** et appliqués **côté serveur** : l'URL
 * ne porte que des identifiants internes, des valeurs d'énumération et des
 * dates — ni PIN, ni mot de passe, ni donnée d'authentification.
 */
export interface SalesJournalFilters {
  /** Date civile de début (`AAAA-MM-JJ`), incluse — `null` : aucune borne. */
  readonly from: string | null;
  /** Date civile de fin (`AAAA-MM-JJ`), incluse — `null` : aucune borne. */
  readonly to: string | null;
  /** Caisse filtrée (`null` : toutes). */
  readonly registerId: string | null;
  /** Caissier filtré (`null` : tous). */
  readonly cashierId: string | null;
  /** Mode de paiement filtré (`null` : tous). */
  readonly paymentMethod: SalesJournalPaymentMethod | null;
  /** Client filtré (`null` : tous). */
  readonly customerId: string | null;
  /** Statut filtré (`null` : tous). */
  readonly status: SalesJournalStatus | null;
}

/**
 * État de consultation du journal — filtres **et** page.
 */
export interface SalesJournalQueryState extends SalesJournalFilters {
  /** Page demandée (1-based). */
  readonly page: number;
}

/**
 * Lit la première valeur d'un paramètre d'URL.
 *
 * @param value Valeur brute du paramètre.
 * @returns La première valeur, ou `null`.
 */
function firstValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

/**
 * Lit une valeur **textuelle** bornée dans un paramètre d'URL.
 *
 * @param params Paramètres de la requête.
 * @param name Nom du paramètre.
 * @param maxLength Longueur maximale conservée.
 * @returns La valeur normalisée, ou `null`.
 */
function readText(
  params: Readonly<Record<string, string | string[] | undefined>>,
  name: string,
  maxLength: number,
): string | null {
  const raw = (firstValue(params[name]) ?? "").trim();

  return raw.length === 0 ? null : raw.slice(0, maxLength);
}

/**
 * Indique si une valeur est une **date civile** lisible.
 *
 * @param value Valeur brute.
 * @returns `true` si la valeur est au format `AAAA-MM-JJ`.
 */
function isCivilDate(value: string | null): value is string {
  return value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Interprète les paramètres d'URL du journal des ventes — `FCT-312`.
 *
 * ## Les bornes sont **inclusives** et **ordonnées**
 *
 * `from` et `to` sont des **dates civiles** : la borne de fin couvre
 * l'instant entier de la journée (`[00 h 00, 24 h 00[` heure camerounaise).
 * Si les bornes sont inversées, elles sont **remises dans l'ordre** : une
 * saisie inversée ne doit pas produire une liste vide silencieuse.
 *
 * ## Les énumérations sont **validées**
 *
 * Un statut ou un mode de paiement inconnu est **ignoré** : l'URL reste
 * partageable, et la requête ne porte jamais une valeur étrangère au
 * vocabulaire de la base.
 *
 * @param searchParams Paramètres de la requête.
 * @returns L'état de consultation correspondant.
 */
export function parseSalesJournalQuery(
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
): SalesJournalQueryState {
  const rawFrom = readText(searchParams, "from", 10);
  const rawTo = readText(searchParams, "to", 10);

  const from = isCivilDate(rawFrom) ? rawFrom : null;
  const to = isCivilDate(rawTo) ? rawTo : null;

  const [boundedFrom, boundedTo] =
    from !== null && to !== null && from > to ? [to, from] : [from, to];

  const rawPayment = readText(searchParams, "payment", 20);
  const rawStatus = readText(searchParams, "status", 20);

  const rawPage = firstValue(searchParams["page"]) ?? "";
  const parsedPage = Number.parseInt(rawPage, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return {
    from: boundedFrom,
    to: boundedTo,
    registerId: readText(searchParams, "register", 64),
    cashierId: readText(searchParams, "cashier", 64),
    paymentMethod:
      rawPayment !== null && isSalesJournalPaymentMethod(rawPayment)
        ? rawPayment
        : null,
    customerId: readText(searchParams, "customer", 64),
    status: rawStatus !== null && isSalesJournalStatus(rawStatus) ? rawStatus : null,
    page,
  };
}

/**
 * Construit les paramètres d'URL d'un état de consultation.
 *
 * Les paramètres **par défaut** ne sont pas écrits : une URL sans filtre
 * reste lisible et partageable telle quelle.
 *
 * @param state État de consultation.
 * @returns Les paramètres d'URL.
 */
function toSearchParams(state: SalesJournalQueryState): URLSearchParams {
  const params = new URLSearchParams();

  if (state.from !== null) {
    params.set("from", state.from);
  }

  if (state.to !== null) {
    params.set("to", state.to);
  }

  if (state.registerId !== null) {
    params.set("register", state.registerId);
  }

  if (state.cashierId !== null) {
    params.set("cashier", state.cashierId);
  }

  if (state.paymentMethod !== null) {
    params.set("payment", state.paymentMethod);
  }

  if (state.customerId !== null) {
    params.set("customer", state.customerId);
  }

  if (state.status !== null) {
    params.set("status", state.status);
  }

  if (state.page > 1) {
    params.set("page", String(state.page));
  }

  return params;
}

/**
 * Construit l'URL du **journal des ventes** pour un état de consultation.
 *
 * @param state État de consultation.
 * @returns L'URL correspondante.
 */
export function buildSalesJournalHref(state: SalesJournalQueryState): string {
  const query = toSearchParams(state).toString();

  return query.length > 0 ? `/reports/sales?${query}` : "/reports/sales";
}

/**
 * Construit l'URL de la **vue d'impression** du journal des ventes.
 *
 * La vue d'impression porte **les mêmes filtres** que l'écran : l'imprimé
 * montre donc exactement ce que le lecteur vient de consulter. La pagination
 * n'y figure pas : le document porte le journal **complet** filtré.
 *
 * @param state État de consultation.
 * @returns L'URL correspondante.
 */
export function buildSalesJournalPrintHref(
  state: SalesJournalQueryState,
): string {
  const query = toSearchParams({ ...state, page: 1 }).toString();

  return query.length > 0
    ? `/reports/sales/print?${query}`
    : "/reports/sales/print";
}

/**
 * Ligne du **journal des ventes** — sérialisable.
 *
 * ## Les montants circulent en **chaîne décimale exacte**
 *
 * Les montants lus en `Decimal @db.Decimal(12, 2)` (`RG-014`) sont
 * sérialisés en chaîne (`"1250.00"`), que l'interface formate avec
 * `formatFCFA()` (`RG-029`).
 */
export interface SalesJournalRow {
  /** Identifiant de la vente (`Sale.id`). */
  readonly id: string;
  /** Numéro de ticket (`REC-…` ou `SUSP-…`). */
  readonly invoiceNo: string;
  /** Instant de référence de la vente — ISO 8601. */
  readonly occurredAt: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Nom du client (`null` si la vente n'est rattachée à aucun client). */
  readonly customerName: string | null;
  /** Montant total de la vente — chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Remise de ticket — chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Mode de paiement (`null` tant que le ticket est suspendu). */
  readonly paymentMethod: string | null;
  /** Statut de la vente (`TicketStatus`). */
  readonly status: string;
  /** Nombre de lignes de la vente. */
  readonly itemCount: number;
}

/**
 * Client proposé par le filtre « client » du journal.
 */
export interface SalesJournalCustomerOption {
  /** Identifiant du client. */
  readonly id: string;
  /** Nom affiché du client — **tel que stocké** (`I18N-04`). */
  readonly name: string;
}

/**
 * Page du journal des ventes servie à l'écran.
 */
export interface SalesJournalPage {
  /** Ventes de la page demandée. */
  readonly items: readonly SalesJournalRow[];
  /** Nombre total de ventes correspondant aux filtres. */
  readonly total: number;
  /** Page courante (1-based, bornée). */
  readonly page: number;
  /** Taille de page. */
  readonly pageSize: number;
  /** Nombre total de pages. */
  readonly pageCount: number;
}

/**
 * Ligne de vente de la **fiche** d'une vente — sérialisable.
 */
export interface SalesJournalItemLine {
  /** Nom du produit — **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Quantité — chaîne décimale exacte. */
  readonly quantity: string;
  /** Prix unitaire appliqué — chaîne décimale exacte. */
  readonly unitPrice: string;
  /** Remise de ligne — chaîne décimale exacte. */
  readonly discount: string;
  /** Total de la ligne — chaîne décimale exacte. */
  readonly totalPrice: string;
  /** `true` si le **prix de gros** a été appliqué (`RG-008`). */
  readonly isWholesale: boolean;
}

/**
 * Encaissement porté par une vente — sérialisable.
 */
export interface SalesJournalPaymentLine {
  /** Mode de paiement. */
  readonly method: string;
  /** Montant encaissé — chaîne décimale exacte. */
  readonly amount: string;
  /** Référence de la transaction (mobile money), `null` si absente. */
  readonly reference: string | null;
}

/**
 * Fiche d'une vente du journal — sérialisable, **en lecture seule**.
 */
export interface SalesJournalDetail {
  /** Identifiant de la vente. */
  readonly id: string;
  /** Numéro de ticket. */
  readonly invoiceNo: string;
  /** Instant de référence de la vente — ISO 8601. */
  readonly occurredAt: string;
  /** Statut de la vente. */
  readonly status: string;
  /** Sous-total avant remise de ticket — chaîne décimale exacte. */
  readonly subTotal: string;
  /** Remise de ticket — chaîne décimale exacte. */
  readonly discountAmount: string;
  /** Montant total — chaîne décimale exacte. */
  readonly totalAmount: string;
  /** Montant reçu — chaîne décimale exacte. */
  readonly amountTendered: string;
  /** Monnaie rendue — chaîne décimale exacte. */
  readonly changeGiven: string;
  /** Mode de paiement (`null` tant que le ticket est suspendu). */
  readonly paymentMethod: string | null;
  /** Points de fidélité gagnés. */
  readonly loyaltyPointsEarned: number;
  /** Points de fidélité consommés. */
  readonly loyaltyPointsRedeemed: number;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Nom du client (`null` si la vente n'est rattachée à aucun client). */
  readonly customerName: string | null;
  /** Téléphone du client (`null` si la vente n'est rattachée à aucun client). */
  readonly customerPhone: string | null;
  /** Lignes de la vente. */
  readonly items: readonly SalesJournalItemLine[];
  /** Encaissements de la vente. */
  readonly payments: readonly SalesJournalPaymentLine[];
}

/**
 * Bornes de la **page** demandée — `FCT-312`.
 */
export interface SalesJournalPageBounds {
  /** Page courante (1-based, bornée au nombre de pages). */
  readonly page: number;
  /** Nombre total de pages (au moins 1). */
  readonly pageCount: number;
  /** Nombre de lignes à sauter. */
  readonly offset: number;
  /** Nombre de lignes à lire. */
  readonly limit: number;
}

/**
 * Calcule les bornes de la page demandée — `FCT-312`.
 *
 * La page est **bornée** au nombre de pages disponibles : demander la page
 * 999 d'un journal de trois pages renvoie la **dernière** page, et non une
 * page vide — un lien périmé ne doit pas laisser l'écran vide.
 *
 * @param total Nombre total de ventes correspondant aux filtres.
 * @param page Page demandée (1-based).
 * @param pageSize Taille de page.
 * @returns Les bornes de la page.
 */
export function paginateSalesJournal(
  total: number,
  page: number,
  pageSize: number = SALES_JOURNAL_PAGE_SIZE,
): SalesJournalPageBounds {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeSize = Math.max(1, Math.trunc(pageSize));
  const pageCount = Math.max(1, Math.ceil(safeTotal / safeSize));
  const requested = Math.max(1, Math.trunc(page));
  const bounded = Math.min(requested, pageCount);

  return {
    page: bounded,
    pageCount,
    offset: (bounded - 1) * safeSize,
    limit: safeSize,
  };
}
