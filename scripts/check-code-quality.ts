/**
 * Garde-fou qualité élargi — sous-lot `P6.3` — **NFR-05** / **AC-14**.
 *
 * Ce script **étend** le contrôle qualité du dépôt : là où `quality:todos`
 * (`src/lib/quality/check-todos.ts`) traque les **trois** marqueurs de
 * chantier, celui-ci traque les **autres** vecteurs de régression de qualité
 * qui ne sont pas couverts par aucun garde-fou :
 *
 * | # | Contrôle | Règle |
 * | :--- | :--- | :--- |
 * | `C1` | marqueurs de chantier | **délégué** à `quality:todos` (appelé en sous-processus, code de sortie agrégé) — la logique n'est **pas** dupliquée |
 * | `C2` | instruction d'arrêt de débogage | interdite dans le code livré |
 * | `C3` | suppression de vérification de type | interdite (`NFR-05` : le typage est un garde-fou, pas un obstacle) |
 * | `C4` | type dynamique explicite | interdit (`NFR-05` : typage strict, aucun type dynamique explicite) |
 * | `C5` | journalisation de débogage dans le code applicatif | interdite **hors** tests, scripts et outils de génération |
 * | `C6` | désactivation de règle ESLint | autorisée **uniquement** avec une justification écrite |
 * | `C7` | fichier vide (0 octet) ou vide de code | interdit dans le livrable |
 *
 * ## Périmètre
 *
 * Le périmètre est **celui de `quality:todos`** : tout le dépôt livrable, hors
 * documents Markdown (qui *énoncent* les règles sans contenir de code) et
 * hors répertoires non livrables (`node_modules`, `.git`, `.next`, `.pg`,
 * `.pgdata`, `coverage`, `.opencode`).
 *
 * ##Zones d'exception de `C5`
 *
 * La journalisation de débogage est **légitime** là où elle **affiche des
 * mesures** ou **trace l'exécution d'un outil** :
 *
 * - `src/lib/__tests__/**` — les preuves affichent leurs mesures ;
 * - `tests/**` — idem (preuves de recette) ;
 * - `scripts/**` — les outils écrivent leur rapport ;
 * - `src/lib/quality/**`, `src/lib/pwa/**` — outils de contrôle et de
 *   génération d'icônes ;
 * - `prisma/seed.ts`, `prisma/seed-demo.ts`, `prisma/purge-demo.ts` — amorçage de base
 *   et catalogue de démonstration (journal de progression).
 *
 * Partout ailleurs, c'est-à-dire dans le **code applicatif** livré
 * (`src/app/**`, `src/server/**`, `src/components/**`, `src/lib/**` hors
 * exceptions ci-dessus), la règle est **stricte** : une occurrence fait
 * échouer le garde-fou.
 *
 * La journalisation d'avertissement et d'erreur (`console.warn`,
 * `console.error`) reste **autorisée partout** : c'est le diagnostic serveur
 * légitime (`A4`).
 *
 * ## `C6` — la justification est obligatoire
 *
 * Une désactivation de règle ESLint n'est admise que si elle porte une
 * **justification écrite** : soit un commentaire de fin de ligne, soit un
 * bloc de commentaires immédiatement au-dessus, comportant au moins
 * `MIN_JUSTIFICATION_WORDS` mots significatifs. Une désactivation non
 * justifiée fait **échouer** le garde-fou.
 *
 * ## `C4` — le *type*, pas le *mot*
 *
 * Le motif vise la **position de type** (`annotation`, `conversion`, `tableau`,
 * `argument générique`) et **non** le mot seul : un identifiant portant le nom
 * du type dynamique interdit n'est **pas** signalé. Le contrôle couvre donc la
 * **position de type**, et non la **lisibilité** d'un nom de variable :
 * corriger un tel nom relève de la **lecture**, pas d'un garde-fou mécanique.
 *
 * > Cette distinction est volontaire : une recherche du mot seul produirait
 * > un **faux positif** sur chaque identifiant, chaîne ou commentaire qui le
 * > cite, et le contrôle deviendrait inutilisable.
 *
 * ## Non-auto-déclenchement
 *
 * Tous les motifs sont **assemblés à l'exécution** à partir de fragments :
 * ni ce fichier, ni ses messages, ne contiennent littéralement les chaînes
 * recherchées. Le garde-fou ne peut donc pas se signaler lui-même.
 *
 * @example
 * npm run quality:code
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

/** Racine du dépôt (le script vit dans `scripts/`). */
const ROOT = resolve(import.meta.dirname, "..");

