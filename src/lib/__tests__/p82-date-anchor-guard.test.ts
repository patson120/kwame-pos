import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Garde-fou de l'**ancrage temporel** des preuves — sous-lot `P8.2`.
 *
 * ## La classe de défaut
 *
 * Le seed crée les dates de péremption **en relatif** (`prisma/seed.ts`) :
 * le stock est « frais » à chaque amorçage. Une preuve qui asserte des
 * **jours absolus** calculés depuis « maintenant » relit donc des données
 * **relatives à un autre jour** — et rougit dès le lendemain de l'amorçage,
 * sans qu'aucune ligne de code n'ait changé. Un garde-fou rouge pour une
 * raison **hors produit** est un garde-fou qu'on finit par ignorer.
 *
 * ## Ce que ce contrôle interdit
 *
 * Dans les fichiers de preuve qui **relisent les lots du seed** :
 *
 * | # | Règle | Ce qui la fait échouer |
 * | :--- | :--- | :--- |
 * | `R1` | la référence temporelle des alertes est **explicite** | un appel sans argument à `computeExpiryAlerts` (la référence retombe alors sur « maintenant ») |
 * | `R2` | la référence temporelle des badges est **explicite** | un appel à `computeExpiryBadges` qui ne passe pas la référence |
 * | `R3` | le calcul des jours reste **explicite** | un appel à `daysUntil` qui ne passe pas la référence |
 * | `R4` | une assertion de jours **absolue** exige une ancre | un fichier qui asserte `daysRemaining` sur une valeur absolue sans passer de référence explicite |
 * | `R5` | l'**échelle de remise** reste épinglée par des valeurs absolues | l'absence, dans la suite de tests, des quatre paires `7 → 30 %`, `15 → 20 %`, `30 → 10 %`, `31 → aucune` |
 * | `R6` | la référence passée n'est **jamais** « maintenant » | un appel dont la référence est `new Date()` : l'ancrage serait neutralisé |
 *
 * ## Ce que ce contrôle ne signale **pas**
 *
 * Une preuve qui crée **elle-même** ses fixtures — à l'image de
 * `batch-engine.test.ts` (`FEFO-1`, `PERIME-1`, dates relatives à
 * « maintenant ») — est **insensible au jour par construction** : la donnée
 * et la référence sont calculées au même moment. Ces fichiers sont donc
 * **hors périmètre**, et le garde-fou ne hurle pas sur eux.
 *
 * ## Périmètre
 *
 * Les fichiers de `src/lib/__tests__/` qui citent **un lot du seed** (les
 * sept lots du CDC §14.5) : ce sont les seuls dont les dates sont
 * relatives à un jour **autre** que celui de l'exécution.
 *
 * Le garde-fou est exécutable par la commande :
 *
 * ```bash
 * npx vitest run src/lib/__tests__/p82-date-anchor-guard.test.ts
 * ```
 *
 * et il est intégré à la suite complète (`npm test`).
 */

/**
 * Répertoires des fichiers de test du dépôt.
 *
 * Le balayage couvre **tous** les fichiers de test du dépôt : ceux des
 * preuves (`src/lib/__tests__/`) et ceux du contrôle qualité (`tests/`).
 */
const TEST_DIRECTORIES: readonly string[] = [
  join(process.cwd(), "src", "lib", "__tests__"),
  join(process.cwd(), "tests"),
];

/** Nom du garde-fou lui-même : il ne s'audite pas lui-même. */
const GUARD_FILE_NAME = "p82-date-anchor-guard.test.ts";

/**
 * Les sept lots du seed (CDC §14.5) — les seules données dont les dates
 * sont relatives au jour du seed.
 */
const SEED_BATCH_NUMBERS: readonly string[] = [
  "LOT-NIDO-001",
  "LOT-DINOR-001",
  "LOT-HUILE-001",
  "LOT-YAOURT-001",
  "LOT-FROMAGE-001",
  "LOT-TOMATE-001",
  "LOT-POMME-001",
];

/** Service des alertes de péremption — sa référence est injectable. */
const ALERTS_SERVICE = "computeExpiryAlerts";

