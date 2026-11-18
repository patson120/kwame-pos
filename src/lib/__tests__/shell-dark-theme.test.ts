import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Contrôle de la **lisibilité du shell dans le thème OLED** — `UI-09`.
 *
 * ## Ce qui est vérifié
 *
 *  1. **Contraste AA** des couples de couleurs du thème sombre (`.dark` de
 *     `src/app/globals.css`) utilisés par le shell : texte principal, texte
 *     atténué, texte sur bouton primaire, texte sur accent, texte
 *     destructeur, et bordure (contraste des composants, WCAG 1.4.11).
 *  2. **Absence de couleur codée en dur** dans les composants du shell : seules
 *     les variables sémantiques (`bg-background`, `text-foreground`,
 *     `border-border`…) sont utilisées, donc le shell suit **automatiquement**
 *     le thème OLED.
 *
 * ## Report
 *
 * La bascule « 1 clic » vers le thème OLED (Mode ENEO Outage, `FCT-905`,
 * `CTX-01`) est livrée par le sous-lot `P5.3` : le shell n'est ici que
 * **lisible** dans ce thème, sans le déclencher.
 */

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(import.meta.dirname, "../..");

/** Feuille de style du design system (jetons sémantiques). */
const GLOBAL_STYLES = readFileSync(
  join(SOURCE_ROOT, "app/globals.css"),
  "utf8",
);

/** Dossier des composants du shell. */
const SHELL_DIRECTORY = join(SOURCE_ROOT, "components/shell");

/**
 * Convertit une couleur CSS de jeton (`h s% l%` ou `r g b`) en RGB.
 *
 * Le design system utilise deux notations : les jetons sémantiques sont des
 * triplets **HSL** (`240 10% 4%`), les jetons de marque sont des triplets
 * **RGB** exacts (`245 158 11` pour l'ambre `#F59E0B`). La présence du signe
 * `%` distingue les deux notations.
 *
 * @param token Valeur du jeton CSS.
 * @returns Le triplet RGB (0-255).
 */
function cssColorToRgb(token: string): readonly [number, number, number] {
  const raw = token.trim();

  if (!raw.includes("%")) {
    const channels = raw.split(/\s+/).map((part) => Number.parseFloat(part));

    return [channels[0] ?? 0, channels[1] ?? 0, channels[2] ?? 0];
  }

  const [hue, saturation, lightness] = raw
    .split(/\s+/)
    .map((part) => Number.parseFloat(part));

  const h = (((hue ?? 0) % 360) + 360) % 360;
  const s = (saturation ?? 0) / 100;
  const l = (lightness ?? 0) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  const sector = Math.floor(h / 60) % 6;
  const table: readonly (readonly [number, number, number])[] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = table[sector] ?? [0, 0, 0];

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

/**
 * Luminance relative d'une couleur RGB (WCAG 2.1).
 *
 * @param rgb Triplet RGB (0-255).
 * @returns La luminance relative (0 → 1).
 */
function relativeLuminance(rgb: readonly [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const normalized = channel / 255;

    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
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
 * Extrait la valeur d'un jeton du thème OLED (bloc `.dark`).
 *
 * @param token Nom du jeton.
 * @returns La valeur HSL du jeton.
 */
function darkToken(token: string): string {
  const darkBlock = GLOBAL_STYLES.slice(
    GLOBAL_STYLES.indexOf(".dark {"),
    GLOBAL_STYLES.indexOf(".dark {") + 2000,
  );

  const match = new RegExp(`--${token}:\\s*([^;]+);`).exec(darkBlock);

  if (match?.[1] === undefined) {
    throw new Error(`Jeton OLED introuvable : ${token}`);
  }

  return match[1];
}

/**
 * Liste les fichiers du shell.
 *
 * @param directory Dossier à parcourir.
 * @returns Les chemins des fichiers.
 */
function listShellFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      return listShellFiles(absolutePath);
    }

    return entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")
      ? [absolutePath]
      : [];
  });
}

describe("shell — lisibilité dans le thème OLED (UI-09)", () => {
  it("respecte le contraste AA du texte principal", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("foreground")),
      cssColorToRgb(darkToken("background")),
    );

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("respecte le contraste AA du texte atténué", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("muted-foreground")),
      cssColorToRgb(darkToken("background")),
    );

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("respecte le contraste AA du texte sur bouton primaire", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("primary-foreground")),
      cssColorToRgb(darkToken("primary")),
    );

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("respecte le contraste AA du texte sur accent ambré", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("accent-foreground")),
      cssColorToRgb(darkToken("accent")),
    );

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("respecte le contraste AA du texte destructeur", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("destructive-foreground")),
      cssColorToRgb(darkToken("destructive")),
    );

    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("respecte le contraste des composants (bordure, WCAG 1.4.11)", () => {
    const ratio = contrastRatio(
      cssColorToRgb(darkToken("border")),
      cssColorToRgb(darkToken("background")),
    );

    expect(ratio).toBeGreaterThanOrEqual(3);
  });

  it("n'utilise aucune couleur codée en dur dans le shell", () => {
    const forbidden = [
      "bg-white",
      "bg-black",
      "text-white",
      "text-black",
      "bg-gray-",
      "text-gray-",
      "bg-slate-",
      "text-slate-",
      "bg-neutral-",
      "text-neutral-",
      "bg-zinc-",
      "text-zinc-",
    ];

    const offences: string[] = [];

    for (const file of listShellFiles(SHELL_DIRECTORY)) {
      const code = readFileSync(file, "utf8");

      for (const pattern of forbidden) {
        if (code.includes(pattern)) {
          offences.push(`${file} · ${pattern}`);
        }
      }
    }

    expect(offences).toEqual([]);
  });
});
