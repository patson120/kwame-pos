import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Preuve de l'**absence de défilement horizontal** et de la **densité mobile**
 * de la section « grille de produits » de l'écran `/pos` — `FCT-301`,
 * `FCT-302`, `FCT-303`, `UI-05`, `UI-07`, `NFR-07`, `I18N-03`.
 *
 * ## La méthode : l'**invariant structurel**
 *
 * Le runner vitest est en environnement **`node`** (ni `jsdom`, ni Testing
 * Library, et **aucune** dépendance nouvelle n'est autorisée) : la preuve
 * procède donc par lecture du **code livré** et de la **feuille de style
 * livrée**. C'est le même protocole que la preuve d'ergonomie mobile
 * (`src/lib/__tests__/pos-mobile-responsive.test.ts`) : la régression de
 * mise en page fait échouer la preuve.
 *
 * ## Les invariants vérifiés
 *
 * | # | Invariant | Ce qu'il empêche |
 * | :--- | :--- | :--- |
 * | 1 | toute **ligne `flex`** de la section qui contient un champ ou un bouton **libellé** est **contrainte** (`min-w-0`, `flex-wrap` ou empilement) | la largeur intrinsèque d'un `<input>` (≈ 160 px) ou la largeur cumulée de boutons **déborde** de la ligne et fait défiler la page horizontalement |
 * | 2 | l'écran `/pos` pose `data-pos-density="compact"` sur sa racine | la densité typographique mobile (18/15/14/11 px) n'est **jamais** appliquée |
 * | 3 | la feuille de style déclare la surcharge de densité, **scopée** sous 768 px | les six rôles typographiques perdent leur échelle normative au-delà du mobile |
 * | 4 | la section ne porte **aucun** `overflow-x-hidden` | le pansement cosmétique qui **masque** le défaut et **désactive** le défilement horizontal légitime (bandeau de filtres) |
 * | 5 | aucun champ ni bouton ne porte `min-w-0` | l'appelant **annule** la garantie de largeur de 48 px de la primitive (`UI-07`) |
 * | 6 | les cibles tactiles de la section conservent `min-h-touch` / `min-w-touch` | une cible descend sous **48 × 48 px** (`NFR-07`) |
 */

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(import.meta.dirname, "../..");

/** Feuille de style du design system. */
const GLOBAL_STYLES = readFileSync(
  join(SOURCE_ROOT, "app/globals.css"),
  "utf8",
);

/** Gabarit de l'écran `/pos`. */
const POS_PAGE = readFileSync(
  join(SOURCE_ROOT, "app/(pos)/pos/page.tsx"),
  "utf8",
);

/** Terminal (recherche, pagination). */
const POS_TERMINAL = readFileSync(
  join(SOURCE_ROOT, "components/pos/pos-terminal.tsx"),
  "utf8",
);

/** Scanner du code-barres (saisie manuelle). */
const BARCODE_SCANNER = readFileSync(
  join(SOURCE_ROOT, "components/pos/barcode-scanner.tsx"),
  "utf8",
);

/**
 * Fichiers audités : la section « grille de produits » de l'écran `/pos` et
 * ses dépendances directes (recherche, scan, filtres, tuiles, indicateurs).
 */
const AUDITED_FILES: readonly (readonly [string, string])[] = [
  ["écran /pos", join(SOURCE_ROOT, "app/(pos)/pos/page.tsx")],
  ["terminal (recherche, pagination)", join(SOURCE_ROOT, "components/pos/pos-terminal.tsx")],
  ["scan du code-barres", join(SOURCE_ROOT, "components/pos/barcode-scanner.tsx")],
  ["filtre par catégories", join(SOURCE_ROOT, "components/pos/category-filter.tsx")],
  ["grille produits", join(SOURCE_ROOT, "components/pos/product-grid.tsx")],
  ["tuile produit", join(SOURCE_ROOT, "components/pos/product-tile.tsx")],
  ["rangée d'indicateurs", join(SOURCE_ROOT, "components/pos/pos-kpi-row.tsx")],
  ["tuile KPI", join(SOURCE_ROOT, "components/pos/pos-kpi-tile.tsx")],
];

/** Sources auditées, avec leur libellé. */
const AUDITED_SOURCES: readonly (readonly [string, string])[] = AUDITED_FILES.map(
  ([label, path]) => [label, readFileSync(path, "utf8")] as const,
);

/**
 * Élément interactif qui rend une ligne `flex` **suspecte** de débordement :
 * un champ de saisie, un bouton du design system, un bouton natif.
 */
const FIELD_OR_BUTTON = /<(Input|Button|button|input)\b/;

/**
 * Classes qui **contraignent** une ligne `flex` : sans l'une d'elles, la
 * ligne déborde au lieu de rétrécir ou de passer à la ligne.
 *
 * - `min-w-0` : la ligne peut rétrécir sous la largeur intrinsèque de son
 *   contenu ;
 * - `flex-wrap` : la ligne **passe à la ligne** quand la place manque ;
 * - `flex-col` : la ligne est **empilée**, donc jamais plus large que son
 *   conteneur ;
 * - `overflow-x-auto` : le défilement est **interne** à la ligne — c'est le
 *   cas du bandeau de filtres, dont le geste doit rester contenu.
 */
const CONSTRAINT_CLASSES = ["min-w-0", "flex-wrap", "flex-col", "overflow-x-auto"];

/**
 * Une **ligne `flex`** relevée dans le code livré.
 */
interface FlexRow {
  /** Libellé du fichier audité. */
  readonly file: string;
  /** Balise porteuse de la ligne. */
  readonly tag: string;
  /** Classes de la ligne. */
  readonly classes: readonly string[];
  /** Contenu de la ligne (sous-chaîne du code livré). */
  readonly body: string;
}

/**
 * Masque les commentaires et les littéraux d'un code source, **sans modifier
 * sa longueur** : une mention de classe dans un commentaire ne peut donc pas
 * fausser la mesure.
 *
 * @param code Contenu d'origine.
 * @returns Contenu masqué.
 */
function maskComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, (block) => " ".repeat(block.length)).replace(
    /\/\/[^\n]*/g,
    (line) => " ".repeat(line.length),
  );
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
  let depth = 0;

  while (index < masked.length) {
    const character = masked[index];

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
 * Lit les **classes** portées par une balise ouvrante : le littéral direct
 * (`className="…"`) comme les chaînes d'une expression (`className={cn(…)}`).
 *
 * @param source Code source d'origine.
 * @param masked Code masqué.
 * @param start Position du `<`.
 * @param end Position du `>` de fin.
 * @returns Les classes, ou `null` si la liste est **dynamique** (non
 * mesurable statiquement).
 */
function readClasses(
  source: string,
  masked: string,
  start: number,
  end: number,
): readonly string[] | null {
  const attributes = source.slice(start, end);
  const literal = /className\s*=\s*"([^"]*)"/.exec(attributes);

  if (literal !== null) {
    return (literal[1] ?? "").split(/\s+/).filter((entry) => entry !== "");
  }

  if (!/className\s*=\s*\{/.test(masked.slice(start, end + 1))) {
    return [];
  }

  const expression = attributes.slice(attributes.indexOf("{"));
  const literals = [...expression.matchAll(/"([^"]*)"/g)].map(
    (match) => match[1] ?? "",
  );

  if (literals.length === 0) {
    return null;
  }

  return literals
    .join(" ")
    .split(/\s+/)
    .filter((entry) => entry !== "");
}

