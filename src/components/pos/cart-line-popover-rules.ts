/**
 * Règles **pures** du popover de ligne du panier — `FCT-305`, `RG-014`,
 * `RG-009`.
 *
 * ## Ce que ce module décide — et ce qu'il ne décide pas
 *
 * Le popover **présente** la décision du domaine (`src/lib/pos-cart.ts`) : il
 * ne la tranche jamais par lui-même. Les règles ci-dessous portent donc
 * **uniquement** sur ce qui relève de l'**interface** :
 *
 * - le **pas** de la quantité, déduit de l'**unité de vente** de la ligne ;
 * - la **validité de saisie** d'une remise (bornes et format) — le refus
 *   **mathématique** reste celui du domaine ;
 * - le **placement** du popover dans la fenêtre (bornure et renversement).
 *
 * ## Les montants ne transitent jamais par un flottant (`AD-05`)
 *
 * La remise en FCFA est lue par `parseCents` et le pourcentage par
 * `parseBasisPoints` — les **deux parseurs du domaine**. Le module ne
 * recalcule donc aucun montant : il **rejoue** la décision du domaine, avec
 * les mêmes outils. Une saisie acceptée ici est donc acceptée par le
 * domaine, et une saisie refusée ici l'aurait été par lui aussi.
 *
 * ## Le module est **testable sans DOM**
 *
 * Aucune fonction ne lit le DOM : le pas, la validation et le placement sont
 * des fonctions pures, ce qui les rend vérifiables par la preuve
 * `src/lib/__tests__/p12-line-popover.test.ts`.
 */

import { parseBasisPoints, parseCents } from "@/lib/pos-cart";

/**
 * Mode de remise de ligne — `FCT-305` (« FCFA ou % »).
 */
export type LineDiscountMode = "amount" | "percent";

/**
 * Pas de quantité **unitaire** — une unité (1 000 milli-unités).
 *
 * Il s'applique aux unités **décomptables** : `pièce`, `bouteille`, `bidon`,
 * `pot`, `boîte`, `carton`, `sac`, `paquet`, `sachet`.
 */
export const QUANTITY_STEP_UNIT_MILLI = 1000;

/**
 * Pas de quantité **décimal** — un dixième d'unité (100 milli-unités).
 *
 * Il s'applique aux unités **continues** : `kg`, `g`, `L`, `ml`. Une boutique
 * qui vend l'huile ou le riz **au poids** ne peut pas Ajuster la ligne par
 * kilogrammes entiers : le pas doit suivre l'unité (`RG-014`).
 */
export const QUANTITY_STEP_MEASURE_MILLI = 100;

/**
 * Unités vendues **à la mesure** — le pas est décimal.
 *
 * La comparaison est **insensible à la casse** : l'unité est stockée telle
 * quelle (`Product.unit`, §14.5), et le seed porte `L` comme `kg`.
 */
const MEASURE_UNITS: ReadonlySet<string> = new Set(["kg", "g", "l", "ml"]);

/**
 * Plafond d'un pourcentage de remise — **100 %**.
 *
 * Au-delà, la remise ne serait plus une remise : le domaine (`RG-009`) ne
 * l'interdit pas (une autorisation du PIN Manager l'accepterait), mais la
 * saisie est **bornée** par l'interface — le refus est donc **local** et
 * explicite (`FCT-305`, `AD-04`).
 */
export const PERCENT_MAX_BASIS_POINTS = 10_000;

/**
 * Largeur maximale du popover — 26 rem (416 px).
 *
 * Elle borne la largeur **adaptative** : le popover prend la largeur de la
 * ligne ancrée, sans jamais la dépasser.
 */
export const POPOVER_MAX_WIDTH_PX = 416;

/**
 * Écart entre la ligne ancrée et le popover — 8 px.
 */
export const POPOVER_GAP_PX = 8;

/**
 * Marge du popover par rapport aux bords de la fenêtre — 8 px.
 */
export const POPOVER_MARGIN_PX = 8;

/**
 * Séparateurs décimaux acceptés dans une saisie de remise.
 */
const DECIMAL_SEPARATORS: ReadonlySet<string> = new Set([".", ","]);

/**
 * Motif d'une remise saisie — entier ou deux décimales, point ou virgule.
 *
 * Il est **identique** à celui du domaine (`parseCents`, `parseBasisPoints`) :
 * la saisie acceptée ici est donc acceptée par lui.
 */
const DISCOUNT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Refus local d'une saisie de remise — `FCT-305`, `RG-009`.
 *
 * - `empty` : rien n'a été saisi ;
 * - `invalid-format` : la saisie n'est pas un nombre ;
 * - `multiple-separators` : deux séparateurs décimaux ;
 * - `percent-out-of-range` : pourcentage hors de 0–100 % ;
 * - `exceeds-line` : montant en FCFA supérieur au total de la ligne.
 */
