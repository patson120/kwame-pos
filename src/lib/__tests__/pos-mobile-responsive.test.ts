import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  POS_BOTTOM_NAV_HEIGHT_PX,
  POS_CART_SHEET_BOTTOM_OFFSET_PX,
  POS_CART_SHEET_COLLAPSED_HEIGHT_PX,
  POS_CONTENT_GAP_PX,
  POS_CONTENT_RESERVE_PX,
  POS_FIXED_CHROME_HEIGHT_PX,
  POS_PAYER_BOTTOM_OFFSET_PX,
  POS_PAYER_BUTTON_HEIGHT_PX,
  POS_SCREEN_RESERVE_CLASS,
  POS_SCREEN_RESERVE_PX,
  POS_SHELL_RESERVE_PX,
} from "@/components/pos/pos-mobile-layout";

/**
 * Preuve de l'**ergonomie mobile** de l'écran `/pos` — `FCT-301`, `FCT-306`,
 * `FCT-401`, `UI-05`, `UI-07`, `NFR-07`, `I18N-03`.
 *
 * ## La méthode : l'**invariant structurel**
 *
 * Les composants de l'écran ne sont pas montés dans un DOM (le runner vitest
 * est en environnement `node`, sans rendu React) : la preuve mesure donc les
 * **classes utilitaires** livrées, comme le permet le § 4 du brief
 * (« *Si un test ne peut pas être monté hors application, teste l'invariant
 * structurel (classes d'utilité) et précise la méthode dans le rapport* »).
 *
 * Les trois invariants vérifiés sont :
 *
 * | # | Invariant | Ce qu'il empêche |
 * | :--- | :--- | :--- |
 * | 1 | la **réserve de défilement** de l'écran couvre le **chrome fixe** mobile | la pagination et la dernière rangée de produits passent sous la feuille basse |
 * | 2 | le bouton « PAYER » ne **chevauche** ni la barre basse ni la feuille basse, et son plan est **au-dessus** de celui de la feuille | le bouton est collé, rogné ou masqué par la feuille |
 * | 3 | la grille, la rangée KPI et la barre de recherche ne portent **aucune largeur fixe**, et passent sur **une colonne** en dessous de leur seuil | un débordement horizontal ou un texte rogné sur 360 px |
 *
 * Les largeurs sont lues dans le **code livré** (`src/app/(pos)/pos/page.tsx`,
 * `src/components/pos/**`, `src/components/shell/app-shell.tsx`) : une
 * régression de mise en page fait donc échouer la preuve.
 */

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(import.meta.dirname, "../..");

/** Gabarit de l'écran `/pos`. */
const POS_PAGE = readFileSync(
  join(SOURCE_ROOT, "app/(pos)/pos/page.tsx"),
  "utf8",
);

/** Module de géométrie partagée par l'écran. */
const LAYOUT_MODULE = readFileSync(
  join(SOURCE_ROOT, "components/pos/pos-mobile-layout.ts"),
  "utf8",
);

/** Feuille basse du panier (mobile). */
const CART_SHEET = readFileSync(
  join(SOURCE_ROOT, "components/pos/cart-bottom-sheet.tsx"),
  "utf8",
);

/** Bouton « PAYER » et modale d'encaissement. */
const PAYMENT_MODAL = readFileSync(
  join(SOURCE_ROOT, "components/pos/payment-modal.tsx"),
  "utf8",
);

/** Grille produits. */
const PRODUCT_GRID = readFileSync(
  join(SOURCE_ROOT, "components/pos/product-grid.tsx"),
  "utf8",
);

/** Rangée d'indicateurs. */
const KPI_ROW = readFileSync(
  join(SOURCE_ROOT, "components/pos/pos-kpi-row.tsx"),
  "utf8",
);

/** Terminal (recherche, scan, pagination). */
const POS_TERMINAL = readFileSync(
  join(SOURCE_ROOT, "components/pos/pos-terminal.tsx"),
  "utf8",
);

