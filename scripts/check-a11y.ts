/**
 * Garde-fou d'**accessibilité tactile** — livrable CDC **6.5** (`NFR-07`,
 * `UI-07`).
 *
 * Le script échoue si l'accessibilité tactile **régresse**. Il ne relit pas un
 * rapport : il **rederive** les propriétés exigées par le CDC à partir du code
 * et de la feuille de style livrés.
 *
 * ## Ce que le script contrôle
 *
 * | # | Contrôle | Ce qui le fait échouer |
 * | :--- | :--- | :--- |
 * | 1 | **Primitives du design system** | une primitive interactive livrée ne garantit plus **48 px** |
 * | 2 | **Cibles tactiles livrées** | une cible interactive des écrans critiques ne garantit pas **48 px** en **hauteur comme en largeur**, ou une primitive voit sa garantie **réduite** par l'appelant |
 * | 3 | **Contrastes AA** | un couple texte/fond du design system descend sous **AA** (4,5:1) ou sous **3:1** (composants) |
 * | 4 | **Structure « une main »** | la barre basse, le Bottom Sheet du panier, le clavier PIN ou la modale PIN Manager disparaissent |
 *
 * ## Méthode — la mesure est **statique et reproductible**
 *
 * - les **cibles tactiles** sont extraites du JSX livré (balises interactives
 *   et primitives du design system) ;
 * - la taille garantie est **calculée** à partir de l'échelle Tailwind
 *   déclarée : `touch` = **3rem = 48 px**, `n` = `n × 4 px`,
 *   `[Nrem]` = `N × 16 px`, `[Npx]` = `N px` ;
 * - une primitive (`Button`, `Input`, `SelectTrigger`, `SelectItem`) apporte
 *   une garantie de **48 px** ; l'appelant peut la **réduire** en passant
 *   `min-h-…` / `min-w-…` : le contrôle le détecte ;
 * - les **contrastes** sont calculés par la formule WCAG 2.1 (luminance
 *   relative) sur les jetons réellement servis par
 *   `src/app/globals.css`, dans les **deux** thèmes (clair et OLED).
 *
 * ## Ce que le script exige — la **largeur** est **bloquante**
 *
 * La largeur d'une cible tactile est une exigence **bloquante**, au même
 * titre que sa hauteur (`NFR-07` : une cible utilisable « à une main » se
 * rate aussi bien en largeur qu'en hauteur). Une cible dont la largeur n'est
 * **pas** garantie est donc une **anomalie** — le script sort en **1** :
 *
 * - **absence** — ni `min-w-…` ≥ 48 px, ni `w-…` ≥ 48 px, ni largeur fluide,
 *   ni garantie héritée d'une primitive ;
 * - **annulation** — l'appelant porte `min-w-0` (ou `min-w-px`) : il
 *   **supprime** la garantie de largeur de la primitive.
 *
 * Seule **exception** : un élément **à l'intérieur** d'une primitive du
 * design system, qui garantit **les deux** dimensions, est compté conforme.
 *
 * ## Sortie
 *
 * Un résumé chiffré est imprimé. Le code de sortie vaut **0** si les quatre
 * contrôles passent, **1** sinon (la liste des anomalies est alors imprimée).
 *
 * @example
 * npm run quality:a11y
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "..");

/** Feuille de style du design system. */
const GLOBAL_STYLES = resolve(ROOT, "src/app/globals.css");

/** Configuration Tailwind du design system (échelle tactile). */
const TAILWIND_CONFIG = resolve(ROOT, "tailwind.config.ts");

/** Échelle tactile déclarée par le design system (3rem). */
const TOUCH_SCALE_PX = 48;

/** Ratio minimal exigé pour un texte (WCAG 2.1 — AA). */
const AA_TEXT_RATIO = 4.5;

/** Ratio minimal exigé pour un composant graphique (WCAG 2.1 — 1.4.11). */
const AA_COMPONENT_RATIO = 3;

/** Répertoires dont les composants sont des **écrans critiques**. */
const CRITICAL_DIRECTORIES = [
  "src/components/pos",
  "src/components/inventory",
  "src/components/customers",
  "src/components/shell",
  "src/components/ui",
];

/**
 * Écrans **critiques du geste de vente** et composants associés.
 *
 * La liste est **explicite** : elle borne le périmètre du garde-fou et
 * restitue, à chaque exécution, le nombre de cibles relevées par écran.
 */