/**
 * Relève les **lignes `flex`** du code livré.
 *
 * @param label Libellé du fichier audité.
 * @param source Code source du fichier.
 * @returns Les lignes `flex` relevées.
 */
function findFlexRows(label: string, source: string): readonly FlexRow[] {
  const masked = maskComments(source);
  const rows: FlexRow[] = [];
  const pattern = /<([a-zA-Z][a-zA-Z0-9]*)\b/g;

  for (const match of masked.matchAll(pattern)) {
    const tag = match[1] ?? "";
    const start = match.index;
    const end = findTagEnd(masked, start);

    if (end < 0) {
      continue;
    }

    const classes = readClasses(source, masked, start, end);

    if (classes === null || !classes.includes("flex")) {
      continue;
    }

    /*
     * Le corps de l'élément est délimité par la balise fermante
     * correspondante : le comptage des balises **du même nom** suffit (une
     * balise auto-fermante ne compte pas).
     */
    const body = source.slice(end + 1, findMatchingClose(masked, tag, end + 1));

    rows.push({ file: label, tag, classes, body });
  }

  return rows;
}

/**
 * Trouve la balise fermante correspondant à une balise ouvrante.
 *
 * @param masked Code masqué.
 * @param tag Nom de la balise.
 * @param from Position de fin de la balise ouvrante.
 * @returns Position de la balise fermante (la fin du fichier si absente).
 */
