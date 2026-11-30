import { describe, expect, it } from "vitest";

import {
  checkConsoleLogging,
  checkDebugger,
  checkDynamicType,
  checkEmptyFile,
  checkEslintDisabling,
  checkTypeSuppression,
  collectJustification,
  countSignificantWords,
  neutralizeLiterals,
  CONSOLE_EXCEPTIONS,
  CONTROL_LABELS,
  MIN_JUSTIFICATION_WORDS,
  type Anomaly,
  type RepositoryFile,
} from "../scripts/check-code-quality";

/**
 * Preuves du garde-fou qualité élargi — sous-lot `P6.3` — **NFR-05** /
 * **AC-14**.
 *
 * Ces preuves ne testent pas le code applicatif : elles testent **les règles
 * du garde-fou `quality:code`** lui-même. Une règle non testée est une règle
 * qui peut dormir sans que personne ne s'en aperçoive ; une règle testée est
 * une règle dont on sait dire, noir sur blanc, ce qu'elle refuse et ce
 * qu'elle tolère.
 *
 * ## Les faux positifs sont des défauts
 *
 * Trois cas sont explicitement couverts, parce qu'ils sont les pièges
 * classiques d'un contrôle par motif :
 *
 * 1. un **identifiant** nommé comme le type dynamique interdit n'est **pas**
 *    signalé — c'est le type qui est visé, pas le mot ;
 * 2. une **chaîne de caractères** qui contient le motif n'est **pas** signalée
 *    — le contenu d'un littéral n'est pas du code ;
 * 3. la journalisation de débogage est **tolérée** dans les tests, les
 *    scripts et les outils, et **refusée** dans le code applicatif.
 *
 * ## Les motifs des preuves sont assemblés à l'exécution
 *
 * Les fragments recherchés sont assemblés à l'exécution : ce fichier ne
 * contient littéralement aucune des chaînes que le garde-fou traque, et ne
 * peut donc pas se signaler lui-même.
 */

/** Fragment assemblé : directive de suppression de vérification de type. */
const TS_IGNORE = ["@ts-", "ignore"].join("");

/** Fragment assemblé : seconde directive de suppression de vérification de type. */
const TS_EXPECT_ERROR = ["@ts-", "expect-error"].join("");

/** Fragment assemblé : instruction d'arrêt de débogage. */
const DEBUGGER_STATEMENT = ["debug", "ger"].join("");

/** Fragment assemblé : désactivation de règle ESLint. */
const ESLINT_OFF = ["eslint-", "disable"].join("");

/** Fragment assemblé : nom du type dynamique interdit. */
const DYNAMIC_TYPE = ["an", "y"].join("");

/** Fragment assemblé : nom de la méthode de journalisation de débogage. */
const DEBUG_LOG = ["console", ".", "log"].join("");

/** Fragment assemblé : nom de la méthode de journalisation d'avertissement. */
const WARN_LOG = ["console", ".", "warn"].join("");

/**
 * Construit un fichier de dépôt synthétique.
 *
 * @param path - chemin relatif du fichier
 * @param content - contenu du fichier
 * @returns le fichier synthétique
 */
function file(path: string, content: string): RepositoryFile {
  return { path, content };
}

describe("quality:code — neutralisation des chaînes et des commentaires", () => {
  it("neutralise le contenu des littéraux sans décaler les numéros de ligne", () => {
    const source = `const a = "${DEBUG_LOG}";\nconst b = 1;\n`;
    const neutralized = neutralizeLiterals(source);
    expect(neutralized).toHaveLength(source.length);
    expect(neutralized.split("\n")).toHaveLength(3);
    expect(neutralized).not.toContain(DEBUG_LOG);
  });

  it("neutralise les commentaires, y compris sur une ligne de code", () => {
    const source = `// ${DEBUG_LOG} dans un commentaire\nconst a = 1; // ${DEBUG_LOG}\n`;
    expect(neutralizeLiterals(source)).not.toContain(DEBUG_LOG);
  });

  it("conserve les directives de compilation à triple barre oblique", () => {
    const source = `/// <reference types="next" />\n`;
    expect(neutralizeLiterals(source)).toContain("reference");
  });
});