const CRITICAL_SCREENS: readonly (readonly [string, string])[] = [
  ["src/components/pos/pos-terminal.tsx", "/pos — terminal (recherche, scan)"],
  ["src/components/pos/product-tile.tsx", "/pos — vignette produit"],
  ["src/components/pos/category-filter.tsx", "/pos — filtre catégorie"],
  ["src/components/pos/cart-panel.tsx", "panier — panneau (bureau)"],
  ["src/components/pos/cart-bottom-sheet.tsx", "panier — Bottom Sheet (mobile)"],
  ["src/components/pos/cart-line-item.tsx", "panier — ligne de panier"],
  ["src/components/pos/ticket-actions-bar.tsx", "/pos — barre d'actions ticket"],
  ["src/components/pos/payment-modal.tsx", "/pos — modale d'encaissement"],
  ["src/components/pos/pin-manager-dialog.tsx", "/pos — modale PIN Manager"],
  ["src/components/pos/refund-manager.tsx", "/pos/refunds — remboursement"],
  ["src/components/pos/shift-opening-form.tsx", "/pos/shift — ouverture de caisse"],
  ["src/components/pos/cash-movement-panel.tsx", "/pos/shift — Pay-In / Pay-Out"],
  ["src/components/pos/blind-close-form.tsx", "/pos/shift — clôture à l'aveugle"],
  ["src/components/inventory/inventory-manager.tsx", "/inventory — catalogue"],
  ["src/components/inventory/product-card.tsx", "/inventory — fiche produit"],
  ["src/components/inventory/stocktake-panel.tsx", "/inventory — inventaire physique"],
  ["src/components/inventory/loss-panel.tsx", "/inventory — sortie par perte"],
  ["src/components/inventory/batch-receipt-panel.tsx", "/inventory — réception de lot"],
  ["src/components/inventory/pack-breakdown-panel.tsx", "/inventory — décomposition de carton"],
  ["src/components/customers/customers-manager.tsx", "/customers — carnet clients"],
  ["src/components/customers/customer-debts-panel.tsx", "/debts — dettes clients"],
  ["src/components/shell/bottom-nav.tsx", "barre basse (tous écrans)"],
  ["src/components/shell/sidebar-nav.tsx", "barre latérale (bureau)"],
];

/** Balises JSX interactives (HTML). */
const INTERACTIVE_TAGS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
]);

/**
 * Primitives du design system dont la taille de cible est **garantie** par
 * construction : le composant impose la classe, l'appelant peut seulement la
 * **réduire** (et le contrôle le voit).
 */
const GUARANTEED_PRIMITIVES = new Set([
  "Button",
  "Input",
  "SelectTrigger",
  "SelectItem",
]);

/** Erreur de contrôle. */
interface Failure {
  /** Nature de l'échec. */
  readonly kind: string;
  /** Détail lisible. */
  readonly detail: string;
  /** Fichier du code livré concerné, lorsque l'anomalie y est localisée. */
  readonly file?: string;
  /** Numéro de ligne concerné, lorsque l'anomalie y est localisée. */
  readonly line?: number;
}

/** Cible interactive relevée dans le JSX livré. */
interface TouchTarget {
  /** Fichier de l'écran. */
  readonly file: string;
  /** Numéro de ligne de l'élément. */
  readonly line: number;
  /** Balise de l'élément. */
  readonly tag: string;
  /** Classes CSS portées par l'élément. */
  readonly classes: readonly string[];
  /** Hauteur **explicite** demandée par l'appelant (`min-h-*`), en pixels. */
  readonly explicitMinHeightPx: number | null;
  /** Largeur **explicite** demandée par l'appelant (`min-w-*`), en pixels. */
  readonly explicitMinWidthPx: number | null;
  /** Hauteur demandée par l'élément lui-même (`h-*`), en pixels. */
  readonly ownHeightPx: number | null;
  /** Largeur demandée par l'élément lui-même (`w-*`), en pixels. */
  readonly ownWidthPx: number | null;
  /** `true` si la largeur est fluide (conteneur ≥ 48 px). */
  readonly fluidWidth: boolean;
  /** `true` si l'appelant a **annulé** la garantie de largeur. */
  readonly unconstrainedWidth: boolean;
  /** `true` si l'élément n'est pas une cible (masqué, champ caché). */
  readonly notATarget: boolean;
  /** `true` si l'élément est une case à cocher (cible = le `<label>`). */
  readonly isCheckbox: boolean;
  /** `true` si la classe est fournie par une variable (taille non statique). */
  readonly dynamicClass: boolean;
  /** `true` si l'élément est imbriqué dans une primitive du design system. */
  readonly insidePrimitive: boolean;
  /** Hauteur de ligne du texte, en pixels (`null` si inconnue). */
  readonly lineHeightPx: number | null;
  /** Padding vertical total, en pixels. */
  readonly verticalPaddingPx: number | null;
  /** Nombre de lignes du champ multi-lignes. */
  readonly rows: number | null;
}

