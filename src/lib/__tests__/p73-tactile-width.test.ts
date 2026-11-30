import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { buttonVariants, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Preuve du sous-lot `P7.3` — **ergonomie tactile : la largeur garantie comme
 * la hauteur** — `NFR-07`, `UI-07` (et `UI-05`, `UI-08`).
 *
 * ## Le défaut corrigé
 *
 * Le garde-fou `npm run quality:a11y` (`scripts/check-a11y.ts`) relevait
 * **284** cibles tactiles : la **hauteur** de 48 px était garantie partout
 * (classe `min-h-touch`), mais **3** cibles n'avaient **pas** de **largeur**
 * garantie — les **pastilles de catégorie** (`category-filter.tsx`) et le
 * **bouton de coupure rapide** (`quick-denominations.tsx`).
 *
 * En boutique (soleil, doigt gras, gant, petit écran), une cible de 20 px de
 * large sur 48 px de haut **se rate** — et ce sont là les cibles les plus
 * fréquentes du geste de caisse.
 *
 * ## Ce que la preuve démontre
 *
 * 1. **Statique** — les **3** cibles déclarent une **garantie de largeur
 *    explicite** (`min-w-touch` du design system) et **aucune** classe ne
 *    l'annule (`min-w-0`) ; la vérification porte sur le **code livré**
 *    (`src/components/pos/category-filter.tsx`,
 *    `src/components/pos/quick-denominations.tsx`), pas sur une copie ;
 * 2. **Effective** — la classe fusionnée par le design system
 *    (`buttonVariants` + `cn`, c'est-à-dire `tailwind-merge`) porte bien
 *    `min-w-touch` : la garantie n'est pas seulement **déclarée**, elle est
 *    **appliquée** ;
 * 3. **Non-régression de la hauteur** — les **mêmes** cibles garantissent
 *    toujours **48 px** de hauteur (`min-h-touch`) ;
 * 4. **Non-régression globale** — le garde-fou `npm run quality:a11y` reste à
 *    **0 anomalie** et ses **réserves de largeur tombent de 3 à 0** ;
 * 5. **HTTP** — l'application **servie** rend ces cibles **avec** la classe de
 *    garantie dans le HTML : le filtre de catégories de `/pos` et la barre de
 *    coupures rapides de `/pos/shift`.
 *
 * ## Les dents de la preuve
 *
 * La garantie est **révocable** : retirer `min-w-touch` des pastilles de
 * catégorie, ou **rétablir** `min-w-0` sur le bouton de coupure rapide, fait
 * **échouer** les cas (a), (b) et (c) — et fait **remonter** le compteur de
 * réserves du garde-fou.
 *
 * ## Condition d'exécution
 *
 * La preuve **statique** s'exécute toujours. La preuve **HTTP** est
 * **opt-in** : elle ne s'exécute que si le serveur de production tourne et si
 * `P73_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P73_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p73-tactile-width.test.ts
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** URL de base de l'application servie. */
const BASE_URL = process.env["P73_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** La preuve HTTP n'est exécutée que si elle est demandée explicitement. */
const httpEnabled = process.env["P73_HTTP_PROOF"] === "1";

/** Code PIN du MANAGER du seed (porteur de `checkout` et de `cashClose`). */
const MANAGER_PIN = "1111";

/** Échelle tactile du design system — `min-w-touch` vaut 3rem (`NFR-07`). */
const TOUCH_PX = 48;

/** Fichier du filtre de catégories — `/pos`. */
const CATEGORY_FILTER_FILE = "src/components/pos/category-filter.tsx";

/** Fichier de la barre de coupures rapides — `/pos/shift`. */
const QUICK_DENOMINATIONS_FILE = "src/components/pos/quick-denominations.tsx";

/** Primitive `Button` du design system — la garantie y est posée. */
const BUTTON_PRIMITIVE_FILE = "src/components/ui/button.tsx";

/** Garde-fou d'accessibilité tactile — dépôt `p6-recette` (lecture seule). */
const A11Y_GUARD = "scripts/check-a11y.ts";

/** Balises JSX interactives retenues par l'analyse statique. */
const INTERACTIVE_TAGS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "Button",
]);

/**
 * Cible interactive relevée dans un fichier livré.
 */
interface ExtractedTarget {
  /** Balise de l'élément. */
  readonly tag: string;
  /** Numéro de ligne de l'élément. */
  readonly line: number;
  /** Jetons de classe portés par l'élément. */
  readonly classes: readonly string[];
  /** Classes fusionnées par le design system (primitives uniquement). */
  readonly mergedClasses: readonly string[];
}

/**
 * Lit un fichier du dépôt.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readProjectFile(relativePath: string): string {
  return readFileSync(`${ROOT}${relativePath}`, "utf8");
}

/**
 * Trouve la fin de la balise ouvrante d'un élément, en ignorant les
 * chaînes et les expressions imbriquées.
 *
 * @param source Code source.
 * @param start Position du `<`.
 * @returns Position du `>` de fin, `-1` si introuvable.
 */
function findTagEnd(source: string, start: number): number {
  let index = start;
  let depth = 0;
  let quote: string | null = null;

  while (index < source.length) {
    const character = source[index] ?? "";

    if (quote !== null) {
      if (character === "\\") {
        index += 2;
        continue;
      }

      if (character === quote) {
        quote = null;
      }

      index += 1;
      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
      index += 1;
      continue;
    }

    if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
    } else if (character === ">" && depth === 0) {
      return index;
    }

    index += 1;
  }

  return -1;
}

/**
 * Trouve la accolade fermante d'une expression, en ignorant les chaînes.
 *
 * @param source Code source.
 * @param open Position de la `{` ouvrante.
 * @returns Position de la `}` fermante, `-1` si introuvable.
 */
function findExpressionEnd(source: string, open: number): number {
  let index = open;
  let depth = 0;
  let quote: string | null = null;

  while (index < source.length) {
    const character = source[index] ?? "";

    if (quote !== null) {
      if (character === "\\") {
        index += 2;
        continue;
      }

      if (character === quote) {
        quote = null;
      }

      index += 1;
      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }

    index += 1;
  }

  return -1;
}

/**
 * Découpe une suite de classes en jetons.
 *
 * @param classes Suite de classes.
 * @returns Les jetons, sans vide.
 */
function tokenize(classes: string): string[] {
  return classes.split(/\s+/).filter((token) => token !== "");
}

/**
 * Rend la largeur **explicite** demandée par une classe, en pixels.
 *
 * L'échelle du design system est l'échelle Tailwind : `touch` = 3rem = 48 px,
 * `n` = n × 4 px, `[Nrem]` = N × 16 px, `[Npx]` = N px.
 *
 * @param token Jeton de classe.
 * @returns La largeur en pixels, `null` si le jeton n'est pas dimensionnel.
 */
function explicitWidthPx(token: string): number | null {
  const match = /^min-w-(.+)$/.exec(token);

  if (match === null) {
    return null;
  }

  const value = match[1] ?? "";

  if (value === "touch") {
    return TOUCH_PX;
  }

  if (/^\d+$/.test(value)) {
    return Number(value) * 4;
  }

  const rem = /^\[(\d+(?:\.\d+)?)rem\]$/.exec(value);

  if (rem !== null) {
    return Number(rem[1]) * 16;
  }

  const pixels = /^\[(\d+(?:\.\d+)?)px\]$/.exec(value);

  if (pixels !== null) {
    return Number(pixels[1]);
  }

  return null;
}

/**
 * Indique si une classe **annule** la garantie de largeur.
 *
 * `min-w-0` (et `min-w-px`) ne fixe pas une largeur de 0 px : ils **suppriment**
 * le minimum, laissant la largeur portée par le contenu ou par la grille. La
 * cible n'est alors plus garantie à 48 px.
 *
 * @param token Jeton de classe.
 * @returns `true` si le jeton annule la garantie.
 */
function cancelsWidth(token: string): boolean {
  return token === "min-w-0" || token === "min-w-px";
}

/**
 * Variantes de la primitive `Button` — le type est celui du design system.
 */
type ButtonVariant = NonNullable<ButtonProps["variant"]>;

/**
 * Rend la classe **fusionnée** par le design system d'une primitive.
 *
 * Le calcul est **le même** que celui du composant : `cva` (`buttonVariants`)
 * compose les classes de base, de variante et de taille, puis `cn`
 * (`tailwind-merge`) résout les conflits — la dernière classe l'emportant.
 * C'est donc la classe **réellement rendue** dans le HTML.
 *
 * @param variant Variante demandée à la primitive.
 * @param classes Jetons de classe de l'appelant.
 * @returns Les jetons de la classe fusionnée.
 */
function mergeClasses(
  variant: ButtonVariant,
  classes: readonly string[],
): readonly string[] {
  return tokenize(
    cn(buttonVariants({ variant, className: classes.join(" ") })),
  );
}

/**
 * Rend la variante demandée à une primitive `Button`.
 *
 * @param attributes Attributs de la balise ouvrante.
 * @returns La variante, `default` si aucune n'est demandée.
 */
function readVariant(attributes: string): ButtonVariant {
  const raw = /variant="([^"]*)"/.exec(attributes)?.[1] ?? "default";

  const variants: readonly ButtonVariant[] = [
    "default",
    "accent",
    "secondary",
    "outline",
    "ghost",
    "destructive",
  ];

  return variants.find((variant) => variant === raw) ?? "default";
}

/**
 * Relève les cibles interactives d'un fichier JSX livré.
 *
 * @param relativePath Chemin relatif du fichier.
 * @returns Les cibles relevées.
 */
function extractTargets(relativePath: string): ExtractedTarget[] {
  const source = readProjectFile(relativePath);
  const targets: ExtractedTarget[] = [];
  const pattern = /<([a-zA-Z][a-zA-Z0-9]*)\b/g;

  for (const match of source.matchAll(pattern)) {
    const tag = match[1] ?? "";

    if (!INTERACTIVE_TAGS.has(tag)) {
      continue;
    }

    const start = match.index;
    const end = findTagEnd(source, start);

    if (end < 0) {
      continue;
    }

    const attributes = source.slice(start, end);
    const tokens: string[] = [];
    const literal = /className\s*=\s*"([^"]*)"/.exec(attributes);

    if (literal !== null) {
      tokens.push(...tokenize(literal[1] ?? ""));
    } else {
      const expression = /className\s*=\s*\{/.exec(attributes);

      if (expression !== null) {
        const open = start + expression.index + expression[0].length - 1;
        const close = findExpressionEnd(source, open);

        if (close > open) {
          const inner = source.slice(open + 1, close);

          for (const literalMatch of inner.matchAll(/"([^"]*)"/g)) {
            tokens.push(...tokenize(literalMatch[1] ?? ""));
          }
        }
      }
    }

    const variant = readVariant(attributes);

    targets.push({
      tag,
      line: source.slice(0, start).split("\n").length,
      classes: tokens,
      mergedClasses: tag === "Button" ? mergeClasses(variant, tokens) : tokens,
    });
  }

  return targets;
}

/**
 * Indique si un ensemble de classes porte une **garantie** de largeur.
 *
 * @param classes Jetons de classe.
 * @returns `true` si une largeur ≥ 48 px est garantie.
 */
function guaranteesWidth(classes: readonly string[]): boolean {
  return classes.some((token) => {
    const pixels = explicitWidthPx(token);

    return pixels !== null && pixels >= TOUCH_PX;
  });
}

/**
 * Indique si un ensemble de classes **annule** la garantie de largeur.
 *
 * @param classes Jetons de classe.
 * @returns `true` si une classe annule la garantie.
 */
function cancelsWidthGuarantee(classes: readonly string[]): boolean {
  return classes.some((token) => cancelsWidth(token));
}

/**
 * Client HTTP avec bocal à cookies.
 */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /**
   * Enregistre les cookies d'une réponse.
   *
   * @param response Réponse reçue.
   */
  private store(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0] ?? "";
      const index = pair.indexOf("=");

      if (index > 0) {
        this.cookies.set(
          pair.slice(0, index).trim(),
          pair.slice(index + 1).trim(),
        );
      }
    }
  }

  /**
   * Construit l'en-tête `Cookie`.
   *
   * @returns L'en-tête.
   */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /**
   * Effectue une requête HTTP avec le bocal à cookies.
   *
   * @param url URL demandée.
   * @param options Options de la requête.
   * @returns La réponse.
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);
    headers.set("cookie", this.header());

    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      headers,
    });

    this.store(response);

    return response;
  }
}

/**
 * Se connecte avec un code PIN.
 *
 * @param pin Code PIN de l'utilisateur du seed.
 * @returns La session authentifiée.
 */
async function login(pin: string): Promise<Session> {
  const session = new Session();

  const csrfResponse = await session.fetch(`${BASE_URL}/api/auth/csrf`);
  const payload = (await csrfResponse.json()) as { csrfToken?: string };

  if (typeof payload.csrfToken !== "string") {
    throw new Error("jeton CSRF absent");
  }

  const body = new URLSearchParams({
    csrfToken: payload.csrfToken,
    flow: "pin",
    pin,
    callbackUrl: `${BASE_URL}/pos`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

/**
 * Extrait les balises ouvrantes `<button …>` d'une portion de HTML.
 *
 * @param html Portion de HTML.
 * @returns Les balises ouvrantes trouvées.
 */
function openingButtons(html: string): string[] {
  const buttons: string[] = [];
  const pattern = /<button\b/g;

  for (const match of html.matchAll(pattern)) {
    const start = match.index;
    const end = html.indexOf(">", start);

    if (end < 0) {
      continue;
    }

    buttons.push(html.slice(start, end));
  }

  return buttons;
}

/**
 * Extrait le **contenu** d'un groupe HTML identifié par son `aria-label`.
 *
 * La fermeture du groupe est repérée en comptant les `<div>` ouverts et
 * fermés : la portion obtenue ne contient donc **que** les éléments du
 * groupe — jamais les cibles des groupes voisins.
 *
 * @param html HTML complet.
 * @param label Étiquette `aria-label` du groupe.
 * @returns Le HTML intérieur du groupe (vide si le groupe est absent).
 */
function groupInnerHtml(html: string, label: string): string {
  const marker = `aria-label="${label}"`;
  const index = html.indexOf(marker);

  if (index < 0) {
    return "";
  }

  const tagEnd = html.indexOf(">", index);

  if (tagEnd < 0) {
    return "";
  }

  let depth = 1;
  let cursor = tagEnd + 1;

  while (cursor < html.length) {
    const nextOpen = html.indexOf("<div", cursor);
    const nextClose = html.indexOf("</div>", cursor);

    if (nextClose < 0) {
      return html.slice(tagEnd + 1);
    }

    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      cursor = nextOpen + 4;
      continue;
    }

    depth -= 1;

    if (depth === 0) {
      return html.slice(tagEnd + 1, nextClose);
    }

    cursor = nextClose + 6;
  }

  return html.slice(tagEnd + 1);
}

describe("P7.3 — largeur tactile des cibles du geste de caisse (NFR-07, UI-07)", () => {
  it("(a) les deux pastilles de catégorie déclarent une largeur garantie", () => {
    const targets = extractTargets(CATEGORY_FILTER_FILE);

    // Les **deux** pastilles — « Toutes les catégories » et la pastille de
    // catégorie — sont des `<button>` **bruts** : leur largeur ne peut venir
    // que d'elles-mêmes.
    const buttons = targets.filter((target) => target.tag === "button");

    expect(buttons).toHaveLength(2);

    for (const button of buttons) {
      expect(
        guaranteesWidth(button.classes),
        `${CATEGORY_FILTER_FILE}:${String(button.line)} — la pastille ne déclare aucune largeur garantie`,
      ).toBe(true);

      expect(
        button.classes,
        `${CATEGORY_FILTER_FILE}:${String(button.line)} — la garantie attendue est « min-w-touch »`,
      ).toContain("min-w-touch");
    }
  });

  it("(b) le bouton de coupure rapide conserve la garantie de la primitive", () => {
    const targets = extractTargets(QUICK_DENOMINATIONS_FILE);
    const buttons = targets.filter((target) => target.tag === "Button");

    expect(buttons).toHaveLength(1);

    const [button] = buttons;

    if (button === undefined) {
      throw new Error("bouton de coupure rapide introuvable");
    }

    // L'appelant **n'annule plus** la garantie de largeur de la primitive.
    expect(
      cancelsWidthGuarantee(button.classes),
      `${QUICK_DENOMINATIONS_FILE}:${String(button.line)} — la classe « min-w-0 » annule la garantie de largeur`,
    ).toBe(false);

    // La classe **fusionnée** — celle que le design system rend — porte bien
    // `min-w-touch` : la garantie est effective, pas seulement déclarée.
    expect(button.mergedClasses).toContain("min-w-touch");
    expect(guaranteesWidth(button.mergedClasses)).toBe(true);
  });

  it("(c) aucune classe n'annule la garantie de largeur des cibles du geste", () => {
    for (const file of [CATEGORY_FILTER_FILE, QUICK_DENOMINATIONS_FILE]) {
      for (const target of extractTargets(file)) {
        expect(
          cancelsWidthGuarantee(target.classes),
          `${file}:${String(target.line)} — <${target.tag}> annule sa garantie de largeur`,
        ).toBe(false);
      }
    }

    // La primitive `Button` du design system **pose** la garantie : elle doit
    // être présente des deux côtés (hauteur **et** largeur).
    const primitive = readProjectFile(BUTTON_PRIMITIVE_FILE);

    expect(primitive).toContain("min-h-touch");
    expect(primitive).toContain("min-w-touch");
  });

  it("(d) la hauteur reste garantie à 48 px sur les mêmes cibles", () => {
    const categoryTargets = extractTargets(CATEGORY_FILTER_FILE).filter(
      (target) => target.tag === "button",
    );

    expect(categoryTargets).toHaveLength(2);

    for (const target of categoryTargets) {
      expect(
        target.classes,
        `${CATEGORY_FILTER_FILE}:${String(target.line)} — la hauteur n'est plus garantie`,
      ).toContain("min-h-touch");
    }

    const quickTarget = extractTargets(QUICK_DENOMINATIONS_FILE).find(
      (target) => target.tag === "Button",
    );

    expect(quickTarget).toBeDefined();
    expect(quickTarget?.mergedClasses).toContain("min-h-touch");
  });

  it("(d bis) la mise en page de la grille des coupures rapides n'a pas bougé", () => {
    const source = readProjectFile(QUICK_DENOMINATIONS_FILE);

    /*
     * La correction est **bornée à la largeur** (`D2`) : le gabarit de la
     * grille reste `grid-cols-2` sur mobile et `sm:grid-cols-5` à partir de
     * 640 px. La garantie de 48 px **tient** dans ce gabarit.
     *
     * **Mesure** — la barre de coupures rapides est rendue sur `/pos/shift`,
     * dans le **flux de la page** (et non dans une modale) : la largeur utile
     * la plus étroite s'obtient au **point de rupture `sm`** (640 px), là où
     * `sm:grid-cols-5` s'applique :
     *
     * - 640 px — largeur de la fenêtre ;
     * - − 48 px — marges internes du conteneur `main` (`sm:px-6`, 24 px de
     *   chaque côté) ;
     * - − 48 px — marges internes du `CardContent` (`p-6`, 24 px de chaque
     *   côté) ;
     * - = **544 px** de largeur utile pour la grille.
     *
     * **Besoin** — 5 colonnes × 48 px + 4 écarts de 8 px = **272 px**.
     *
     * 272 px < 544 px : la garantie de largeur **tient** avec 272 px de
     * marge — **aucun ajustement de grille n'est nécessaire** (`grid-cols-3`
     * à `sm` n'est pas justifié).
     */
    expect(source).toContain("grid grid-cols-2 gap-2 sm:grid-cols-5");

    const required = 5 * TOUCH_PX + 4 * 8;
    const available = 640 - 2 * 24 - 2 * 24;

    expect(required).toBe(272);
    expect(available).toBe(544);
    expect(required).toBeLessThan(available);
  });

  it("(e) le garde-fou d'accessibilité tactile reste à 0 anomalie, sans réserve de largeur", () => {
    const output = execFileSync(
      process.execPath,
      ["--import", "tsx", A11Y_GUARD],
      { cwd: ROOT, encoding: "utf8" },
    );

    // **0 anomalie** : les contrastes AA et la structure « une main » sont
    // préservés.
    expect(output).toContain("0 anomalie");

    /*
     * Les **réserves de largeur** tombent de **3 à 0** : les trois cibles
     * corrigées ne sont plus des « largeurs portées par le contenu ».
     */
    const reserves = /r[ée]serves?\s+de\s+largeur\s*:\s*(\d+)/i.exec(output);

    expect(
      reserves,
      "le garde-fou n'affiche plus de compteur de réserves de largeur : mettre à jour cette preuve",
    ).not.toBeNull();

    expect(Number(reserves?.[1] ?? "-1")).toBe(0);
  });
});