export type LineDiscountDraftErrorCode =
  | "empty"
  | "invalid-format"
  | "multiple-separators"
  | "percent-out-of-range"
  | "exceeds-line";

/**
 * Refus local d'une saisie de remise — avec sa **borne** cuando elle existe.
 */
export interface LineDiscountDraftError {
  /** Nature du refus. */
  readonly code: LineDiscountDraftErrorCode;
  /**
   * Plafond de la saisie, en centimes (remise en FCFA) — `null` si la saisie
   * n'est pas bornée par le total de la ligne.
   */
  readonly maxCents: number | null;
}

/**
 * Saisie de remise à valider — `FCT-305`.
 */
export interface LineDiscountDraft {
  /** Mode de saisie (FCFA ou %). */
  readonly kind: LineDiscountMode;
  /** Saisie brute. */
  readonly value: string;
  /**
   * Total **brut** de la ligne, en centimes — la borne de la remise en
   * FCFA (c'est le même total que celui du domaine).
   */
  readonly lineSubtotalCents: number;
}

/**
 * Rectangle de la ligne ancrée — coordonnées **viewport**.
 */
export interface PopoverAnchorRect {
  /** Bord supérieur. */
  readonly top: number;
  /** Bord inférieur. */
  readonly bottom: number;
  /** Bord gauche. */
  readonly left: number;
  /** Largeur. */
  readonly width: number;
}

/**
 * Fenêtre visible — dimensions **viewport**.
 */
export interface PopoverViewport {
  /** Largeur de la fenêtre. */
  readonly width: number;
  /** Hauteur de la fenêtre. */
  readonly height: number;
}

/**
 * Placement calculé du popover.
 */
export interface PopoverPlacement {
  /** Distance au bord supérieur de la fenêtre, en pixels. */
  readonly top: number;
  /** Distance au bord gauche de la fenêtre, en pixels. */
  readonly left: number;
  /** Largeur du popover, en pixels. */
  readonly width: number;
  /** Hauteur maximale du popover, en pixels (défilement interne). */
  readonly maxHeight: number;
  /** Côté d'ancrage : sous la ligne, ou au-dessus. */
  readonly side: "below" | "above";
}

/**
 * Borne une valeur dans un intervalle.
 *
 * @param value Valeur à borner.
 * @param minimum Borne basse.
 * @param maximum Borne haute.
 * @returns La valeur bornée.
 */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

/**
 * Compte les séparateurs décimaux d'une saisie.
 *
 * @param value Saisie brute.
 * @returns Le nombre de séparateurs (`.` ou `,`).
 */
function countDecimalSeparators(value: string): number {
  let count = 0;

  for (const character of value) {
    if (DECIMAL_SEPARATORS.has(character)) {
      count += 1;
    }
  }

  return count;
}

/**
 * Résout le **pas** de quantité d'une ligne d'après son unité de vente.
 *
 * ## La règle
 *
 * - unité **décomptable** (`pièce`, `carton`, `bouteille`…) → pas **unitaire**
 *   (1 unité) ;
 * - unité **continue** (`kg`, `g`, `L`, `ml`) → pas **décimal** (0,1 unité).
 *
 * ## Pourquoi
 *
 * Un pas figé à 1 kg est inutilisable dans une boutique qui vend le riz
 * **au kilo** : la ligne ne pourrait être ajustée que de 25 kg en 25 kg. Le
 * pas suit donc l'**unité** (`RG-014`).
 *
 * ## La précision
 *
 * Le pas est toujours un **multiple** de la précision de saisie admise par le
 * domaine (le milli-unité, `parseQuantityMilli`) : aucune valeur atteinte
 * n'est illisible pour la ligne.
 *
 * @param unit Unité de vente de la ligne, telle que stockée.
 * @returns Le pas, en milli-unités.
 */
export function resolveQuantityStepMilli(unit: string): number {
  return MEASURE_UNITS.has(unit.trim().toLowerCase())
    ? QUANTITY_STEP_MEASURE_MILLI
    : QUANTITY_STEP_UNIT_MILLI;
}

/**
 * Applique un pas de quantité à une quantité courante.
 *
 * La quantité ne descend jamais **sous zéro** : la ligne est retirée du
 * panier à zéro (règle du domaine, `setLineQuantity`), elle n'est donc jamais
 * négative.
 *
 * @param currentMilli Quantité courante, en milli-unités.
 * @param stepMilli Pas à appliquer, en milli-unités.
 * @param direction Sens du pas (`-1` ou `1`).
 * @returns La quantité suivante, en milli-unités.
 */
