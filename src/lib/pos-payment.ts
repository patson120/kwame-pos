/**
 * Domaine **pur** du **plan de paiement** — `FCT-402`, `FCT-403`, `RG-011`,
 * `RG-012`, `RG-025`, `CTX-05`, et les arbitrages de l'architecte `A1` à
 * `A6` (sous-lot `P3.6`) ; complété par le **crédit client** et le **split
 * payment** — `FCT-404`, `FCT-405`, `RG-015`, `RG-016`, `RG-019` (sous-lot
 * `P3.7`).
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - le **vocabulaire** du plan de paiement (modes de paiement, lignes de
 *   paiement, codes de refus) ;
 * - les **règles de complétude** du plan (article obligatoire, paiement
 *   complet, montant strictement positif, référence obligatoire) ;
 * - le **calcul de la monnaie** à rendre, en **centimes entiers** (`RG-012`) ;
 * - la **répartition des flottants** : espèces d'un côté, flottants MoMo et
 *   Orange Money de l'autre, **jamais fusionnés** (`RG-025`) ;
 * - les **règles du crédit** : client obligatoire, échéance obligatoire et
 *   non passée, plafond du client (`FCT-404`, `RG-015`, `RG-016`) ;
 * - la **couverture exacte** du total par les modes du plan (`FCT-405`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est donc importable par un composant client, par un Server Component et
 * par un test unitaire, sans effet de bord. Il ne produit **aucune** écriture :
 * la persistance de la vente appartient à `P3.8` (arbitrage `A9`).
 *
 * ## Les montants sont des **centimes entiers** (`AD-05`, `RG-014`)
 *
 * Aucun montant n'est calculé en `number` flottant : les sommes de paiement,
 * la part espèces du total et la monnaie à rendre sont manipulées en centimes
 * entiers (`number` sûr). Les seules multiplications utilisent `BigInt`.
 *
 * ## La monnaie est calculée **avant** validation (`RG-012`, `A3`)
 *
 * {@link computePaymentPlanTotals} est une fonction **pure** : elle calcule
 * la monnaie à rendre à partir du plan et du total du ticket, sans jamais
 * écrire quoi que ce soit. L'interface l'appelle **en continu** pendant la
 * saisie, et le serveur la rejoue **avant** toute validation : la monnaie
 * affichée avant validation est donc **exactement** celle qui sera
 * enregistrée.
 *
 * ## Les **flottants** sont séparés des espèces (`RG-025`, `A4`)
 *
 * {@link computePaymentFloatIncrements} renvoie trois soldes **distincts** :
 * les espèces encaissées, le flottant MTN MoMo et le flottant Orange Money.
 * Le paiement MoMo **incremente** `Shift.momoFloat`, le paiement Orange Money
 * **incremente** `Shift.orangeFloat`, et **rien d'autre** : les espèces de la
 * caisse ne rejoignent jamais un flottant mobile. Les Pay-In / Pay-Out de
 * `P3.5` (espèces) ne touchent pas davantage un flottant mobile.
 *
 * ## Le plan accepte **plusieurs lignes** (`A6`)
 *
 * Le plan est une **liste** de lignes de paiement : un même mode peut y
 * figurer plusieurs fois. `Sale.paymentMethod` (champ unique du §12) sera
 * renseigné en `P3.8` avec le **premier** mode enregistré
 * ({@link PaymentPlanValidation.firstMethod}) ; la **source de vérité** reste
 * `PaymentDetail[]`, et les agrégats par mode doivent toujours lire
 * `PaymentDetail`, jamais `Sale.paymentMethod`.
 *
 * ## Le **crédit** complète le plan (`P3.7`, `FCT-404`)
 *
 * Le crédit (`CREDIT`) est un **mode du plan** : il couvre une part du total
 * du ticket, mais il ne rapporte **aucun argent**. Il ne touche donc ni le
 * solde espèces, ni `Shift.momoFloat`, ni `Shift.orangeFloat` (`RG-019`,
 * `A6`), et il **exige** un client identifié (`RG-016`, `A2`) et une date
 * d'échéance (`RG-016`, `A4`).
 *
 * ## La **couverture** du plan est **exacte** (`P3.7`, `FCT-405`)
 *
 * Le total du ticket est **partitionné** entre les modes :
 *
 * ```
 * part espèces due = total − (MoMo + Orange Money + crédit)
 * ```
 *
 * Chaque mode **non espèces** ne peut dépasser la part qui lui revient, une
 * fois les autres modes pris en compte ; les espèces, elles, peuvent dépasser
 * leur part : c'est la **monnaie** (`RG-012`). Un plan complet couvre donc
 * **exactement** le total, et le seul excédent possible est la monnaie.
 */

import {
  checkCreditLimit,
  isCreditDueDatePast,
  isValidIsoDate,
} from "@/lib/pos-credit";

