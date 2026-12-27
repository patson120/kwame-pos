/**
 * Règles **pures** de la feuille « Plus » — la feuille de navigation du shell
 * mobile (`UI-07`, `UI-08`, `NFR-07`).
 *
 * ## Ce que le module porte
 *
 * | Symbole | Rôle |
 * | :--- | :--- |
 * | {@link PLUS_SHEET_CONTENT_CLASS} | la **boîte** de la feuille est bornée à la hauteur de l'écran |
 * | {@link PLUS_SHEET_BODY_CLASS} | le **corps** de la feuille défile quand son contenu déborde |
 * | {@link plusSheetReducer} | la **sélection** d'une entrée referme la feuille |
 *
 * ## Pourquoi un module distinct du composant
 *
 * La feuille est rendue par un **client React** : elle dépend de Next.js, de
 * Radix et de `next-intl` — elle ne peut donc pas être montée hors
 * application. Les règles qu'elle applique sont en revanche **pures** : elles
 * sont exportées ici et vérifiées par la preuve
 * `src/lib/__tests__/plus-sheet-ergonomics.test.ts`, **sans DOM** et **sans
 * copie** du code livré.
 *
 * ## Les deux bornes de la feuille
 *
 * | Borne | Valeur | Rôle |
 * | :--- | :--- | :--- |
 * | Boîte | `max-h-[90dvh]` | la feuille ne **déborde jamais** de l'écran — `dvh` suit la barre d'adresse du navigateur |
 * | Corps | `max-h-[calc(90dvh_-_6rem)]` | la place de l'**en-tête** (« Plus ») est réservée ; le reste est la zone de défilement |
 *
 * Le corps porte `overflow-y-auto` : sur un écran **court**, ou avec huit
 * destinations d'administration, la **déconnexion** reste **atteignable** —
 * elle défile au lieu de passer sous le bord inférieur de l'écran.
 *
 * `overscroll-contain` empêche le **chaînage** du défilement : le geste fait
 * défiler la feuille, jamais la page qui se trouve derrière.
 *
 * ## L'en-tête reste visible
 *
 * L'en-tête (« Plus ») est **hors** de la zone de défilement : le titre reste
 * lisible pendant que le corps défile.
 */

/** Classes de la **boîte** de la feuille « Plus ». */
export const PLUS_SHEET_CONTENT_CLASS = "max-h-[90dvh] overflow-hidden";

/** Classes du **corps** de la feuille « Plus » — la zone qui défile. */
export const PLUS_SHEET_BODY_CLASS =
  "flex max-h-[calc(90dvh_-_6rem)] flex-col gap-3 overflow-y-auto overscroll-contain px-6 pb-8 pt-2";

/** État de la feuille « Plus ». */
export interface PlusSheetState {
  /** La feuille est-elle ouverte ? */
  readonly isOpen: boolean;
}

/** Actions de la feuille « Plus ». */
export type PlusSheetAction =
  | { readonly type: "open" }
  | { readonly type: "close" };

/** État initial de la feuille « Plus » — la feuille est fermée. */
export const PLUS_SHEET_INITIAL_STATE: PlusSheetState = { isOpen: false };

/** Action — **ouverture** de la feuille. */
export const PLUS_SHEET_OPEN: PlusSheetAction = { type: "open" };

/** Action — **fermeture** de la feuille. */
export const PLUS_SHEET_CLOSE: PlusSheetAction = { type: "close" };

/**
 * Réducteur de l'état de la feuille « Plus ».
 *
 * La sélection d'une entrée — ou la déconnexion — dispatche
 * {@link PLUS_SHEET_CLOSE} : l'état `open` du dialogue passe alors à `false`,
 * et la feuille disparaît **avant** que la page d'arrivée ne soit affichée.
 *
 * @param state État courant de la feuille.
 * @param action Action demandée.
 * @returns Le nouvel état de la feuille.
 */
export function plusSheetReducer(
  state: PlusSheetState,
  action: PlusSheetAction,
): PlusSheetState {
  const isOpen = action.type === "open";

  return state.isOpen === isOpen ? state : { isOpen };
}
