/**
 * Domaine **pur** du module **caisse** (shifts) — `FCT-201`…`FCT-205`,
 * `RG-020`…`RG-024`, `SEC-03`, `AD-10`…`AD-16`.
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - le **vocabulaire** du module (types de mouvement de caisse, actions
 *   d'audit, codes d'erreur) ;
 * - les **règles de saisie** (montants, motifs, note de clôture), vérifiables
 *   sans base de données ;
 * - les **types de vue** échangés entre le serveur et le client (sérialisables :
 *   montants en chaîne décimale exacte, dates en ISO 8601) ;
 * - l'**outil de construction CSV** du Rapport Z (`AD-14`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est donc importable par un composant client, par un Server Component et
 * par un test unitaire, sans effet de bord.
 *
 * ## Les montants ne sont jamais des `Float` (`AD-13`, `RG-014`)
 *
 * Un montant saisi est une **chaîne décimale exacte** (`"15000.00"`), jamais
 * un nombre flottant : la saisie passe par {@link import("./money-input").parseMoneyInput},
 * qui refuse toute précision supérieure à deux décimales. L'affichage passe
 * par `formatFCFA()` (`RG-029`).
 *
 * ## Le **Blind Close** ne transparaît pas ici (`AD-10`, `RG-021`, `SEC-03`)
 *
 * Aucun type de ce module ne comporte de champ `expectedCash` ou
 * `cashDifference` destiné au caissier : le type de vue du shift ouvert ne
 * contient que l'identité du shift, le fond déclaré et les mouvements de
 * caisse. Les montants attendus et les écarts n'existent que côté serveur
 * (`src/server/cash/`) et ne sont affichés qu'à l'`Admin`, dans le Rapport Z.
 */

/**
 * Type de mouvement de caisse — `ShiftCashMovement.type` (§12).
 *
 * Le type `REFUND` a été ajouté par le CDC v2.19 : il porte la **sortie**
 * d'espèces consécutive à un remboursement de vente (`FCT-408`).
 */
export type CashMovementType = "PAY_IN" | "PAY_OUT" | "REFUND";

/**
 * Actions de journalisation du module caisse — `SEC-01`, `AD-12`.
 *
 * Le vocabulaire est **figé** : ces chaînes constituent le journal d'audit et
 * ne sont jamais construites dynamiquement.
 */
export const SHIFT_AUDIT_ACTIONS = {
  /** Ouverture d'un shift (ouverture manuelle du tiroir). */
  SHIFT_OPEN: "SHIFT_OPEN",
  /** Clôture d'un shift (fermeture à l'aveugle). */
  SHIFT_CLOSE: "SHIFT_CLOSE",
  /** Apport de fonds en espèces (`PAY_IN`). */
  CASH_PAY_IN: "CASH_PAY_IN",
  /** Retrait de fonds en espèces (`PAY_OUT`). */
  CASH_PAY_OUT: "CASH_PAY_OUT",
  /** Écart de caisse constaté à la clôture (`RG-023`). */
  CASH_DIFFERENCE: "CASH_DIFFERENCE",
} as const;

/** Action de journalisation du module caisse. */
export type ShiftAuditAction =
  (typeof SHIFT_AUDIT_ACTIONS)[keyof typeof SHIFT_AUDIT_ACTIONS];

/**
 * Actions de journalisation du **référentiel des caisses** — `FCT-209`,
 * `SEC-01`.
 *
 * ## Vocabulaire ouvert `<DOMAINE>_<ACTION>` (CDC v2.12)
 *
 * La famille `REGISTER_*` est **distincte** de la famille `SHIFT_*` : une
 * action de gestion d'une caisse (création, renommage, activation) n'est
 * pas un mouvement de caisse. Le vocabulaire est **figé** : ces chaînes
 * constituent le journal d'audit et ne sont jamais construites dynamiquement.
 */
export const REGISTER_AUDIT_ACTIONS = {
  /** Création d'une caisse (`FCT-209`, CDC v2.33). */
  REGISTER_CREATED: "REGISTER_CREATED",
  /** Renommage d'une caisse (`FCT-209`, CDC v2.33). */
  REGISTER_RENAMED: "REGISTER_RENAMED",
  /** Désactivation d'une caisse (`FCT-207`, `FCT-209`). */
  REGISTER_DEACTIVATED: "REGISTER_DEACTIVATED",
  /** Réactivation d'une caisse (`FCT-207`, `FCT-209`). */
  REGISTER_REACTIVATED: "REGISTER_REACTIVATED",
} as const;