/** Service des badges de péremption — sa référence est injectable. */
const BADGES_SERVICE = "computeExpiryBadges";

/** Calcul du nombre de jours — sa référence est injectable. */
const DAYS_UNTIL = "daysUntil";

/**
 * Une frontière de l'échelle de remise, épinglée par le garde-fou.
 */
interface PinnedBoundary {
  /** Délai restant, en jours. */
  readonly days: number;
  /** Taux attendu : un nombre, ou `null` pour « aucune suggestion ». */
  readonly rate: number | null;
}

/**
 * Les frontières de l'échelle de remise (`RG-007`) : elles doivent rester
 * épinglées **par des valeurs absolues** dans la suite de tests.
 */
const PINNED_BOUNDARIES: readonly PinnedBoundary[] = [
  { days: 7, rate: 30 },
  { days: 15, rate: 20 },
  { days: 30, rate: 10 },
  { days: 31, rate: null },
];

/** Un appel repéré dans un fichier, avec son nombre d'arguments. */
interface CallSite {
  /** Ligne de l'appel (1-indexée). */
  readonly line: number;
  /** Nombre d'arguments passés à l'appel. */
  readonly arguments: number;
  /** Texte des arguments passés à l'appel. */
  readonly argumentText: string;
}

/** Une entorse au garde-fou. */
interface Violation {
  /** Fichier fautif. */
  readonly file: string;
  /** Ligne de l'entorse (1-indexée). */
  readonly line: number;
  /** Règle enfreinte. */
  readonly rule: string;
  /** Explication lisible. */
  readonly message: string;
}

/**
 * Indique si un caractère peut faire partie d'un identifiant.
 *
 * @param character Caractère examiné.
 * @returns `true` si le caractère identifie un symbole.
 */
function isIdentifierCharacter(character: string): boolean {
  return /[A-Za-z0-9_$]/.test(character);
}

/**
 * Neutralise les **commentaires** d'un texte source — `// …` et `/* … *\/`.
 *
 * Un commentaire n'est **pas** du code : une mention de service dans une
 * documentation (`computeExpiryAlerts(reference)`) ne doit être prise ni pour
 * un appel, ni pour une ancre. Sans cette neutralisation, la règle `R4`
 * (« une assertion de jours absolue exige une ancre ») serait **inerte** :
 * la seule mention du service dans un commentaire la satisferait.
 *
 * La neutralisation se fait **par ligne**, sans analyse lexicale : le texte
 * d'une ligne de code est conservé tel quel (une chaîne peut contenir `//`),
 * et seules les lignes **entièrement** commentingées sont vidées. Les
 * **retours à la ligne** sont conservés : les numéros de ligne restent
 * exacts.
 *
 * @param source Texte source.
 * @returns Le texte, commentaires neutralisés.
 */
function stripComments(source: string): string {
  return source
    .split("\n")
    .map((line) => {
      const trimmed = line.trimStart();

      /* Une ligne de commentaire pur : `// …` */
      if (trimmed.startsWith("//")) {
        return "";
      }

      /* Une ligne de documentation : star + espace, ou star + slash. */
      if (/^\*(\s|\/|$)/.test(trimmed)) {
        return "";
      }

      /* Un commentaire de bloc en début de ligne : seul le commentaire part. */
      if (trimmed.startsWith("/*")) {
        const end = trimmed.indexOf("*/");

        if (end === -1) {
          return "";
        }

        return trimmed.slice(end + 2);
      }

      return line;
    })
    .join("\n");
}

/**
 * Numéro de ligne d'une position dans un texte.
 *
 * @param source Texte source.
 * @param index Position (0-indexée).
 * @returns Le numéro de ligne (1-indexé).
 */
function lineOf(source: string, index: number): number {
  let line = 1;

  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source[cursor] === "\n") {
      line += 1;
    }
  }

  return line;
}

/**
 * Extrait le texte des arguments d'un appel, à partir de sa parenthèse
 * ouvrante.
 *
 * @param source Texte source.
 * @param openIndex Position de la parenthèse ouvrante.
 * @returns Le texte entre les parenthèses.
 */