/** Shell applicatif (réserve de défilement mobile). */
const APP_SHELL = readFileSync(
  join(SOURCE_ROOT, "components/shell/app-shell.tsx"),
  "utf8",
);

/** Seuil de la feuille basse relevé par le brief (barre basse + feuille). */
const BRIEF_FIXED_CHROME_THRESHOLD_PX = 148;

/**
 * Convertit une valeur Tailwind en pixels.
 *
 * @param value Valeur numérique.
 * @param unit Unité (`px` ou `rem`).
 * @returns La valeur en pixels.
 */
function toPixels(value: string, unit: string): number {
  const parsed = Number.parseFloat(value);

  return unit === "rem" ? parsed * 16 : parsed;
}

/**
 * Lit la réserve de défilement **en `rem`** d'un code source
 * (`pb-[calc(8rem+…)]`).
 *
 * @param source Code source à lire.
 * @returns La réserve en pixels, ou `0` si aucune réserve n'est déclarée.
 */
function parseRemReservePx(source: string): number {
  const match = /pb-\[calc\((\d+(?:\.\d+)?)rem/.exec(source);

  if (match === null) {
    return 0;
  }

  return toPixels(match[1] ?? "0", "rem");
}

/**
 * Lit la réserve de défilement **de l'échelle Tailwind** d'un code source
 * (`pb-28` → 112 px).
 *
 * @param source Code source à lire.
 * @returns La réserve en pixels, ou `0` si aucune réserve n'est déclarée.
 */
function parseScaleReservePx(source: string): number {
  const match = /(?<![\w:-])pb-(\d+)(?![\w-])/.exec(source);

  if (match === null) {
    return 0;
  }

  /*
   * L'échelle Tailwind du projet : `n` → `n × 4 px` (cf. le mécanisme
   * documenté dans `tailwind.config.ts`).
   */
  return Number.parseInt(match[1] ?? "0", 10) * 4;
}

/**
 * Lit le décalage vertical (`bottom-[calc(4.25rem+…)]`) d'un code source.
 *
 * @param source Code source à lire.
 * @returns Le décalage en pixels, ou `0`.
 */
function parseBottomOffsetPx(source: string): number {
  const match = /bottom-\[calc\((\d+(?:\.\d+)?)rem/.exec(source);

  if (match === null) {
    return 0;
  }

  return toPixels(match[1] ?? "0", "rem");
}

/**
 * Lit le plan (`z-40`, `z-[45]`) d'un code source.
 *
 * @param source Code source à lire.
 * @returns Le plan, ou `0`.
 */
function parseZIndex(source: string): number {
  const arbitrary = /z-\[(\d+)\]/.exec(source);

  if (arbitrary !== null) {
    return Number.parseInt(arbitrary[1] ?? "0", 10);
  }

  const scale = /(?<![\w:-])z-(\d+)(?![\w-])/.exec(source);

  return scale === null ? 0 : Number.parseInt(scale[1] ?? "0", 10);
}

/**
 * Lit la **classe utilitaire** affectée à une constante exportée du module
 * de géométrie.
 *
 * @param source Code source du module.
 * @param name Nom de la constante.
 * @returns La classe affectée, ou une chaîne vide.
 */
function extractAssignedClass(source: string, name: string): string {
  const pattern = new RegExp(
    `export const ${name} =\\s*"([^"]*)"`,
    "s",
  );
  const match = pattern.exec(source);

  return match?.[1] ?? "";
}

/**
 * Lit la **liste de classes** d'un composant (le littéral qui porte le
 * repère recherché).
 *
 * Les commentaires du code ne sont pas des littéraux : ils ne peuvent donc
 * pas fausser la mesure.
 *
 * @param source Code source du composant.
 * @param marker Repère de la liste de classes recherchée.
 * @returns La liste de classes, ou une chaîne vide.
 */
function extractClassLiteral(source: string, marker: string): string {
  const literals = [...source.matchAll(/"([^"]*)"/g)].map(
    (match) => match[1] ?? "",
  );

  return literals.find((literal) => literal.includes(marker)) ?? "";
}

/**
 * Liste les **valeurs arbitraires mal formées** d'une liste de classes.
 *
 * Une parenthèse non équilibrée fait **silently** échouer la génération de
 * la classe par Tailwind : la mise en page retombe alors sur la valeur
 * précédente, sans aucune erreur de compilation. Ce contrôle verrouille la
 * syntaxe des classes livrées.
 *
 * @param className Liste de classes à contrôler.
 * @returns Les valeurs arbitraires mal formées.
 */
function findMalformedArbitraryValues(className: string): readonly string[] {
  const malformed: string[] = [];

  for (const match of className.matchAll(/\[([^\]]*)\]/g)) {
    const value = match[1] ?? "";
    const opened = (value.match(/\(/g) ?? []).length;
    const closed = (value.match(/\)/g) ?? []).length;

    if (opened !== closed) {
      malformed.push(value);
    }
  }

  return malformed;
}

/**
 * Liste les **largeurs fixes** (en `px` ou en `rem`) déclarées dans un code
 * source : elles sont interdites sur l'écran `/pos`, dont la largeur utile
 * descend à 360 px.
 *
 * @param source Code source à lire.
 * @returns Les largeurs fixes relevées.
 */
function findFixedWidths(source: string): readonly string[] {
  const pattern = /(?<![\w:-])(?:min-|max-)?w-\[(\d+(?:\.\d+)?)(px|rem)\]/g;

  return [...source.matchAll(pattern)].map(
    (match) => `${match[1] ?? ""}${match[2] ?? ""}`,
  );
}

describe("ergonomie mobile de l'écran /pos — FCT-301, UI-07, NFR-07", () => {
  it("réserve la place du chrome fixe mobile dans l'écran lui-même", () => {
    /*
     * Le shell (dépôt `p1-socle`) réserve 112 px sur mobile ; l'écran
     * `/pos` complète cette réserve pour couvrir le chrome fixe complet.
     */
    expect(POS_PAGE).toContain("POS_SCREEN_RESERVE_CLASS");
    expect(POS_SCREEN_RESERVE_CLASS).toContain("pb-[calc(");

    const shellReservePx = parseScaleReservePx(APP_SHELL);
    const screenReservePx = parseRemReservePx(LAYOUT_MODULE);

    expect(shellReservePx).toBe(POS_SHELL_RESERVE_PX);
    expect(screenReservePx).toBe(POS_SCREEN_RESERVE_PX);

    /*
     * Le total réservé (shell + écran) doit couvrir le chrome fixe mobile,
     * lui-même au-dessus du seuil relevé par le brief (148 px).
     */
    expect(POS_FIXED_CHROME_HEIGHT_PX).toBeGreaterThanOrEqual(
      BRIEF_FIXED_CHROME_THRESHOLD_PX,
    );
    expect(shellReservePx + screenReservePx).toBeGreaterThanOrEqual(
      POS_CONTENT_RESERVE_PX,
    );
    expect(shellReservePx + screenReservePx).toBeGreaterThanOrEqual(
      POS_FIXED_CHROME_HEIGHT_PX,
    );
    expect(POS_CONTENT_RESERVE_PX).toBe(
      POS_FIXED_CHROME_HEIGHT_PX + POS_CONTENT_GAP_PX,
    );
  });

  it("ne chevauche ni la barre basse ni la feuille basse du panier", () => {
    const dockClass = extractAssignedClass(LAYOUT_MODULE, "POS_PAYER_DOCK_CLASS");
    const sheetClass = extractAssignedClass(
      LAYOUT_MODULE,
      "POS_CART_SHEET_BOTTOM_CLASS",
    );

    const dockOffsetPx = parseBottomOffsetPx(dockClass);
    const sheetOffsetPx = parseBottomOffsetPx(sheetClass);

    /* Le bouton « PAYER » est posé au-dessus de la barre basse. */
    expect(dockOffsetPx).toBe(POS_PAYER_BOTTOM_OFFSET_PX);
    expect(dockOffsetPx).toBeGreaterThanOrEqual(POS_BOTTOM_NAV_HEIGHT_PX);

    /* Et au-dessus de la feuille basse : aucun recouvrement. */
    expect(sheetOffsetPx).toBe(POS_CART_SHEET_BOTTOM_OFFSET_PX);
    expect(dockOffsetPx + POS_PAYER_BUTTON_HEIGHT_PX).toBeLessThanOrEqual(
      sheetOffsetPx,
    );

    /* La feuille basse repliée occupe la place reserved au-dessus du bouton. */
    expect(POS_FIXED_CHROME_HEIGHT_PX).toBe(
      POS_CART_SHEET_BOTTOM_OFFSET_PX + POS_CART_SHEET_COLLAPSED_HEIGHT_PX,
    );

    /* Le bouton est-il réellement posé sur le dock partagé ? */
    expect(PAYMENT_MODAL).toContain("POS_PAYER_DOCK_CLASS");
    expect(CART_SHEET).toContain("POS_CART_SHEET_BOTTOM_CLASS");
  });

  it("garde le bouton « PAYER » au-dessus du plan de la feuille basse", () => {
    /*
     * Le bouton « PAYER » est dessiné **après** la feuille (et son voile) :
     * il reste donc visible et actionnable même lorsque le panier est
     * ouvert — il ne disparaît jamais sans raison.
     */
    const dockClass = extractAssignedClass(LAYOUT_MODULE, "POS_PAYER_DOCK_CLASS");
    const sheetClass = extractClassLiteral(CART_SHEET, "fixed inset-x-0");

    expect(parseZIndex(dockClass)).toBeGreaterThan(parseZIndex(sheetClass));
    expect(parseZIndex(sheetClass)).toBeGreaterThan(0);
  });

  it("ne déclare aucune largeur fixe sur l'écran mobile", () => {
    const audited: readonly (readonly [string, string])[] = [
      ["grille produits", PRODUCT_GRID],
      ["rangée d'indicateurs", KPI_ROW],
      ["terminal (recherche, scan, pagination)", POS_TERMINAL],
      ["feuille basse du panier", CART_SHEET],
      ["bouton « PAYER » et modale", PAYMENT_MODAL],
    ];

    for (const [label, source] of audited) {
      expect(findFixedWidths(source), label).toEqual([]);
    }
  });

  it("passe la grille et la rangée KPI sur une colonne en dessous de leur seuil", () => {
    /*
     * Une tuile de produit et une tuile KPI portent un montant de 20 px :
     * à deux colonnes sur 360 px, elles déborderaient. Elles passent donc sur
     * une colonne tant que la place manque.
     */
    expect(PRODUCT_GRID).toContain("grid-cols-1 min-[460px]:grid-cols-2");
    expect(KPI_ROW).toContain("grid-cols-1 min-[420px]:grid-cols-2");
  });

  it("ne livre aucune classe utilitaire mal formée", () => {
    /*
     * Une valeur arbitraire mal formée (parenthèse non équilibrée) n'est
     * **pas générée** par Tailwind : la mise en page retombe alors
     * silencieusement sur la valeur précédente. Le contrôle verrouille la
     * syntaxe des trois listes de classes partagées.
     */
    const sharedClasses: readonly (readonly [string, string])[] = [
      ["réserve de l'écran", POS_SCREEN_RESERVE_CLASS],
      [
        "dock du bouton « PAYER »",
        extractAssignedClass(LAYOUT_MODULE, "POS_PAYER_DOCK_CLASS"),
      ],
      [
        "position de la feuille basse",
        extractAssignedClass(LAYOUT_MODULE, "POS_CART_SHEET_BOTTOM_CLASS"),
      ],
    ];

    for (const [label, className] of sharedClasses) {
      expect(findMalformedArbitraryValues(className), label).toEqual([]);
    }
  });
});