/** Action de journalisation du référentiel des caisses. */
export type RegisterAuditAction =
  (typeof REGISTER_AUDIT_ACTIONS)[keyof typeof REGISTER_AUDIT_ACTIONS];

/**
 * Codes d'erreur du module caisse.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (message attendu par le caissier) et ne contiennent jamais de clé
 * étrangère, de trace SQL ni de donnée de clôture (`expectedCash`,
 * `cashDifference`).
 */
export type ShiftErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise. */
  | "forbidden"
  /** Refus protocole : l'action a été bloquée par le middleware. */
  | "access-denied"
  /** La ressource visée (caisse, shift) n'existe pas. */
  | "not-found"
  /** La caisse visée n'existe pas. */
  | "register-not-found"
  /** La caisse visée est désactivée : ni ouverture de shift, ni écriture. */
  | "register-disabled"
  /** Le nom de la caisse est vide. */
  | "register-name-required"
  /** Le nom de la caisse est déjà pris (unicité du nom). */
  | "register-name-taken"
  /** L'état demandé est déjà celui de la caisse. */
  | "register-state-unchanged"
  /** La caisse porte un shift ouvert : elle ne peut pas être désactivée. */
  | "register-has-open-shift"
  /** Un shift est déjà ouvert sur cette caisse (`AD-15`). */
  | "shift-already-open"
  /**
   * Le caissier porte **déjà** un shift ouvert sur une autre caisse :
   * il doit le clôturer avant d'en ouvrir un autre — un caissier
   * n'encaisse que sur **un** poste à la fois (poste de travail mobile).
   */
  | "cashier-shift-already-open"
  /** Le shift visé est déjà clôturé (`AD-15`). */
  | "shift-already-closed"
  /** Le montant saisi est invalide (vide, négatif, illisible). */
  | "invalid-amount"
  /** Le motif du mouvement de caisse est obligatoire (`RG-024`). */
  | "reason-required"
  /** La note de clôture est obligatoire (`RG-023`). */
  | "note-required"
  /** Échec inattendu. */
  | "unknown";

/**
 * Résultat d'une opération du module caisse.
 *
 * ## Aucune donnée de clôture ne transite par ce type (`AD-10`)
 *
 * Le type ne comporte **ni** `expectedCash` **ni** `cashDifference` : la
 * réponse d'une Server Action de clôture ne peut donc pas, par construction,
 * révéler le montant attendu ou l'écart au caissier (`RG-021`, `SEC-03`).
 */
export interface ShiftActionResult {
  /** `true` si l'opération a réussi. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: ShiftErrorCode | null;
  /** Identifiant du shift concerné, lorsqu'il est connu. */
  readonly shiftId: string | null;
}

/**
 * Convertit le **type brut** d'un mouvement de caisse en type connu.
 *
 * Le champ `ShiftCashMovement.type` est une chaîne libre (§12) : le
 * mouvement de remboursement y porte `REFUND` (`CDC v2.19`). Un type
 * inconnu est traité comme un **Pay-In** : le mouvement reste lisible, et
 * l'écran n'affiche jamais un type qu'il ne sait pas nommer.
 *
 * @param raw Type brut lu en base.
 * @returns Le type de mouvement connu.
 */
export function toCashMovementType(raw: string): CashMovementType {
  if (raw === "PAY_OUT" || raw === "REFUND") {
    return raw;
  }

  return "PAY_IN";
}

/**
 * Coupures rapides proposées sur le pavé tactile — `FCT-201`, `FCT-402`.
 *
 * Ces denominations sont les **coupures usuelles** de la monnaie
 * observable : elles permettent de composer un fond de caisse ou un montant
 * reçu en quelques touches, sans clavier physique (`NFR-07`).
 */
export const QUICK_DENOMINATIONS: readonly number[] = [
  500, 1_000, 2_000, 5_000, 10_000,
];

/** Longueur minimale du motif d'un mouvement de caisse (`RG-024`). */
export const CASH_REASON_MIN_LENGTH = 3;

/** Longueur minimale de la note de clôture (`RG-023`). */
export const CLOSING_NOTE_MIN_LENGTH = 3;

/**
 * Résultat de la validation d'un montant saisi.
 */
export type AmountValidation =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly code: ShiftErrorCode };