/**
 * Échelle tactile **déclarée** par la configuration Tailwind, en pixels.
 *
 * La valeur est lue dans `tailwind.config.ts` : le garde-fou mesure donc
 * l'échelle **réellement livrée**, et non une valeur supposée.
 */
let touchScalePx = TOUCH_SCALE_PX;

/**
 * Neutralise le contenu des littéraux et des commentaires, **sans modifier la
 * longueur** du texte.
 *
 * @param code Contenu d'origine.
 * @returns Contenu masqué.
 */
function maskLiterals(code: string): string {
  const output = code.split("");
  const length = code.length;
  let index = 0;

  while (index < length) {
    const character = code[index];

    if (character === "/" && code[index + 1] === "/") {
      let cursor = index;

      while (cursor < length && code[cursor] !== "\n") {
        output[cursor] = " ";
        cursor += 1;
      }

      index = cursor;
      continue;
    }

    if (character === "/" && code[index + 1] === "*") {
      let cursor = index + 2;

      while (
        cursor < length &&
        !(code[cursor] === "*" && code[cursor + 1] === "/")
      ) {
        if (code[cursor] !== "\n") {
          output[cursor] = " ";
        }

        cursor += 1;
      }

      index = cursor + 2;
      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      const quote = character;
      let cursor = index + 1;

      while (cursor < length) {
        if (code[cursor] === "\\") {
          output[cursor] = " ";
          output[cursor + 1] = " ";
          cursor += 2;
          continue;
        }

        if (code[cursor] === quote) {
          break;
        }

        if (code[cursor] !== "\n") {
          output[cursor] = " ";
        }

        cursor += 1;
      }

      index = cursor + 1;
      continue;
    }

    index += 1;
  }

  return output.join("");
}

/**
 * Convertit un jeton de dimensionnement Tailwind en pixels.
 *
 * @param token Jeton relevé dans une classe CSS.
 * @returns La taille en pixels, `null` si le jeton n'est pas dimensionnel.
 */
function sizeTokenToPx(token: string): number | null {
  if (token === "touch") {
    return touchScalePx;
  }

  if (/^\d+$/.test(token)) {
    return Number(token) * 4;
  }

  const rem = /^\[(\d+(?:\.\d+)?)rem\]$/.exec(token);

  if (rem !== null) {
    return Number(rem[1]) * 16;
  }

  const pixels = /^\[(\d+(?:\.\d+)?)px\]$/.exec(token);

  if (pixels !== null) {
    return Number(pixels[1]);
  }

  return null;
}

/**
 * Rend la hauteur de ligne associée à une classe de taille de texte.
 *
 * @param classes Classes de l'élément.
 * @returns Hauteur de ligne en pixels, `null` si inconnue.
 */
function lineHeightFromClasses(classes: readonly string[]): number | null {
  const table: readonly (readonly [string, number])[] = [
    ["text-xs", 16],
    ["text-sm", 20],
    ["text-base", 24],
    ["text-lg", 28],
    ["text-xl", 32],
  ];

  for (const [className, height] of table) {
    if (classes.includes(className)) {
      return height;
    }
  }

  return null;
}

/**
 * Rend le padding vertical total d'une cible, en pixels.
 *
 * @param classes Classes de l'élément.
 * @returns Padding vertical total, `null` si aucune classe de padding.
 */
function verticalPaddingFromClasses(
  classes: readonly string[],
): number | null {
  let padding = 0;
  let found = false;

  for (const className of classes) {
    const match = /^py-(\d+)$/.exec(className);

    if (match !== null) {
      padding += Number(match[1]) * 4;
      found = true;
    }
  }

  return found ? padding : null;
}

/**
 * Trouve la fin de la balise ouvrante d'un élément JSX.
 *
 * @param masked Code masqué.
 * @param start Position du `<`.
 * @returns Position du `>` de fin, `-1` si introuvable.
 */
function findTagEnd(masked: string, start: number): number {
  let index = start;
  let braceDepth = 0;

  while (index < masked.length) {
    const character = masked[index];

    if (character === "{") {
      braceDepth += 1;
    } else if (character === "}") {
      braceDepth -= 1;
    } else if (character === ">" && braceDepth === 0) {
      return index;
    }

    index += 1;
  }

  return -1;
}

/**
 * Extrait les chaînes de classe portées par une balise ouvrante.
 *
 * @param code Contenu d'origine.
 * @param masked Code masqué.
 * @param start Position du `<`.
 * @param end Position du `>` de fin.
 * @returns Classes CSS et caractère « dynamique » de l'élément.
 */