/** Répertoires non livrables : jamais parcourus (mêmes exclusions que `quality:todos`). */
const EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".opencode",
  ".pg",
  ".pgdata",
  "coverage",
  "node_modules",
]);

/** Extensions de fichiers non livrables (documents contractuels et guides). */
const EXCLUDED_EXTENSIONS = new Set([".md"]);

/** Extensions porteuses de code : contrôles `C2`…`C6`. */
const CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

/** Zones où la journalisation de débogage est admise (`C5`). */
export const CONSOLE_EXCEPTIONS: readonly string[] = [
  "src/lib/__tests__/",
  "tests/",
  "scripts/",
  "src/lib/quality/",
  "src/lib/pwa/",
  "prisma/seed.ts",
  "prisma/seed-demo.ts",
  "prisma/purge-demo.ts",
];

/** Nombre minimal de mots significatifs d'une justification (`C6`). */
export const MIN_JUSTIFICATION_WORDS = 5;

/* -------------------------------------------------------------------------- *
 * Motifs assemblés à l'exécution (non-auto-déclenchement)
 * -------------------------------------------------------------------------- */

/** Motif de l'instruction d'arrêt de débogage. */
const DEBUGGER_TOKEN = ["debug", "ger"].join("");

/** Préfixe des directives de suppression de vérification de type. */
const TS_SUPPRESSION_PREFIX = ["@ts-", ""].join("");

/** Jetons de suppression de vérification de type interdits (`C3`). */
const TS_SUPPRESSION_TOKENS: readonly string[] = [
  [TS_SUPPRESSION_PREFIX, "ignore"].join(""),
  [TS_SUPPRESSION_PREFIX, "expect-error"].join(""),
];

/** Nom du type dynamique interdit (`C4`). */
const DYNAMIC_TYPE_NAME = ["an", "y"].join("");

/** Nom de la méthode de journalisation de débogage (`C5`). */
const DEBUG_LOG_METHOD = ["log"].join("");

/** Préfixe des désactivations de règle ESLint (`C6`). */
const ESLINT_OFF_TOKEN = ["eslint-", "disable"].join("");

/**
 * Motifs de la **position de type** d'un type dynamique explicite (`C4`).
 *
 * - `annotation` : `valeur: <type>` suivi d'un terminateur de type ;
 * - `tableau` : `<type>[]` ;
 * - `conversion` : `as <type>` ;
 * - `argument générique` : `<… <type> …>`.
 *
 * Le mot seul n'est **jamais** recherché : un identifiant qui porte ce nom
 * n'est pas signalé.
 */
const DYNAMIC_TYPE_PATTERNS: readonly RegExp[] = [
  new RegExp(`:\\s*${DYNAMIC_TYPE_NAME}(?![.(\\w])`),
  new RegExp(`\\b${DYNAMIC_TYPE_NAME}\\s*\\[\\]`),
  new RegExp(`\\bas\\s+${DYNAMIC_TYPE_NAME}(?![.(\\w])`),
  new RegExp(`<[^<>"']*\\b${DYNAMIC_TYPE_NAME}\\b[^<>"']*>`),
];

/* -------------------------------------------------------------------------- *
 * Neutralisation des chaînes et des commentaires
 * -------------------------------------------------------------------------- */

type ScanState =
  | "code"
  | "single"
  | "double"
  | "template"
  | "lineComment"
  | "blockComment"
  | "regex";

/** Mots-clés après lesquels un littéral entre apostrophes est attendu. */
const STRING_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "do",
  "else",
  "export",
  "from",
  "import",
  "in",
  "new",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
]);

/**
 * Rend le code **insensible au contenu des chaînes et des commentaires** en
 * remplaçant leurs caractères par des espaces (la longueur, et donc la
 * numérotation des lignes, est préservée).
 *
 * Un scanner à passage unique est utilisé : il distingue littéraux,
 * commentaires, expressions régulières et littéraux gabarits, de sorte
 * qu'un `//` cité dans une chaîne ne soit jamais pris pour un commentaire.
 *
 * @param source - contenu brut du fichier
 * @returns le même texte, chaînes et commentaires neutralisés
 */