/**
 * Mode de paiement qui **rapporte de l'argent** — `FCT-402`, `FCT-403`.
 *
 * Le **crédit** (`FCT-404`) n'est pas un de ces modes : il n'apporte aucune
 * recette à la caisse (`RG-019`). Il est donc typé à part, dans
 * {@link PosPlanMethod}.
 */
export type PosPaymentMethod = "CASH" | "MOMO" | "ORANGE_MONEY";

/**
 * Modes de paiement acceptés par le plan — `FCT-402`, `FCT-403`.
 */
export const POS_PAYMENT_METHODS: readonly PosPaymentMethod[] = [
  "CASH",
  "MOMO",
  "ORANGE_MONEY",
];

/**
 * Mode de paiement **du plan** — `FCT-402`, `FCT-403`, `FCT-404`.
 *
 * C'est l'union des modes qui rapportent de l'argent ({@link PosPaymentMethod})
 * et du **crédit** (`CREDIT`), qui n'en rapporte pas.
 */
export type PosPlanMethod = PosPaymentMethod | "CREDIT";

/**
 * Modes de paiement acceptés par le plan, **crédit compris** — `FCT-404`.
 */
export const POS_PLAN_METHODS: readonly PosPlanMethod[] = [
  ...POS_PAYMENT_METHODS,
  "CREDIT",
];

/**
 * Plafond d'un montant de paiement, en **centimes entiers**.
 *
 * La base porte les montants en `Decimal(12, 2)` : le plus grand montant
 * représentable est donc `9 999 999 999,99 FCFA`, soit `999 999 999 999`
 * centimes. Le plafond retenu ici reste en deçà, et il borne une saisie
 * abusive (montant fantaisiste) avant toute écriture (`P3.8`).
 */
export const PAYMENT_MAX_AMOUNT_CENTS = 99_999_999_999;

/**
 * Longueur maximale d'une **référence de transaction** — `FCT-403`, `A5`.
 */
export const PAYMENT_REFERENCE_MAX_LENGTH = 64;

/**
 * Motif d'une **référence de transaction** — `FCT-403`, `A5`.
 *
 * La référence est une donnée **métier** : elle est transmise dans
 * `PaymentDetail.reference` et **n'est jamais** journalisée en clair dans une
 * trace d'audit de sécurité (`A5`). Elle est bornée pour qu'un champ libre ne
 * devienne pas un canal d'injection : elle commence par un caractère
 * alphanumérique et se poursuit par des alphanumériques ou des séparateurs
 * usuels (`.`, `-`, `/`).
 */
export const PAYMENT_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._\-/]*$/;

/**
 * Codes de refus du plan de paiement.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * **explicites** (message attendu par le caissier) et ne contiennent jamais de
 * trace SQL, de donnée de clôture (`expectedCash`) ni de référence bancaire.
 */
export type PaymentErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission requise (`checkout`). */
  | "forbidden"
  /** Le panier est vide : une vente doit porter au moins un article (`RG-011`). */
  | "empty-cart"
  /** Aucune ligne de paiement n'a été saisie (`RG-011`). */
  | "no-payment"
  /** La somme des paiements est inférieure au total du ticket (`RG-011`). */
  | "payment-incomplete"
  /**
   * Le paiement **mobile** dépasse la part qui lui revient — `G1`.
   *
   * Seules les **espèces** peuvent créer de la monnaie : un paiement MTN MoMo
   * ou Orange Money ne rend **jamais** de monnaie, un excédent mobile est donc
   * refusé (le client perdrait la différence, et aucune écriture ne la
   * retrace).
   */
  | "mobile-overpayment"
  /**
   * Aucune **caisse ouverte** : la vente est impossible (`RG-020`).
   *
   * Le refus est porté par l'écran de caisse : le caissier doit ouvrir son
   * shift avant d'encaisser.
   */
  | "shift-closed"
  /** Le montant d'une ligne de paiement est illisible, nul ou hors plafond. */
  | "invalid-amount"
  /** Le mode de paiement demandé n'existe pas. */
  | "invalid-method"
  /** La **référence de transaction** est obligatoire (`FCT-403`, `A5`). */
  | "reference-required"
  /** La **référence de transaction** est illisible ou trop longue (`FCT-403`). */
  | "invalid-reference"
  /** Un article du panier n'existe plus au catalogue. */
  | "unknown-product"
  /** Une quantité de ligne est illisible ou hors plafond. */
  | "invalid-quantity"
  /** Une remise de ligne est illisible ou supérieure au total de la ligne. */
  | "invalid-discount"
  /**
   * Une vente à crédit **sans client identifié** — `RG-016`, `A2`.
   *
   * Le crédit de quartier est un crédit **nominatif** : il n'existe pas de
   * crédit anonyme. Le refus est explicite, le caissier doit donc choisir un
   * client avant d'engager la vente.
   */
  | "credit-customer-required"
  /**
   * Une vente à crédit **sans date d'échéance** — `RG-016`, `A4`.
   */
  | "credit-due-date-required"
  /**
   * Une **date d'échéance** illisible ou **déjà passée** — `RG-016`, `A4`.
   */
  | "credit-due-date-invalid"
  /**
   * L'**encours** du client dépasse son **plafond** — `RG-015`, `A3`.
   *
   * Le message est explicite : le caissier doit choisir un autre client, ou
   * réduire la part créditée du plan.
   */
  | "credit-limit-exceeded"
  /**
   * La **part créditée** dépasse la part du total qui lui revient — `FCT-405`.
   *
   * Le crédit ne peut pas « couvrir » une part déjà couverte par un autre
   * mode : le plan doit couvrir le total **exactement** (`FCT-405`).
   */
  | "credit-overpayment"
  /**
   * Une ligne de crédit **porte une référence** — `A7`.
   *
   * Le crédit n'est pas un paiement mobile : il n'a pas de référence de
   * transaction. Le lien avec la dette est `Debt.saleId`.
   */
  | "credit-reference-forbidden"
  /**
   * Le **client** choisi n'existe plus — `A8`.
   *
   * Le serveur relit le client : un identifiant forgé ou un client supprimé
   * est donc refusé.
   */
  | "unknown-customer"
  /**
   * Le plan comporte des lignes de crédit pour **deux clients** — `A2`.
   *
   * Une vente n'ouvre qu'**une** dette : le plan ne peut donc pas créditer
   * deux clients à la fois.
   */
  | "credit-customer-mismatch"
  /** Échec inattendu. */
  | "unknown";