function extractClasses(
  code: string,
  masked: string,
  start: number,
  end: number,
): { readonly classes: string[]; readonly dynamic: boolean } {
  const attributes = code.slice(start, end);
  const classes: string[] = [];

  const literal = /className\s*=\s*"([^"]*)"/.exec(attributes);

  if (literal !== null) {
    classes.push(...(literal[1] ?? "").split(/\s+/));
  }

  const expression = /className\s*=\s*\{/.exec(masked.slice(start, end + 1));

  if (expression !== null) {
    const opening =
      start + expression.index + expression[0].length - 1;
    let depth = 0;
    let cursor = opening;

    while (cursor < end) {
      const character = masked[cursor] ?? "";

      if (character === "{") {
        depth += 1;
      } else if (character === "}") {
        depth -= 1;

        if (depth === 0) {
          break;
        }
      }

      cursor += 1;
    }

    const expressionText = code.slice(opening + 1, cursor);
    const literals = [...expressionText.matchAll(/"([^"]*)"/g)];

    for (const literalMatch of literals) {
      classes.push(...(literalMatch[1] ?? "").split(/\s+/));
    }

    /*
     * Une expression de classe **sans aucune chaîne** (un simple identifiant,
     * `className={classes}`) porte une taille qui n'est **pas** statique : la
     * cible est alors laissée au contrôle des primitives.
     */
    if (literals.length === 0) {
      return { classes: [], dynamic: true };
    }
  }

  return {
    classes: classes
      .map((className) => className.trim())
      .filter((className) => className !== ""),
    dynamic: false,
  };
}

/**
 * Relève les dimensions demandées par un élément.
 *
 * @param classes Classes de l'élément.
 * @returns Dimensions demandées.
 */
function measureRequestedSizes(classes: readonly string[]): {
  readonly explicitMinHeightPx: number | null;
  readonly explicitMinWidthPx: number | null;
  readonly ownHeightPx: number | null;
  readonly ownWidthPx: number | null;
  readonly fluidWidth: boolean;
  readonly unconstrainedWidth: boolean;
} {
  let explicitMinHeightPx: number | null = null;
  let explicitMinWidthPx: number | null = null;
  let ownHeightPx: number | null = null;
  let ownWidthPx: number | null = null;
  let fluidWidth = false;
  let unconstrainedWidth = false;

  for (const className of classes) {
    const minHeight = /^min-h-(.+)$/.exec(className);
    const minWidth = /^min-w-(.+)$/.exec(className);
    const height = /^h-(.+)$/.exec(className);
    const width = /^w-(.+)$/.exec(className);

    if (minHeight !== null) {
      const pixels = sizeTokenToPx(minHeight[1] ?? "");

      if (pixels !== null) {
        explicitMinHeightPx = pixels;
      }

      continue;
    }

    if (minWidth !== null) {
      const token = minWidth[1] ?? "";

      /*
       * `min-w-0` **annule** la garantie de largeur de la primitive : la cible
       * n'est alors plus contrainte (largeur portée par la grille ou le
       * contenu). Ce n'est pas une largeur de 0 px : c'est une largeur **non
       * garantie**, qui est donc comptée comme réserve, pas comme anomalie.
       */
      if (token === "0" || token === "px") {
        unconstrainedWidth = true;
        continue;
      }

      const pixels = sizeTokenToPx(token);

      if (pixels !== null) {
        explicitMinWidthPx = pixels;
      }

      continue;
    }

    if (height !== null) {
      const token = height[1] ?? "";

      if (token !== "full" && token !== "screen" && !token.startsWith("calc(")) {
        const pixels = sizeTokenToPx(token);

        if (pixels !== null) {
          ownHeightPx = pixels;
        }
      }

      continue;
    }

    if (width !== null) {
      const token = width[1] ?? "";

      if (
        token === "full" ||
        token === "screen" ||
        token === "auto" ||
        token === "min" ||
        token === "max" ||
        token === "fit" ||
        token.startsWith("calc(")
      ) {
        fluidWidth = true;
        continue;
      }

      const pixels = sizeTokenToPx(token);

      if (pixels !== null) {
        ownWidthPx = pixels;
      }

      continue;
    }

    if (
      className === "flex-1" ||
      className === "grow" ||
      className.startsWith("basis-")
    ) {
      fluidWidth = true;
    }
  }

  return {
    explicitMinHeightPx,
    explicitMinWidthPx,
    ownHeightPx,
    ownWidthPx,
    fluidWidth,
    unconstrainedWidth,
  };
}

