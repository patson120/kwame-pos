import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Preuve des **36 paires de contraste** du design system — `CDC v2.32` § 4.3,
 * `NFR-07`, `UI-09`.
 *
 * ## Ce que la preuve démontre
 *
 * Le design system « claymorphic modernisé » expose **36 couples** texte/fond
 * mesurés : **19** en thème clair et **17** en thème OLED (Mode ENEO). Chaque
 * couple est **recalculé** à partir des jetons réellement servis par
 * `src/app/globals.css` — la preuve ne relit pas un rapport, elle rejoue le
 * calcul WCAG 2.1 sur la feuille de style livrée.
 *
 * ## Ce qu'elle ne remplace pas
 *
 * Le garde-fou `quality:a11y` (`scripts/check-a11y.ts`, dépôt `p6-recette`)
 * mesure **11** paires par thème : l'extension à 36 est un travail de
 * `P10.4`. Cette preuve couvre, **dans le dépôt `p1-socle`**, les 25 paires
 * restantes — sans jamais affaiblir le garde-fou.
 *
 * ## Pourquoi la lecture des jetons est aussi fragile qu'elle est lisible
 *
 * Le garde-fou analyse le bloc de thème comme du **texte** : une valeur
 * chaînée par `var(--x)` y serait réinterprétée et masquerait le jeton
 * d'origine. Les alias de rôle (`--surface-bg`, `--surface-1`…) sont donc
 * **dupliqués** et non chaînés — cette preuve vérifie au passage que les deux
 * écritures portent la **même valeur**.
 */

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Ratio minimal exigé pour un texte (WCAG 2.1 — AA). */
const AA_TEXT_RATIO = 4.5;

/** Ratio minimal exigé pour un composant graphique (WCAG 2.1 — 1.4.11). */
const AA_COMPONENT_RATIO = 3;

/**
 * Lit la feuille de style du design system.
 *
 * @returns Le contenu de `src/app/globals.css`.
 */
function readGlobals(): string {
  return readFileSync(`${ROOT}src/app/globals.css`, "utf8");
}

/**
 * Extrait les jetons d'un bloc de thème (`:root` ou `.dark`).
 *
 * @param css Feuille de style complète.
 * @param selector Sélecteur du bloc (`":root"` ou `".dark"`).
 * @returns Les jetons, du nom à la valeur brute.
 */
function readThemeTokens(
  css: string,
  selector: string,
): ReadonlyMap<string, string> {
  const tokens = new Map<string, string>();
  const start = css.indexOf(`${selector} {`);

  expect(start, `bloc CSS « ${selector} » introuvable`).toBeGreaterThanOrEqual(0);

  const end = css.indexOf("}", start);
  const block = css.slice(start, end);

  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];

    if (name !== undefined && value !== undefined) {
      tokens.set(name, value.trim());
    }
  }

  return tokens;
}

/**
 * Convertit une valeur de jeton en triplet RGB.
 *
 * Le design system utilise deux notations : les jetons sémantiques sont des
 * triplets **HSL** (`220 25% 97%`), les jetons de marque et les couleurs
 * d'état sont des triplets **RGB** exacts (`245 158 11` pour l'ambre
 * `#F59E0B`). La présence du signe `%` distingue les deux notations.
 *
 * @param token Valeur du jeton.
 * @returns Le triplet RGB.
 */