describe.skipIf(!httpEnabled)(
  "P7.3 — largeur effectivement rendue (preuve HTTP)",
  () => {
    it("(f) /pos rend les pastilles de catégorie avec la classe de garantie", async () => {
      const manager = await login(MANAGER_PIN);
      const response = await manager.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const section = groupInnerHtml(html, "Filtrer par catégorie");

      // Le filtre de catégories est bien rendu.
      expect(section).not.toBe("");

      const buttons = openingButtons(section);

      expect(buttons.length).toBeGreaterThanOrEqual(2);

      for (const button of buttons) {
        expect(button).toContain("min-w-touch");
        expect(button).toContain("min-h-touch");
        expect(button).not.toContain("min-w-0");
      }
    });

    it("(g) /pos/shift rend les coupures rapides avec la classe de garantie", async () => {
      const manager = await login(MANAGER_PIN);
      const response = await manager.fetch(`${BASE_URL}/pos/shift`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const section = groupInnerHtml(html, "Coupures rapides");

      // La barre de coupures rapides est bien rendue.
      expect(section).not.toBe("");

      const buttons = openingButtons(section);

      expect(buttons.length).toBeGreaterThanOrEqual(1);

      for (const button of buttons) {
        expect(button).toContain("min-w-touch");
        expect(button).toContain("min-h-touch");
        expect(button).not.toContain("min-w-0");
      }
    });
  },
);
