/**
 * Garde-fou **anti-fraude** — livrable CDC **6.3** (durcissement anti-fraude).
 *
 * Le script échoue si la sécurité **régresse**. Il ne se contente pas de
 * relire l'inventaire : il **rederive** l'état réel du code livré et le
 * compare à l'inventaire `docs/DURCISSEMENT.md`.
 *
 * ## Ce que le script contrôle
 *
 * | # | Contrôle | Ce qui le fait échouer |
 * | :--- | :--- | :--- |
 * | 1 | **Actions d'audit attendues** | une action d'audit déclarée dans l'inventaire n'est **pas** écrite dans le code livré |
 * | 2 | **Atomicité de la trace** | une entrée de journal est écrite **hors transaction** métier |
 * | 3 | **Journal append-only** (`SEC-01`) | un `update` / `delete` / `deleteMany` / `upsert` / `updateMany` sur `AuditLog` dans le code applicatif |
 * | 4 | **Exhaustivité de l'inventaire** | une Server Action qui **écrit** en base n'est **pas** inventoriée |
 * | 5 | **Exhaustivité de la trace** | une action d'audit **écrite** dans le code n'est **pas** déclarée dans l'inventaire |
 * | 6 | **PIN Manager** | une action déclarée « PIN Manager : oui » ne vérifie **aucune** autorisation de responsable |
 *
 * ## Méthode — l'analyse est **statique**, elle ne simule rien
 *
 * - les **modules** du code applicatif (`src/**`, tests exclus) sont lus ;
 * - les **écritures en base** sont repérées par les appels
 *   `prisma.<modèle>.<create|update|delete|…>` et `tx.<modèle>.<…>` ;
 * - le **graphe d'appels** (fonctions exportées + fonctions locales) est
 *   reconstruit à partir des imports, et la **clôture transitive** détermine
 *   si une Server Action écrit ;
 * - les **sites d'écriture d'audit** sont repérés (`tx.auditLog.create` et
 *   `append*AuditEntry`), et l'action d'audit écrite est **résolue** jusqu'à
 *   sa valeur littérale (table des constantes d'audit du code livré).
 *
 * Aucun chiffre n'est estimé : tout ce qui est affiché est **relevé** dans
 * le code livré.
 *
 * ## Sortie
 *
 * Un résumé chiffré est imprimé. Le code de sortie vaut **0** si les six
 * contrôles passent, **1** sinon (la liste des anomalies est alors imprimée).
 *
 * @example
 * npm run quality:security
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "..");

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(ROOT, "src");

/** Inventaire anti-fraude produit par la recette. */
const INVENTORY_PATH = resolve(ROOT, "docs/DURCISSEMENT.md");

/** Répertoires exclus de l'analyse applicative. */
const EXCLUDED_DIRECTORIES = new Set(["__tests__", "node_modules"]);

/** Extensions de fichier analysées. */
const ANALYSED_EXTENSIONS = new Set([".ts", ".tsx"]);

/** Opérations Prisma **d'écriture** repérées dans le code livré. */
const WRITE_OPERATIONS = [
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
] as const;

/** Opérations **interdites** sur le journal d'audit (`SEC-01`). */
const FORBIDDEN_AUDIT_OPERATIONS = [
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
] as const;

/** Statuts admis dans la colonne « Statut » de l'inventaire. */
const STATUSES: readonly string[] = ["✅", "⚠️", "❌"];

/**
 * Extrait les chemins de fichiers cités entre accents graves.
 *
 * @param cell Contenu d'une cellule.
 * @returns Chemins cités.
 */
function extractPaths(cell: string): string[] {
  const paths: string[] = [];

  for (const match of cell.matchAll(/`([^`]+)`/g)) {
    const candidate = match[1] ?? "";

    if (candidate.includes("/") && !candidate.includes(" ")) {
      paths.push(candidate);
    }
  }

  return paths;
}

/** Erreur de contrôle. */
interface Failure {
  /** Nature de l'échec. */
  readonly kind: string;
  /** Détail lisible. */
  readonly detail: string;
}

/** Fonction analysée dans un module. */
interface FunctionInfo {
  /** Nom de la fonction. */
  readonly name: string;
  /** `true` si la fonction est exportée par son module. */
  readonly exported: boolean;
  /** `true` si la fonction est `async`. */
  readonly isAsync: boolean;
  /** Corps de la fonction, masqué (littéraux et commentaires neutralisés). */
  readonly body: string;
  /** `true` si la fonction écrit en base. */
  writes: boolean;
}

/** Module du code applicatif. */
interface SourceModule {
  /** Chemin absolu du fichier. */
  readonly absolutePath: string;
  /** Chemin relatif à la racine du dépôt (séparateurs POSIX). */
  readonly relativePath: string;
  /** Contenu d'origine du fichier. */
  readonly code: string;
  /** Contenu masqué (mêmes positions, mêmes sauts de ligne). */
  readonly masked: string;
  /** `true` si le module porte la directive `"use server"`. */
  readonly isServerAction: boolean;
  /**
   * `true` si le module porte la directive `"use client"`.
   *
   * La directive est lue dans le **prologue** du module : elle doit
   * précéder toute instruction. Une mention ultérieure dans le corps
   * (un commentaire, une chaîne) ne vaut pas.
   */
  readonly isClientComponent: boolean;
  /** Imports **locaux** : nom local → `{ module, export }`. */
  readonly imports: Map<string, { readonly module: string; readonly export: string }>;
  /** Fonctions déclarées dans le module. */
  readonly functions: Map<string, FunctionInfo>;
}

/** Site d'écriture d'une entrée de journal d'audit. */
interface AuditWriteSite {
  /** Module où l'écriture a lieu. */
  readonly module: string;
  /** Numéro de ligne de l'écriture. */
  readonly line: number;
  /** Actions d'audit écrites (une alternative ternaire en écrit deux). */
  readonly actions: readonly string[];
  /** Identifiant du client de transaction utilisé. */
  readonly txIdentifier: string;
  /** `true` si le client de transaction est lié à une `$transaction`. */
  readonly insideTransaction: boolean;
}

/** Ligne d'inventaire lue dans `docs/DURCISSEMENT.md`. */
interface InventoryRow {
  /** Référence de l'action : `chemin/fichier.ts#fonction`. */
  readonly reference: string;
  /** Fichier source de l'action. */
  readonly file: string;
  /** Nom de la fonction exportée. */
  readonly function: string;
  /** Actions d'audit déclarées. */
  readonly auditActions: readonly string[];
  /** Preuve citée (chemins entre accents graves). */
  readonly proof: string;
  /** Statut déclaré. */
  readonly status: string;
  /** Réserve nommée associée au statut. */
  readonly reserve: string;
  /** Numéro de ligne dans le document. */
  readonly line: number;
}