/**
 * Vocabulaire **figé** des refus du module paiement.
 *
 * Ces chaînes constituent le contrat du module : l'interface les traduit
 * (`I18N-01`), et le test du sous-lot les verrouille — un refus nouveau doit
 * être translated, jamais improvisé dans l'interface.
 */
export const PAYMENT_ERROR_CODES: readonly PaymentErrorCode[] = [
  "unauthenticated",
  "forbidden",
  "empty-cart",
  "no-payment",
  "payment-incomplete",
  "mobile-overpayment",
  "shift-closed",
  "invalid-amount",
  "invalid-method",
  "reference-required",
  "invalid-reference",
  "unknown-product",
  "invalid-quantity",
  "invalid-discount",
  "credit-customer-required",
  "credit-due-date-required",
  "credit-due-date-invalid",
  "credit-limit-exceeded",
  "credit-overpayment",
  "credit-reference-forbidden",
  "unknown-customer",
  "credit-customer-mismatch",
  "unknown",
];

/**
 * Résultat d'une validation du module paiement.
 */
export type PaymentValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: PaymentErrorCode };

/**
 * Ligne de paiement **reçue** — la forme transmise par le client.
 *
 * Le mode et le montant sont **bruts** : ils sont validés par
 * {@link validatePaymentEntry}, côté client comme côté serveur. Le serveur
 * fait foi : un client qui forge une ligne est refusé.
 */
export interface PaymentEntryInput {
  /** Mode de paiement demandé. */
  readonly method: string;
  /** Montant de la ligne, en **centimes entiers**. */
  readonly amountCents: number;
  /** Référence de transaction (`null` ou absent pour les espèces). */
  readonly reference?: string | null;
}

/**
 * Ligne de paiement **validée** — `FCT-402`, `FCT-403`, `FCT-404`.
 *
 * La référence est **normalisée** (`trim`) et **obligatoire** pour les
 * paiements mobiles : elle est nulle pour les espèces et pour le **crédit**,
 * qui n'a pas de référence de transaction (`A7`).
 */
export interface PaymentEntry {
  /** Mode de paiement de la ligne. */
  readonly method: PosPlanMethod;
  /** Montant de la ligne, en **centimes entiers**. */
  readonly amountCents: number;
  /** Référence de transaction (`null` pour les espèces et le crédit). */
  readonly reference: string | null;
}

/**
 * Contexte de **crédit** soumis à la validation d'un plan — `FCT-404`,
 * `A2`, `A3`, `A4`, `A8`.
 *
 * ## Ce que le serveur impose
 *
 * - le **client** est obligatoire : pas de crédit anonyme (`RG-016`, `A2`) ;
 * - l'**échéance** est obligatoire, valide et non passée (`RG-016`, `A4`) ;
 * - l'**encours** et le **plafond** sont ceux du client **relu par le
 *   serveur** : le client ne peut donc pas annoncer un encours favorable
 *   (`A8`).
 */