export function neutralizeLiterals(source: string): string {
  const output = source.split("");
  let state: ScanState = "code";
  let previousSignificant = "";
  let lastWord = "";
  let inCharacterClass = false;

  const isWordCharacter = (character: string): boolean => /[A-Za-z0-9_$]/.test(character);

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index] ?? "";
    const next = source[index + 1] ?? "";

    switch (state) {
      case "code": {
        if (
          character === "/" &&
          next === "/" &&
          (source[index + 2] ?? "") === "/" &&
          (source[index + 3] ?? "") !== "/"
        ) {
          // Directive de compilation à triple barre oblique : ce n'est **pas**
          // un commentaire, c'est du code (référence de types).
          previousSignificant = "/";
          index += 2;
          continue;
        }
        if (character === "/" && next === "/") {
          output[index] = " ";
          output[index + 1] = " ";
          index += 1;
          state = "lineComment";
          continue;
        }
        if (character === "/" && next === "*") {
          output[index] = " ";
          output[index + 1] = " ";
          index += 1;
          state = "blockComment";
          continue;
        }
        if (character === "/") {
          if (startsOperand(previousSignificant, lastWord)) {
            output[index] = " ";
            state = "regex";
            inCharacterClass = false;
            continue;
          }
          previousSignificant = "/";
          lastWord = "";
          continue;
        }
        if (character === '"') {
          output[index] = " ";
          state = "double";
          lastWord = "";
          continue;
        }
        if (character === "'") {
          if (startsOperand(previousSignificant, lastWord)) {
            output[index] = " ";
            state = "single";
            lastWord = "";
            continue;
          }
          previousSignificant = "'";
          lastWord = "";
          continue;
        }
        if (character === "`") {
          output[index] = " ";
          state = "template";
          lastWord = "";
          continue;
        }
        if (isWordCharacter(character)) {
          lastWord += character;
          previousSignificant = character;
          continue;
        }
        if (/\s/.test(character)) {
          // Un espace ne clôt pas le mot courant : `return 'x'` reste détecté.
          continue;
        }
        previousSignificant = character;
        lastWord = "";
        continue;
      }
      case "single":
      case "double":
      case "template": {
        if (character === "\\") {
          output[index] = " ";
          if (index + 1 < source.length) {
            output[index + 1] = " ";
            index += 1;
          }
          continue;
        }
        const closing =
          (state === "single" && character === "'") ||
          (state === "double" && character === '"') ||
          (state === "template" && character === "`");
        if (closing) {
          output[index] = " ";
          state = "code";
          previousSignificant = character;
          lastWord = "";
          continue;
        }
        if (character === "\n") {
          // Littéral non terminé : on referme sur la fin de ligne.
          state = "code";
          previousSignificant = "";
          lastWord = "";
          continue;
        }
        output[index] = " ";
        continue;
      }
      case "lineComment": {
        if (character === "\n") {
          state = "code";
          continue;
        }
        output[index] = " ";
        continue;
      }
      case "blockComment": {
        if (character === "*" && next === "/") {
          output[index] = " ";
          output[index + 1] = " ";
          index += 1;
          state = "code";
          continue;
        }
        if (character !== "\n") {
          output[index] = " ";
        }
        continue;
      }
      case "regex": {
        if (character === "\\") {
          output[index] = " ";
          if (index + 1 < source.length) {
            output[index + 1] = " ";
            index += 1;
          }
          continue;
        }
        if (character === "[") {
          inCharacterClass = true;
          output[index] = " ";
          continue;
        }
        if (character === "]") {
          inCharacterClass = false;
          output[index] = " ";
          continue;
        }
        if (character === "/" && !inCharacterClass) {
          output[index] = " ";
          state = "code";
          previousSignificant = "/";
          continue;
        }
        if (character === "\n") {
          state = "code";
          previousSignificant = "";
          continue;
        }
        output[index] = " ";
        continue;
      }
    }
  }

  return output.join("");
}

/**
 * Indique si un littéral peut commencer juste après le fragment donné.
 *
 * @param previousSignificant - dernier caractère significatif du code
 * @param lastWord - dernier mot identifiant rencontré
 * @returns `true` si un littéral est attendu à cette position
 */
