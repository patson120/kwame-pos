import {
  validateCashReason,
  validateClosingNote,
  validateMovementAmount,
  validateStartingCash,
  type ShiftErrorCode,
} from "@/lib/pos-shift";

/**
 * Garde-fous ** purs** du module caisse — `FCT-201`…`FCT-203`, `RG-020`,
 * `RG-024`, `AD-15`, `AD-16`.
 *
 * ## Pourquoi des garde-fous séparés
 *
 * Les règles qui décident *ce qui est refusé* ne dépendent **ni** de la base,
 * **ni** de la session, **ni** du framework : elles sont donc exprimées ici,
 * sous forme de fonctions pures, et testées **unitairement**.
 *
 * Les fonctions d'écriture (`src/server/cash/shift-service.ts`) les
 * appliquent **avant** d'ouvrir leur transaction, puis revérifient l'état en
 * base : un garde-fou côté client ne peut jamais suffire (`NFR-03`).
 *
 * ## Le refus est explicite (`RG-020`, `RG-024`)
 *
 * Chaque refus porte un **code** que l'interface traduit : le caissier sait
 * toujours pourquoi l'opération n'a pas abouti.
 */

/** Résultat d'un garde-fou : autorisé, ou refusé avec un code. */
export type GuardResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: ShiftErrorCode };

/**
 * Contrôle l'**ouverture** d'un shift — `RG-020`, `AD-15`, `FCT-207`.
 *
 * Une caisse ne peut porter qu'**un** shift ouvert (`Register.isOpen`) :
 * ouvrir un second shift sur la même caisse est refusé, avec un message
 * explicite.
 *
 * ## Une caisse désactivée n'ouvre **jamais** de shift (`FCT-207`, `R8`)
 *
 * Le refus est **serveur** : il ne dépend d'aucun état d'interface. Il est
 * placé **après** `register-not-found` (une caisse inexistante n'est pas
 * « désactivée ») et **avant** `shift-already-open` (l'état de la caisse
 * prime sur l'historique de ses shifts).
 *
 * ## Un caissier n'encaisse que sur **un** poste à la fois (poste mobile)
 *
 * Le shift est la « session de caisse d'un caissier, de l'ouverture à la
 * fermeture » (`CDC §1.2`) : un caissier qui porte **déjà** un shift ouvert
 * sur une autre caisse n'en ouvre pas un second. Sans cette règle, le poste
 * courant du caissier serait **ambigu** — et le terminal pourrait rattacher
 * une vente au mauvais poste. « Basculer de caisse » consiste donc à
 * **clôturer** le shift courant, puis à en ouvrir un autre.
 *
 * ## L'**ordre** des refus est normatif
 *
 * ```
 * register-not-found → register-disabled → shift-already-open → cashier-shift-already-open
 * ```
 *
 * L'ordre est **volontaire** : le refus le plus **spécifique** passe
 * d'abord — l'état de la caisse prime sur l'historique de ses shifts, et
 * l'historique de la caisse prime sur l'état du caissier. `shift-already-open`
 * reste ainsi prioritaire sur `cashier-shift-already-open` : un caissier qui
 * rouvre sa **propre** caisse reçoit le refus de caisse, pas le refus de
 * caissier.
 *
 * @param input État de la caisse et du caissier au moment de l'ouverture.
 * @returns Le verdict du garde-fou.
 */
export function checkShiftOpening(input: {
  readonly registerExists: boolean;
  /**
   * État actif de la caisse, relu **en base** dans la transaction
   * d'ouverture.
   *
   * Le champ est **obligatoire** : un appelant qui l'omitait ne compilerait
   * pas — le garde-fou ne peut pas être contourné par un oubli. Un garde-fou
   * de sécurité ne s'ouvre **jamais** silencieusement (`fail-closed`) :
   * toute valeur fausse est un refus.
   */
  readonly registerIsActive: boolean;
  readonly hasOpenShift: boolean;
  /**
   * Le caissier porte-t-il **déjà** un shift ouvert ?
   *
   * Le champ est **obligatoire**, pour la même raison que
   * `registerIsActive` : l'omission serait un contournement du garde-fou.
   * La valeur est **comptée en base**, dans la transaction d'ouverture.
   */
  readonly cashierHasOpenShift: boolean;
}): GuardResult {
  if (!input.registerExists) {
    return { ok: false, code: "register-not-found" };
  }

  if (!input.registerIsActive) {
    return { ok: false, code: "register-disabled" };
  }

  if (input.hasOpenShift) {
    return { ok: false, code: "shift-already-open" };
  }

  if (input.cashierHasOpenShift) {
    return { ok: false, code: "cashier-shift-already-open" };
  }

  return { ok: true };
}

