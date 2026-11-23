/**
 * Domaine **pur** du **crédit client** — `FCT-404`, `RG-015`, `RG-016`,
 * `RG-019`, `CTX-04`, et les arbitrages de l'architecte `A2`, `A3`, `A4`,
 * `A6`, `A8` (sous-lot `P3.7`).
 *
 * ## Ce que ce module contient — et ne contient pas
 *
 * Ce module porte :
 *
 * - le **vocabulaire** du crédit client (client, encours, plafond, échéance) ;
 * - le calcul de l'**encours** d'un client, sur ses dettes **non soldées** ;
 * - la règle de **plafond** : `encours + montant crédité ≤ creditLimit` ;
 * - les règles d'**échéance** : échéance obligatoire, date valide, date non
 *   passée, valeur par défaut à **+30 jours** ;
 * - la forme **read-only** d'un client proposed à la caisse (`PosCreditCustomer`),
 *   réutilisée par le mécanisme de sélection du client optionnel de `P3.8`
 *   (`FCT-310`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est donc importable par un composant client, par un Server Component et
 * par un test unitaire, sans effet de bord. Il ne produit **aucune** écriture :
 * la dette (`Debt`) est créée par `P3.8`, dans la **transaction unique** vente +
 * stock + paiement (`RG-001`, arbitrage `A1`).
 *
 * ## Les montants sont des **centimes entiers** (`AD-05`, `RG-014`)
 *
 * L'encours, le plafond et le montant crédité sont manipulés en **centimes
 * entiers** : aucun flottant n'est traversé. La conversion depuis le
 * `Decimal(12, 2)` de la base est faite par l'appelant (voir
 * `parseCents` de `src/lib/pos-cart.ts`), qui ne produit jamais d'arrondi
 * silencieux.
 *
 * ## Les dates d'échéance sont des **dates civiles** (`AAAA-MM-JJ`)
 *
 * Une échéance est une **date**, pas un instant : elle s'écrit donc
 * `AAAA-MM-JJ` (format `date` du `<input type="date">`), et non un horodatage.
 * Les comparaisons se font sur la **chaîne** : l'ordre lexicographique des
 * dates civiles ISO est identique à leur ordre chronologique.
 */

/**
 * Nombre de jours **par défaut** avant l'échéance d'une vente à crédit — `A4`.
 *
 * Trente jours est le délai usuel d'un crédit de quartier : la valeur est
 * **proposée** au caissier, qui peut la modifier avant d'engager la vente.
 */
export const CREDIT_DUE_DATE_DEFAULT_DAYS = 30;

/**
 * Format d'une **date d'échéance** — `AAAA-MM-JJ`.
 *
 * Le format est **strict** : une date illisible est refusée (`RG-016`), elle
 * n'est jamais «interpretée » au mieux.
 */
export const CREDIT_DUE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Statut d'une **dette client** (§12, `DebtStatus`).
 *
 * `PAID` est la seule dette **soldée** : elle est exclue de l'encours.
 * `PENDING` et `PARTIAL` sont les dettes en cours (`A3`), et `OVERDUE` est
 * une dette **échue et non soldée** : elle reste donc due, et reste
 * comptée dans l'encours.
 */
export type CreditDebtStatus = "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";

/**
 * Dette client **ramenée à un instantané** — `A3`.
 *
 * Les montants sont déjà convertis en **centimes entiers** par l'appelant :
 * le domaine ne connaît donc ni `Decimal` ni `Prisma`.
 */
export interface CustomerDebtSnapshot {
  /** Montant total de la dette, en centimes. */
  readonly totalAmountCents: number;
  /** Montant déjà réglé, en centimes. */
  readonly paidAmountCents: number;
  /** Statut de la dette. */
  readonly status: CreditDebtStatus;
}

/**
 * Client **proposé** à la caisse pour un vente à crédit — `A2`, `A8`.
 *
 * ## Ce que le caissier voit
 *
 * | Champ | Signification |
 * | :--- | :--- |
 * | `name` | nom du client |
 * | `phone` | téléphone (unique au §12) — sert aussi à la recherche |
 * | `outstandingCents` | **encours** : ce que le client doit déjà |
 * | `creditLimitCents` | **plafond** de crédit accordé |
 * | `loyaltyPoints` | **points de fidélité** du client (`FCT-310`) |
 *
 * Les deux montants sont **recalculés par le serveur** à chaque lecture : le
 * client ne peut donc pas annoncer un encours favorable (`A8`).
 *
 * Les **points de fidélité** sont eux aussi relus en base : c'est eux que
 * l'interface affiche au moment du choix du client optionnel (`FCT-310`).
 */
export interface PosCreditCustomer {
  /** Identifiant du client (`Customer.id`). */
  readonly id: string;
  /** Nom du client. */
  readonly name: string;
  /** Téléphone du client (unique au §12). */
  readonly phone: string;
  /** Encours du client, en centimes. */
  readonly outstandingCents: number;
  /** Plafond de crédit du client, en centimes. */
  readonly creditLimitCents: number;
  /** Points de fidélité du client (`FCT-310`, `FCT-702`). */
  readonly loyaltyPoints: number;
}