function startsOperand(previousSignificant: string, lastWord: string): boolean {
  if (previousSignificant === "") {
    return true;
  }
  if (STRING_KEYWORDS.has(lastWord)) {
    return true;
  }
  return "(,=:[!&|?{;+-*%<>~^".includes(previousSignificant);
}

/* -------------------------------------------------------------------------- *
 * Collecte des fichiers
 * -------------------------------------------------------------------------- */

export interface RepositoryFile {
  /** Chemin relatif à la racine du dépôt, séparateurs `/`. */
  readonly path: string;
  /** Contenu brut du fichier. */
  readonly content: string;
}

function isExcludedFile(fileName: string): boolean {
  return EXCLUDED_EXTENSIONS.has(extname(fileName));
}

function isBinary(buffer: Buffer): boolean {
  return buffer.includes(0);
}

function collectFiles(directory: string, collected: RepositoryFile[]): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
        collectFiles(absolutePath, collected);
      }
      continue;
    }

    if (!entry.isFile() || isExcludedFile(entry.name)) {
      continue;
    }

    const buffer = readFileSync(absolutePath);
    if (isBinary(buffer)) {
      continue;
    }

    collected.push({
      path: relative(ROOT, absolutePath).split(sep).join("/"),
      content: buffer.toString("utf8"),
    });
  }
}

/* -------------------------------------------------------------------------- *
 * Anomalies
 * -------------------------------------------------------------------------- */

export interface Anomaly {
  /** Identifiant du contrôle qui a détecté l'anomalie. */
  readonly control: string;
  /** Fichier concerné. */
  readonly file: string;
  /** Ligne concernée (0 pour un fichier entier). */
  readonly line: number;
  /** Extrait de la ligne fautive. */
  readonly excerpt: string;
}

/* -------------------------------------------------------------------------- *
 * Contrôles
 * -------------------------------------------------------------------------- */

/** Étiquettes des contrôles (jamais littérales : elles ne nomment pas la chaîne recherchée). */
export const CONTROL_LABELS: readonly (readonly [string, string])[] = [
  ["C1", "marqueurs de chantier (délégué au garde-fou existant)"],
  ["C2", "instruction d'arrêt de débogage"],
  ["C3", "suppression de vérification de type"],
  ["C4", "type dynamique explicite"],
  ["C5", "journalisation de débogage hors code applicatif"],
  ["C6", "désactivation de règle ESLint sans justification"],
  ["C7", "fichier vide ou vide de code"],
];

/**
 * Exécute le garde-fou `quality:todos` et agrège son code de sortie.
 *
 * La logique du garde-fou n'est **pas** dupliquée : le script l'**appelle**
 * en sous-processus et se contente de propager son verdict.
 *
 * @returns le code de sortie et la sortie du garde-fou délégué
 */
function runDelegatedGuard(): { readonly status: number; readonly output: string } {
  const guard = join(ROOT, "src", "lib", "quality", "check-todos.ts");
  if (!existsSync(guard)) {
    return { status: -1, output: "garde-fou délégué introuvable : src/lib/quality/check-todos.ts" };
  }
  const result = spawnSync(process.execPath, ["--import", "tsx", guard], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (result.error !== undefined) {
    return { status: -1, output: `échec de l'exécution du garde-fou délégué : ${result.error.message}` };
  }
  const output = `${result.stdout}${result.stderr}`.trim();
  return { status: result.status ?? 1, output };
}

/**
 * Détecte l'instruction d'arrêt de débogage (`C2`).
 *
 * @param file - fichier analysé
 * @param codeLines - lignes neutralisées (chaînes et commentaires vides)
 * @returns les anomalies détectées
 */
export function checkDebugger(file: RepositoryFile, codeLines: readonly string[]): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const pattern = new RegExp(`(^|[^\\w$])${DEBUGGER_TOKEN}\\b`);
  codeLines.forEach((line, index) => {
    if (pattern.test(line)) {
      anomalies.push({
        control: "C2",
        file: file.path,
        line: index + 1,
        excerpt: file.content.split("\n")[index]?.trim().slice(0, 120) ?? "",
      });
    }
  });
  return anomalies;
}

