/**
 * Audit du **code mort** — sous-lot `P6.3` — **NFR-05** (« zéro code mort »).
 *
 * ## Ce que le script mesure
 *
 * Un **export jamais importé** est la forme typique du code mort : le
 * symbole est publié par son module, mais aucun module du dépôt ne le
 * consomme. Le script construit le **graphe d'imports** du dépôt et signale
 * les exports qui n'ont **aucun consommateur**.
 *
 * ## Méthode (reproductible)
 *
 * 1. **Programme TypeScript** — le programme est construit à partir de
 *    `tsconfig.json` (mêmes fichiers que `npx tsc --noEmit`), et le
 *    **checker** officiel est utilisé : aucune expression régulière ne sert
 *    à deviner ce qu'est un export.
 * 2. **Exports de chaque module** — `getExportsOfModule` retourne les
 *    exports **locaux** *et* les **ré-exports** (`export { x } from './y'`,
 *    `export * from './y'`) : un ré-export est donc bien vu comme une
 *    publication du module cible.
 * 3. **Consommateurs** — chaque `import` du dépôt est résolu vers son
 *    fichier cible (`resolveModuleName`, alias `@/*` compris) ; on en déduit,
 *    pour chaque module, les noms importés, les imports **par défaut** et
 *    les imports **espace de noms**.
 * 4. **Barillets** — un ré-export n'est **pas** compté comme un
 *    consommateur : le module ré-exporté n'est « vivant » que si le
 *    barillet qui le ré-exporte est lui-même consommé. La **vivacité** est
 *    donc calculée **récursivement** (avec mémoïsation), et non à plat.
 * 5. **Entrées de framework** — les exports consommés par Next.js
 *    (`default`, `metadata`, `generateMetadata`, les gestionnaires HTTP
 *    `GET`/`POST`/…, etc.) **ne sont pas** des exports morts : ils sont
 *    publiés vers le framework, pas vers un `import`. Les fichiers
 *    d'entrée sont : l'arborescence `src/app/**`, `src/middleware.ts` et
 *    les fichiers **référencés par la configuration** (`next.config.mjs`,
 *    `src/app/serwist.json`).
 * 6. **Usage interne** — un export non importé ailleurs peut rester
 *    **utilisé dans son propre fichier** : le code est alors vivant et
 *    c'est le seul mot-clé `export` qui est superflu. L'audit distingue
 *    donc **code mort** (rien n'utilise le symbole) de **export superflu**
 *    (le symbole est utilisé en interne, mais publié à personne).
 *
 * ## Sortie
 *
 * Un rapport chiffré et une liste **classée par propriétaire** (dépôts
 * `AGENTS.md` § 5). Le script **sort en 1** lorsqu'il trouve une anomalie
 * dans les dépôts de l'agent recette (`scripts/**`, `tests/**`, `docs/**`) :
 * il peut la corriger. Les anomalies situées dans le dépôt d'un **autre**
 * agent sont **consignées** (avec leur propriétaire), jamais corrigées ici
 * (anti-conflit d'écriture, `AGENTS.md` § 5).
 *
 * @example
 * npm run quality:deadcode
 */

import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import ts from "typescript";

/** Racine du dépôt (le script vit dans `scripts/`). */
const ROOT = resolve(import.meta.dirname, "..");

/** Préfices de fichiers audités (le dépôt livré, hors artefacts générés). */
const AUDITED_PREFIXES: readonly string[] = ["src/", "scripts/", "tests/", "prisma/"];

/** Répertoires exclus de l'audit (artefacts de build, dépendances). */
const EXCLUDED_PREFIXES: readonly string[] = [".next/", "node_modules/", ".pgdata/"];

/**
 * Exports consommés par le framework Next.js : ils sont publiés vers le
 * framework, pas vers un `import` — ce ne sont pas des exports morts.
 */