describe("quality:code — C2 : instruction d'arrêt de débogage", () => {
  it("signale l'instruction interdite dans le code livré", () => {
    const anomalies = checkDebugger(
      file("src/server/example.ts", `export function run() {\n  ${DEBUGGER_STATEMENT};\n}\n`),
      neutralizeLiterals(`export function run() {\n  ${DEBUGGER_STATEMENT};\n}\n`).split("\n"),
    );
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.control).toBe("C2");
    expect(anomalies[0]?.line).toBe(2);
  });

  it("ne signale pas le mot cité dans une chaîne", () => {
    const source = `export const label = "${DEBUGGER_STATEMENT}";\n`;
    const anomalies = checkDebugger(
      file("src/server/example.ts", source),
      neutralizeLiterals(source).split("\n"),
    );
    expect(anomalies).toHaveLength(0);
  });
});

describe("quality:code — C3 : suppression de vérification de type", () => {
  it("signale les deux directives de suppression", () => {
    const source = `// ${TS_IGNORE}\nconst a = 1;\n// ${TS_EXPECT_ERROR}\nconst b = 2;\n`;
    const anomalies = checkTypeSuppression(file("src/server/example.ts", source));
    expect(anomalies).toHaveLength(2);
    expect(anomalies.every((anomaly) => anomaly.control === "C3")).toBe(true);
  });

  it("ne signale pas un commentaire ordinaire", () => {
    const anomalies = checkTypeSuppression(
      file("src/server/example.ts", `// la vérification de type reste active\n`),
    );
    expect(anomalies).toHaveLength(0);
  });
});

describe("quality:code — C4 : type dynamique explicite", () => {
  it("signale le type en position d'annotation, de tableau, de conversion et d'argument générique", () => {
    const sources = [
      `export function run(value: ${DYNAMIC_TYPE}): void {}\n`,
      `export const values: ${DYNAMIC_TYPE}[] = [];\n`,
      `export const casted = value as ${DYNAMIC_TYPE};\n`,
      `export const boxed: Array<${DYNAMIC_TYPE}> = [];\n`,
    ];
    for (const source of sources) {
      const anomalies = checkDynamicType(
        file("src/server/example.ts", source),
        neutralizeLiterals(source).split("\n"),
      );
      expect(anomalies.length).toBeGreaterThan(0);
    }
  });

  it("ne signale pas un identifiant qui porte le nom du type interdit", () => {
    const source = `export function run() {\n  const ${DYNAMIC_TYPE} = { id: 1 };\n  return ${DYNAMIC_TYPE}.id;\n}\n`;
    const anomalies = checkDynamicType(
      file("src/server/sales/refunds.ts", source),
      neutralizeLiterals(source).split("\n"),
    );
    expect(anomalies).toHaveLength(0);
  });

  it("ne signale pas le nom du type cité dans une chaîne", () => {
    const source = `export const label = "type ${DYNAMIC_TYPE} interdit";\n`;
    const anomalies = checkDynamicType(
      file("src/server/example.ts", source),
      neutralizeLiterals(source).split("\n"),
    );
    expect(anomalies).toHaveLength(0);
  });
});

describe("quality:code — C5 : journalisation de débogage", () => {
  it("signale la journalisation de débogage dans le code applicatif", () => {
    const source = `export function run() {\n  ${DEBUG_LOG}("étape");\n}\n`;
    const anomalies = checkConsoleLogging(
      file("src/server/example.ts", source),
      neutralizeLiterals(source).split("\n"),
    );
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.control).toBe("C5");
  });

  it("tolère la journalisation de débogage dans les tests, les scripts et les outils", () => {
    const source = `export function run() {\n  ${DEBUG_LOG}("mesure");\n}\n`;
    for (const path of [
      "src/lib/__tests__/preuve.test.ts",
      "tests/preuve.test.ts",
      "scripts/outil.ts",
      "src/lib/quality/outil.ts",
      "src/lib/pwa/outil.ts",
      "prisma/seed.ts",
    ]) {
      const anomalies = checkConsoleLogging(
        file(path, source),
        neutralizeLiterals(source).split("\n"),
      );
      expect(anomalies).toHaveLength(0);
    }
  });

  it("tolère la journalisation d'avertissement et d'erreur dans le code applicatif", () => {
    const source = `export function run() {\n  ${WARN_LOG}("diagnostic");\n}\n`;
    const anomalies = checkConsoleLogging(
      file("src/server/example.ts", source),
      neutralizeLiterals(source).split("\n"),
    );
    expect(anomalies).toHaveLength(0);
  });
});