/**
 * Neutralise le contenu des littéraux et des commentaires, **sans modifier la
 * longueur** du texte : les positions (et donc les numéros de ligne) restent
 * valides, et la structure du code reste analysable.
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
 * Trouve la position de la accolade fermante qui correspond à une accolade
 * ouvrante, dans le texte masqué.
 *
 * @param masked Texte masqué.
 * @param opening Position de l'accolade ouvrante.
 * @returns Position de l'accolade fermante, `-1` si introuvable.
 */
function findClosingBrace(masked: string, opening: number): number {
  let depth = 0;

  for (let index = opening; index < masked.length; index += 1) {
    const character = masked[index];

    if (character === "{") {
      depth += 1;
      continue;
    }

    if (character === "}") {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * Parcourt récursivement un répertoire et rend la liste des fichiers
 * analysables.
 *
 * @param directory Répertoire à parcourir.
 * @returns Chemins absolus des fichiers retenus.
 */
function collectSourceFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
        files.push(...collectSourceFiles(absolutePath));
      }

      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = entry.name.slice(entry.name.lastIndexOf("."));

    if (!ANALYSED_EXTENSIONS.has(extension)) {
      continue;
    }

    if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) {
      continue;
    }

    files.push(absolutePath);
  }

  return files;
}

/**
 * Résout un spécificateur d'import vers un fichier du dépôt.
 *
 * @param from Fichier qui importe.
 * @param specifier Spécificateur d'import.
 * @returns Chemin absolu du module importé, `null` si externe ou introuvable.
 */