const FRAMEWORK_EXPORTS: readonly string[] = [
  "default",
  "metadata",
  "generateMetadata",
  "generateStaticParams",
  "generateViewport",
  "viewport",
  "revalidate",
  "dynamic",
  "dynamicParams",
  "runtime",
  "preferredRegion",
  "maxDuration",
  "config",
  "middleware",
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

/** Fichiers d'entrée du framework, hors arborescence `src/app`. */
const FRAMEWORK_ENTRY_FILES: readonly string[] = ["src/middleware.ts"];

/**
 * Dépôts de l'équipe — `AGENTS.md` § 5. L'audit classe chaque anomalie
 * par propriétaire : c'est à **lui** que la correction revient.
 */
const OWNERS: readonly (readonly [string, string])[] = [
  ["src/lib/offline/", "p5-offline"],
  ["src/components/offline/", "p5-offline"],
  ["src/server/offline/", "p5-offline"],
  ["src/app/(inventory)/", "p2-stock"],
  ["src/server/stock/", "p2-stock"],
  ["src/server/purchase/", "p2-stock"],
  ["src/components/inventory/", "p2-stock"],
  ["src/app/(pos)/", "p3-caisse"],
  ["src/server/sales/", "p3-caisse"],
  ["src/server/cash/", "p3-caisse"],
  ["src/components/pos/", "p3-caisse"],
  ["src/app/api/pos/", "p3-caisse"],
  ["src/app/(admin)/", "p4-client"],
  ["src/server/customers/", "p4-client"],
  ["src/server/analytics/", "p4-client"],
  ["src/app/api/admin/", "p4-client"],
  ["src/app/(auth)/", "p1-socle"],
  ["src/app/admin/", "p1-socle"],
  ["src/app/api/auth/", "p1-socle"],
  ["src/server/auth/", "p1-socle"],
  ["src/server/users/", "p1-socle"],
  ["src/components/ui/", "p1-socle"],
  ["src/components/admin/", "p1-socle"],
  ["src/i18n/", "p1-socle"],
  ["src/middleware.ts", "p1-socle"],
  ["src/app/sw.ts", "p1-socle"],
  ["src/app/serwist.ts", "p1-socle"],
  ["src/app/serwist.json", "p1-socle"],
  ["src/lib/", "p1-socle"],
  ["public/", "p1-socle"],
  ["prisma/", "architecte (dépôt partagé — arbitrage architecte)"],
  ["scripts/db.sh", "architecte"],
  ["scripts/verify-db.ts", "architecte"],
  ["tests/", "p6-recette"],
  ["scripts/", "p6-recette"],
  ["docs/", "p6-recette"],
];

/** Un module du dépôt, vu par l'audit. */
interface ModuleAudit {
  /** Chemin relatif du module (`/` comme séparateur). */
  readonly path: string;
  /** Exports du module : nom → symbole canonique. */
  readonly exports: Map<string, ts.Symbol>;
  /** Symboles canoniques des exports du module. */
  readonly symbols: Set<ts.Symbol>;
  /** Le module est-il une entrée de framework ? */
  readonly frameworkEntry: boolean;
}

/** Une anomalie d'export. */
interface Finding {
  /** Chemin relatif du fichier qui porte l'export. */
  readonly file: string;
  /** Ligne de la déclaration d'export. */
  readonly line: number;
  /** Nom de l'export. */
  readonly name: string;
  /** Propriétaire du dépôt (AGENTS.md § 5). */
  readonly owner: string;
  /** Le symbole est-il utilisé dans son propre fichier ? */
  readonly usedInternally: boolean;
  /** Le module est-il une entrée de framework ? */
  readonly frameworkEntry: boolean;
  /** Le symbole est-il un type (interface, alias de type, paramètre de type) ? */
  readonly typeLike: boolean;
}

/**
 * Convertit un chemin absolu en chemin relatif à la racine, séparateur `/`.
 *
 * @param absolutePath - chemin absolu
 * @returns le chemin relatif normalisé
 */
function toRelative(absolutePath: string): string {
  return relative(ROOT, absolutePath).split(sep).join("/");
}

/**
 * Détermine le propriétaire d'un fichier d'après `AGENTS.md` § 5.
 *
 * @param path - chemin relatif du fichier
 * @returns le nom de l'agent propriétaire
 */
function ownerOf(path: string): string {
  for (const [prefix, owner] of OWNERS) {
    if (path === prefix || path.startsWith(prefix)) {
      return owner;
    }
  }
  return "architecte (dépôt non attribué)";
}

/**
 * Indique si un chemin est audité.
 *
 * @param path - chemin relatif du fichier
 * @returns `true` si le fichier fait partie de l'audit
 */
function isAudited(path: string): boolean {
  if (EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return false;
  }
  return AUDITED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/**
 * Indique si un chemin est une entrée de framework.
 *
 * @param path - chemin relatif du fichier
 * @returns `true` si le fichier est une entrée de framework
 */
function isFrameworkEntry(path: string): boolean {
  return (
    path.startsWith("src/app/") ||
    FRAMEWORK_ENTRY_FILES.some((entry) => path === entry) ||
    FRAMEWORK_CONFIG_PATHS.has(path) ||
    path.endsWith(".config.ts")
  );
}

/**
 * Fichiers référencés par la configuration du build — ils sont **entrés** par
 * le framework (leur export par défaut est publié), pas importés.
 *
 * La liste est **mesurée** : les chemins de type `src/….ts` cités dans
 * `next.config.mjs` et `src/app/serwist.json` sont extraits.
 */
const FRAMEWORK_CONFIG_PATHS: ReadonlySet<string> = (() => {
  const paths = new Set<string>();
  const configurations = ["next.config.mjs", join("src", "app", "serwist.json")];
  for (const configuration of configurations) {
    const absolutePath = join(ROOT, configuration);
    if (!existsSync(absolutePath)) {
      continue;
    }
    const content = readFileSync(absolutePath, "utf8");
    for (const match of content.matchAll(/["']([^"']*src\/[A-Za-z0-9._/-]+\.ts)["']/g)) {
      const cited = match[1] ?? "";
      const start = cited.indexOf("src/");
      if (start >= 0) {
        paths.add(cited.slice(start));
      }
    }
  }
  return paths;
})();

/**
 * Résout un spécificateur de module vers un fichier du dépôt.
 *
 * @param specifier - spécificateur écrit dans l'import
 * @param containingFile - fichier qui porte l'import
 * @param options - options du programme TypeScript
 * @param program - programme TypeScript
 * @returns le chemin absolu du fichier résolu, ou `undefined`
 */
function resolveSpecifier(
  specifier: string,
  containingFile: string,
  options: ts.CompilerOptions,
  program: ts.Program,
): string | undefined {
  const resolved = ts.resolveModuleName(specifier, containingFile, options, ts.sys);
  const fileName = resolved.resolvedModule?.resolvedFileName;
  if (fileName === undefined) {
    return undefined;
  }
  const source = program.getSourceFile(fileName);
  return source?.fileName ?? fileName;
}

function main(): void {
  const configPath = join(ROOT, "tsconfig.json");
  const configFile = ts.readConfigFile(configPath, (fileName) => ts.sys.readFile(fileName));
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, ROOT, undefined, configPath);
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true });
  const checker = program.getTypeChecker();

  /* ---------------------------------------------------------------- *
   * 1. Imports : qui importe quoi, et sous quel nom
   * ---------------------------------------------------------------- */

  /** Noms importés **directement** depuis un module. */
  const directImports = new Map<string, Set<string>>();
  /** Modules dont l'export par défaut est importé. */
  const defaultImports = new Map<string, number>();
  /** Modules dont l'ensemble des exports est importé (espace de noms). */
  const namespaceImports = new Map<string, number>();
  /** Barillets qui ré-exportent un nom depuis un module. */
  const namedReexports = new Map<string, Map<string, Set<string>>>();
  /** Barillets qui ré-exportent **tout** un module. */
  const starReexports = new Map<string, Set<string>>();

  const registerNamed = (target: string, name: string): void => {
    const names = directImports.get(target) ?? new Set<string>();
    names.add(name);
    directImports.set(target, names);
  };

  for (const sourceFile of program.getSourceFiles()) {
    const path = toRelative(sourceFile.fileName);
    if (!isAudited(path)) {
      continue;
    }
    for (const statement of sourceFile.statements) {
      if (ts.isImportDeclaration(statement) && statement.importClause !== undefined) {
        const specifier = statement.moduleSpecifier;
        if (!ts.isStringLiteral(specifier)) {
          continue;
        }
        const target = resolveSpecifier(specifier.text, sourceFile.fileName, parsed.options, program);
        if (target === undefined) {
          continue;
        }
        const clause = statement.importClause;
        if (clause.name !== undefined) {
          defaultImports.set(target, (defaultImports.get(target) ?? 0) + 1);
        }
        const bindings = clause.namedBindings;
        if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
          namespaceImports.set(target, (namespaceImports.get(target) ?? 0) + 1);
        }
        if (bindings !== undefined && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            registerNamed(target, (element.propertyName ?? element.name).text);
          }
        }
        continue;
      }

      if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined) {
        if (!ts.isStringLiteral(statement.moduleSpecifier)) {
          continue;
        }
        const target = resolveSpecifier(
          statement.moduleSpecifier.text,
          sourceFile.fileName,
          parsed.options,
          program,
        );
        if (target === undefined) {
          continue;
        }
        if (statement.exportClause === undefined) {
          const barrels = starReexports.get(target) ?? new Set<string>();
          barrels.add(sourceFile.fileName);
          starReexports.set(target, barrels);
          continue;
        }
        if (ts.isNamedExports(statement.exportClause)) {
          for (const element of statement.exportClause.elements) {
            const exportedName = (element.propertyName ?? element.name).text;
            const perModule = namedReexports.get(target) ?? new Map<string, Set<string>>();
            const barrels = perModule.get(exportedName) ?? new Set<string>();
            barrels.add(sourceFile.fileName);
            perModule.set(exportedName, barrels);
            namedReexports.set(target, perModule);
          }
        }
      }
    }
  }

  /* ---------------------------------------------------------------- *
   * 2. Exports : ce que chaque module publie
   * ---------------------------------------------------------------- */

  const modules = new Map<string, ModuleAudit>();
  const symbolDeclarations = new Map<ts.Symbol, ts.Declaration>();

  for (const sourceFile of program.getSourceFiles()) {
    const path = toRelative(sourceFile.fileName);
    if (!isAudited(path) || !path.endsWith(".ts") && !path.endsWith(".tsx")) {
      continue;
    }
    const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
    if (moduleSymbol === undefined) {
      continue;
    }
    const exported = checker.getExportsOfModule(moduleSymbol);
    const moduleExports = new Map<string, ts.Symbol>();
    const moduleSymbols = new Set<ts.Symbol>();
    for (const symbol of exported) {
      const canonical =
        (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
      const name = symbol.getName();
      moduleExports.set(name, canonical);
      moduleSymbols.add(canonical);
      const declaration = canonical.declarations?.[0];
      if (declaration !== undefined) {
        symbolDeclarations.set(canonical, declaration);
      }
    }
    modules.set(sourceFile.fileName, {
      path,
      exports: moduleExports,
      symbols: moduleSymbols,
      frameworkEntry: isFrameworkEntry(path),
    });
  }

  /* ---------------------------------------------------------------- *
   * 3. Vivacité : un export est mort s'il n'a aucun consommateur
   * ---------------------------------------------------------------- */

  const memo = new Map<string, boolean>();

  /**
   * Indique si l'export `name` du module `modulePath` est consommé.
   *
   * @param modulePath - chemin absolu du module
   * @param name - nom de l'export
   * @param visited - modules déjà visités (garde anti-récursion infinie)
   * @returns `true` si l'export est consommé
   */
  function isAlive(modulePath: string, name: string, visited: Set<string>): boolean {
    const key = `${modulePath}#${name}`;
    const cached = memo.get(key);
    if (cached !== undefined) {
      return cached;
    }
    if (visited.has(key)) {
      return false;
    }
    visited.add(key);

    const audit = modules.get(modulePath);
    if (audit === undefined) {
      return false;
    }

    let alive = false;
    if (audit.frameworkEntry && FRAMEWORK_EXPORTS.includes(name)) {
      alive = true;
    }
    if (!alive && (directImports.get(modulePath)?.has(name) ?? false)) {
      alive = true;
    }
    if (!alive && (namespaceImports.get(modulePath) ?? 0) > 0) {
      alive = true;
    }
    if (!alive && name === "default" && (defaultImports.get(modulePath) ?? 0) > 0) {
      alive = true;
    }
    if (!alive) {
      const barrels = namedReexports.get(modulePath)?.get(name);
      for (const barrel of barrels ?? []) {
        if (isAlive(barrel, name, visited)) {
          alive = true;
          break;
        }
      }
    }
    if (!alive) {
      for (const barrel of starReexports.get(modulePath) ?? []) {
        if (isAlive(barrel, name, visited)) {
          alive = true;
          break;
        }
      }
    }

    memo.set(key, alive);
    return alive;
  }

  /* ---------------------------------------------------------------- *
   * 4. Usage interne : le symbole est-il utilisé dans son fichier ?
   * ---------------------------------------------------------------- */

  const internalUsage = new Map<ts.Symbol, boolean>();

  const isDeclarationName = (node: ts.Identifier): boolean => {
    const parent = node.parent;
    if (ts.isVariableDeclaration(parent) && parent.name === node) {
      return true;
    }
    if (
      (ts.isFunctionDeclaration(parent) ||
        ts.isClassDeclaration(parent) ||
        ts.isInterfaceDeclaration(parent) ||
        ts.isTypeAliasDeclaration(parent) ||
        ts.isEnumDeclaration(parent) ||
        ts.isModuleDeclaration(parent)) &&
      parent.name === node
    ) {
      return true;
    }
    if (ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent)) {
      return true;
    }
    return false;
  };

  const canonicalOf = (node: ts.Identifier): ts.Symbol | undefined => {
    const symbol = checker.getSymbolAtLocation(node);
    if (symbol === undefined) {
      return undefined;
    }
    if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) {
      return checker.getAliasedSymbol(symbol);
    }
    return symbol;
  };

  for (const sourceFile of program.getSourceFiles()) {
    const path = toRelative(sourceFile.fileName);
    if (!isAudited(path)) {
      continue;
    }
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && !isDeclarationName(node)) {
        const symbol = canonicalOf(node);
        if (symbol !== undefined && !internalUsage.has(symbol)) {
          internalUsage.set(symbol, true);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  /* ---------------------------------------------------------------- *
   * 5. Rapport
   * ---------------------------------------------------------------- */

  const findings: Finding[] = [];
  let exportedCount = 0;

  for (const [modulePath, audit] of modules) {
    for (const [name, symbol] of audit.exports) {
      exportedCount += 1;
      if (isAlive(modulePath, name, new Set<string>())) {
        continue;
      }
      const declaration = symbolDeclarations.get(symbol);
      const declarationFile = declaration?.getSourceFile().fileName ?? modulePath;
      const line = declaration === undefined ? 0 : declaration.getSourceFile().getLineAndCharacterOfPosition(declaration.getStart()).line + 1;
      findings.push({
        file: toRelative(declarationFile),
        line,
        name,
        owner: ownerOf(toRelative(declarationFile)),
        usedInternally: internalUsage.get(symbol) ?? false,
        frameworkEntry: audit.frameworkEntry,
        typeLike:
          (symbol.flags &
            (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias | ts.SymbolFlags.TypeParameter)) !==
          0,
      });
    }
  }

  findings.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);

  const deadCode = findings.filter((finding) => !finding.usedInternally);
  const redundantExports = findings.filter(
    (finding) => finding.usedInternally && !finding.typeLike,
  );
  const conventionExports = findings.filter(
    (finding) => finding.usedInternally && finding.typeLike,
  );

  const byOwner = new Map<string, { dead: number; redundant: number; convention: number }>();
  for (const finding of findings) {
    const counters = byOwner.get(finding.owner) ?? { dead: 0, redundant: 0, convention: 0 };
    if (!finding.usedInternally) {
      counters.dead += 1;
    } else if (finding.typeLike) {
      counters.convention += 1;
    } else {
      counters.redundant += 1;
    }
    byOwner.set(finding.owner, counters);
  }

  console.log("quality:deadcode — audit du code mort (NFR-05)");
  console.log(`  Modules analysés          : ${String(modules.size)}`);
  console.log(`  Exports examinés          : ${String(exportedCount)}`);
  console.log(`  Exports sans consommateur : ${String(findings.length)}`);
  console.log(`    code mort               : ${String(deadCode.length)}`);
  console.log(`    export superflu (valeur): ${String(redundantExports.length)}`);
  console.log(`    type exporté par convention : ${String(conventionExports.length)}`);
  console.log("  Répartition par propriétaire :");
  for (const [owner, counters] of [...byOwner.entries()].sort()) {
    console.log(
      `    ${owner.padEnd(46, ".")} ${String(counters.dead).padStart(3, " ")} / ${String(counters.redundant).padStart(3, " ")} / ${String(counters.convention).padStart(3, " ")}`,
    );
  }

  if (deadCode.length > 0) {
    console.error("quality:deadcode — code mort (à supprimer) :");
    for (const finding of deadCode) {
      console.error(
        `  [${finding.owner}] ${finding.file}:${String(finding.line)} — ${finding.name}`,
      );
    }
  }
  if (redundantExports.length > 0) {
    console.error("quality:deadcode — exports superflus (le mot-clé `export` est inutile) :");
    for (const finding of redundantExports) {
      console.error(
        `  [${finding.owner}] ${finding.file}:${String(finding.line)} — ${finding.name}`,
      );
    }
  }

  const ownFindings = findings.filter((finding) => finding.owner === "p6-recette");
  if (ownFindings.length > 0) {
    console.error(
      `quality:deadcode — ${String(ownFindings.length)} anomalie(s) dans le dépôt de l'agent recette : correction attendue.`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    "quality:deadcode — 0 anomalie dans le dépôt de l'agent recette ; les anomalies des autres dépôts sont consignées.",
  );
}

main();
