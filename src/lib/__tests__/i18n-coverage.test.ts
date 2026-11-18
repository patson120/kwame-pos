import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { Linter } from "eslint";
import { describe, expect, it } from "vitest";

import { rule } from "@/lib/quality/no-untranslated-user-text.mjs";

/**
 * Garde-fou automatisé de `I18N-03` — « Couverture 100 % ».
 *
 * Le CDC exige que **tout** texte visible par l'utilisateur soit traduit
 * (menus, boutons, erreurs, validations, tableaux de bord, reçus imprimés,
 * messages WhatsApp). Ce test échoue dès qu'un littéral utilisateur est écrit
 * en dur dans le JSX du code livré.
 *
 * ## Pourquoi un test **et** une règle ESLint
 *
 * L'implémentation de la règle est **unique** (`src/lib/quality/
 * no-untranslated-user-text.mjs`) et partagée entre les deux points de
 * contrôle :
 *
 *  - `npm run lint` (ESLint, via `eslint.config.js`) donne au développeur un
 *    retour **immédiat**, fichier par fichier, au moment de l'écriture ;
 *  - `npm test` (ce fichier) constitue la **barrière de non-régression** : il
 *    échoue si un littéral est introduit, même s'il est introduit dans un
 *    fichier que le lint n'aurait pas vu (fichier ajouté hors du périmètre de
 *    la configuration, script, générateur de page…).
 *
 * Les deux contrôles partagent donc le même moteur : il n'existe pas deux
 * implémentations qui pourraient diverger.
 *
 * Le test s'auto-vérifie : un extrait de code contenant volontairement un
 * littéral **doit** être signalé, et un extrait entièrement traduit **ne doit
 * pas** l'être. Sans cette auto-vérification, une règle devenue inopérante
 * (parser désactivé, motif cassé) laisserait passer n'importe quoi.
 */

/** Racine du code applicatif livré (`src/`). */
const SOURCE_ROOT = resolve(import.meta.dirname, "../..");

/** Configuration ESLint minimale : seule la règle `I18N-03` est activée. */
const CONFIG: Linter.Config = {
  // En configuration *flat*, un fichier n'est analysé que si une configuration
  // couvre son extension : le motif ci-dessous est donc obligatoire.
  files: ["**/*.{ts,tsx,js,jsx}"],
  plugins: {
    kwame: {
      rules: {
        "no-untranslated-user-text": rule,
      },
    },
  },
  rules: {
    "kwame/no-untranslated-user-text": "error",
  },
  languageOptions: {
    parserOptions: {
      ecmaFeatures: { jsx: true },
    },
  },
};

/** Extensions de fichiers analysées (le JSX n'existe que dans les `.tsx`). */
const SCANNED_EXTENSIONS = [".tsx"] as const;

/** Liste récursive des fichiers `.tsx` du code livré. */
function collectTsxFiles(directory: string, files: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      collectTsxFiles(absolutePath, files);
      continue;
    }

    if (entry.isFile() && SCANNED_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      files.push(absolutePath);
    }
  }

  return files;
}

/** Analyse un contenu et renvoie les messages de la règle `I18N-03`. */
function analyze(code: string, filename: string): string[] {
  const linter = new Linter({ configType: "flat" });

  return linter
    .verify(code, CONFIG, filename)
    .filter((message) => message.ruleId === "kwame/no-untranslated-user-text")
    .map(
      (message) =>
        `${String(message.line)}:${String(message.column)} — ${message.message}`,
    );
}

describe("i18n — garde-fou de couverture des textes utilisateur (I18N-03)", () => {
  it("signale un littéral utilisateur écrit en dur dans le JSX", () => {
    const messages = analyze(
      'export function Demo() {\n  return <button>Encaisser</button>;\n}\n',
      "demo.tsx",
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages.join("\n")).toContain("Encaisser");
  });

  it("signale un attribut porteur de texte utilisateur écrit en dur", () => {
    const messages = analyze(
      'export function Demo() {\n  return <img alt="Sphère claymorphic" />;\n}\n',
      "demo.tsx",
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages.join("\n")).toContain("alt");
  });

  it("accepte un JSX intégralement traduit", () => {
    const messages = analyze(
      [
        "export function Demo() {",
        "  return (",
        '    <button aria-label={t("common.checkout")}>{t("common.checkout")}</button>',
        "  );",
        "}",
        "",
      ].join("\n"),
      "demo.tsx",
    );

    expect(messages).toEqual([]);
  });

  it("accepte les valeurs de données et les éléments décoratifs", () => {
    const messages = analyze(
      [
        "export function Demo() {",
        "  return (",
        '    <span aria-hidden="true">🇫🇷</span>',
        '    <input id="montant-saisie" defaultValue="15000" type="text" />',
        "  );",
        "}",
        "",
      ].join("\n"),
      "demo.tsx",
    );

    expect(messages).toEqual([]);
  });

  it("ne contient aucun littéral utilisateur non internationalisé dans le code livré", () => {
    const files = collectTsxFiles(SOURCE_ROOT);
    const offences: string[] = [];

    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const code = readFileSync(file, "utf8");
      const displayPath = relative(SOURCE_ROOT, file).split(sep).join("/");

      for (const message of analyze(code, displayPath)) {
        offences.push(`${displayPath} — ${message}`);
      }
    }

    expect(offences).toEqual([]);
  });
});