/**
 * Détecte les suppressions de vérification de type (`C3`).
 *
 * @param file - fichier analysé
 * @returns les anomalies détectées
 */
export function checkTypeSuppression(file: RepositoryFile): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const lines = file.content.split("\n");
  lines.forEach((line, index) => {
    if (TS_SUPPRESSION_TOKENS.some((token) => line.includes(token))) {
      anomalies.push({
        control: "C3",
        file: file.path,
        line: index + 1,
        excerpt: line.trim().slice(0, 120),
      });
    }
  });
  return anomalies;
}

/**
 * Détecte le type dynamique explicite (`C4`).
 *
 * @param file - fichier analysé
 * @param codeLines - lignes neutralisées
 * @returns les anomalies détectées
 */
export function checkDynamicType(file: RepositoryFile, codeLines: readonly string[]): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const rawLines = file.content.split("\n");
  codeLines.forEach((line, index) => {
    if (DYNAMIC_TYPE_PATTERNS.some((pattern) => pattern.test(line))) {
      anomalies.push({
        control: "C4",
        file: file.path,
        line: index + 1,
        excerpt: rawLines[index]?.trim().slice(0, 120) ?? "",
      });
    }
  });
  return anomalies;
}

/**
 * Détecte la journalisation de débogage hors code applicatif (`C5`).
 *
 * @param file - fichier analysé
 * @param codeLines - lignes neutralisées
 * @returns les anomalies détectées
 */
export function checkConsoleLogging(file: RepositoryFile, codeLines: readonly string[]): Anomaly[] {
  const anomalies: Anomaly[] = [];
  if (CONSOLE_EXCEPTIONS.some((prefix) => file.path.startsWith(prefix))) {
    return anomalies;
  }
  const pattern = new RegExp(`\\bconsole\\s*\\.\\s*(${DEBUG_LOG_METHOD}|debug)\\b`);
  const rawLines = file.content.split("\n");
  codeLines.forEach((line, index) => {
    if (pattern.test(line)) {
      anomalies.push({
        control: "C5",
        file: file.path,
        line: index + 1,
        excerpt: rawLines[index]?.trim().slice(0, 120) ?? "",
      });
    }
  });
  return anomalies;
}

/**
 * Compte les mots significatifs d'un fragment de justification.
 *
 * @param text - texte candidat
 * @returns le nombre de mots comportant au moins trois lettres
 */
export function countSignificantWords(text: string): number {
  return text
    .split(/[^A-Za-zÀ-ÿ]+/u)
    .filter((word) => word.length >= 3).length;
}

/**
 * Récupère la justification associée à une désactivation de règle ESLint.
 *
 * La justification est le commentaire de fin de ligne **ou** la **dernière
 * unité de commentaire** placée immédiatement au-dessus de la directive.
 *
 * L'« unité de commentaire » est le dernier bloc de commentaires contigus :
 * la lecture remonte depuis la directive et s'arrête à l'ouverture (`/*`) du
 * dernier bloc. Une documentation plus ancienne — le commentaire de
 * documentation d'une constante, par exemple — **ne peut donc pas** tenir lieu
 * de justification : c'est la dernière unité qui doit être motivée.
 *
 * @param lines - lignes brutes du fichier
 * @param index - index (0-based) de la directive
 * @returns le texte de justification
 */
export function collectJustification(lines: readonly string[], index: number): string {
  const current = lines[index] ?? "";
  const directiveColumn = current.indexOf(ESLINT_OFF_TOKEN);
  const trailing = current.slice(directiveColumn + ESLINT_OFF_TOKEN.length);
  const trailingComment = /^\s*(\/\/|\/\*)/.test(trailing) ? trailing : "";

  const blockLines: string[] = [];
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const line = (lines[cursor] ?? "").trim();
    if (line.startsWith("//") || line.startsWith("*") || line.startsWith("/*")) {
      blockLines.unshift(line);
      continue;
    }
    break;
  }

  // Dernière unité de commentaire : on remonte jusqu'à l'ouverture du bloc.
  const lastUnit: string[] = [];
  for (let cursor = blockLines.length - 1; cursor >= 0; cursor -= 1) {
    const line = blockLines[cursor] ?? "";
    lastUnit.unshift(line);
    if (line.startsWith("/*")) {
      break;
    }
  }

  return `${trailingComment} ${lastUnit.join(" ")}`;
}