/**
 * Contrôle la **clôture** d'un shift déjà ouvert — `AD-15`.
 *
 * Un shift clôturé ne peut être rouvert : le journal d'audit est
 * **append-only** (`SEC-01`), une réouverture effacerait la trace de la
 * clôture.
 *
 * @param input État du shift au moment de la clôture.
 * @returns Le verdict du garde-fou.
 */
export function checkShiftClosing(input: {
  readonly shiftExists: boolean;
  readonly isClosed: boolean;
}): GuardResult {
  if (!input.shiftExists) {
    return { ok: false, code: "not-found" };
  }

  if (input.isClosed) {
    return { ok: false, code: "shift-already-closed" };
  }

  return { ok: true };
}

/**
 * Contrôle les saisies d'un **Pay-In / Pay-Out** — `FCT-202`, `RG-024`.
 *
 * Le montant doit être strictement positif et le **motif obligatoire** : un
 * mouvement sans motif ne serait pas traçable dans le Rapport Z.
 *
 * @param amount Montant saisi.
 * @param reason Motif saisi.
 * @returns Les valeurs normalisées, ou le code d'erreur.
 */
export function checkCashMovementInput(
  amount: string,
  reason: string,
):
  | { readonly ok: true; readonly amount: string; readonly reason: string }
  | { readonly ok: false; readonly code: ShiftErrorCode } {
  const validatedAmount = validateMovementAmount(amount);

  if (!validatedAmount.ok) {
    return { ok: false, code: validatedAmount.code };
  }

  const validatedReason = validateCashReason(reason);

  if (!validatedReason.ok) {
    return { ok: false, code: validatedReason.code };
  }

  return {
    ok: true,
    amount: validatedAmount.value,
    reason: validatedReason.value,
  };
}

/**
 * Contrôle les saisies de la **clôture à l'aveugle** — `FCT-203`, `RG-021`,
 * `RG-023`, `SEC-03`.
 *
 * ## Le caissier ne fournit que deux choses
 *
 * - le **montant compté** (`actualCash`) ;
 * - la **note** de clôture.
 *
 * Il ne fournit **jamais** le montant attendu : celui-ci est calculé côté
 * serveur, dans la transaction de clôture (`AD-10`). Le type de retour de ce
 * garde-fou ne comporte donc aucun champ d'écart ni d'attendu.
 *
 * ## La note est exigée à chaque clôture
 *
 * `RG-023` exige une note explicative lorsqu'un écart est constaté. La note
 * est ici exigée **à chaque** clôture, pour une raison de sécurité : une
 * clôture dont la réponse dépendrait de l'existence d'un écart fournirait un
 * oracle permettant de tester des montants comptés jusqu'à retrouver le
 * montant attendu — c'est-à-dire de contourner le Blind Close (`RG-021`,
 * `SEC-03`). Une clôture se comporte donc **toujours** de la même façon.
 *
 * @param counted Montant compté saisi.
 * @param note Note de clôture saisie.
 * @returns Les valeurs normalisées, ou le code d'erreur.
 */
export function checkBlindCloseInput(
  counted: string,
  note: string,
):
  | { readonly ok: true; readonly counted: string; readonly note: string }
  | { readonly ok: false; readonly code: ShiftErrorCode } {
  const validatedCounted = validateStartingCash(counted);

  if (!validatedCounted.ok) {
    return { ok: false, code: validatedCounted.code };
  }

  const validatedNote = validateClosingNote(note);

  if (!validatedNote.ok) {
    return { ok: false, code: validatedNote.code };
  }

  return {
    ok: true,
    counted: validatedCounted.value,
    note: validatedNote.value,
  };
}