export function stepQuantityMilli(
  currentMilli: number,
  stepMilli: number,
  direction: -1 | 1,
): number {
  if (direction < 0) {
    return Math.max(0, currentMilli - stepMilli);
  }

  return currentMilli + stepMilli;
}

/**
 * Valide une saisie de remise **avant** l'appel au domaine.
 *
 * ## Ce que la validation refuse
 *
 * - une saisie **vide** ;
 * - une saisie **illisible** (lettres, signe, plus de deux décimales) ;
 * - une saisie portant **deux séparateurs** décimaux ;
 * - un pourcentage **hors de 0–100 %** ;
 * - un montant en FCFA **supérieur au total brut** de la ligne.
 *
 * ## Ce que la validation ne refuse pas
 *
 * Une remise **supérieure à 10 %** : elle est du ressort du domaine
 * (`RG-009`), qui demande alors la validation du PIN Manager. La modale ne
 * tranche rien (`AD-04`).
 *
 * @param draft Saisie à valider.
 * @returns Le refus local, ou `null` si la saisie est acceptable.
 */
export function validateLineDiscountDraft(
  draft: LineDiscountDraft,
): LineDiscountDraftError | null {
  const trimmed = draft.value.trim();

  if (trimmed.length === 0) {
    return { code: "empty", maxCents: null };
  }

  if (countDecimalSeparators(trimmed) > 1) {
    return { code: "multiple-separators", maxCents: null };
  }

  if (!DISCOUNT_PATTERN.test(trimmed)) {
    return { code: "invalid-format", maxCents: null };
  }

  if (draft.kind === "percent") {
    const basisPoints = parseBasisPoints(trimmed);

    if (basisPoints === null) {
      return { code: "invalid-format", maxCents: null };
    }

    if (basisPoints > PERCENT_MAX_BASIS_POINTS) {
      return { code: "percent-out-of-range", maxCents: null };
    }

    return null;
  }

  const amountCents = parseCents(trimmed);

  if (amountCents === null) {
    return { code: "invalid-format", maxCents: null };
  }

  if (amountCents > draft.lineSubtotalCents) {
    return { code: "exceeds-line", maxCents: draft.lineSubtotalCents };
  }

  return null;
}

/**
 * Calcule le **placement** du popover dans la fenêtre.
 *
 * ## Les trois guarantees
 *
 * 1. **bornure** — le popover ne sort **jamais** de la fenêtre : il est
 *    borné en haut, en bas, à gauche et à droite ;
 * 2. **renversement** — si la place manque sous la ligne, le popover
 *    s'ancre **au-dessus** d'elle ;
 * 3. **défilement interne** — si aucune place ne suffit, la hauteur
 *    disponible est bornée et le contenu défile à l'intérieur.
 *
 * @param anchor Rectangle de la ligne ancrée.
 * @param viewport Fenêtre visible.
 * @param desiredWidth Largeur souhaitée, en pixels.
 * @param desiredHeight Hauteur souhaitée, en pixels.
 * @param gap Écart entre la ligne et le popover, en pixels.
 * @param margin Marge par rapport aux bords de la fenêtre, en pixels.
 * @returns Le placement calculé.
 */
export function computePopoverPlacement(
  anchor: PopoverAnchorRect,
  viewport: PopoverViewport,
  desiredWidth: number,
  desiredHeight: number,
  gap: number,
  margin: number,
): PopoverPlacement {
  const viewportTop = margin;
  const viewportBottom = Math.max(viewportTop, viewport.height - margin);
  const viewportLeft = margin;
  const viewportRight = Math.max(viewportLeft, viewport.width - margin);

  const width = Math.min(desiredWidth, Math.max(0, viewportRight - viewportLeft));

  const belowTop = anchor.bottom + gap;
  const aboveTop = anchor.top - gap - desiredHeight;

  const spaceBelow = viewportBottom - belowTop;
  const spaceAbove = aboveTop - viewportTop;

  let side: "below" | "above";

  if (spaceBelow >= desiredHeight) {
    side = "below";
  } else if (spaceAbove >= desiredHeight) {
    side = "above";
  } else {
    // Aucune place ne suffit : on retient le côté qui laisse le plus de place.
    side = spaceBelow >= spaceAbove ? "below" : "above";
  }

  const rawTop = side === "below" ? belowTop : aboveTop;
  const height = Math.min(desiredHeight, Math.max(0, viewportBottom - viewportTop));
  const top = clamp(
    rawTop,
    viewportTop,
    Math.max(viewportTop, viewportBottom - height),
  );
  const left = clamp(
    anchor.left,
    viewportLeft,
    Math.max(viewportLeft, viewportRight - width),
  );

  return {
    top,
    left,
    width,
    maxHeight: Math.max(0, viewportBottom - top),
    side,
  };
}