/**
 * Valide le **fond de caisse** saisi à l'ouverture — `FCT-201`, `RG-020`.
 *
 * Le fond est **obligatoire** : il ne peut être ni vide, ni négatif. La
 * valeur nulle est acceptée (caisse ouverte sans espèces) : c'est un choix
 * explicite du caissier, pas une omission.
 *
 * @param raw Valeur saisie (chiffres, virgule ou point décimal).
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateStartingCash(raw: string): AmountValidation {
  const parsed = parseShiftAmount(raw);

  if (parsed === null) {
    return { ok: false, code: "invalid-amount" };
  }

  return { ok: true, value: parsed };
}

/**
 * Valide le **montant** d'un mouvement de caisse (Pay-In / Pay-Out) —
 * `FCT-202`, `RG-024`.
 *
 * Le montant doit être **strictement positif** : un Pay-Out de `0 FCFA` ne
 * serait pas un mouvement de caisse, et un Pay-In de `0 FCFA` fausserait la
 * lecture des mouvements.
 *
 * @param raw Valeur saisie.
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateMovementAmount(raw: string): AmountValidation {
  const parsed = parseShiftAmount(raw);

  if (parsed === null || isZeroAmount(parsed)) {
    return { ok: false, code: "invalid-amount" };
  }

  return { ok: true, value: parsed };
}

/**
 * Indique si un montant normalisé vaut zéro.
 *
 * @param value Montant normalisé (`"0.00"`, `"15000.00"`…).
 * @returns `true` si le montant est nul.
 */
function isZeroAmount(value: string): boolean {
  return /^0+(?:\.0{1,2})?$/.test(value);
}

/**
 * Valide le **motif** d'un mouvement de caisse — `FCT-202`, `RG-024`.
 *
 * Le motif est **obligatoire** : sans lui, un Pay-Out serait un retrait de
 * fonds non justifié, et le Rapport Z ne pourrait pas expliquer la
 * différence entre le fond et la trésorerie (`RG-024`).
 *
 * @param raw Valeur saisie.
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateCashReason(raw: string): AmountValidation {
  const trimmed = raw.trim();

  if (trimmed.length < CASH_REASON_MIN_LENGTH) {
    return { ok: false, code: "reason-required" };
  }

  return { ok: true, value: trimmed };
}

/**
 * Valide la **note de clôture** — `RG-023`, `SEC-03`.
 *
 * La note est exigée à **chaque** clôture (et donc a fortiori lorsqu'un écart
 * est constaté) : une clôture dont le comportement dépendrait de l'existence
 * d'un écart fournirait un oracle permettant de tester des montants comptés
 * jusqu'à retrouver le montant attendu — c'est-à-dire de contourner le Blind
 * Close (`RG-021`). Une clôture se comporte donc **toujours** de la même
 * façon : un montant et une note, puis plus rien.
 *
 * @param raw Valeur saisie.
 * @returns La valeur normalisée, ou le code d'erreur.
 */
export function validateClosingNote(raw: string): AmountValidation {
  const trimmed = raw.trim();

  if (trimmed.length < CLOSING_NOTE_MIN_LENGTH) {
    return { ok: false, code: "note-required" };
  }

  return { ok: true, value: trimmed };
}

/**
 * Normalise un montant saisi en **chaîne décimale exacte**.
 *
 * La saisie est bornée à deux décimales (format de la base, `Decimal(12, 2)`)
 * et n'accepte ni signe, ni séparateur de milliers : le pavé tactile ne
 * produit que des chiffres.
 *
 * @param raw Valeur saisie.
 * @returns La valeur normalisée (`"15000.00"`), ou `null` si la saisie est
 *          illisible.
 */
function parseShiftAmount(raw: string): string | null {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const normalized = trimmed.replace(",", ".");

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [integerPart, fractionPart] = normalized.split(".");
  const fraction = (fractionPart ?? "").padEnd(2, "0").slice(0, 2);

  return `${integerPart ?? "0"}.${fraction}`;
}

/**
 * Convertit un montant décimal en **suite de chiffres** pour le pavé tactile.
 *
 * Le pavé ne comporte ni virgule ni point : la saisie est une suite de
 * chiffres entiers. Un fond de caisse proposé par défaut (reprise du shift
 * précédent) est donc ramené à sa partie entière.
 *
 * @param value Montant décimal (`"10000.00"`).
 * @returns La suite de chiffres (`"10000"`).
 */
export function toKeypadDigits(value: string): string {
  const [integerPart] = value.split(".");

  return integerPart !== undefined && /^\d+$/.test(integerPart)
    ? integerPart
    : "";
}