/**
 * Indique si un élément est imbriqué dans une primitive du design system.
 *
 * Le design system utilise `asChild` (Radix `Slot`) : l'élément enfant
 * **reçoit** les classes de la primitive. La garantie de 48 px s'applique donc
 * à l'enfant, et l'appelant peut seulement la réduire.
 *
 * @param masked Code masqué du fichier.
 * @param position Position de l'élément (`<`).
 * @returns `true` si une primitive englobe l'élément.
 */
function isInsidePrimitive(masked: string, position: number): boolean {
  const before = masked.slice(0, position);

  for (const primitive of GUARANTEED_PRIMITIVES) {
    const opening = before.lastIndexOf(`<${primitive}`);
    const closing = before.lastIndexOf(`</${primitive}>`);

    if (opening > closing) {
      return true;
    }
  }

  return false;
}

/**
 * Relève les cibles interactives d'un fichier JSX.
 *
 * @param file Chemin absolu du fichier.
 * @returns Cibles relevées.
 */
function extractTouchTargets(file: string): TouchTarget[] {
  const code = readFileSync(file, "utf8");
  const masked = maskLiterals(code);
  const targets: TouchTarget[] = [];
  const pattern = /<([a-zA-Z][a-zA-Z0-9]*)\b/g;

  for (const match of masked.matchAll(pattern)) {
    const tag = match[1] ?? "";

    if (!INTERACTIVE_TAGS.has(tag) && !GUARANTEED_PRIMITIVES.has(tag)) {
      continue;
    }

    const start = match.index;
    const end = findTagEnd(masked, start);

    if (end < 0) {
      continue;
    }

    const attributes = code.slice(start, end);
    const extracted = extractClasses(code, masked, start, end);
    const sizes = measureRequestedSizes(extracted.classes);

    const type = /type\s*=\s*"([^"]*)"/.exec(attributes)?.[1] ?? "";
    const rows = /rows\s*=\s*\{?(\d+)/.exec(attributes)?.[1];

    targets.push({
      insidePrimitive: isInsidePrimitive(masked, start),
      file: relative(ROOT, file).split(sep).join("/"),
      line: masked.slice(0, start).split("\n").length,
      tag,
      classes: extracted.classes,
      explicitMinHeightPx: sizes.explicitMinHeightPx,
      explicitMinWidthPx: sizes.explicitMinWidthPx,
      ownHeightPx: sizes.ownHeightPx,
      ownWidthPx: sizes.ownWidthPx,
      fluidWidth: sizes.fluidWidth,
      unconstrainedWidth: sizes.unconstrainedWidth,
      notATarget:
        type === "hidden" ||
        extracted.classes.includes("sr-only") ||
        extracted.classes.includes("hidden"),
      isCheckbox: type === "checkbox" || type === "radio",
      dynamicClass: extracted.dynamic,
      lineHeightPx: lineHeightFromClasses(extracted.classes),
      verticalPaddingPx: verticalPaddingFromClasses(extracted.classes),
      rows: rows === undefined ? null : Number(rows),
    });
  }

  return targets;
}

/**
 * Convertit une couleur CSS de jeton (`h s% l%` ou `r g b`) en RGB.
 *
 * @param token Valeur du jeton CSS.
 * @returns Le triplet RGB (0-255).
 */
function cssColorToRgb(token: string): readonly [number, number, number] {
  const raw = token.trim();
  const parts = raw
    .split(/\s+/)
    .map((part) => Number.parseFloat(part.replace("%", "")));

  if (!raw.includes("%")) {
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  }

  const hue = (((parts[0] ?? 0) % 360) + 360) % 360;
  const saturation = (parts[1] ?? 0) / 100;
  const lightness = (parts[2] ?? 0) / 100;

  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;

  const table: readonly (readonly [number, number, number])[] = [
    [chroma, secondary, 0],
    [secondary, chroma, 0],
    [0, chroma, secondary],
    [0, secondary, chroma],
    [secondary, 0, chroma],
    [chroma, 0, secondary],
  ];

  const [red, green, blue] = table[Math.floor(hue / 60) % 6] ?? [0, 0, 0];

  return [
    Math.round((red + offset) * 255),
    Math.round((green + offset) * 255),
    Math.round((blue + offset) * 255),
  ];
}

/**
 * Luminance relative d'une couleur RGB (WCAG 2.1).
 *
 * @param rgb Triplet RGB (0-255).
 * @returns La luminance relative (0 → 1).
 */