/**
 * Détecte les désactivations de règle ESLint sans justification (`C6`).
 *
 * @param file - fichier analysé
 * @returns les anomalies détectées
 */
export function checkEslintDisabling(file: RepositoryFile): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const lines = file.content.split("\n");
  lines.forEach((line, index) => {
    if (!line.includes(ESLINT_OFF_TOKEN)) {
      return;
    }
    const justification = collectJustification(lines, index);
    if (countSignificantWords(justification) < MIN_JUSTIFICATION_WORDS) {
      anomalies.push({
        control: "C6",
        file: file.path,
        line: index + 1,
        excerpt: line.trim().slice(0, 120),
      });
    }
  });
  return anomalies;
}

/**
 * Détecte les fichiers vides ou vides de code (`C7`).
 *
 * @param file - fichier analysé
 * @returns les anomalies détectées
 */
export function checkEmptyFile(file: RepositoryFile): Anomaly[] {
  const anomalies: Anomaly[] = [];
  if (file.content.length === 0) {
    anomalies.push({ control: "C7", file: file.path, line: 0, excerpt: "fichier de 0 octet" });
    return anomalies;
  }
  if (!CODE_EXTENSIONS.has(extname(file.path))) {
    return anomalies;
  }
  // La neutralisation a déjà vidé les commentaires : il ne reste que du code
  // (les directives de compilation à triple barre oblique restent du code).
  const withoutComments = neutralizeLiterals(file.content);
  if (withoutComments.trim().length === 0) {
    anomalies.push({
      control: "C7",
      file: file.path,
      line: 0,
      excerpt: "fichier vide de code",
    });
  }
  return anomalies;
}

/* -------------------------------------------------------------------------- *
 * Exécution
 * -------------------------------------------------------------------------- */

function main(): void {
  const files: RepositoryFile[] = [];
  collectFiles(ROOT, files);

  const codeFiles = files.filter((file) => CODE_EXTENSIONS.has(extname(file.path)));
  const anomalies: Anomaly[] = [];

  // `C1` — contrôle délégué : le code de sortie du garde-fou existant fait foi.
  const delegated = runDelegatedGuard();
  if (delegated.status !== 0) {
    anomalies.push({
      control: "C1",
      file: "src/lib/quality/check-todos.ts",
      line: 0,
      excerpt: delegated.output.split("\n").slice(0, 20).join(" | "),
    });
  }

  for (const file of files) {
    anomalies.push(...checkEmptyFile(file));
    if (!CODE_EXTENSIONS.has(extname(file.path))) {
      continue;
    }
    const codeLines = neutralizeLiterals(file.content).split("\n");
    anomalies.push(...checkDebugger(file, codeLines));
    anomalies.push(...checkTypeSuppression(file));
    anomalies.push(...checkDynamicType(file, codeLines));
    anomalies.push(...checkConsoleLogging(file, codeLines));
    anomalies.push(...checkEslintDisabling(file));
  }

  const counts = new Map<string, number>();
  for (const anomaly of anomalies) {
    counts.set(anomaly.control, (counts.get(anomaly.control) ?? 0) + 1);
  }

  console.log("quality:code — garde-fou qualité élargi (NFR-05 / AC-14)");
  console.log(`  Fichiers parcourus     : ${String(files.length)}`);
  console.log(`  Fichiers de code       : ${String(codeFiles.length)}`);
  console.log(`  Contrôles exécutés     : ${String(CONTROL_LABELS.length)}`);
  for (const [control, label] of CONTROL_LABELS) {
    const count = counts.get(control) ?? 0;
    console.log(`  ${control} · ${label.padEnd(48, ".")} ${String(count)} anomalie(s)`);
  }

  if (anomalies.length === 0) {
    console.log("quality:code — 0 anomalie : code livré conforme aux règles de qualité.");
    return;
  }

  console.error(`quality:code — ${String(anomalies.length)} anomalie(s) :`);
  for (const anomaly of anomalies) {
    const location = anomaly.line > 0 ? `:${String(anomaly.line)}` : "";
    console.error(`  [${anomaly.control}] ${anomaly.file}${location} — ${anomaly.excerpt}`);
  }
  process.exitCode = 1;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (invokedDirectly) {
  main();
}