/**
 * Compose un montant à partir de la saisie courante et d'une coupure rapide.
 *
 * Les coupures rapides sont **additives** : le caissier compose le fond de
 * caisse comme il compte les billets (`5 000` puis `2 000` puis `1 000`).
 *
 * @param current Saisie courante (chiffres).
 * @param denomination Coupure rapide à ajouter.
 * @returns La nouvelle saisie (chiffres).
 */
export function addDenomination(current: string, denomination: number): string {
  const base = /^\d*$/.test(current) ? current : "";
  const total = Number.parseInt(base === "" ? "0" : base, 10) + denomination;

  return String(total);
}

/**
 * Filtres de l'historique des shifts — `FCT-205`.
 */
export interface ShiftHistoryFilters {
  /** Caisse filtrée (`null` = toutes). */
  readonly registerId: string | null;
  /** Caissier filtré (`null` = tous). */
  readonly cashierId: string | null;
  /** Date de début (`YYYY-MM-DD`, `null` = aucune borne). */
  readonly from: string | null;
  /** Date de fin (`YYYY-MM-DD`, `null` = aucune borne). */
  readonly to: string | null;
}

/**
 * Lit les filtres d'historique dans les paramètres d'URL.
 *
 * Les paramètres sont **purement syntaxiques** : ils sont validés ici, puis
 * appliqués **en base** par le serveur (`FCT-205`).
 *
 * @param params Paramètres de requête.
 * @returns Les filtres normalisés.
 */
export function parseShiftHistoryFilters(
  params: Readonly<Record<string, string | string[] | undefined>>,
): ShiftHistoryFilters {
  const read = (name: string): string | null => {
    const value = params[name];
    const raw = Array.isArray(value) ? value[0] : value;

    if (typeof raw !== "string") {
      return null;
    }

    const trimmed = raw.trim();

    return trimmed.length === 0 ? null : trimmed;
  };

  const isDate = (value: string | null): value is string =>
    value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value);

  const from = read("from");
  const to = read("to");

  return {
    registerId: read("register"),
    cashierId: read("cashier"),
    from: isDate(from) ? from : null,
    to: isDate(to) ? to : null,
  };
}

/**
 * Caisse affichée dans l'écran de caisse — sérialisable.
 */
export interface RegisterView {
  /** Identifiant de la caisse. */
  readonly id: string;
  /** Nom de la caisse. */
  readonly name: string;
  /** `true` si un shift est ouvert sur cette caisse (`AD-15`). */
  readonly hasOpenShift: boolean;
  /** `true` si la caisse est active (désactivable, jamais supprimable — CDC v2.33, FCT-207). */
  readonly isActive: boolean;
}

/**
 * Caisse courante du caissier — affichée dans l'en-tête de l'application
 * (`FCT-201`, CDC v2.33) : le caissier sait **où** il encaisse.
 */
export interface CurrentRegisterView {
  /** Identifiant de la caisse. */
  readonly registerId: string;
  /** Nom de la caisse. */
  readonly registerName: string;
}

/**
 * Mouvement de caisse affiché dans l'écran de caisse — sérialisable.
 */
export interface CashMovementView {
  /** Identifiant du mouvement. */
  readonly id: string;
  /** Type du mouvement. */
  readonly type: CashMovementType;
  /** Montant, en chaîne décimale exacte. */
  readonly amount: string;
  /** Motif saisi. */
  readonly reason: string;
  /** Horodatage ISO 8601. */
  readonly createdAt: string;
}

/**
 * Shift ouvert affiché dans l'écran de caisse — sérialisable.
 *
 * ## Aucune donnée de clôture ici (`AD-10`)
 *
 * Le type ne contient **ni** montant attendu **ni** écart : le composant
 * client qui reçoit cette vue ne peut donc pas afficher ce que le caissier ne
 * doit pas voir (`RG-021`).
 */
export interface OpenShiftView {
  /** Identifiant du shift. */
  readonly id: string;
  /** Identifiant de la caisse. */
  readonly registerId: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Identifiant du caissier ayant ouvert le shift. */
  readonly cashierId: string;
  /** Nom du caissier ayant ouvert le shift. */
  readonly cashierName: string;
  /** Ouverture — horodatage ISO 8601. */
  readonly openedAt: string;
  /** Fond de caisse déclaré — chaîne décimale exacte. */
  readonly startingCash: string;
  /** Mouvements de caisse du shift. */
  readonly movements: readonly CashMovementView[];
}