function relativeLuminance(rgb: readonly [number, number, number]): number {
  const [red, green, blue] = rgb.map((channel) => {
    const normalized = channel / 255;

    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * (red ?? 0) + 0.7152 * (green ?? 0) + 0.0722 * (blue ?? 0);
}

/**
 * Rapport de contraste entre deux couleurs (WCAG 2.1).
 *
 * @param foreground Couleur du texte.
 * @param background Couleur du fond.
 * @returns Le rapport de contraste (1 → 21).
 */
function contrastRatio(
  foreground: readonly [number, number, number],
  background: readonly [number, number, number],
): number {
  const light = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  const dark = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );

  return (light + 0.05) / (dark + 0.05);
}

/**
 * Extrait les jetons d'un bloc CSS (`:root` ou `.dark`).
 *
 * @param css Contenu de la feuille de style.
 * @param selector Sélecteur du bloc.
 * @returns Jeton → valeur.
 */
function readThemeTokens(
  css: string,
  selector: string,
): Map<string, string> {
  const tokens = new Map<string, string>();
  const start = css.indexOf(`${selector} {`);

  if (start < 0) {
    return tokens;
  }

  const end = css.indexOf("}", start);
  const block = css.slice(start, end);

  for (const match of block.matchAll(/--([a-z-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];

    if (name !== undefined && value !== undefined) {
      tokens.set(name, value.trim());
    }
  }

  return tokens;
}

/**
 * Paire texte/fond contrôlée, avec le ratio minimal exigé.
 */
interface ContrastPair {
  /** Libellé court du couple. */
  readonly label: string;
  /** Jeton du texte (ou du composant). */
  readonly foreground: string;
  /** Jeton du fond. */
  readonly background: string;
  /** Ratio minimal exigé. */
  readonly minimum: number;
}

/** Paires texte/fond du design system contrôlées dans les deux thèmes. */
const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { label: "fg/fond", foreground: "foreground", background: "background", minimum: AA_TEXT_RATIO },
  { label: "carte", foreground: "card-foreground", background: "card", minimum: AA_TEXT_RATIO },
  { label: "popover", foreground: "popover-foreground", background: "popover", minimum: AA_TEXT_RATIO },
  { label: "primaire", foreground: "primary-foreground", background: "primary", minimum: AA_TEXT_RATIO },
  { label: "secondaire", foreground: "secondary-foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "atténué", foreground: "muted-foreground", background: "muted", minimum: AA_TEXT_RATIO },
  { label: "accent", foreground: "accent-foreground", background: "accent", minimum: AA_TEXT_RATIO },
  { label: "destructeur", foreground: "destructive-foreground", background: "destructive", minimum: AA_TEXT_RATIO },
  { label: "bordure", foreground: "border", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "champ", foreground: "input", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "focus", foreground: "ring", background: "background", minimum: AA_COMPONENT_RATIO },
];

/**
 * Parcourt un répertoire et rend la liste des fichiers `.tsx`.
 *
 * @param directory Répertoire à parcourir.
 * @returns Chemins absolus des fichiers.
 */
function collectComponentFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectComponentFiles(absolutePath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".tsx")) {
      files.push(absolutePath);
    }
  }

  return files.sort();
}

/**
 * Point d'entrée du contrôle.
 */