function resolveImport(from: string, specifier: string): string | null {
  let base: string;

  if (specifier.startsWith("@/")) {
    base = resolve(SOURCE_ROOT, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = resolve(dirname(from), specifier);
  } else {
    return null;
  }

  const candidates = [
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
}

/**
 * Extrait les imports **locaux** d'un module.
 *
 * @param absolutePath Chemin absolu du module.
 * @param code Contenu d'origine.
 * @returns Correspondance nom local → module importé et nom exporté.
 */
function extractImports(
  absolutePath: string,
  code: string,
): Map<string, { readonly module: string; readonly export: string }> {
  const imports = new Map<
    string,
    { readonly module: string; readonly export: string }
  >();

  const pattern =
    /import\s+(?!type\s)(?:\{([^}]*)\}|(\w+))\s+from\s+["']([^"']+)["']/g;

  for (const match of code.matchAll(pattern)) {
    const specifier = match[3] ?? "";

    if (specifier === "") {
      continue;
    }

    const modulePath = resolveImport(absolutePath, specifier);

    if (modulePath === null) {
      continue;
    }

    const named = match[1];

    if (named !== undefined) {
      for (const rawEntry of named.split(",")) {
        const entry = rawEntry.trim();

        if (entry === "") {
          continue;
        }

        const [exported, local] = entry.split(/\s+as\s+/).map((part) => part.trim());
        const exportName = exported ?? "";
        const localName = local ?? exported ?? "";

        if (exportName === "" || localName === "") {
          continue;
        }

        imports.set(localName, { module: modulePath, export: exportName });
      }

      continue;
    }

    const defaultName = match[2];

    if (defaultName !== undefined) {
      imports.set(defaultName, { module: modulePath, export: "default" });
    }
  }

  return imports;
}

/**
 * Trouve le début du **corps** d'une fonction, après sa liste de paramètres.
 *
 * Le corps est l'accolade ouvrante qui suit la liste de paramètres et le
 * type de retour. Les accolades rencontrées **dans** le type de retour (type
 * objet en ligne) ne sont pas le corps : elles sont sautées.
 *
 * @param masked Texte masqué.
 * @param afterParameters Position juste après la parenthèse fermante des
 *   paramètres.
 * @returns Position de l'accolade ouvrante du corps, `-1` si introuvable.
 */
function findBodyStart(masked: string, afterParameters: number): number {
  let index = afterParameters;
  let angleDepth = 0;

  while (index < masked.length) {
    const character = masked[index];

    if (character === "<") {
      angleDepth += 1;
      index += 1;
      continue;
    }

    if (character === ">") {
      angleDepth -= 1;
      index += 1;
      continue;
    }

    if (character === "(" || character === "[") {
      const closing =
        character === "("
          ? findClosingParenthesis(masked, index)
          : findClosingBracket(masked, index);

      if (closing < 0) {
        return -1;
      }

      index = closing + 1;
      continue;
    }

    if (character === "{") {
      if (angleDepth > 0) {
        const closing = findClosingBrace(masked, index);

        if (closing < 0) {
          return -1;
        }

        index = closing + 1;
        continue;
      }

      return index;
    }

    if (character === ";") {
      return -1;
    }

    index += 1;
  }

  return -1;
}

/**
 * Trouve la parenthèse carrée fermante qui correspond à une parenthèse
 * carrée ouvrante.
 *
 * @param masked Texte masqué.
 * @param opening Position de la parenthèse carrée ouvrante.
 * @returns Position de la parenthèse carrée fermante, `-1` si introuvable.
 */
function findClosingBracket(masked: string, opening: number): number {
  let depth = 0;

  for (let index = opening; index < masked.length; index += 1) {
    const character = masked[index];

    if (character === "[") {
      depth += 1;
      continue;
    }

    if (character === "]") {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * Repère les déclarations de fonctions d'un module.
 *
 * @param masked Contenu masqué du module.
 * @returns Fonctions déclarées, dans l'ordre du fichier.
 */
function extractFunctions(masked: string): Map<string, FunctionInfo> {
  const functions = new Map<string, FunctionInfo>();

  const declarationPattern =
    /(?:^|\n)([ \t]*)(export\s+)?(?:default\s+)?(async\s+)?function\s+(\w+)/g;

  for (const match of masked.matchAll(declarationPattern)) {
    const isExported = match[2] !== undefined;
    const isAsync = match[3] !== undefined;
    const name = match[4] ?? "";

    if (name === "" || functions.has(name)) {
      continue;
    }

    const opening = masked.indexOf("(", match.index + match[0].length);

    if (opening < 0) {
      continue;
    }

    const parametersEnd = findClosingParenthesis(masked, opening);

    if (parametersEnd < 0) {
      continue;
    }

    const bodyStart = findBodyStart(masked, parametersEnd + 1);

    if (bodyStart < 0) {
      continue;
    }

    const closing = findClosingBrace(masked, bodyStart);

    if (closing < 0) {
      continue;
    }

    functions.set(name, {
      name,
      exported: isExported,
      isAsync,
      body: masked.slice(bodyStart, closing + 1),
      writes: false,
    });
  }

  const arrowPattern =
    /(?:^|\n)([ \t]*)(export\s+)?(?:const|let)\s+(\w+)\s*(?::[^=\n]+)?=\s*(async\s+)?/g;

  for (const match of masked.matchAll(arrowPattern)) {
    const isExported = match[2] !== undefined;
    const name = match[3] ?? "";
    const isAsync = match[4] !== undefined;

    if (name === "" || functions.has(name)) {
      continue;
    }

    let cursor = match.index + match[0].length;

    while (cursor < masked.length && /\s/.test(masked[cursor] ?? "")) {
      cursor += 1;
    }

    // Une affectation d'objet ou de tableau n'est pas une fonction.
    if (masked[cursor] === "{" || masked[cursor] === "[") {
      continue;
    }

    if (masked[cursor] !== "(") {
      continue;
    }

    const parametersEnd = findClosingParenthesis(masked, cursor);

    if (parametersEnd < 0) {
      continue;
    }

    let arrow = findBodyStart(masked, parametersEnd + 1);

    if (arrow < 0) {
      continue;
    }

    // Le corps d'une fonction fléchée commence par `=> {`.
    const arrowToken = masked.lastIndexOf("=>", arrow);

    if (arrowToken < 0 || arrowToken < parametersEnd) {
      continue;
    }

    arrow = masked.indexOf("{", arrowToken + 2);

    if (arrow < 0) {
      continue;
    }

    const closing = findClosingBrace(masked, arrow);

    if (closing < 0) {
      continue;
    }

    functions.set(name, {
      name,
      exported: isExported,
      isAsync,
      body: masked.slice(arrow, closing + 1),
      writes: false,
    });
  }

  return functions;
}

/**
 * Trouve la parenthèse fermante qui correspond à une parenthèse ouvrante.
 *
 * @param masked Texte masqué.
 * @param opening Position de la parenthèse ouvrante.
 * @returns Position de la parenthèse fermante, `-1` si introuvable.
 */
function findClosingParenthesis(masked: string, opening: number): number {
  let depth = 0;

  for (let index = opening; index < masked.length; index += 1) {
    const character = masked[index];

    if (character === "(") {
      depth += 1;
      continue;
    }

    if (character === ")") {
      depth -= 1;

      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

/**
 * Repère les appels d'écriture en base dans un corps de fonction.
 *
 * @param body Corps masqué de la fonction.
 * @returns `true` si la fonction écrit en base.
 */
function writesToDatabase(body: string): boolean {
  const pattern = new RegExp(
    `\\b\\w+\\s*\\.\\s*\\w+\\s*\\.\\s*(?:${WRITE_OPERATIONS.join("|")})\\s*\\(`,
  );

  return pattern.test(body);
}

/**
 * Indique si un module porte une **directive de prologue** — `"use client"`
 * ou `"use server"`.
 *
 * La directive doit être la **première** instruction du fichier : une
 * mention ultérieure dans le corps (un commentaire, une chaîne) ne vaut pas.
 *
 * @param code Contenu du module.
 * @param directive Directive cherchée.
 * @returns `true` si la directive est en tête du module.
 */
function hasPrologueDirective(code: string, directive: "use client" | "use server"): boolean {
  for (const line of code.split("\n")) {
    const trimmed = line.trim();

    if (trimmed === "") {
      continue;
    }

    if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
      continue;
    }

    const normalized = trimmed.endsWith(";") ? trimmed.slice(0, -1).trim() : trimmed;

    if (normalized === ";") {
      continue;
    }

    if (normalized === `"${directive}"` || normalized === `'${directive}'`) {
      return true;
    }

    return false;
  }

  return false;
}

/**
 * Charge tous les modules du code applicatif.
 *
 * @returns Modules indexés par chemin absolu.
 */
function loadModules(): Map<string, SourceModule> {
  const modules = new Map<string, SourceModule>();

  for (const absolutePath of collectSourceFiles(SOURCE_ROOT)) {
    const code = readFileSync(absolutePath, "utf8");
    const masked = maskLiterals(code);
    const functions = extractFunctions(masked);

    for (const info of functions.values()) {
      info.writes = writesToDatabase(info.body);
    }

    modules.set(absolutePath, {
      absolutePath,
      relativePath: relative(ROOT, absolutePath).split(sep).join("/"),
      code,
      masked,
      isServerAction: /^[ \t]*["']use server["'];?/m.test(code),
      isClientComponent: hasPrologueDirective(code, "use client"),
      imports: extractImports(absolutePath, code),
      functions,
    });
  }

  return modules;
}

/**
 * Rend la liste des appels effectués dans un corps de fonction.
 *
 * @param body Corps masqué de la fonction.
 * @returns Noms appelés.
 */
function extractCalls(body: string): Set<string> {
  const calls = new Set<string>();
  const pattern = /\b([A-Za-z_$][\w$]*)\s*\(/g;

  for (const match of body.matchAll(pattern)) {
    const name = match[1];

    if (name !== undefined) {
      calls.add(name);
    }
  }

  return calls;
}

/**
 * Détermine si une fonction du module écrit en base, **transitivement**.
 *
 * @param modules Modules indexés par chemin absolu.
 * @param module Module de départ.
 * @param functionName Nom de la fonction.
 * @param visited Modules déjà visités (anti-boucle).
 * @returns `true` si la fonction écrit en base.
 */
function reachesDatabaseWrite(
  modules: Map<string, SourceModule>,
  module: SourceModule,
  functionName: string,
  visited: Set<string>,
): boolean {
  const key = `${module.absolutePath}#${functionName}`;

  if (visited.has(key)) {
    return false;
  }

  visited.add(key);

  const info = module.functions.get(functionName);

  if (info === undefined) {
    return false;
  }

  if (info.writes) {
    return true;
  }

  for (const call of extractCalls(info.body)) {
    const imported = module.imports.get(call);

    if (imported !== undefined) {
      const target = modules.get(imported.module);

      if (target !== undefined) {
        const targetName = target.functions.has(imported.export)
          ? imported.export
          : call;

        if (
          reachesDatabaseWrite(modules, target, targetName, new Set(visited))
        ) {
          return true;
        }
      }

      continue;
    }

    if (module.functions.has(call)) {
      if (reachesDatabaseWrite(modules, module, call, new Set(visited))) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Rend la liste des **Server Actions** du code livré, avec l'indication de
 * celles qui écrivent en base.
 *
 * @param modules Modules indexés par chemin absolu.
 * @returns Server Actions triées par fichier puis par nom.
 */
function listServerActions(
  modules: Map<string, SourceModule>,
): { readonly reference: string; readonly file: string; readonly function: string; readonly writes: boolean }[] {
  const actions: {
    readonly reference: string;
    readonly file: string;
    readonly function: string;
    readonly writes: boolean;
  }[] = [];

  for (const module of modules.values()) {
    if (!module.isServerAction) {
      continue;
    }

    for (const info of module.functions.values()) {
      if (!info.exported || !info.isAsync) {
        continue;
      }

      actions.push({
        reference: `${module.relativePath}#${info.name}`,
        file: module.relativePath,
        function: info.name,
        writes: reachesDatabaseWrite(modules, module, info.name, new Set()),
      });
    }
  }

  actions.sort((left, right) =>
    left.reference.localeCompare(right.reference, "fr"),
  );

  return actions;
}

/**
 * Collecte les corps de toutes les fonctions **atteignables** depuis une
 * fonction donnée, en traversant les imports.
 *
 * @param modules Modules indexés par chemin absolu.
 * @param module Module de départ.
 * @param functionName Nom de la fonction de départ.
 * @returns Corps des fonctions atteignables.
 */
function collectReachableBodies(
  modules: Map<string, SourceModule>,
  module: SourceModule,
  functionName: string,
): string[] {
  const bodies: string[] = [];
  const visited = new Set<string>();
  const queue: { readonly module: SourceModule; readonly name: string }[] = [
    { module, name: functionName },
  ];

  while (queue.length > 0) {
    const current = queue.pop();

    if (current === undefined) {
      break;
    }

    const key = `${current.module.absolutePath}#${current.name}`;

    if (visited.has(key)) {
      continue;
    }

    visited.add(key);

    const info = current.module.functions.get(current.name);

    if (info === undefined) {
      continue;
    }

    bodies.push(info.body);

    for (const call of extractCalls(info.body)) {
      const imported = current.module.imports.get(call);

      if (imported !== undefined) {
        const target = modules.get(imported.module);

        if (target !== undefined) {
          queue.push({
            module: target,
            name: target.functions.has(imported.export)
              ? imported.export
              : call,
          });
        }

        continue;
      }

      if (current.module.functions.has(call)) {
        queue.push({ module: current.module, name: call });
      }
    }
  }

  return bodies;
}

/**
 * Construit la table des **constantes d'audit** du code livré : chaque membre
 * d'un objet exported est résolu jusqu'à sa valeur littérale.
 *
 * @param modules Modules indexés par chemin absolu.
 * @returns Table `NOM.membre` → valeur littérale.
 */
function buildAuditConstantTable(
  modules: Map<string, SourceModule>,
): Map<string, string> {
  const table = new Map<string, string>();
  const pending: { readonly key: string; readonly expression: string }[] = [];

  for (const module of modules.values()) {
    const pattern = /(?:^|\n)[ \t]*(?:export\s+)?const\s+(\w+)\s*(?::[^=\n]+)?=\s*\{/g;

    for (const match of module.masked.matchAll(pattern)) {
      const name = match[1];

      if (name === undefined) {
        continue;
      }

      const opening = module.masked.indexOf("{", match.index + match[0].length - 1);
      const closing = findClosingBrace(module.masked, opening);

      if (closing < 0) {
        continue;
      }

      const body = module.code.slice(opening + 1, closing);
      const memberPattern = /([A-Za-z_$][\w$]*)\s*:\s*([^,\n]+)/g;

      for (const member of body.matchAll(memberPattern)) {
        const key = member[1];
        const expression = (member[2] ?? "").trim();

        if (key === undefined || expression === "") {
          continue;
        }

        const literal = /^"([^"]*)"$/.exec(expression);

        if (literal !== null) {
          table.set(`${name}.${key}`, literal[1] ?? "");
          continue;
        }

        pending.push({ key: `${name}.${key}`, expression });
      }
    }

    const scalarPattern =
      /(?:^|\n)[ \t]*(?:export\s+)?const\s+(\w+)\s*(?::[^=\n]+)?=\s*"([^"]*)"/g;

    for (const match of module.masked.matchAll(scalarPattern)) {
      const name = match[1];

      if (name === undefined) {
        continue;
      }

      const literal = /"([^"]*)"/.exec(module.code.slice(match.index, match.index + 200));

      if (literal !== null) {
        table.set(name, literal[1] ?? "");
      }
    }
  }

  // Résolution des références croisées (`A.member` → `B.member`).
  for (let round = 0; round < 5; round += 1) {
    let resolved = 0;

    for (const entry of pending) {
      if (table.has(entry.key)) {
        continue;
      }

      const reference = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)$/.exec(
        entry.expression,
      );

      if (reference === null) {
        continue;
      }

      const target = table.get(`${reference[1] ?? ""}.${reference[2] ?? ""}`);

      if (target !== undefined) {
        table.set(entry.key, target);
        resolved += 1;
      }
    }

    if (resolved === 0) {
      break;
    }
  }

  return table;
}

/**
 * Rend l'identifiant du client de transaction lié à une `$transaction`.
 *
 * @param masked Contenu masqué du module.
 * @returns Identifiants des paramètres de callback de `$transaction`.
 */
function transactionBindings(masked: string): Set<string> {
  const bindings = new Set<string>();
  const pattern = /\$transaction\s*\(\s*(?:async\s*)?\(\s*(\w+)/g;

  for (const match of masked.matchAll(pattern)) {
    const name = match[1];

    if (name !== undefined) {
      bindings.add(name);
    }
  }

  const arrowPattern = /\$transaction\s*\(\s*(?:async\s+)?(\w+)\s*=>/g;

  for (const match of masked.matchAll(arrowPattern)) {
    const name = match[1];

    if (name !== undefined) {
      bindings.add(name);
    }
  }

  return bindings;
}

/**
 * Repère les **sites d'écriture** d'une entrée de journal d'audit.
 *
 * Deux formes d'écriture existent dans le code livré :
 *
 * - `tx.auditLog.create({ … })`, direct, dans les modules d'achat et de stock ;
 * - `append…AuditEntry(tx, actor, action, details)`, via les modules d'audit
 *   dédiés, qui portent l'action en **paramètre**.
 *
 * @param modules Modules indexés par chemin absolu.
 * @param table Table des constantes d'audit.
 * @returns Sites d'écriture.
 */
function findAuditWriteSites(
  modules: Map<string, SourceModule>,
  table: Map<string, string>,
): AuditWriteSite[] {
  const sites: AuditWriteSite[] = [];

  for (const module of modules.values()) {
    const bindings = transactionBindings(module.masked);

    // Un module qui **définit** un helper d'audit générique n'est pas un site
    // d'écriture : l'action y est dynamique (c'est le paramètre du helper).
    const definesAuditHelper = [...module.functions.keys()].some((name) =>
      /^append\w*AuditEntry$/.test(name),
    );

    if (definesAuditHelper) {
      continue;
    }

    const createPattern = /(\w+)\s*\.\s*auditLog\s*\.\s*create\s*\(/g;

    for (const match of module.masked.matchAll(createPattern)) {
      const receiver = match[1] ?? "";
      const start = match.index + match[0].length;
      const window = module.masked.slice(start, start + 600);
      const actionMatch = /\baction\s*:\s*([^,\n]+)/.exec(window);

      let actions: string[] = [];

      if (actionMatch !== null) {
        const [matched = "", captured = ""] = actionMatch;
        const prefixLength = matched.length - captured.length;
        const expression = module.code
          .slice(
            start + actionMatch.index + prefixLength,
            start + actionMatch.index + matched.length,
          )
          .trim();

        actions = resolveActionCandidates(expression, table);
      }

      sites.push({
        module: module.relativePath,
        line: module.masked.slice(0, match.index).split("\n").length,
        actions,
        txIdentifier: receiver,
        insideTransaction: bindings.has(receiver),
      });
    }

    const helperPattern = /(append\w*AuditEntry)\s*\(/g;

    for (const match of module.masked.matchAll(helperPattern)) {
      const opening = match.index + match[0].length - 1;
      const closing = findClosingParenthesis(module.masked, opening);

      if (closing < 0) {
        continue;
      }

      const argumentsText = module.masked.slice(opening + 1, closing);
      const argumentsList = splitTopLevelArguments(argumentsText);
      const txIdentifier = (argumentsList[0] ?? "").trim();

      /*
       * L'action est relue dans le code **d'origine** : le code masqué a
       * remplacé le contenu des littéraux par des espaces, et une action
       * d'audit écrite en littéral (« "PRODUCT_CREATE" ») y serait illisible.
       */
      const actionRange = argumentRanges(argumentsText)[2] ?? null;
      const actionExpression =
        actionRange === null
          ? ""
          : module.code
              .slice(opening + 1 + actionRange.start, opening + 1 + actionRange.end)
              .trim();

      sites.push({
        module: module.relativePath,
        line: module.masked.slice(0, match.index).split("\n").length,
        actions: resolveActionCandidates(actionExpression, table),
        txIdentifier,
        insideTransaction: bindings.has(txIdentifier),
      });
    }
  }

  return sites.sort((left, right) =>
    `${left.module}:${String(left.line)}`.localeCompare(
      `${right.module}:${String(right.line)}`,
      "fr",
    ),
  );
}

/**
 * Rend les bornes (début, fin) de chaque argument d'une liste.
 *
 * @param text Texte des arguments.
 * @returns Bornes des arguments, dans l'ordre.
 */
function argumentRanges(
  text: string,
): readonly { readonly start: number; readonly end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (
      character === "(" ||
      character === "[" ||
      character === "{" ||
      character === "<"
    ) {
      depth += 1;
      continue;
    }

    if (
      character === ")" ||
      character === "]" ||
      character === "}" ||
      character === ">"
    ) {
      depth -= 1;
      continue;
    }

    if (character === "," && depth === 0) {
      ranges.push({ start, end: index });
      start = index + 1;
    }
  }

  ranges.push({ start, end: text.length });

  return ranges;
}

/**
 * Découpe une liste d'arguments sur les virgules de premier niveau.
 *
 * @param text Texte des arguments.
 * @returns Arguments découpés.
 */
function splitTopLevelArguments(text: string): string[] {
  const argumentsList: string[] = [];
  let depth = 0;
  let current = "";

  for (const character of text) {
    if (
      character === "(" ||
      character === "[" ||
      character === "{" ||
      character === "<"
    ) {
      depth += 1;
    } else if (
      character === ")" ||
      character === "]" ||
      character === "}" ||
      character === ">"
    ) {
      depth -= 1;
    }

    if (character === "," && depth === 0) {
      argumentsList.push(current);
      current = "";
      continue;
    }

    current += character;
  }

  if (current.trim() !== "") {
    argumentsList.push(current);
  }

  return argumentsList;
}

/**
 * Lit l'inventaire anti-fraude du document de recette.
 *
 * @param content Contenu de `docs/DURCISSEMENT.md`.
 * @returns Lignes d'inventaire lues.
 */
function parseInventory(content: string): InventoryRow[] {
  const rows: InventoryRow[] = [];
  const lines = content.split("\n");

  lines.forEach((line, index) => {
    const match = /^\|\s*`([^`]+#\w+)`\s*\|(.*)$/.exec(line);

    if (match === null) {
      return;
    }

    const reference = match[1] ?? "";
    const separator = reference.indexOf("#");
    const file = reference.slice(0, separator);
    const functionName = reference.slice(separator + 1);
    const cells = (match[2] ?? "")
      .split("|")
      .map((cell) => cell.trim())
      .filter((cell, position, all) => !(cell === "" && position === all.length - 1));

    const auditCell = cells[2] ?? "";
    const auditActions = [...auditCell.matchAll(/`([A-Z][A-Z0-9_]{2,})`/g)].map(
      (found) => found[1] ?? "",
    );

    rows.push({
      reference,
      file,
      function: functionName,
      auditActions,
      proof: cells[3] ?? "",
      status: cells[4] ?? "",
      reserve: cells[5] ?? "",
      line: index + 1,
    });
  });

  return rows;
}

/**
 * Résout une expression d'action d'audit jusqu'à ses **valeurs littérales**.
 *
 * Trois formes sont admises :
 *
 * - un littéral (`"STOCK_ADJUST"`) ;
 * - une référence à une constante du code livré (`SUPPLIER_AUDIT_ACTIONS.create`) ;
 * - une alternative ternaire (`cond ? A : B`), qui écrit **deux** actions
 *   possibles : les deux sont rendues.
 *
 * @param expression Expression relevée dans le code livré.
 * @param table Table des constantes d'audit.
 * @returns Valeurs littérales écrites par l'expression.
 */
function resolveActionCandidates(
  expression: string,
  table: Map<string, string>,
): string[] {
  const trimmed = expression.trim();

  if (trimmed === "") {
    return [];
  }

  const literal = /^"([^"]*)"$/.exec(trimmed);

  if (literal !== null) {
    return [literal[1] ?? ""];
  }

  const direct = table.get(trimmed);

  if (direct !== undefined) {
    return [direct];
  }

  const ternary = /^[^?]*\?\s*(.+?)\s*:\s*(.+)$/.exec(trimmed);

  if (ternary !== null) {
    const whenTrue = resolveActionCandidates(ternary[1] ?? "", table);
    const whenFalse = resolveActionCandidates(ternary[2] ?? "", table);

    return [...new Set([...whenTrue, ...whenFalse])];
  }

  return [];
}

/**
 * Point d'entrée du contrôle.
 */
function main(): void {
  const failures: Failure[] = [];
  const modules = loadModules();
  const table = buildAuditConstantTable(modules);
  const serverActions = listServerActions(modules);
  const auditSites = findAuditWriteSites(modules, table);

  /* Contrôle 3 — le journal d'audit reste append-only (`SEC-01`). */
  for (const module of modules.values()) {
    for (const operation of FORBIDDEN_AUDIT_OPERATIONS) {
      const pattern = new RegExp(
        `\\bauditLog\\s*\\.\\s*${operation}\\s*\\(`,
      );

      if (pattern.test(module.masked)) {
        failures.push({
          kind: "journal non append-only",
          detail: `${module.relativePath} — \`auditLog.${operation}()\` interdit (SEC-01)`,
        });
      }
    }
  }

  /* Contrôle 2 — toute entrée de journal est écrite dans une transaction. */
  for (const site of auditSites) {
    if (!site.insideTransaction) {
      failures.push({
        kind: "trace hors transaction",
        detail: `${site.module}:${String(site.line)} — écriture d'audit hors transaction métier (client « ${site.txIdentifier} »)`,
      });
    }
  }

  /* Contrôle 1 — les actions d'audit de l'inventaire sont bien écrites. */
  const writtenActions = new Set(
    auditSites.flatMap((site) => [...site.actions]),
  );

  if (!existsSync(INVENTORY_PATH)) {
    failures.push({
      kind: "inventaire absent",
      detail: `${relative(ROOT, INVENTORY_PATH)} est introuvable`,
    });
  }

  const inventory = existsSync(INVENTORY_PATH)
    ? parseInventory(readFileSync(INVENTORY_PATH, "utf8"))
    : [];

  const declaredActions = new Set<string>();
  const inventoriedActions = new Set<string>();

  for (const row of inventory) {
    if (inventoriedActions.has(row.reference)) {
      failures.push({
        kind: "doublon d'inventaire",
        detail: `ligne ${String(row.line)} — ${row.reference} est déjà inventoriée`,
      });
      continue;
    }

    inventoriedActions.add(row.reference);

    const module = modules.get(resolve(ROOT, row.file));

    if (module === undefined) {
      failures.push({
        kind: "action introuvable",
        detail: `ligne ${String(row.line)} — ${row.reference} : module introuvable`,
      });
      continue;
    }

    if (!module.functions.has(row.function)) {
      failures.push({
        kind: "action introuvable",
        detail: `ligne ${String(row.line)} — ${row.reference} : fonction « ${row.function} » non exportée par le module`,
      });
      continue;
    }

    for (const action of row.auditActions) {
      declaredActions.add(action);

      if (!writtenActions.has(action)) {
        failures.push({
          kind: "action d'audit non écrite",
          detail: `ligne ${String(row.line)} — ${row.reference} — « ${action} » n'est écrite dans aucun journal du code livré`,
        });
      }
    }

    /*
     * Une action **sans** entrée `AuditLog` est admise : elle doit alors
     * nommer la **trace** qui la couvre (mouvement de stock, mouvement de
     * caisse, ligne du grand livre) et porter une **réserve** : une action
     * sensible sans aucune trace serait une anomalie bloquante.
     */
    if (row.auditActions.length === 0 && row.reserve.trim() === "") {
      failures.push({
        kind: "trace absente",
        detail: `ligne ${String(row.line)} — ${row.reference} : aucune action d'audit déclarée et aucune trace de substitution nommée`,
      });
    }

    if (!STATUSES.includes(row.status)) {
      failures.push({
        kind: "statut invalide",
        detail: `ligne ${String(row.line)} — ${row.reference} — statut « ${row.status} » (attendu ✅, ⚠️ ou ❌)`,
      });
    }

    if (row.status === "❌") {
      failures.push({
        kind: "action non conforme",
        detail: `ligne ${String(row.line)} — ${row.reference} : statut ❌ — une action sensible non conforme est bloquante`,
      });
    }

    if (row.status === "⚠️" && row.reserve.trim() === "") {
      failures.push({
        kind: "réserve manquante",
        detail: `ligne ${String(row.line)} — ${row.reference} : statut ⚠️ sans réserve nommée`,
      });
    }

    for (const path of extractPaths(row.proof)) {
      if (!existsSync(resolve(ROOT, path))) {
        failures.push({
          kind: "preuve absente",
          detail: `ligne ${String(row.line)} — ${row.reference} — fichier de preuve introuvable : ${path}`,
        });
      }
    }
  }

  /* Contrôle 4 — aucune Server Action qui écrit n'est hors inventaire. */
  for (const action of serverActions) {
    if (!action.writes) {
      continue;
    }

    if (!inventoriedActions.has(action.reference)) {
      failures.push({
        kind: "action sensible hors inventaire",
        detail: `${action.reference} écrit en base et n'est pas inventoriée dans docs/DURCISSEMENT.md`,
      });
    }
  }

  /* Contrôle 5 — toute action d'audit écrite est déclarée dans l'inventaire. */
  for (const action of writtenActions) {
    if (!declaredActions.has(action)) {
      failures.push({
        kind: "action d'audit non déclarée",
        detail: `« ${action} » est écrite dans le code livré mais absente de l'inventaire`,
      });
    }
  }

  /* Contrôle 6 — les actions « PIN Manager : oui » passent par le PIN Manager. */
  if (existsSync(INVENTORY_PATH)) {
    const content = readFileSync(INVENTORY_PATH, "utf8");
    const lines = content.split("\n");

    lines.forEach((line, index) => {
      const match = /^\|\s*`([^`]+#\w+)`\s*\|(.*)$/.exec(line);

      if (match === null) {
        return;
      }

      const cells = (match[2] ?? "")
        .split("|")
        .map((cell) => cell.trim())
        .filter(
          (cell, position, all) =>
            !(cell === "" && position === all.length - 1),
        );

      const pinCell = cells[1] ?? "";

      if (!/^oui/i.test(pinCell)) {
        return;
      }

      const reference = match[1] ?? "";
      const separator = reference.indexOf("#");
      const file = reference.slice(0, separator);
      const module = modules.get(resolve(ROOT, file));

      if (module === undefined) {
        return;
      }

      const bodies = collectReachableBodies(
        modules,
        module,
        reference.slice(separator + 1),
      );

      const goesThroughPinManager = bodies.some((body) =>
        /verifyManagerAuthorizations|signManagerAuthorization|requestManagerAuthorization/.test(
          body,
        ),
      );

      if (!goesThroughPinManager) {
        failures.push({
          kind: "PIN Manager non vérifié",
          detail: `ligne ${String(index + 1)} — ${reference} déclare « PIN Manager : oui » mais son code ne passe par aucune primitive d'autorisation`,
        });
      }
    });
  }

  const writingActions = serverActions.filter((action) => action.writes);
  const readOnlyActions = serverActions.filter((action) => !action.writes);

  /*
   * Surface d'actions exposée au client — sous-lot `P8.3`.
   *
   * Un module `"use server"` importé par un composant `"use client"` voit son
   * **manifeste d'actions** joint au chunk client : le navigateur peut alors
   * invoquer ses actions directement. Le garde-fou **mesure** cette surface
   * et la **restitue** ; il ne modifie **ni** ses contrôles, **ni** son code
   * de sortie. La re-vérification, session et permission, de chaque action
   * exposée est établie par l'audit `P8.3`
   * (`scripts/audit-action-manifest.ts` — `docs/MANIFESTE_ACTIONS.md`).
   */
  const exposedServerModules = new Set<string>();
  let exposedClientCount = 0;

  for (const module of modules.values()) {
    if (!module.isClientComponent) {
      continue;
    }

    const imported = new Set([...module.imports.values()].map((entry) => entry.module));
    const exposed = [...imported].filter(
      (candidate) => modules.get(candidate)?.isServerAction === true,
    );

    if (exposed.length === 0) {
      continue;
    }

    exposedClientCount += 1;

    for (const candidate of exposed) {
      const target = modules.get(candidate);

      if (target !== undefined) {
        exposedServerModules.add(target.relativePath);
      }
    }
  }

  const exposedActions = serverActions.filter((action) =>
    exposedServerModules.has(action.file),
  );

  console.log("quality:security — garde-fou anti-fraude");
  console.log(
    `  Modules analysés      : ${String(modules.size)} (code applicatif, tests exclus)`,
  );
  console.log(
    `  Server Actions        : ${String(serverActions.length)} (${String(writingActions.length)} en écriture · ${String(readOnlyActions.length)} en lecture seule)`,
  );
  console.log(
    `  Sites d'écriture d'audit : ${String(auditSites.length)} (${String(writtenActions.size)} actions distinctes)`,
  );
  console.log(
    `  Inventaire            : ${String(inventory.length)} lignes · ${String(declaredActions.size)} actions d'audit déclarées`,
  );
  console.log(
    `  Journal append-only   : ${String(FORBIDDEN_AUDIT_OPERATIONS.length)} opérations interdites contrôlées (update, updateMany, delete, deleteMany, upsert)`,
  );
  console.log(
    `  Surface d'actions exposée au client (manifeste partagé) : ${String(exposedClientCount)} composants clients · ${String(exposedServerModules.size)} modules "use server" · ${String(exposedActions.length)} actions exposées — re-vérification session + permission : audit \`P8.3\` (\`scripts/audit-action-manifest.ts\`, \`docs/MANIFESTE_ACTIONS.md\`)`,
  );

  if (failures.length > 0) {
    console.error(
      `quality:security — ÉCHEC : ${String(failures.length)} anomalie(s) :`,
    );

    for (const failure of failures) {
      console.error(`  [${failure.kind}] ${failure.detail}`);
    }

    process.exitCode = 1;
    return;
  }

  console.log(
    "quality:security — 0 anomalie : journal append-only, traces transactionnelles, inventaire exhaustif.",
  );
}

main();