describe("quality:code — C6 : désactivation de règle ESLint", () => {
  it("accepte une désactivation assortie d'une justification", () => {
    const source = [
      "/*",
      " * La règle est désactivée ici à dessein : l'expression sert",
      " * précisément à repérer les caractères de contrôle.",
      " */",
      `// ${ESLINT_OFF}-next-line no-control-regex`,
      "const pattern = /[\\u0000-\\u001F]/;",
      "",
    ].join("\n");
    const anomalies = checkEslintDisabling(file("src/lib/example.ts", source));
    expect(anomalies).toHaveLength(0);
  });

  it("refuse une désactivation sans justification", () => {
    const source = [`// ${ESLINT_OFF}-next-line no-control-regex`, "const pattern = /x/;", ""].join("\n");
    const anomalies = checkEslintDisabling(file("src/lib/example.ts", source));
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.control).toBe("C6");
    expect(anomalies[0]?.line).toBe(1);
  });

  it("refuse une justification trop courte", () => {
    const source = ["// indispensable", `// ${ESLINT_OFF}-next-line no-control-regex`, ""].join("\n");
    const anomalies = checkEslintDisabling(file("src/lib/example.ts", source));
    expect(anomalies).toHaveLength(1);
  });

  it("refuse une documentation ancienne qui ne justifie pas la directive", () => {
    const source = [
      "/**",
      " * Caractères de contrôle — interdits sur un reçu imprimé.",
      " *",
      " * Un retour à la ligne inséré dans un libellé romprait la ligne",
      " * imprimée : contraire à la règle 2 du reçu.",
      " */",
      "/*",
      " */",
      `// ${ESLINT_OFF}-next-line no-control-regex`,
      "const pattern = /x/;",
      "",
    ].join("\n");
    const anomalies = checkEslintDisabling(file("src/lib/example.ts", source));
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.line).toBe(9);
  });

  it("compte les mots significatifs d'une justification", () => {
    expect(countSignificantWords("la règle est désactivée à dessein ici")).toBeGreaterThanOrEqual(5);
    expect(countSignificantWords("a b c")).toBe(0);
  });
});

describe("quality:code — règles déclaratives du garde-fou", () => {
  it("déclare les sept contrôles du garde-fou", () => {
    expect(CONTROL_LABELS.map(([control]) => control)).toEqual([
      "C1",
      "C2",
      "C3",
      "C4",
      "C5",
      "C6",
      "C7",
    ]);
  });

  it("déclare les zones où la journalisation de débogage est admise", () => {
    expect(CONSOLE_EXCEPTIONS).toContain("src/lib/__tests__/");
    expect(CONSOLE_EXCEPTIONS).toContain("scripts/");
    expect(CONSOLE_EXCEPTIONS).not.toContain("src/server/");
  });

  it("exige au moins cinq mots significatifs de justification", () => {
    expect(MIN_JUSTIFICATION_WORDS).toBe(5);
    const lines = ["// une raison", `// ${ESLINT_OFF}-next-line no-control-regex`];
    expect(countSignificantWords(collectJustification(lines, 1))).toBeLessThan(
      MIN_JUSTIFICATION_WORDS,
    );
  });

  it("expose une anomalie typée, lisible par le consommateur du garde-fou", () => {
    const anomaly: Anomaly = {
      control: "C5",
      file: "src/server/example.ts",
      line: 12,
      excerpt: "exemple",
    };
    expect(anomaly.control).toBe("C5");
  });
});

describe("quality:code — C7 : fichier vide ou vide de code", () => {
  it("signale un fichier de zéro octet", () => {
    const anomalies = checkEmptyFile(file("src/lib/example.ts", ""));
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.control).toBe("C7");
  });

  it("signale un fichier qui ne contient que des commentaires", () => {
    const anomalies = checkEmptyFile(file("src/lib/example.ts", "// rien que du texte\n"));
    expect(anomalies).toHaveLength(1);
  });

  it("accepte un fichier porteur de code", () => {
    const anomalies = checkEmptyFile(file("src/lib/example.ts", "export const value = 1;\n"));
    expect(anomalies).toHaveLength(0);
  });
});
