/**
 * Types et constantes du module **dépenses** — `FCT-801`, `D3`, `D5`, `D6`,
 * `D18`, `D19` de l'architecte (sous-lot `P4.3`) et `D1` à `D16` du
 * sous-lot `P4.3 bis` (**contre-passation**, CDC v2.25).
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des
 * types et des listes de constantes, aucune dépendance à Prisma ni à
 * `next-intl`.
 *
 * ## Les catégories sont une **liste fermée** de sept (`D3`, CDC v2.24)
 *
 * | Catégorie | Nature |
 * | :--- | :--- |
 * | `Loyer` | charge **fixe** |
 * | `ENEO` | charge **fixe** |
 * | `Camwater` | charge **fixe** |
 * | `Transport` | charge variable |
 * | `Ration` | charge variable |
 * | `Salaires` | charge variable |
 * | `Divers` | charge variable |
 *
 * La valeur **stockée** est la **clé canonique** : elle n'est **jamais**
 * traduite en base. Le libellé affiché est **traduit** dans l'interface
 * (`expenses.categories.*`), ce qui laisse la base dans une langue stable.
 *
 * ## Les charges **fixes** alimentent le seuil de rentabilité (`D9`)
 *
 * Le seuil mensuel est `charges fixes ÷ taux de marge brute` : il ne peut
 * intégrer que des charges **fixes** — **Loyer**, **ENEO** et **Camwater**.
 * Les charges variables en sont exclues (une charge variable dans le
 * dénominateur fausserait le seuil) mais restent **déduites du bénéfice net**
 * (`D8`).
 */

/**
 * Catégories de dépense — **liste fermée** de sept (`FCT-801`, CDC v2.24).
 */
export const EXPENSE_CATEGORIES = [
  "Loyer",
  "ENEO",
  "Camwater",
  "Transport",
  "Ration",
  "Salaires",
  "Divers",
] as const;

/** Catégorie de dépense (clé canonique). */
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/**
 * Catégories **fixes** — elles seules alimentent le seuil de rentabilité
 * (`RG-027`, `D9`).
 */
export const FIXED_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  "Loyer",
  "ENEO",
  "Camwater",
];

/**
 * Vérifie qu'une valeur est une **catégorie connue** — `D3`.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la catégorie fait partie de la liste fermée.
 */
export function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Indique qu'une catégorie est une **charge fixe** — `D9`.
 *
 * @param category Catégorie à vérifier.
 * @returns `true` si la catégorie est fixe.
 */
export function isFixedExpenseCategory(category: ExpenseCategory): boolean {
  return FIXED_EXPENSE_CATEGORIES.includes(category);
}

/**
 * Correspondance catégorie → **clé de traduction** (namespace `expenses`).
 *
 * La clé reprend la clé canonique : la table de correspondance reste
 * **explicite**, donc vérifiable, et une catégorie nouvelle ne peut pas
 * être traduite par accident.
 */
export const EXPENSE_CATEGORY_LABEL_KEYS = {
  Loyer: "categories.Loyer",
  ENEO: "categories.ENEO",
  Camwater: "categories.Camwater",
  Transport: "categories.Transport",
  Ration: "categories.Ration",
  Salaires: "categories.Salaires",
  Divers: "categories.Divers",
} as const satisfies Record<ExpenseCategory, string>;

/**
 * Longueur **minimale** du motif d'une contre-passation — `D6`.
 *
 * Le motif explique l'annulation : un motif de moins de trois caractères
 * n'explique rien. La borne est partagée par le domaine (serveur) et par
 * l'interface (client) : elle vit ici, module **pur**, pour ne pas tirer
 * `Prisma` dans le paquet client.
 */
export const EXPENSE_COUNTERPASS_REASON_MIN_LENGTH = 3;

/**
 * Contre-passation affichée dans le registre — `FCT-801` (CDC v2.25),
 * `D11` de l'architecte (sous-lot `P4.3 bis`).
 *
 * L'écriture d'annulation est **append-only** : elle porte un **motif**, une
 * **date** et un **auteur figé**. L'auteur est lu par la **relation** `user` —
 * jamais par le journal d'audit (`D7`).
 */
export interface ExpenseCounterpassView {
  /** Motif de l'annulation. */
  readonly reason: string;
  /** Date de l'annulation (date civile `AAAA-MM-JJ`). */
  readonly date: string;
  /** Nom affiché de l'auteur de l'annulation. */
  readonly authorName: string;
}

/**
 * Dépense affichée dans le registre — `FCT-801`.
 */
