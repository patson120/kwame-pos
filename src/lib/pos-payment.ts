/**
 * Domaine **pur** du **plan de paiement** — `FCT-402`, `FCT-403`, `RG-011`,
 * `RG-012`, `RG-025`, `CTX-05`, et les arbitrages de l'architecte `A1` à
 * `A6` (sous-lot `P3.6`).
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
 *   Orange Money de l'autre, **jamais fusionnés** (`RG-025`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est donc importable par un composant client, par un Server Component et
 * par un test unitaire, sans effet de bord. Il ne produit **aucune** écriture :
 * la persistance de la vente appartient à `P3.8` (arbitrage `A7`).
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
 */

/**
 * Mode de paiement du plan — `FCT-402`, `FCT-403`.
 *
 * Le **crédit** (`FCT-404`) et le **split payment** exact (`FCT-405`) sont
 * livrés par `P3.7` : ils ne font donc **pas** partie de ce vocabulaire. Le
 * mode `SPLIT` de l'énumération Prisma est, lui, une **agrégation** de
 * plusieurs lignes de ce plan — il n'est donc jamais saisi directement.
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
 * Ligne de paiement **validée** — `FCT-402`, `FCT-403`.
 *
 * La référence est **normalisée** (`trim`) et **obligatoire** pour les
 * paiements mobiles : elle est nulle pour les espèces, qui n'ont pas de
 * référence de transaction.
 */