function tokenToRgb(token: string): readonly [number, number, number] {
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

/** Couple de contraste mesuré. */
interface ContrastCase {
  /** Libellé du couple. */
  readonly label: string;
  /** Jeton du texte (ou du composant). */
  readonly foreground: string;
  /** Jeton du fond. */
  readonly background: string;
  /** Ratio minimal exigé. */
  readonly minimum: number;
}

/** Les **19** paires du thème clair. */
const LIGHT_PAIRS: readonly ContrastCase[] = [
  { label: "texte principal / fond", foreground: "foreground", background: "surface-bg", minimum: AA_TEXT_RATIO },
  { label: "texte principal / surface 1", foreground: "foreground", background: "surface-1", minimum: AA_TEXT_RATIO },
  { label: "texte principal / surface 2", foreground: "foreground", background: "surface-2", minimum: AA_TEXT_RATIO },
  { label: "texte principal / surface surélevée", foreground: "foreground", background: "surface-raised", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / fond", foreground: "muted-foreground", background: "surface-bg", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / surface 1", foreground: "muted-foreground", background: "surface-1", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / surface 2", foreground: "muted-foreground", background: "surface-2", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / surface enfoncée", foreground: "muted-foreground", background: "surface-sunken", minimum: AA_TEXT_RATIO },
  { label: "texte secondaire / surface 2", foreground: "secondary-foreground", background: "surface-2", minimum: AA_TEXT_RATIO },
  { label: "texte sur bouton primaire", foreground: "primary-foreground", background: "primary", minimum: AA_TEXT_RATIO },
  { label: "texte sur bouton destructeur", foreground: "destructive-foreground", background: "destructive", minimum: AA_TEXT_RATIO },
  { label: "texte sur accent ambré", foreground: "accent-foreground", background: "accent", minimum: AA_TEXT_RATIO },
  { label: "bordure par défaut / fond", foreground: "border", background: "surface-bg", minimum: AA_COMPONENT_RATIO },
  { label: "bordure par défaut / surface 1", foreground: "border", background: "surface-1", minimum: AA_COMPONENT_RATIO },
  { label: "bordure par défaut / surface 2", foreground: "border", background: "surface-2", minimum: AA_COMPONENT_RATIO },
  { label: "bordure forte / fond", foreground: "border-strong", background: "surface-bg", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / fond", foreground: "ring", background: "surface-bg", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / surface 1", foreground: "ring", background: "surface-1", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / surface enfoncée", foreground: "ring", background: "surface-sunken", minimum: AA_COMPONENT_RATIO },
];

/** Les **17** paires du thème OLED (Mode ENEO). */
const DARK_PAIRS: readonly ContrastCase[] = [
  { label: "texte principal / fond", foreground: "foreground", background: "background", minimum: AA_TEXT_RATIO },
  { label: "texte de carte / carte", foreground: "card-foreground", background: "card", minimum: AA_TEXT_RATIO },
  { label: "texte de fenêtre surgissante / fenêtre", foreground: "popover-foreground", background: "popover", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / surface enfoncée", foreground: "muted-foreground", background: "muted", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / carte", foreground: "muted-foreground", background: "card", minimum: AA_TEXT_RATIO },
  { label: "texte atténué / surface 2", foreground: "muted-foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "texte secondaire / surface 2", foreground: "secondary-foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "texte sur bouton primaire", foreground: "primary-foreground", background: "primary", minimum: AA_TEXT_RATIO },
  { label: "texte sur bouton destructeur", foreground: "destructive-foreground", background: "destructive", minimum: AA_TEXT_RATIO },
  { label: "texte sur accent ambré", foreground: "accent-foreground", background: "accent", minimum: AA_TEXT_RATIO },
  { label: "bordure par défaut / fond", foreground: "border", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "bordure de champ / fond", foreground: "input", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / fond", foreground: "ring", background: "background", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / carte", foreground: "ring", background: "card", minimum: AA_COMPONENT_RATIO },
  { label: "anneau de focus / surface 2", foreground: "ring", background: "secondary", minimum: AA_COMPONENT_RATIO },
  { label: "texte principal / surface 2", foreground: "foreground", background: "secondary", minimum: AA_TEXT_RATIO },
  { label: "texte principal / surface enfoncée", foreground: "foreground", background: "muted", minimum: AA_TEXT_RATIO },
];

const GLOBALS = readGlobals();
const LIGHT_TOKENS = readThemeTokens(GLOBALS, ":root");
const DARK_TOKENS = readThemeTokens(GLOBALS, ".dark");

describe("design system — 19 paires de contraste du thème clair (NFR-07)", () => {
  it.each(LIGHT_PAIRS)("$label reste ≥ AA", (pair) => {
    const foreground = LIGHT_TOKENS.get(pair.foreground);
    const background = LIGHT_TOKENS.get(pair.background);

    expect(foreground, `jeton « ${pair.foreground} » absent`).toBeDefined();
    expect(background, `jeton « ${pair.background} » absent`).toBeDefined();

    const ratio = contrastRatio(
      tokenToRgb(foreground ?? ""),
      tokenToRgb(background ?? ""),
    );

    expect(
      ratio,
      `${pair.foreground} / ${pair.background} = ${ratio.toFixed(2)}:1 (minimum ${pair.minimum.toFixed(1)}:1)`,
    ).toBeGreaterThanOrEqual(pair.minimum);
  });
});

describe("design system — 17 paires de contraste du thème OLED (UI-09)", () => {
  it.each(DARK_PAIRS)("$label reste ≥ AA", (pair) => {
    const foreground = DARK_TOKENS.get(pair.foreground);
    const background = DARK_TOKENS.get(pair.background);

    expect(foreground, `jeton « ${pair.foreground} » absent`).toBeDefined();
    expect(background, `jeton « ${pair.background} » absent`).toBeDefined();

    const ratio = contrastRatio(
      tokenToRgb(foreground ?? ""),
      tokenToRgb(background ?? ""),
    );

    expect(
      ratio,
      `${pair.foreground} / ${pair.background} = ${ratio.toFixed(2)}:1 (minimum ${pair.minimum.toFixed(1)}:1)`,
    ).toBeGreaterThanOrEqual(pair.minimum);
  });
});

describe("design system — cohérence des alias de rôle (CDC v2.32 § 4.3)", () => {
  it.each([
    ["surface-bg", "background"],
    ["surface-1", "card"],
    ["surface-2", "secondary"],
    ["surface-sunken", "muted"],
    ["surface-raised", "popover"],
    ["border-strong", "input"],
  ])("l'alias %s porte la valeur de %s", (alias, source) => {
    expect(LIGHT_TOKENS.get(alias)).toBe(LIGHT_TOKENS.get(source));
  });

  it.each([
    ["surface-bg", "background"],
    ["surface-1", "card"],
    ["surface-2", "secondary"],
    ["surface-sunken", "muted"],
    ["surface-raised", "popover"],
    ["border-strong", "input"],
  ])("l'alias OLED %s porte la valeur de %s", (alias, source) => {
    expect(DARK_TOKENS.get(alias)).toBe(DARK_TOKENS.get(source));
  });
});

describe("design system — surfaces OLED inchangées (UI-09, CTX-01)", () => {
  it.each([
    ["background", "240 10% 4%", "#09090B"],
    ["card", "240 5% 8%", "#131315"],
    ["secondary", "240 4% 16%", "#27272A"],
    ["muted", "240 4% 14%", "#222225"],
    ["popover", "240 5% 9%", "#161618"],
  ])("la surface OLED %s reste %s (%s)", (token, value, hex) => {
    expect(DARK_TOKENS.get(token)).toBe(value);

    const expected = hex
      .slice(1)
      .match(/../g)
      ?.map((part) => Number.parseInt(part, 16));

    expect(tokenToRgb(value).join(",")).toBe(expected?.join(","));
  });
});