export interface ExpenseView {
  /** Identifiant de la dépense (`Expense.id`). */
  readonly id: string;
  /** Titre de la dépense. */
  readonly title: string;
  /**
   * Catégorie **brute** telle qu'elle est stockée.
   *
   * Une dépense déjà enregistrée dont la catégorie n'est **pas** dans la
   * liste fermée reste **affichable** : la valeur brute est alors conservée
   * et signalée comme inconnue (`D3`) — jamais d'écran cassé.
   */
  readonly category: string;
  /** `true` si la catégorie figure dans la liste fermée. */
  readonly isKnownCategory: boolean;
  /** Montant de la dépense (chaîne décimale exacte). */
  readonly amount: string;
  /** Description libre (`null` si non renseignée). */
  readonly description: string | null;
  /** Date de la dépense (date civile `AAAA-MM-JJ`). */
  readonly date: string;
  /**
   * Contre-passation de la dépense (`null` si elle n'en porte pas).
   *
   * Une dépense contre-passée **reste visible** au registre, avec son
   * statut « contre-passée » (`D11`) : rien n'est masqué, rien n'est
   * supprimé, rien n'est seulement grisé.
   */
  readonly counterpass: ExpenseCounterpassView | null;
}

/**
 * Codes d'erreur de la saisie d'une dépense — `FCT-801`, `D3`.
 *
 * | Code | Signification |
 * | :--- | :--- |
 * | `unauthenticated` | aucune session authentifiée |
 * | `forbidden` | la session ne porte pas la permission `management` |
 * | `invalid-title` | titre absent ou trop long |
 * | `invalid-amount` | montant absent, illisible, nul ou hors borne |
 * | `invalid-category` | catégorie hors de la liste fermée |
 * | `invalid-description` | description trop longue |
 * | `invalid-date` | date illisible |
 * | `unknown` | échec technique |
 *
 * ## Les codes de la **contre-passation** (`P4.3 bis`, `D3`, `D6`)
 *
 * | Code | Signification |
 * | :--- | :--- |
 * | `invalid-reason` | motif absent, trop court ou trop long |
 * | `already-counterpassed` | la dépense porte déjà une contre-passation |
 * | `unknown-expense` | la dépense visée n'existe pas |
 */
export type ExpenseErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid-title"
  | "invalid-amount"
  | "invalid-category"
  | "invalid-description"
  | "invalid-date"
  | "invalid-reason"
  | "already-counterpassed"
  | "unknown-expense"
  | "unknown";

/**
 * Correspondance code d'erreur → **clé de traduction** (namespace
 * `expenses`).
 */
export const EXPENSE_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "invalid-title": "errors.invalidTitle",
  "invalid-amount": "errors.invalidAmount",
  "invalid-category": "errors.invalidCategory",
  "invalid-description": "errors.invalidDescription",
  "invalid-date": "errors.invalidDate",
  "invalid-reason": "errors.invalidReason",
  "already-counterpassed": "errors.alreadyCounterpassed",
  "unknown-expense": "errors.unknownExpense",
  unknown: "errors.unknown",
} as const satisfies Record<ExpenseErrorCode, string>;

/**
 * Résultat d'une écriture de dépense.
 */
export interface ExpenseActionResult {
  /** `true` si la dépense a été enregistrée. */
  readonly ok: boolean;
  /** Code d'erreur (`null` en cas de succès). */
  readonly code: ExpenseErrorCode | null;
  /** Identifiant de la dépense créée (`null` en cas d'échec). */
  readonly expenseId: string | null;
}

/**
 * Résultat d'une **contre-passation** de dépense — `P4.3 bis` (`D3`, `D6`).
 */
export interface ExpenseCounterpassActionResult {
  /** `true` si la contre-passation a été écrite. */
  readonly ok: boolean;
  /** Code d'erreur (`null` en cas de succès). */
  readonly code: ExpenseErrorCode | null;
  /** Identifiant de l'écriture d'annulation (`null` en cas d'échec). */
  readonly counterpassId: string | null;
}

/**
 * Action d'audit propre aux **dépenses** — `D5`.
 *
 * Le vocabulaire est **figé** : `<DOMAINE>_<ACTION>` (CDC v2.12).
 */
export const EXPENSE_AUDIT_ACTIONS = {
  /** Enregistrement d'une dépense. */
  record: "EXPENSE_RECORDED",
  /** Contre-passation d'une dépense (`P4.3 bis`, `D8`, `D14`). */
  counterpass: "EXPENSE_COUNTERPASSED",
} as const;

/** Action d'audit du module **dépenses**. */
export type ExpenseAuditAction =
  (typeof EXPENSE_AUDIT_ACTIONS)[keyof typeof EXPENSE_AUDIT_ACTIONS];