export interface PaymentEntry {
  /** Mode de paiement de la ligne. */
  readonly method: PosPaymentMethod;
  /** Montant de la ligne, en **centimes entiers**. */
  readonly amountCents: number;
  /** Référence de transaction (`null` pour les espèces). */
  readonly reference: string | null;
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
 * | `receivedCents` | total reçu, tous modes confondus |
 * | `cashDueCents` | **part espèces** du total (le reste est couvert par le mobile) |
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
  /** Total reçu, tous modes confondus, en centimes. */
  readonly receivedCents: number;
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
  readonly firstMethod: PosPaymentMethod;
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
 * Valide une **ligne de paiement** — `FCT-402`, `FCT-403`, `A5`.
 *
 * ## Les règles
 *
 * - le mode doit être l'un des trois modes du plan ;
 * - le montant doit être un entier **strictement positif**, borné ;
 * - une **référence de transaction** est **obligatoire** pour MTN MoMo et
 *   Orange Money : elle est bornée et normalisée ; elle est **absente** pour
 *   les espèces, qui n'ont pas de référence.
 *
 * @param input Ligne reçue.
 * @returns La ligne validée, ou le code de refus.
 */
export function validatePaymentEntry(
  input: PaymentEntryInput,
): PaymentValidationResult<PaymentEntry> {
  if (!isPosPaymentMethod(input.method)) {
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
  let cashCents = 0;
  let momoCents = 0;
  let orangeCents = 0;

  for (const entry of entries) {
    if (entry.method === "CASH") {
      cashCents += entry.amountCents;
    } else if (entry.method === "MOMO") {
      momoCents += entry.amountCents;
    } else {
      orangeCents += entry.amountCents;
    }
  }

  const mobileCents = momoCents + orangeCents;
  const cashDueCents = Math.max(0, totalCents - mobileCents);

  return {
    totalCents,
    cashCents,
    momoCents,
    orangeCents,
    receivedCents: cashCents + momoCents + orangeCents,
    cashDueCents,
    changeCents: cashCents - cashDueCents,
  };
}

/**
 * Détermine si un plan de paiement **surpaie en paiement mobile** — `G1`.
 *
 * Un mode **mobile** (MTN MoMo, Orange Money) ne peut **pas** créer de
 * surpaiement : on ne rend pas de monnaie mobile, et aucune écriture ne
 * retrace la différence. Seul le **cash** peut dépasser sa part — c'est la
 * monnaie à rendre (`RG-012`).
 *
 * La **part mobile due** d'un mode est ce qui lui revient une fois les autres
 * modes pris en compte :
 *
 * ```
 * part MoMo due = max(0, total - espèces - Orange Money)
 * part OM due   = max(0, total - espèces - MTN MoMo)
 * ```
 *
 * Les **lignes d'un même mode s'additionnent** avant la comparaison.
 *
 * @param entries Lignes du plan.
 * @param totalCents Total du ticket, en centimes.
 * @returns Le mode mobile qui surpaie, ou `null` si le plan est correct.
 */
export function findMobileOverpayment(
  entries: readonly PaymentEntry[],
  totalCents: number,
): PosPaymentMethod | null {
  let cashCents = 0;
  let momoCents = 0;
  let orangeCents = 0;

  for (const entry of entries) {
    if (entry.method === "CASH") {
      cashCents += entry.amountCents;
    } else if (entry.method === "MOMO") {
      momoCents += entry.amountCents;
    } else {
      orangeCents += entry.amountCents;
    }
  }

  const momoDueCents = Math.max(0, totalCents - cashCents - orangeCents);

  if (momoCents > momoDueCents) {
    return "MOMO";
  }

  const orangeDueCents = Math.max(0, totalCents - cashCents - momoCents);

  if (orangeCents > orangeDueCents) {
    return "ORANGE_MONEY";
  }

  return null;
}

/**
 * Répartit un plan entre les **flottants** — `RG-025`, `A4`.
 *
 * ## La règle
 *
 * - le paiement **MTN MoMo** incrémente le flottant MoMo ;
 * - le paiement **Orange Money** incrémente le flottant Orange Money ;
 * - les **espèces** ne touchent **aucun** flottant mobile : elles rejoignent
 *   le tiroir de la caisse, dont le solde est calculé par `P3.5` ;
 * - aucun de ces soldes n'est **fusionné** avec un autre.
 *
 * @param entries Lignes du plan.
 * @returns Les trois soldes, distincts.
 */
export function computePaymentFloatIncrements(
  entries: readonly PaymentEntry[],
): PaymentFloatIncrements {
  const totals = computePaymentPlanTotals(entries, 0);

  return {
    cashCents: totals.cashCents,
    momoCents: totals.momoCents,
    orangeCents: totals.orangeCents,
  };
}

/**
 * Valide un **plan de paiement** complet — `RG-011`, `RG-012`, `A2`.
 *
 * ## Les refus, dans l'ordre
 *
 * 1. aucun article → `empty-cart` (`RG-011`) ;
 * 2. total illisible → `invalid-amount` ;
 * 3. aucune ligne de paiement → `no-payment` (`RG-011`) ;
 * 4. ligne invalide (montant, mode, référence) → son code propre ;
 * 5. somme des paiements **inférieure** au total → `payment-incomplete`
 *    (`RG-011`) ;
 * 6. **surpaiement mobile** → `mobile-overpayment` (`G1`).
 *
 * La règle 5 autorise donc un plan **surpayé en espèces** : la monnaie à
 * rendre est alors calculée et affichée **avant** validation (`RG-012`). Un
 * mode **mobile**, en revanche, ne peut pas surpayer (`G1`) : on ne rend pas
 * de monnaie mobile. L'égalité stricte exigée par le split payment
 * (`FCT-405`) relève de `P3.7`.
 *
 * ## La monnaie n'est **jamais** négative (`RG-012`)
 *
 * La monnaie à rendre est la part des espèces reçues qui excède la part
 * espèces du total. Un plan **complet** (règle 5) implique donc
 * `espèces reçues ≥ part espèces du total` : la monnaie est nécessairement
 * positive ou nulle. Aucun refus supplémentaire n'est donc nécessaire — et
 * aucun code de refus ne serait atteint.
 *
 * @param input Plan reçu, total du ticket et nombre d'articles.
 * @returns Le plan validé, ou le code de refus.
 */
export function validatePaymentPlan(input: {
  /** Lignes de paiement reçues. */
  readonly entries: readonly PaymentEntryInput[];
  /** Total du ticket, en centimes. */
  readonly totalCents: number;
  /** Nombre d'articles du panier. */
  readonly lineCount: number;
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

  if (totals.receivedCents < input.totalCents) {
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
    },
  };
}