function argumentList(source: string, openIndex: number): string {
  let depth = 0;
  let quote: string | null = null;

  for (let index = openIndex; index < source.length; index += 1) {
    const character = source[index] ?? "";

    if (quote !== null) {
      if (character === "\\") {
        index += 1;
        continue;
      }

      if (character === quote) {
        quote = null;
      }

      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
      continue;
    }

    if (character === "(") {
      depth += 1;
      continue;
    }

    if (character === ")") {
      depth -= 1;

      if (depth === 0) {
        return source.slice(openIndex + 1, index);
      }
    }
  }

  return source.slice(openIndex + 1);
}

/**
 * Compte les arguments d'une liste d'arguments.
 *
 * @param text Texte entre les parenthèses.
 * @returns Le nombre d'arguments.
 */
function countArguments(text: string): number {
  const trimmed = text.trim();

  if (trimmed === "") {
    return 0;
  }

  let count = 1;
  let depth = 0;
  let quote: string | null = null;

  for (let index = 0; index < trimmed.length; index += 1) {
    const character = trimmed[index] ?? "";

    if (quote !== null) {
      if (character === "\\") {
        index += 1;
        continue;
      }

      if (character === quote) {
        quote = null;
      }

      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
      continue;
    }

    if (character === "(" || character === "[" || character === "{") {
      depth += 1;
      continue;
    }

    if (character === ")" || character === "]" || character === "}") {
      depth -= 1;
      continue;
    }

    if (character === "," && depth === 0) {
      count += 1;
    }
  }

  return trimmed.endsWith(",") ? count - 1 : count;
}

/**
 * Repère tous les appels à une fonction dans un texte.
 *
 * @param source Texte à analyser.
 * @param callee Nom de la fonction appelée.
 * @returns Les appels repérés, avec leur nombre d'arguments.
 */
function callSites(source: string, callee: string): CallSite[] {
  const sites: CallSite[] = [];
  let index = source.indexOf(callee);

  while (index !== -1) {
    const before = source[index - 1] ?? " ";
    const after = source[index + callee.length] ?? " ";
    const isCall =
      !isIdentifierCharacter(before) && !isIdentifierCharacter(after);

    if (isCall) {
      const open = source.indexOf("(", index + callee.length);
      const between = source.slice(index + callee.length, open === -1 ? index : open);

      if (open !== -1 && between.trim() === "") {
        const argumentText = argumentList(source, open);

        sites.push({
          line: lineOf(source, index),
          arguments: countArguments(argumentText),
          argumentText,
        });
      }
    }

    index = source.indexOf(callee, index + callee.length);
  }

  return sites;
}

/**
 * Lit les fichiers de test du dépôt.
 *
 * @returns Le contenu de chaque fichier de test, hors garde-fou lui-même.
 */
function readTestFiles(): { readonly name: string; readonly source: string }[] {
  const files: { readonly name: string; readonly source: string }[] = [];

  for (const directory of TEST_DIRECTORIES) {
    if (!existsSync(directory)) {
      continue;
    }

    for (const name of readdirSync(directory).sort()) {
      if (!name.endsWith(".test.ts") || name === GUARD_FILE_NAME) {
        continue;
      }

      files.push({
        name: relative(process.cwd(), join(directory, name)),
        source: stripComments(readFileSync(join(directory, name), "utf8")),
      });
    }
  }

  return files;
}

/**
 * Relit les paires « délai → taux » épinglées dans la suite de tests.
 *
 * Deux écritures sont reconnues : l'appel direct
 * (`expect(discountRateForDays(7)).toBe(30)`) et la **table** de test
 * (`{ days: 7, rate: 30 }`).
 *
 * @param source Texte d'un fichier de test.
 * @returns Les paires repérées.
 */