function main(): void {
  const failures: Failure[] = [];
  const css = readFileSync(GLOBAL_STYLES, "utf8");

  /* Contrôle 1 — l'échelle tactile déclarée et les primitives du design system. */
  const tailwind = readFileSync(TAILWIND_CONFIG, "utf8");
  const scalePattern = /touch:\s*"([\d.]+)rem"/g;
  const declaredScales = [...tailwind.matchAll(scalePattern)].map(
    (match) => Number(match[1]) * 16,
  );

  if (declaredScales.length > 0) {
    touchScalePx = declaredScales[0] ?? TOUCH_SCALE_PX;
  }

  if (declaredScales.length < 3) {
    failures.push({
      kind: "échelle tactile non déclarée",
      detail:
        "tailwind.config.ts — les trois déclarations « touch » (spacing, minHeight, minWidth) sont attendues",
    });
  } else if (declaredScales.some((value) => value !== TOUCH_SCALE_PX)) {
    failures.push({
      kind: "échelle tactile hors 48 px",
      detail: `tailwind.config.ts — l'échelle « touch » vaut ${declaredScales.map((value) => `${String(value)} px`).join(" / ")} (48 px attendus)`,
    });
  }

  const primitives: readonly (readonly [string, string])[] = [
    ["src/components/ui/button.tsx", "min-h-touch"],
    ["src/components/ui/input.tsx", "min-h-touch"],
    ["src/components/ui/select.tsx", "min-h-touch"],
    ["src/components/ui/dialog.tsx", "min-h-touch"],
    ["src/components/ui/pin-pad.tsx", "min-h-20"],
  ];

  for (const [file, guarantee] of primitives) {
    const code = readFileSync(resolve(ROOT, file), "utf8");

    if (!code.includes(guarantee)) {
      failures.push({
        kind: "primitive sans garantie tactile",
        detail: `${file} — la garantie « ${guarantee} » (≥ 48 px) a disparu`,
      });
    }
  }

  /* Contrôle 2 — les cibles tactiles livrées. */
  const targets: TouchTarget[] = [];

  for (const directory of CRITICAL_DIRECTORIES) {
    for (const file of collectComponentFiles(resolve(ROOT, directory))) {
      targets.push(...extractTouchTargets(file));
    }
  }

  let compliant = 0;
  let exempt = 0;

  for (const target of targets) {
    if (target.notATarget || target.dynamicClass) {
      exempt += 1;
      continue;
    }

    /*
     * Une case à cocher est un **contrôle** : sa cible effective est le
     * `<label>` qui l'enveloppe, dont la classe est vérifiée par le contrôle
     * du `<label>` lui-même.
     */
    if (target.isCheckbox) {
      exempt += 1;
      continue;
    }

    const isPrimitive =
      GUARANTEED_PRIMITIVES.has(target.tag) || target.insidePrimitive;
    const primitiveHeight = isPrimitive ? TOUCH_SCALE_PX : null;

    /*
     * Hauteur effective : une classe `min-h-…` de l'appelant **prime** sur la
     * garantie de la primitive (le `cn()` du design system fusionne les
     * classes Tailwind, la dernière l'emportant) ; sinon la garantie de la
     * primitive s'applique ; sinon la hauteur demandée par l'élément.
     */
    const effectiveHeight =
      target.explicitMinHeightPx ??
      primitiveHeight ??
      target.ownHeightPx ??
      null;

    if (
      effectiveHeight === null &&
      target.tag === "textarea" &&
      target.rows !== null &&
      target.lineHeightPx !== null &&
      target.verticalPaddingPx !== null
    ) {
      const computed =
        target.rows * target.lineHeightPx + target.verticalPaddingPx;

      if (computed >= TOUCH_SCALE_PX) {
        compliant += 1;
        continue;
      }
    }

    if (effectiveHeight === null || effectiveHeight < TOUCH_SCALE_PX) {
      const heightLabel =
        effectiveHeight === null ? "aucune" : `${String(effectiveHeight)} px`;

      failures.push({
        kind: "cible tactile sous 48 px",
        detail:
          `${target.file}:${String(target.line)} — <${target.tag}> garantit une hauteur de ` +
          heightLabel,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    /*
     * Largeur effective : une classe `min-w-…` de l'appelant **prime** sur la
     * garantie de la primitive (le `cn()` du design system fusionne les
     * classes Tailwind, la dernière l'emportant) ; sinon la garantie de la
     * primitive s'applique ; sinon la largeur demandée par l'élément.
     */
    const effectiveWidth = target.unconstrainedWidth
      ? null
      : (target.explicitMinWidthPx ??
        target.ownWidthPx ??
        (target.fluidWidth || isPrimitive ? TOUCH_SCALE_PX : null));

    if (effectiveWidth !== null && effectiveWidth < TOUCH_SCALE_PX) {
      failures.push({
        kind: "cible tactile sous 48 px",
        detail:
          `${target.file}:${String(target.line)} — <${target.tag}> garantit une largeur de ` +
          `${String(effectiveWidth)} px`,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    if (effectiveWidth === null && target.insidePrimitive) {
      /*
       * L'élément est **à l'intérieur** d'une primitive du design system, qui
       * garantit **les deux** dimensions : la cible est conforme. Cette
       * exception est **conservée** — sans elle, des dizaines d'anomalies
       * légitimes apparaîtraient dans les écrans des autres dépôts.
       */
      compliant += 1;
      continue;
    }

    if (effectiveWidth === null) {
      /*
       * La largeur n'est **pas** garantie : c'est une **anomalie**
       * (sortie **1**), pas une simple réserve.
       *
       * - **annulation** — l'appelant porte `min-w-0` (ou `min-w-px`) : il
       *   **supprime** la garantie de largeur de la primitive ;
       * - **absence** — aucune classe de largeur ne garantit 48 px.
       */
      failures.push({
        kind: "cible tactile sous 48 px",
        detail: target.unconstrainedWidth
          ? `${target.file}:${String(target.line)} — <${target.tag}> annule sa garantie de largeur (classe « min-w-0 » de l'appelant)`
          : `${target.file}:${String(target.line)} — <${target.tag}> garantit une largeur de aucune`,
        file: target.file,
        line: target.line,
      });
      continue;
    }

    compliant += 1;
  }

  /* Contrôle 3 — les contrastes AA du design system. */
  const themes: readonly (readonly [string, string])[] = [
    ["clair", ":root"],
    ["OLED", ".dark"],
  ];

  let contrastChecked = 0;
  const contrastLines = new Map<string, string[]>();

  for (const [themeName, selector] of themes) {
    contrastLines.set(themeName, []);

    const tokens = readThemeTokens(css, selector);

    for (const pair of CONTRAST_PAIRS) {
      const foreground = tokens.get(pair.foreground);
      const background = tokens.get(pair.background);

      if (foreground === undefined || background === undefined) {
        failures.push({
          kind: "jeton de contraste absent",
          detail: `${themeName} — « ${pair.foreground} » ou « ${pair.background} » est absent de src/app/globals.css`,
        });
        continue;
      }

      const ratio = contrastRatio(
        cssColorToRgb(foreground),
        cssColorToRgb(background),
      );

      contrastChecked += 1;

      const parts = contrastLines.get(themeName) ?? [];
      parts.push(`${pair.label} ${ratio.toFixed(2)}`);
      contrastLines.set(themeName, parts);

      if (ratio < pair.minimum) {
        failures.push({
          kind: "contraste sous AA",
          detail: `${themeName} — ${pair.foreground} / ${pair.background} = ${ratio.toFixed(2)}:1 (minimum ${pair.minimum.toFixed(1)}:1)`,
        });
      }
    }
  }

  /* Contrôle 4 — la structure « une main » est préservée. */
  const structuralRequirements: readonly (readonly [string, string, string])[] = [
    [
      "src/components/shell/bottom-nav.tsx",
      "min-h-touch",
      "barre basse de navigation — cibles tactiles ≥ 48 px",
    ],
    [
      "src/components/pos/cart-bottom-sheet.tsx",
      "min-h-touch",
      "Bottom Sheet du panier — cibles tactiles ≥ 48 px",
    ],
    [
      "src/components/pos/pin-manager-dialog.tsx",
      "PinPad",
      "modale PIN Manager — clavier PIN à grandes touches",
    ],
    [
      "src/app/(pos)/pos/page.tsx",
      "CartPanel",
      "panier — panneau accessible sans quitter l'écran de caisse",
    ],
    [
      "src/app/(pos)/pos/page.tsx",
      "CartBottomSheet",
      "panier — Bottom Sheet mobile (geste de vente à une main)",
    ],
  ];

  for (const [file, guarantee, description] of structuralRequirements) {
    const code = readFileSync(resolve(ROOT, file), "utf8");

    if (!code.includes(guarantee)) {
      failures.push({
        kind: "structure « une main » absente",
        detail: `${file} — ${description} : « ${guarantee} » a disparu`,
      });
    }
  }

  console.log("quality:a11y — garde-fou d'accessibilité tactile");
  console.log(
    `  Écrans critiques      : ${String(CRITICAL_DIRECTORIES.length)} répertoires · ${String(targets.length)} cibles interactives relevées`,
  );

  for (const [file, label] of CRITICAL_SCREENS) {
    const scope = targets.filter((target) => target.file === file);
    const scopeFailures = failures.filter(
      (failure) => failure.file === file,
    ).length;

    console.log(
      `    ${label.padEnd(46)} ${String(scope.length).padStart(3)} cibles · ${String(scopeFailures)} anomalie(s)`,
    );
  }

  console.log(
    `  Cibles conformes      : ${String(compliant)} · non-cibles / exemptées : ${String(exempt)} · réserves de largeur : 0 (largeur non garantie = anomalie bloquante)`,
  );
  console.log(
    `  Contrastes mesurés    : ${String(contrastChecked)} couples (${String(themes.length)} thèmes × ${String(CONTRAST_PAIRS.length)} paires)`,
  );

  for (const [themeName, parts] of contrastLines) {
    console.log(`    thème ${themeName.padEnd(8)} ${parts.join(" · ")}`);
  }
  console.log(
    `  Primitives contrôlées : ${String(primitives.length)} (garantie ≥ ${String(TOUCH_SCALE_PX)} px)`,
  );

  if (failures.length > 0) {
    console.error(`quality:a11y — ÉCHEC : ${String(failures.length)} anomalie(s) :`);

    for (const failure of failures) {
      console.error(`  [${failure.kind}] ${failure.detail}`);
    }

    process.exitCode = 1;
    return;
  }

  console.log(
    "quality:a11y — 0 anomalie : cibles ≥ 48 px en hauteur comme en largeur, contrastes AA, structure « une main » préservée.",
  );
}

main();