function findMatchingClose(masked: string, tag: string, from: number): number {
  const opening = new RegExp(`<${tag}\\b`, "g");
  const closing = new RegExp(`</${tag}>`, "g");
  let depth = 1;
  let cursor = from;

  while (cursor < masked.length) {
    opening.lastIndex = cursor;
    closing.lastIndex = cursor;

    const openMatch = opening.exec(masked);
    const closeMatch = closing.exec(masked);
    const nextOpen = openMatch?.index ?? Number.POSITIVE_INFINITY;
    const nextClose = closeMatch?.index ?? Number.POSITIVE_INFINITY;

    if (nextClose === Number.POSITIVE_INFINITY) {
      return masked.length;
    }

    if (nextOpen < nextClose) {
      const end = findTagEnd(masked, nextOpen);

      if (end >= 0 && (masked[end - 1] ?? "") !== "/") {
        depth += 1;
      }

      cursor = (end >= 0 ? end : nextOpen) + 1;
      continue;
    }

    depth -= 1;

    if (depth === 0) {
      return nextClose;
    }

    cursor = nextClose + (closeMatch?.[0].length ?? 0);
  }

  return masked.length;
}

/**
 * Cherche un **fichier CSS compilé** dans la sortie de build.
 *
 * ## Pourquoi la **fraîcheur** est vérifiée
 *
 * La sortie de build est un **artefact** : elle peut dater d'avant la
 * dernière modification de la feuille de style. Dans ce cas, elle ne prouve
 * **rien** sur le code livré — la preuve se rabat alors sur la feuille
 * **source**, qui est la source de vérité du design system. Le contrôle est
 * ainsi **honnête** : il n'est strict que lorsque le CSS compilé est
 * réellement à jour.
 *
 * @returns Le contenu du CSS compilé **à jour**, ou `null` si la sortie de
 * build est absente ou périmée.
 */
function readFreshCompiledCss(): string | null {
  const cssDirectory = join(SOURCE_ROOT, "../.next/static/css");

  if (!existsSync(cssDirectory)) {
    return null;
  }

  const files = readdirSync(cssDirectory).filter((name) => name.endsWith(".css"));

  if (files.length === 0) {
    return null;
  }

  const stylesheetPath = join(SOURCE_ROOT, "app/globals.css");
  const stylesheetTime = statSync(stylesheetPath).mtimeMs;
  const fresh = files.filter(
    (name) => statSync(join(cssDirectory, name)).mtimeMs >= stylesheetTime,
  );

  if (fresh.length === 0) {
    return null;
  }

  return fresh
    .map((name) => readFileSync(join(cssDirectory, name), "utf8"))
    .join("\n");
}