/**
 * Ligne d'historique des shifts — sérialisable.
 */
export interface ShiftSummaryView {
  /** Identifiant du shift. */
  readonly id: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Ouverture — horodatage ISO 8601. */
  readonly openedAt: string;
  /** Clôture — horodatage ISO 8601, `null` si le shift est ouvert. */
  readonly closedAt: string | null;
  /** Nombre de ventes payées du shift. */
  readonly salesCount: number;
  /** Chiffre d'affaires du shift — chaîne décimale exacte. */
  readonly revenue: string;
  /** Écart de caisse — chaîne décimale exacte, `null` si le shift est ouvert. */
  readonly difference: string | null;
}

/**
 * Bloc 1 du Rapport Z — identité du shift (`§13.3`).
 */
export interface ZIdentityBlock {
  /** Nom de la boutique. */
  readonly shopName: string;
  /** Nom de la caisse. */
  readonly registerName: string;
  /** Nom du caissier. */
  readonly cashierName: string;
  /** Identifiant du shift. */
  readonly shiftId: string;
  /** Ouverture — horodatage ISO 8601. */
  readonly openedAt: string;
  /** Clôture — horodatage ISO 8601, `null` si le shift est ouvert. */
  readonly closedAt: string | null;
}

/**
 * Bloc 2 du Rapport Z — chiffre d'affaires (`§13.3`).
 *
 * ## C'est l'agrégat **commercial**
 *
 * Les ventes **remboursées** (`REFUNDED`) sont **exclues** : une vente
 * remboursée n'est pas du chiffre d'affaires (`CDC v2.19`). Lagrégat de
 * **caisse** — qui, lui, compte les ventes remboursées — est porté par le
 * bloc 4.
 */
export interface ZRevenueBlock {
  /** Chiffre d'affaires total — chaîne décimale exacte. */
  readonly total: string;
  /** Nombre de ventes payées. */
  readonly salesCount: number;
  /** Panier moyen — chaîne décimale exacte. */
  readonly averageBasket: string;
}

/**
 * Bloc 2bis du Rapport Z — **remboursements** (`CDC v2.19`).
 *
 * Le bloc est **distinct** du chiffre d'affaires : la vente remboursée en
 * **sort**, mais le remboursement **reste visible** — c'est l'expert qui doit
 * pouvoir lire, dans le Rapport Z, l'argent qui est **sorti** du tiroir.
 */
export interface ZRefundsBlock {
  /** Nombre de remboursements portés par ce shift. */
  readonly count: number;
  /** Total des remboursements en espèces — chaîne décimale exacte. */
  readonly total: string;
}

/**
 * Bloc 3 du Rapport Z — encaissements par mode (`§13.3`).
 */
export interface ZPaymentsBlock {
  /** Espèces — chaîne décimale exacte. */
  readonly cash: string;
  /** MTN MoMo — chaîne décimale exacte. */
  readonly momo: string;
  /** Orange Money — chaîne décimale exacte. */
  readonly orangeMoney: string;
  /** Crédit — chaîne décimale exacte. */
  readonly credit: string;
  /** Total des ventes en paiement fractionné — chaîne décimale exacte. */
  readonly split: string;
  /** Sous-total espèces + MoMo + OM — chaîne décimale exacte. */
  readonly liquidSubtotal: string;
}

/**
 * Bloc 4 du Rapport Z — caisse (`§13.3`).
 */
export interface ZCashboxBlock {
  /** Fond initial — chaîne décimale exacte. */
  readonly startingCash: string;
  /** Montant attendu — chaîne décimale exacte. */
  readonly expectedCash: string;
  /** Montant compté — chaîne décimale exacte, `null` si le shift est ouvert. */
  readonly actualCash: string | null;
  /** Écart — chaîne décimale exacte, `null` si le shift est ouvert. */
  readonly cashDifference: string | null;
}

/**
 * Bloc 5 du Rapport Z — mouvements de caisse (`§13.3`).
 */
export interface ZMovementsBlock {
  readonly entries: readonly CashMovementView[];
}

/**
 * Ligne du bloc 6 du Rapport Z — dettes du shift (`§13.3`).
 */