export interface CreditPlanContext {
  /** Client crédité (`Customer.id`). */
  readonly customerId: string | null;
  /** Date d'échéance (`AAAA-MM-JJ`). */
  readonly dueDate: string | null;
  /** Date du jour de référence (`AAAA-MM-JJ`). */
  readonly today: string;
  /** Encours du client, en centimes (`null` si le serveur ne l'a pas résolu). */
  readonly outstandingCents?: number | null;
  /** Plafond de crédit du client, en centimes (`null` si non résolu). */
  readonly creditLimitCents?: number | null;
}

/**
 * Crédit **validé** d'un plan — `FCT-404`, `A3`, `A4`.
 *
 * C'est l'objet que `P3.8` porte dans la `Debt` qu'il crée, **dans** la
 * transaction unique vente + stock + paiement (`RG-001`, `A1`).
 */
export interface ValidatedCredit {
  /** Client crédité (`Customer.id`). */
  readonly customerId: string;
  /** Date d'échéance (`AAAA-MM-JJ`). */
  readonly dueDate: string;
  /** Montant crédité par le plan, en centimes. */
  readonly amountCents: number;
  /** Encours du client **avant** la vente, en centimes (`null` si non résolu). */
  readonly outstandingCents: number | null;
  /** Plafond de crédit du client, en centimes (`null` si non résolu). */
  readonly creditLimitCents: number | null;
}

/**
 * Totaux d'un plan de paiement — **centimes entiers**.
 *
 * ## Ce que ces totaux signifient
 *
 * | Champ | Signification |
 * | :--- | :--- |
 * | `cashCents` | espèces **reçues** (elles seules entrent dans le tiroir) |
 * | `momoCents` | montant reçu en **MTN MoMo** |
 * | `orangeCents` | montant reçu en **Orange Money** |
 * | `creditCents` | montant **crédité** — il ne rapporte aucun argent (`RG-019`) |
 * | `receivedCents` | total **encaissé**, argent seul (crédit exclu, `RG-019`) |
 * | `coveredCents` | total **couvert** par le plan, crédit compris (`FCT-405`) |
 * | `cashDueCents` | **part espèces** du total (le reste est couvert par le mobile et le crédit) |
 * | `changeCents` | **monnaie à rendre** (`RG-012`) |
 */
export interface PaymentPlanTotals {
  /** Total du ticket, en centimes. */
  readonly totalCents: number;
  /** Espèces reçues, en centimes. */
  readonly cashCents: number;
  /** Montant reçu en MTN MoMo, en centimes. */
  readonly momoCents: number;
  /** Montant reçu en Orange Money, en centimes. */
  readonly orangeCents: number;
  /** Montant crédité, en centimes (`RG-019`). */
  readonly creditCents: number;
  /** Total **encaissé** (argent seul), en centimes. */
  readonly receivedCents: number;
  /** Total **couvert** par le plan, crédit compris, en centimes. */
  readonly coveredCents: number;
  /** Part espèces du total, en centimes. */
  readonly cashDueCents: number;
  /** Monnaie à rendre, en centimes (`RG-012`). */
  readonly changeCents: number;
}

/**
 * Répartition des **flottants** d'un plan — `RG-025`, `A4`.
 *
 * Les trois soldes sont **distincts** et ne sont **jamais** additionnés entre
 * eux : les espèces de la caisse ne sont pas un flottant mobile, et un
 * flottant MoMo n'est pas un flottant Orange Money.
 */
export interface PaymentFloatIncrements {
  /** Espèces encaissées (à porter au tiroir, **jamais** à un flottant mobile). */
  readonly cashCents: number;
  /** Incrément du flottant **MTN MoMo** (`Shift.momoFloat`). */
  readonly momoCents: number;
  /** Incrément du flottant **Orange Money** (`Shift.orangeFloat`). */
  readonly orangeCents: number;
}

/**
 * Plan de paiement **validé** — `A2`, `A6`.
 */
export interface PaymentPlanValidation extends PaymentPlanTotals {
  /** Lignes de paiement validées, dans l'ordre de saisie. */
  readonly entries: readonly PaymentEntry[];
  /**
   * **Premier** mode enregistré — `A6`.
   *
   * C'est la valeur que `P3.8` porte dans `Sale.paymentMethod` : la source
   * de vérité reste toutefois `PaymentDetail[]`.
   */
  readonly firstMethod: PosPlanMethod;
  /**
   * Crédit du plan (`null` si le plan ne comporte aucune ligne de crédit) —
   * `FCT-404`, `A2`, `A4`.
   */
  readonly credit: ValidatedCredit | null;
}

/**
 * Indique si une valeur est un mode de paiement du plan.
 *
 * @param value Valeur testée.
 * @returns `true` si la valeur est un mode accepté.
 */