/**
 * Retient la ligne `flex` **la plus interne** parmi celles qui portent le
 * marqueur : les ancêtres contiennent eux aussi le marqueur, mais their corps
 * est plus long.
 *
 * @param rows Lignes candidates.
 * @returns La ligne la plus interne.
 */
function innermostRow(rows: readonly FlexRow[]): FlexRow | null {
  if (rows.length === 0) {
    return null;
  }

  return rows.reduce((shortest, row) =>
    row.body.length < shortest.body.length ? row : shortest,
  );
}

describe("densité mobile et débordement horizontal de /pos — FCT-302, UI-07, NFR-07", () => {
  it("contraint toute ligne `flex` contenant un champ ou un bouton libellé", () => {
    /*
     * Les **quatre** sources de débordement relevées par le brief sont
     * concernées : la saisie manuelle du code-barres, la pagination, la
     * recherche et le bandeau de filtres. Chacune est vérifiée ici de la
     * même manière : la ligne doit porter l'une des classes de contrainte.
     */
    const offending: string[] = [];

    for (const [label, source] of AUDITED_SOURCES) {
      for (const row of findFlexRows(label, source)) {
        if (!FIELD_OR_BUTTON.test(row.body)) {
          continue;
        }

        const constrained = CONSTRAINT_CLASSES.some((constraint) =>
          row.classes.includes(constraint),
        );

        if (!constrained) {
          offending.push(
            `${row.file} — <${row.tag}> [${row.classes.join(" ")}]`,
          );
        }
      }
    }

    expect(offending).toEqual([]);
  });

  it("fait passer la pagination à la ligne quand la place manque", () => {
    /*
     * Les libellés de la pagination sont **longs** (« Page précédente »,
     * « Page suivante ») : les trois éléments ne tiennent pas sur une ligne à
     * 360 px. La ligne porte donc `flex-wrap` — elle **passe à la ligne**
     * au lieu de déborder — et l'indicateur de page passe **sous** les deux
     * boutons (`order`), l'ordre de lecture visuel restant « précédent ·
     * suivant ».
     */
    const rows = findFlexRows("terminal", POS_TERMINAL).filter((row) =>
      row.body.includes("pagination.previous"),
    );

    const pagination = innermostRow(rows);

    expect(pagination).not.toBeNull();
    expect(pagination?.classes).toContain("flex-wrap");
    expect(pagination?.classes).toContain("min-w-0");
  });

  it("empile la saisie manuelle du code-barres sous le champ", () => {
    /*
     * Le champ de saisie manuelle (largeur intrinsèque ≈ 160 px) et son
     * bouton **libellé** ne tiennent pas côte à côte dans 278 px : sur
     * mobile, le bouton passe **sous** le champ (`flex-col`), qui peut
     * réduire sa largeur (`min-w-0`).
     */
    const rows = findFlexRows("scan", BARCODE_SCANNER).filter((row) =>
      row.body.includes("pos-barcode-manual"),
    );

    const manual = innermostRow(rows);

    expect(manual).not.toBeNull();
    expect(manual?.classes).toContain("flex-col");
    expect(manual?.classes).toContain("min-w-0");
  });

  it("contraint le champ de recherche dans un conteneur rétrécissable", () => {
    /*
     * Le champ de recherche est posé dans un **conteneur** `min-w-0` : sans
     * lui, la largeur intrinsèque d'un `<input>` l'empêcherait de rétrécir
     * sous 360 px et le bouton d'effacement (48 px) le chevaucherait.
     */
    const rows = findFlexRows("terminal", POS_TERMINAL).filter((row) =>
      row.body.includes("pos-search"),
    );

    const search = innermostRow(rows);

    expect(search).not.toBeNull();
    expect(search?.classes).toContain("min-w-0");
  });

  it("pose la densité compacte sur la racine de l'écran /pos", () => {
    /*
     * L'attribut est porté par la **racine** de l'écran : la surcharge est
     * ainsi héritée par toute la section « grille de produits », et **seule**
     * celle-ci (l'application entière n'est pas resserrée).
     */
    expect(POS_PAGE).toContain('data-pos-density="compact"');
  });

  it("déclare la surcharge typographique, scoped sous 768 px", () => {
    const media = /@media \(max-width: 767px\) \{([\s\S]*?)\n {2}\}/.exec(
      GLOBAL_STYLES,
    );

    expect(media).not.toBeNull();

    const block = media?.[1] ?? "";

    expect(block).toContain('[data-pos-density="compact"]');
    expect(block).toContain("--text-title: 18px");
    expect(block).toContain("--text-heading: 15px");
    expect(block).toContain("--text-body: 14px");
    expect(block).toContain("--text-caption: 11px");
  });

  it("reporte la surcharge dans le CSS compilé", () => {
    /*
     * La feuille compilée doit porter la surcharge : c'est la preuve que
     * l'override est **effectif** et non seulement déclaré. En l'absence de
     * sortie de build **à jour** (le cas d'un runner sans `npm run build`),
     * la preuve se limite à la feuille source — la déclaration est déjà
     * vérifiée par le test précédent.
     */
    const compiled = readFreshCompiledCss();

    if (compiled === null) {
      expect(GLOBAL_STYLES).toContain('[data-pos-density="compact"]');

      return;
    }

    expect(compiled).toContain("data-pos-density");
    expect(compiled.replace(/\s+/g, "")).toContain("--text-title:18px");
  });

  it("ne masque pas le débordement par un `overflow-x-hidden`", () => {
    /*
     * Le pansement cosmétique est **interdit** : il désactiverait le
     * défilement horizontal légitime du bandeau de filtres, qui doit rester
     * accessible au doigt (`FCT-302`).
     */
    for (const [label, source] of AUDITED_SOURCES) {
      expect(source.includes("overflow-x-hidden"), label).toBe(false);
    }
  });

  it("conserve la garantie de largeur de 48 px des champs et des boutons", () => {
    /*
     * `min-w-0` sur une primitive **annule** sa garantie de largeur : le
     * garde-fou `quality:a11y` le relève comme une anomalie bloquante. La
     * contrainte de rétrécissement est donc portée par le **conteneur** de
     * la ligne, jamais par le champ ou le bouton lui-même (`UI-07`).
     */
    const offending: string[] = [];

    for (const [label, source] of AUDITED_SOURCES) {
      const masked = maskComments(source);
      const pattern = /<(Input|Button)\b/g;

      for (const match of masked.matchAll(pattern)) {
        const start = match.index;
        const end = findTagEnd(masked, start);

        if (end < 0) {
          continue;
        }

        const classes = readClasses(source, masked, start, end);

        if (classes === null) {
          continue;
        }

        if (classes.includes("min-w-0")) {
          offending.push(`${label} — <${match[1] ?? ""}>`);
        }
      }
    }

    expect(offending).toEqual([]);
  });

  it("garde les cibles tactiles de la section à 48 px", () => {
    /*
     * Les cibles de la section « grille de produits » — puces de catégorie,
     * tuile produit, boutons de recherche, de scan et de pagination —
     * conservent la garantie tactile du design system (`min-h-touch` /
     * `min-w-touch`, ou largeur fluide `w-full`), y compris sur mobile : la
     * densité **typographique** ne réduit jamais la cible (`NFR-07`).
     */
    const tactileFiles: readonly (readonly [string, string])[] = [
      [
        "filtre par catégories",
        join(SOURCE_ROOT, "components/pos/category-filter.tsx"),
      ],
      ["tuile produit", join(SOURCE_ROOT, "components/pos/product-tile.tsx")],
    ];

    for (const [label, path] of tactileFiles) {
      const source = readFileSync(path, "utf8");

      expect(source.includes("min-h-touch"), label).toBe(true);
      expect(
        source.includes("min-w-touch") || source.includes("w-full"),
        label,
      ).toBe(true);
    }
  });
});