export interface ZDebtLine {
  /** Identifiant de la vente à crédit. */
  readonly saleId: string;
  /** Numéro de ticket. */
  readonly invoiceNo: string;
  /** Nom du client. */
  readonly customerName: string;
  /** Téléphone du client. */
  readonly customerPhone: string;
  /** Montant de la vente à crédit — chaîne décimale exacte. */
  readonly amount: string;
  /** Encours total du client — chaîne décimale exacte. */
  readonly outstanding: string;
  /** Échéance — horodatage ISO 8601. */
  readonly dueDate: string;
}

/**
 * Bloc 6 du Rapport Z — dettes du shift (`§13.3`).
 */
export interface ZDebtsBlock {
  readonly lines: readonly ZDebtLine[];
  /** Total des ventes à crédit du shift — chaîne décimale exacte. */
  readonly total: string;
}

/**
 * Alerte du bloc 7 du Rapport Z (`§13.3`).
 *
 * L'alerte est **structurée** : sa nature est un code, son libellé est
 * traduit par l'interface (`I18N-01`). Aucun texte utilisateur n'est
 * construit côté serveur.
 */
export interface ZAlert {
  /** Nature de l'alerte. */
  readonly kind:
    | "cash-difference"
    | "discount-over-limit"
    | "cancelled-sale"
    | "sensitive-action";
  /** Montant associé, lorsqu'il y en a un — chaîne décimale exacte. */
  readonly amount: string | null;
  /** Horodatage ISO 8601 de l'événement. */
  readonly occurredAt: string;
  /**
   * Précision factuelle (numéro de ticket, code d'action auditée, note de
   * clôture) — donnée brute, jamais un texte rédigé.
   */
  readonly detail: string | null;
}

/**
 * Bloc 7 du Rapport Z — alertes (`§13.3`).
 */
export interface ZAlertsBlock {
  readonly alerts: readonly ZAlert[];
}

/**
 * Rapport Z complet — `FCT-204`, `§13.3`.
 */
export interface ZReportView {
  /** Bloc 1 — identité. */
  readonly identity: ZIdentityBlock;
  /** Bloc 2 — chiffre d'affaires. */
  readonly revenue: ZRevenueBlock;
  /** Bloc 2bis — remboursements (`CDC v2.19`). */
  readonly refunds: ZRefundsBlock;
  /** Bloc 3 — encaissements par mode. */
  readonly payments: ZPaymentsBlock;
  /** Bloc 4 — caisse. */
  readonly cashbox: ZCashboxBlock;
  /** Bloc 5 — mouvements de caisse. */
  readonly movements: ZMovementsBlock;
  /** Bloc 6 — dettes du shift. */
  readonly debts: ZDebtsBlock;
  /** Bloc 7 — alertes. */
  readonly alerts: ZAlertsBlock;
}

/** Séparateur de colonnes du CSV exporté (`AD-14`). */
export const CSV_SEPARATOR = ";";

/** Marqueur d'ordre des octets UTF-8, pour l'ouverture directe dans Excel. */
export const CSV_BOM = "\uFEFF";

/**
 * Échappe une cellule CSV.
 *
 * @param value Valeur de la cellule.
 * @returns La cellule échappée.
 */
function escapeCsvCell(value: string): string {
  if (!value.includes(CSV_SEPARATOR) && !value.includes('"') && !value.includes("\n")) {
    return value;
  }

  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Construit un **CSV** à partir de lignes de cellules — `AD-14`.
 *
 * Le séparateur est le **point-virgule** : c'est le séparateur attendu par
 * Excel en configuration française, et il évite la confusion décimale
 * (la virgule y est le séparateur décimal). Le fichier est produit **côté
 * client**, sans aucune dépendance supplémentaire (`AD-14`).
 *
 * @param rows Lignes de cellules.
 * @returns Le contenu CSV (terminaisons de ligne CRLF).
 */
export function buildCsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(CSV_SEPARATOR))
    .join("\r\n");
}

/**
 * Formate un horodatage pour l'affichage — `I18N-01`.
 *
 * @param value Horodatage ISO 8601 ou objet `Date`.
 * @param locale Locale active.
 * @returns Horodatage lisible (« 19/11/2026 14:32 »).
 */
export function formatShiftDateTime(
  value: string | Date,
  locale: "fr" | "en",
): string {
  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

/**
 * Formate une **date seule** pour l'affichage — `I18N-01`.
 *
 * @param value Horodatage ISO 8601 ou objet `Date`.
 * @param locale Locale active.
 * @returns Date lisible (« 19/11/2026 »).
 */
export function formatShiftDate(
  value: string | Date,
  locale: "fr" | "en",
): string {
  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "short",
  }).format(date);
}