/**
 * Calcule l'**encours** d'un client — `RG-015`, `A3`.
 *
 * ## La règle
 *
 * L'encours est la somme, sur les dettes **non soldées** du client, du
 * montant restant dû (`totalAmount - paidAmount`) :
 *
 * ```
 * encours = Σ (totalAmount - paidAmount)  sur les dettes non soldées
 * ```
 *
 * Les dettes **`PAID`** sont exclues : elles ne sont plus dues. Les dettes
 * **`PENDING`**, **`PARTIAL`** et **`OVERDUE`** sont non soldées : une dette
 * échue (`OVERDUE`) reste due, et doit donc continuer à peser sur le plafond
 * — l'exclure laisserait un client en retard dépasser son plafond.
 *
 * Un montant restant négatif (dette surpayée) est ramené à **zéro** : il ne
 * compense pas les autres dettes.
 *
 * @param debts Dettes du client, ramenées à des centimes entiers.
 * @returns L'encours, en centimes.
 */
export function computeOutstandingCents(
  debts: readonly CustomerDebtSnapshot[],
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
 * Vérifie qu'une date d'échéance est **une date civile valide** — `A4`.
 *
 * La vérification est **stricte** : `2026-02-30` et `2026-13-01` sont
 * refusées, comme `2026-2-1` (format non ISO).
 *
 * @param value Date à vérifier (`AAAA-MM-JJ`).
 * @returns `true` si la date existe dans le calendrier.
 */
export function isValidIsoDate(value: string): boolean {
  if (!CREDIT_DUE_DATE_PATTERN.test(value)) {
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
 * Formate une date en **date civile** `AAAA-MM-JJ`.
 *
 * Les **composants locaux** de la date sont utilisés : l'échéance est une
 * date du calendrier du poste, pas un instant UTC.
 *
 * @param date Date à formater.
 * @returns La date au format `AAAA-MM-JJ`.
 */
export function formatIsoDate(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * Ajoute un nombre de jours à une **date civile** — `A4`.
 *
 * L'arithmétique se fait en **UTC** sur le seul champ date : un décalage
 * horaire ne peut donc pas faire sauter un jour.
 *
 * @param value Date de départ (`AAAA-MM-JJ`).
 * @param days Nombre de jours à ajouter (négatif pour retirer).
 * @returns La date résultante, ou la date initiale si elle est illisible.
 */
export function addDaysToIsoDate(value: string, days: number): string {
  if (!isValidIsoDate(value)) {
    return value;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  const shifted = new Date(Date.UTC(year, month - 1, day) + days * 86_400_000);

  const shiftedYear = shifted.getUTCFullYear().toString().padStart(4, "0");
  const shiftedMonth = (shifted.getUTCMonth() + 1).toString().padStart(2, "0");
  const shiftedDay = shifted.getUTCDate().toString().padStart(2, "0");

  return `${shiftedYear}-${shiftedMonth}-${shiftedDay}`;
}

/**
 * Calcule l'**échéance par défaut** d'une vente à crédit — `A4`.
 *
 * La valeur proposée est **+30 jours** (`CREDIT_DUE_DATE_DEFAULT_DAYS`) : le
 * caissier peut la modifier, mais il ne peut pas l'omettre.
 *
 * @param todayIso Date du jour (`AAAA-MM-JJ`).
 * @returns La date d'échéance proposée.
 */
export function defaultCreditDueDate(todayIso: string): string {
  return addDaysToIsoDate(todayIso, CREDIT_DUE_DATE_DEFAULT_DAYS);
}

/**
 * Indique si une échéance est **déjà passée** — `A4`, `RG-016`.
 *
 * Une échéance **égale** au jour courant est acceptée : ce n'est pas une date
 * passée.
 *
 * @param dueDateIso Échéance (`AAAA-MM-JJ`).
 * @param todayIso Date du jour (`AAAA-MM-JJ`).
 * @returns `true` si l'échéance est antérieure au jour courant.
 */
export function isCreditDueDatePast(
  dueDateIso: string,
  todayIso: string,
): boolean {
  if (!isValidIsoDate(dueDateIso)) {
    return true;
  }

  if (!isValidIsoDate(todayIso)) {
    return false;
  }

  return dueDateIso < todayIso;
}

/**
 * Vérifie la **règle de plafond** d'une vente à crédit — `RG-015`, `A3`.
 *
 * ## La règle
 *
 * ```
 * encours du client + montant crédité ≤ plafond du client
 * ```
 *
 * Le contrôle porte sur le **montant crédité du plan** — et non sur le total
 * de la vente : en paiement fractionné, c'est la **part créditée** qui pèse
 * sur le plafond (`A3`).
 *
 * @param input Encours, plafond et montant crédité, en centimes.
 * @returns `true` si la vente à crédit est **autorisée**.
 */
export function checkCreditLimit(input: {
  /** Encours du client, en centimes. */
  readonly outstandingCents: number;
  /** Plafond de crédit du client, en centimes. */
  readonly creditLimitCents: number;
  /** Montant crédité par le plan, en centimes. */
  readonly creditAmountCents: number;
}): boolean {
  return (
    input.outstandingCents + input.creditAmountCents <=
    input.creditLimitCents
  );
}

/**
 * Calcule le **crédit restant** d'un client après la vente en cours — `A8`.
 *
 * La valeur est **négative** si la vente dépasse le plafond : l'interface
 * l'affiche alors comme un dépassement, et la vente est refusée par
 * {@link checkCreditLimit}.
 *
 * @param input Encours, plafond et montant crédité, en centimes.
 * @returns Le crédit restant, en centimes.
 */
export function remainingCreditCents(input: {
  /** Encours du client, en centimes. */
  readonly outstandingCents: number;
  /** Plafond de crédit du client, en centimes. */
  readonly creditLimitCents: number;
  /** Montant crédité par le plan, en centimes. */
  readonly creditAmountCents: number;
}): number {
  return (
    input.creditLimitCents -
    input.outstandingCents -
    input.creditAmountCents
  );
}