function pinnedPairs(source: string): PinnedBoundary[] {
  const pairs: PinnedBoundary[] = [];

  for (const line of source.split("\n")) {
    const direct = /discountRateForDays\(\s*(\d+)\s*\)[^;]*?\.toBe\(\s*(\d+)\s*\)/.exec(
      line,
    );

    if (direct !== null) {
      pairs.push({ days: Number(direct[1]), rate: Number(direct[2]) });
    }

    const directNull = /discountRateForDays\(\s*(\d+)\s*\)[^;]*?\.toBeNull\(\s*\)/.exec(
      line,
    );

    if (directNull !== null) {
      pairs.push({ days: Number(directNull[1]), rate: null });
    }

    const table = /days\s*:\s*(\d+)\s*,\s*rate\s*:\s*(\d+|null)/.exec(line);

    if (table !== null) {
      pairs.push({
        days: Number(table[1]),
        rate: table[2] === "null" ? null : Number(table[2]),
      });
    }
  }

  return pairs;
}

describe("garde-fou de l'ancrage temporel des preuves — P8.2", () => {
  it("interdit la reference implicite « maintenant » dans les preuves du seed", () => {
    const files = readTestFiles();
    const violations: Violation[] = [];

    for (const file of files) {
      const readsSeedData = SEED_BATCH_NUMBERS.some((batchNumber) =>
        file.source.includes(batchNumber),
      );

      if (!readsSeedData) {
        continue;
      }

      for (const site of callSites(file.source, ALERTS_SERVICE)) {
        if (site.arguments === 0) {
          violations.push({
            file: file.name,
            line: site.line,
            rule: "R1",
            message:
              "appel sans reference : les alertes sont calculees sur « maintenant » et la preuve rougit avec le seed",
          });
        }
      }

      for (const site of callSites(file.source, BADGES_SERVICE)) {
        if (site.arguments < 2) {
          violations.push({
            file: file.name,
            line: site.line,
            rule: "R2",
            message:
              "appel sans reference : les badges sont calcules sur « maintenant »",
          });
        }
      }

      for (const site of callSites(file.source, DAYS_UNTIL)) {
        if (site.arguments < 2) {
          violations.push({
            file: file.name,
            line: site.line,
            rule: "R3",
            message: "appel sans reference : le calcul des jours depend du jour",
          });
        }
      }

      const assertsDays =
        /daysRemaining\)?\s*\.toBe\(\s*-?\d+\s*\)/.test(file.source);
      const anchored = callSites(file.source, ALERTS_SERVICE).some(
        (site) => site.arguments >= 1,
      );

      if (assertsDays && !anchored) {
        violations.push({
          file: file.name,
          line: 1,
          rule: "R4",
          message:
            "assertion absolue sur un nombre de jours sans reference ancree",
        });
      }

      /*
       * `R6` — la reference passee ne doit **jamais** etre « maintenant » :
       * c'est la mutation qui rend la preuve rouge (dente secondaire).
       */
      for (const service of [
        ALERTS_SERVICE,
        BADGES_SERVICE,
        DAYS_UNTIL,
      ] as const) {
        for (const site of callSites(file.source, service)) {
          if (site.argumentText.includes("new Date(")) {
            violations.push({
              file: file.name,
              line: site.line,
              rule: "R6",
              message: `reference « maintenant » passee a ${service} : l'ancrage est neutralise`,
            });
          }
        }
      }
    }

    expect(
      violations.map(
        (violation) =>
          `${violation.rule} · ${violation.file}:${String(violation.line)} — ${violation.message}`,
      ),
    ).toEqual([]);
  });

  it("couvre au moins une preuve du seed", () => {
    const files = readTestFiles();
    const covered = files.filter((file) =>
      SEED_BATCH_NUMBERS.some((batchNumber) => file.source.includes(batchNumber)),
    );

    expect(covered.length).toBeGreaterThan(0);
  });

  it("garde l'echelle de remise epinglee par des valeurs absolues", () => {
    const files = readTestFiles();
    const pinned = files.flatMap((file) => pinnedPairs(file.source));

    for (const boundary of PINNED_BOUNDARIES) {
      const found = pinned.some(
        (pair) => pair.days === boundary.days && pair.rate === boundary.rate,
      );

      expect(
        found,
        `frontiere ${String(boundary.days)} j → ${
          boundary.rate === null ? "aucune" : `${String(boundary.rate)} %`
        } non epinglee par une valeur absolue`,
      ).toBe(true);
    }
  });
});