export function isPosPaymentMethod(value: unknown): value is PosPaymentMethod {
  return (
    typeof value === "string" &&
    (POS_PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

/**
 * Indique si une valeur est un mode de paiement **du plan**, crédit compris.
 *
 * @param value Valeur testée.
 * @returns `true` si la valeur est un mode accepté.
 */
export function isPosPlanMethod(value: unknown): value is PosPlanMethod {
  return (
    typeof value === "string" &&
    (POS_PLAN_METHODS as readonly string[]).includes(value)
  );
}

/**
 * Convertit une saisie de pavé (suite de chiffres) en **centimes entiers**.
 *
 * La monnaie courante ne s'utilise pas en centimes : la saisie du caissier
 * est donc une suite de chiffres, convertie **exactement** en centimes par
 * `BigInt` (aucun flottant n'est traversé).
 *
 * @param raw Saisie (suite de chiffres).
 * @returns Le montant en centimes, ou `null` si la saisie est illisible.
 */
export function paymentDigitsToCents(raw: string): number | null {
  const trimmed = raw.trim();

  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const cents = BigInt(trimmed) * 100n;

  if (cents > BigInt(PAYMENT_MAX_AMOUNT_CENTS)) {
    return null;
  }

  return Number(cents);
}

/**
 * Valide une **ligne de paiement** — `FCT-402`, `FCT-403`, `FCT-404`, `A5`,
 * `A7`.
 *
 * ## Les règles
 *
 * - le mode doit être l'un des modes du plan (crédit compris) ;
 * - le montant doit être un entier **strictement positif**, borné ;
 * - une **référence de transaction** est **obligatoire** pour MTN MoMo et
 *   Orange Money : elle est bornée et normalisée ; elle est **absente** pour
 *   les espèces, qui n'ont pas de référence ;
 * - une ligne de **crédit** ne porte **jamais** de référence : le lien avec
 *   la dette est `Debt.saleId` (`A7`).
 *
 * @param input Ligne reçue.
 * @returns La ligne validée, ou le code de refus.
 */
export function validatePaymentEntry(
  input: PaymentEntryInput,
): PaymentValidationResult<PaymentEntry> {
  if (!isPosPlanMethod(input.method)) {
    return { ok: false, code: "invalid-method" };
  }

  if (
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0 ||
    input.amountCents > PAYMENT_MAX_AMOUNT_CENTS
  ) {
    return { ok: false, code: "invalid-amount" };
  }

  if (input.method === "CASH") {
    return {
      ok: true,
      data: { method: "CASH", amountCents: input.amountCents, reference: null },
    };
  }

  const reference = (input.reference ?? "").trim();

  if (input.method === "CREDIT") {
    /*
     * Le crédit n'est pas un paiement mobile : il n'a pas de référence de
     * transaction (`A7`). Une référence sur une ligne de crédit est donc
     * refusée explicitement, plutôt que silencieusement ignorée.
     */
    if (reference.length > 0) {
      return { ok: false, code: "credit-reference-forbidden" };
    }

    return {
      ok: true,
      data: { method: "CREDIT", amountCents: input.amountCents, reference: null },
    };
  }

  if (reference.length === 0) {
    return { ok: false, code: "reference-required" };
  }

  if (
    reference.length > PAYMENT_REFERENCE_MAX_LENGTH ||
    !PAYMENT_REFERENCE_PATTERN.test(reference)
  ) {
    return { ok: false, code: "invalid-reference" };
  }

  return {
    ok: true,
    data: {
      method: input.method,
      amountCents: input.amountCents,
      reference,
    },
  };
}

/**
 * Calcule les totaux d'un plan de paiement — `RG-012`, `A2`.
 *
 * ## La monnaie à rendre
 *
 * La monnaie est la part des **espèces reçues** qui excède la **part
 * espèces** du total :
 *
 * ```
 * part espèces du total = max(0, total − (MoMo + Orange Money))
 * monnaie à rendre      = espèces reçues − part espèces du total
 * ```
 *
 * Une vente **uniquement** en espèces se comporte donc comme le veut
 * `RG-012` : `monnaie = montant reçu − total`. Une vente **uniquement** en
 * paiement mobile ne rend **jamais** de monnaie : la part espèces du total
 * est nulle, et les espèces reçues le sont aussi.
 *
 * Le **crédit** ne rapporte aucun argent (`RG-019`) : il couvre une part du
 * total, mais il n'entre ni dans `receivedCents` (total encaissé) ni dans la
 * monnaie. Il est compté dans `coveredCents` (total couvert par le plan).
 *
 * La fonction est **pure** : elle ne refuse rien et n'écrit rien. Le refus
 * d'une monnaie négative est posé par {@link validatePaymentPlan}.
 *
 * @param entries Lignes du plan.
 * @param totalCents Total du ticket, en centimes.
 * @returns Les totaux du plan.
 */
export function computePaymentPlanTotals(
  entries: readonly PaymentEntry[],
  totalCents: number,
): PaymentPlanTotals {
  const sums = sumPaymentEntries(entries);

  const nonCashCents = sums.momoCents + sums.orangeCents + sums.creditCents;
  const cashDueCents = Math.max(0, totalCents - nonCashCents);
  const receivedCents = sums.cashCents + sums.momoCents + sums.orangeCents;

  return {
    totalCents,
    cashCents: sums.cashCents,
    momoCents: sums.momoCents,
    orangeCents: sums.orangeCents,
    creditCents: sums.creditCents,
    receivedCents,
    coveredCents: receivedCents + sums.creditCents,
    cashDueCents,
    changeCents: sums.cashCents - cashDueCents,
  };
}

/**
 * Somme les montants d'un plan **par mode** — `FCT-405`.
 *
 * Les lignes d'un **même mode s'additionnent** (`A5`) : c'est cette somme
 * qui est comparée à la part du total qui revient au mode.
 *
 * @param entries Lignes du plan.
 * @returns Les quatre sommes, en centimes.
 */
export function sumPaymentEntries(entries: readonly PaymentEntry[]): {
  readonly cashCents: number;
  readonly momoCents: number;
  readonly orangeCents: number;
  readonly creditCents: number;
} {
  let cashCents = 0;
  let momoCents = 0;
  let orangeCents = 0;
  let creditCents = 0;

  for (const entry of entries) {
    if (entry.method === "CASH") {
      cashCents += entry.amountCents;
    } else if (entry.method === "MOMO") {
      momoCents += entry.amountCents;
    } else if (entry.method === "ORANGE_MONEY") {
      orangeCents += entry.amountCents;
    } else {
      creditCents += entry.amountCents;
    }
  }

  return { cashCents, momoCents, orangeCents, creditCents };
}

/**
 * Détermine si un plan de paiement **surpaie un mode non espèces** — `G1`,
 * `FCT-405`.
 *
 * ## La règle
 *
 * Un mode **non espèces** (MTN MoMo, Orange Money, crédit) ne peut **pas**
 * dépasser la part du total qui lui revient : on ne rend pas de monnaie
 * mobile (`G1`), et un crédit ne peut pas couvrir une part déjà couverte
 * (`FCT-405`). Seul le **cash** peut dépasser sa part — c'est la monnaie à
 * rendre (`RG-012`).
 *
 * La **part due** d'un mode est ce qui lui revient une fois les autres modes
 * pris en compte :
 *
 * ```
 * part MoMo due   = max(0, total - espèces - Orange Money - crédit)
 * part OM due     = max(0, total - espèces - MTN MoMo - crédit)
 * part crédit due = max(0, total - espèces - MTN MoMo - Orange Money)
 * ```
 *
 * Les **lignes d'un même mode s'additionnent** avant la comparaison.
 *
 * @param entries Lignes du plan.
 * @param totalCents Total du ticket, en centimes.
 * @returns Le mode qui surpaie, ou `null` si le plan est correct.
 */
export function findModeOverpayment(
  entries: readonly PaymentEntry[],
  totalCents: number,
): PosPlanMethod | null {
  const sums = sumPaymentEntries(entries);

  const momoDueCents = Math.max(
    0,
    totalCents - sums.cashCents - sums.orangeCents - sums.creditCents,
  );

  if (sums.momoCents > momoDueCents) {
    return "MOMO";
  }

  const orangeDueCents = Math.max(
    0,
    totalCents - sums.cashCents - sums.momoCents - sums.creditCents,
  );

  if (sums.orangeCents > orangeDueCents) {
    return "ORANGE_MONEY";
  }

  const creditDueCents = Math.max(
    0,
    totalCents - sums.cashCents - sums.momoCents - sums.orangeCents,
  );

  if (sums.creditCents > creditDueCents) {
    return "CREDIT";
  }

  return null;
}

/**
 * Détermine si un plan de paiement **surpaie en paiement mobile** — `G1`.
 *
 * Un mode **mobile** (MTN MoMo, Orange Money) ne peut **pas** créer de
 * surpaiement : on ne rend pas de monnaie mobile, et aucune écriture ne
 * retrace la différence. Seul le **cash** peut dépasser sa part — c'est la
 * monnaie à rendre (`RG-012`).
 *
 * La part mobile due tient compte du **crédit** : un crédit occupe sa part du
 * total, le mobile ne peut donc pas la revendiquer à son tour (`FCT-405`).
 *
 * @param entries Lignes du plan.
 * @param totalCents Total du ticket, en centimes.
 * @returns Le mode mobile qui surpaie, ou `null` si le plan est correct.
 */
export function findMobileOverpayment(
  entries: readonly PaymentEntry[],
  totalCents: number,
): PosPaymentMethod | null {
  const overpayment = findModeOverpayment(entries, totalCents);

  if (overpayment === "MOMO" || overpayment === "ORANGE_MONEY") {
    return overpayment;
  }

  return null;
}

/**
 * Détermine si un plan de paiement **surpaie en crédit** — `FCT-405`.
 *
 * La part créditée ne peut pas dépasser ce qui reste du total une fois les
 * autres modes pris en compte : le plan couvrirait alors **plus** que le
 * ticket, ce qui est refusé (`FCT-405`).
 *
 * @param entries Lignes du plan.
 * @param totalCents Total du ticket, en centimes.
 * @returns `true` si la part créditée dépasse sa part.
 */
export function findCreditOverpayment(
  entries: readonly PaymentEntry[],
  totalCents: number,
): boolean {
  return findModeOverpayment(entries, totalCents) === "CREDIT";
}

/**
 * Répartit un plan entre les **flottants** — `RG-025`, `A4`, `A6`.
 *
 * ## La règle
 *
 * - le paiement **MTN MoMo** incrémente le flottant MoMo ;
 * - le paiement **Orange Money** incrémente le flottant Orange Money ;
 * - les **espèces** ne touchent **aucun** flottant mobile : elles rejoignent
 *   le tiroir de la caisse, dont le solde est calculé par `P3.5` ;
 * - le **crédit** ne touche **rien** : il ne rapporte aucun argent, il
 *   n'augmente ni le solde espèces, ni `Shift.momoFloat`, ni
 *   `Shift.orangeFloat` (`RG-019`, `A6`) ;
 * - aucun de ces soldes n'est **fusionné** avec un autre.
 *
 * @param entries Lignes de paiement validées.
 * @returns Les trois soldes, distincts.
 */
export function computePaymentFloatIncrements(
  entries: readonly PaymentEntry[],
): PaymentFloatIncrements {
  const sums = sumPaymentEntries(entries);

  return {
    cashCents: sums.cashCents,
    momoCents: sums.momoCents,
    orangeCents: sums.orangeCents,
  };
}


/**
 * Valide un **plan de paiement** complet — `RG-011`, `RG-012`, `FCT-404`,
 * `FCT-405`, `RG-015`, `RG-016`, `A2`, `A3`, `A4`.
 *
 * ## Les refus, dans l'ordre
 *
 * 1. aucun article → `empty-cart` (`RG-011`) ;
 * 2. total illisible → `invalid-amount` ;
 * 3. aucune ligne de paiement → `no-payment` (`RG-011`) ;
 * 4. ligne invalide (montant, mode, référence) → son code propre ;
 * 5. plan **crédité** invalide → `credit-customer-required`,
 *    `credit-due-date-required`, `credit-due-date-invalid` ou
 *    `credit-limit-exceeded` (`RG-015`, `RG-016`) ;
 * 6. somme des paiements **inférieure** au total → `payment-incomplete`
 *    (`RG-011`) ;
 * 7. **surpaiement mobile** → `mobile-overpayment` (`G1`) ;
 * 8. **surpaiement de crédit** → `credit-overpayment` (`FCT-405`).
 *
 * La règle 6 autorise donc un plan **surpayé en espèces** : la monnaie à
 * rendre est alors calculée et affichée **avant** validation (`RG-012`). Un
 * mode **mobile**, en revanche, ne peut pas surpayer (`G1`) : on ne rend pas
 * de monnaie mobile. Le **crédit** ne peut pas non plus surpayer
 * (`FCT-405`) : la couverture du total est **exacte**, le seul excédent
 * possible étant la monnaie.
 *
 * ## La monnaie n'est **jamais** négative (`RG-012`)
 *
 * La monnaie à rendre est la part des espèces reçues qui excède la part
 * espèces du total. Un plan **complet** (règle 6) implique donc
 * `espèces reçues ≥ part espèces du total` : la monnaie est nécessairement
 * positive ou nulle. Aucun refus supplémentaire n'est donc nécessaire — et
 * aucun code de refus ne serait atteint.
 *
 * ## Le **crédit** est validé par les **mêmes fonctions pures** (`A3`)
 *
 * Le client et le serveur appellent cette fonction : il n'existe donc pas
 * deux implémentations du contrôle de plafond qui pourraient diverger. Le
 * serveur transmet l'**encours** et le **plafond** qu'il a **relu du client**
 * (`A8`) : le client ne peut donc pas annoncer un encours favorable.
 *
 * @param input Plan reçu, total du ticket, nombre d'articles et contexte de
 *              crédit.
 * @returns Le plan validé, ou le code de refus.
 */
export function validatePaymentPlan(input: {
  /** Lignes de paiement reçues. */
  readonly entries: readonly PaymentEntryInput[];
  /** Total du ticket, en centimes. */
  readonly totalCents: number;
  /** Nombre d'articles du panier. */
  readonly lineCount: number;
  /**
   * Contexte de **crédit** du plan — `null` si le plan n'est pas crédité.
   *
   * L'absence de contexte alors que le plan comporte une ligne de crédit
   * est refusée : `credit-customer-required` (`RG-016`, `A2`).
   */
  readonly credit?: CreditPlanContext | null;
}): PaymentValidationResult<PaymentPlanValidation> {
  if (!Number.isSafeInteger(input.lineCount) || input.lineCount <= 0) {
    return { ok: false, code: "empty-cart" };
  }

  if (!Number.isSafeInteger(input.totalCents) || input.totalCents < 0) {
    return { ok: false, code: "invalid-amount" };
  }

  if (input.entries.length === 0) {
    return { ok: false, code: "no-payment" };
  }

  const validated: PaymentEntry[] = [];

  for (const entry of input.entries) {
    const result = validatePaymentEntry(entry);

    if (!result.ok) {
      return result;
    }

    validated.push(result.data);
  }

  const totals = computePaymentPlanTotals(validated, input.totalCents);

  /*
   * Le **crédit** est validé avant la complétude du plan : un refus de
   * crédit (client manquant, échéance absente, plafond dépassé) est le
   * refus **actionnable** — il dit au caissier quoi corriger (`RG-015`,
   * `RG-016`).
   */
  let credit: ValidatedCredit | null = null;

  if (totals.creditCents > 0) {
    const creditResult = validateCreditContext(input.credit, totals.creditCents);

    if (!creditResult.ok) {
      return creditResult;
    }

    credit = creditResult.data;
  }

  if (totals.coveredCents < input.totalCents) {
    return { ok: false, code: "payment-incomplete" };
  }

  /*
   * La **part espèces** doit être couverte : le cash reçu ne peut pas être
   * inférieur à ce qui lui revient. Ce refus est équivalent au précédent
   * (`reçu < total`), mais il est posé **explicitement** : la règle du cash
   * est celle de `RG-012`.
   */
  if (totals.cashCents < totals.cashDueCents) {
    return { ok: false, code: "payment-incomplete" };
  }

  /*
   * Le **surpaiement mobile** est refusé (`G1`) : on ne rend pas de monnaie
   * mobile, et aucune écriture ne retrace la différence. Seules les espèces
   * peuvent dépasser leur part — c'est la monnaie à rendre (`RG-012`).
   */
  if (findMobileOverpayment(validated, input.totalCents) !== null) {
    return { ok: false, code: "mobile-overpayment" };
  }

  /*
   * Le **surpaiement de crédit** est refusé (`FCT-405`) : la part créditée
   * ne peut pas dépasser la part du total qui lui revient — le plan doit
   * couvrir le ticket **exactement**.
   */
  if (findCreditOverpayment(validated, input.totalCents)) {
    return { ok: false, code: "credit-overpayment" };
  }

  const first = validated[0];

  if (first === undefined) {
    return { ok: false, code: "no-payment" };
  }

  return {
    ok: true,
    data: {
      ...totals,
      entries: validated,
      firstMethod: first.method,
      credit,
    },
  };
}

/**
 * Valide le **contexte de crédit** d'un plan — `FCT-404`, `RG-015`, `RG-016`,
 * `A2`, `A3`, `A4`.
 *
 * ## Les règles
 *
 * - le **client** est obligatoire : pas de crédit anonyme (`RG-016`) ;
 * - la **date d'échéance** est obligatoire (`RG-016`) ;
 * - l'échéance doit être une **date valide** et **non passée** (`RG-016`) ;
 * - l'**encours** et le **plafond** ne sont contrôlés que s'ils sont connus :
 *   le serveur les relit toujours (`A3`, `A8`), le client les affiche.
 *
 * @param context Contexte de crédit transmis.
 * @param creditAmountCents Montant crédité par le plan, en centimes.
 * @returns Le crédit validé, ou le code de refus.
 */
export function validateCreditContext(
  context: CreditPlanContext | null | undefined,
  creditAmountCents: number,
): PaymentValidationResult<ValidatedCredit> {
  if (context === null || context === undefined) {
    return { ok: false, code: "credit-customer-required" };
  }

  const customerId = (context.customerId ?? "").trim();

  if (customerId === "") {
    return { ok: false, code: "credit-customer-required" };
  }

  const dueDate = (context.dueDate ?? "").trim();

  if (dueDate === "") {
    return { ok: false, code: "credit-due-date-required" };
  }

  if (!isValidIsoDate(dueDate) || isCreditDueDatePast(dueDate, context.today)) {
    return { ok: false, code: "credit-due-date-invalid" };
  }

  const outstandingCents = context.outstandingCents ?? null;
  const creditLimitCents = context.creditLimitCents ?? null;

  if (outstandingCents !== null && creditLimitCents !== null) {
    const withinLimit = checkCreditLimit({
      outstandingCents,
      creditLimitCents,
      creditAmountCents,
    });

    if (!withinLimit) {
      return { ok: false, code: "credit-limit-exceeded" };
    }
  }

  return {
    ok: true,
    data: {
      customerId,
      dueDate,
      amountCents: creditAmountCents,
      outstandingCents,
      creditLimitCents,
    },
  };
}
