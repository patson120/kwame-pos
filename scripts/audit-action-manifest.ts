/**
 * Audit du **manifeste d'actions partagé** — sous-lot `P8.3` — `SEC-04`,
 * `SEC-01`, `NFR-05`.
 *
 * ## Ce que le script mesure
 *
 * Quand un module `"use server"` est importé par un **composant client**,
 * Next.js joint au chunk client le **manifeste des actions** de ce module :
 * le navigateur reçoit alors la **liste des actions serveur** du module et
 * peut les **invoquer directement**, sans passer par l'interface.
 *
 * Le présent script mesure cette **surface**, sans rien supposer :
 *
 * | # | Mesure | Sortie |
 * | :--- | :--- | :--- |
 * | `M1` | **Clients exposés** | fichiers `"use client"` qui importent (directement ou par ré-export) un module `"use server"`, regroupés par dépôt propriétaire |
 * | `M2` | **Surface exposée** | pour chaque module `"use server"` ainsi atteint : actions exportées, signature, présence d'écriture en base |
 * | `M3` | **Routes à risque** | pour chaque client exposé : les routes qui le rendent, et la permission exigée par ces routes (`ROUTE_PERMISSIONS`) |
 * | `M4` | **Re-vérification serveur** | pour chaque action exposée : la **session** et la **permission** sont-elles revérifiées **côté serveur** ? (analyse statique du graphe d'appels, avec garde-fou cité en `fichier:ligne`) |
 *
 * ## Méthode — **statique**, reproductible, sans simulation
 *
 * - le **programme TypeScript** est construit depuis `tsconfig.json` (les
 *   mêmes fichiers que `npx tsc --noEmit`) : le **checker** officiel résout
 *   les imports, alias `@/*` compris ;
 * - la **directive** (`"use client"` / `"use server"`) est lue dans le
 *   **prologue** du module : elle doit précéder toute instruction ;
 * - la **propagation par ré-export** est suivie récursivement : un
 *   « barillet » qui ré-exporte un module `"use server"` transporte le même
 *   manifeste ;
 * - la **re-vérification** est établie par **clôture transitive** du graphe
 *   d'appels, en traversant les imports : la **preuve** retenue est le
 *   **garde-fou** atteint (`fichier:ligne`), pas une simple mention du mot
 *   « session » ;
 * - la carte des **routes → permissions** est **lue** dans
 *   `src/server/auth/permissions.ts` : elle n'est jamais recopiée ici.
 *
 * ## Le verdict
 *
 * | Verdict | Signification |
 * | :--- | :--- |
 * | `sûr` | l'action relit la session **et** la permission côté serveur, et **refuse** explicitement |
 * | `hors modèle` | l'action **établit**, **remplace** ou **détruit** la session, ou ne porte qu'un **paramètre de présentation** : la re-vérification y est **sans objet** (liste explicite, justifiée ci-dessous) |
 * | `à durcir` | l'action **écrit** ou **lit** une donnée métier **sans** relire la session ou la permission : **finding bloquant** |
 *
 * @example
 * npx tsx scripts/audit-action-manifest.ts
 */

import { readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import ts from "typescript";

/** Racine du dépôt (le script vit dans `scripts/`). */
const ROOT = resolve(import.meta.dirname, "..");

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(ROOT, "src");

/**
 * Propriétaires des dépôts — `AGENTS.md` § 5.
 *
 * L'ordre est significatif : le premier préfixe qui correspond gagne.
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
  ["src/app/", "architecte (hors dépôt attribué)"],
  ["src/lib/", "p1-socle"],
  ["src/components/", "architecte (hors dépôt attribué)"],
  ["src/server/", "architecte (hors dépôt attribué)"],
];

/**
 * Actions **hors du modèle** « session + permission ».
 *
 * Ce sont les seules actions du code livré dont la raison d'être est
 * d'**établir**, de **remplacer** ou de **détruire** la session, ou de porter
 * un **paramètre de présentation** (la langue). Exiger d'elles une session
 * ou une permission serait une **contradiction** :
 *
 * | Action | Justification |
 * | :--- | :--- |
 * | `signInWithPinAction` | elle **crée** la session : exiger une session serait circulaire (`FCT-101`, `FCT-106`) |
 * | `signInWithEmailAction` | elle **crée** la session : exiger une session serait circulaire (`FCT-102`) |
 * | `switchCashierAction` | elle **remplace** la session : elle relit la session **existante** (`auth()`) avant de le faire, et la route `/switch-cashier` n'exige qu'une **session**, aucune permission métier (`README.md`) |
 * | `signOutAction` | elle **détruit** la session : l'effet est **auto-ciblé**, il ne vise aucun autre utilisateur |
 * | `setLocaleAction` | elle ne porte qu'un **cookie de présentation** (`KWAME_LOCALE`), sans donnée métier ni élévation de privilège (`I18N-02`) |
 *
 * La liste est **explicite et revue** : toute nouvelle action qui n'y
 * figure pas est **refusée** par le script (verdict `à durcir`).
 */
const OUT_OF_MODEL_ACTIONS: ReadonlySet<string> = new Set([
  "signInWithPinAction",
  "signInWithEmailAction",
  "switchCashierAction",
  "signOutAction",
  "setLocaleAction",
]);

/** Primitives de **session** — leur appel prouve que la session est relue. */
const SESSION_PRIMITIVES: readonly string[] = ["auth", "readSessionClaims"];

/**
 * Primitives de **permission** — leur appel prouve que la permission est
 * relue par un **garde-fou nommé**.
 *
 * La preuve retenue par le script est, en priorité, le **contrôle de
 * capability** lui-même (`…capabilities.includes("…")`) : c'est lui qui
 * **refuse**. Un garde-fou nommé n'est cité que comme **chemin** (il nomme la
 * permission exigée).
 */
const PERMISSION_PRIMITIVES: readonly string[] = [
  "resolveStockActor",
  "resolveCashActor",
  "resolvePurchaseActor",
  "resolveActor",
  "resolveCustomerActor",
  "resolveAuditActor",
  "resolveExpenseActor",
  "checkCanManageUsers",
  "canManageUsers",
  "canViewUsers",
  "checkCanEditRoleMatrix",
  "canEditRoleMatrix",
  "checkAdminProtection",
  "checkRoleCapabilityInput",
  "canManageCustomers",
  "canRecordDebtPayment",
  "canViewCustomers",
  "canCounterpassExpense",
  "canUpdateShopSettings",
  "requireCapability",
  "hasCapability",
];

/** Jetons de **refus** — leur présence prouve que le garde-fou **refuse**. */
const REFUSAL_TOKENS: readonly string[] = [
  "unauthenticated",
  "forbidden",
  "not-found",
];

/** Opérations Prisma en écriture. */
const WRITE_OPERATIONS: readonly string[] = [
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
];

/** Verdict d'une action exposée. */
type Verdict = "sûr" | "hors modèle" | "à durcir";

/**
 * Convertit un chemin absolu en chemin relatif à la racine du dépôt.
 *
 * @param absolutePath Chemin absolu.
 * @returns Chemin relatif, séparateurs POSIX.
 */
function toRelative(absolutePath: string): string {
  return relative(ROOT, absolutePath).split(sep).join("/");
}

/**
 * Détermine le propriétaire d'un fichier d'après `AGENTS.md` § 5.
 *
 * @param path Chemin relatif du fichier.
 * @returns Le nom du dépôt propriétaire.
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
 * Lit la **directive** de prologue d'un module.
 *
 * La directive doit être la **première** instruction du fichier : une
 * mention ultérieure dans le corps (un commentaire, une chaîne) ne vaut pas.
 *
 * @param code Contenu du module.
 * @param directive Directive cherchée (`"use client"` ou `"use server"`).
 * @returns `true` si la directive est en tête du module.
 */
function hasDirective(code: string, directive: "use client" | "use server"): boolean {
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

/** Arête du graphe d'imports. */
interface Edge {
  /** Module qui importe. */
  readonly from: string;
  /** Module importé. */
  readonly to: string;
  /** Noms importés (ou ré-exportés). */
  readonly names: readonly string[];
  /** Nature de l'arête. */
  readonly kind: "import" | "reexport";
}

/** Garde-fou cité en preuve. */
interface Guard {
  /** Fichier du garde-fou. */
  readonly file: string;
  /** Ligne du garde-fou. */
  readonly line: number;
  /** Extrait qui prouve la re-vérification. */
  readonly excerpt: string;
}

/** Exposition d'un module `"use server"` à un composant client. */
interface Exposure {
  /** Fichier client exposé. */
  readonly client: string;
  /** Module `"use server"` atteint. */
  readonly server: string;
  /** Modules traversés (barillets). */
  readonly via: readonly string[];
}

/** Action serveur exposée. */
interface ActionInfo {
  /** Module qui l'expose. */
  readonly module: string;
  /** Nom de l'action. */
  readonly name: string;
  /** Signature lisible. */
  readonly signature: string;
  /** L'action écrit-elle en base (transitivement) ? */
  readonly writes: boolean;
  /** Garde-fou de session, ou `null`. */
  readonly session: Guard | null;
  /** Garde-fou de permission, ou `null`. */
  readonly permission: Guard | null;
  /** Garde-fou **nommé** appelé par l'action, ou `null`. */
  readonly permissionCall: Guard | null;
  /** Permission exigée, d'après le code. */
  readonly capability: string;
  /** Le garde-fou **refuse**-t-il explicitement ? */
  readonly refuses: boolean;
  /** Verdict. */
  readonly verdict: Verdict;
}

/** Calcul de l'analyse — partagé par les deux sorties. */
function runAnalysis(): AnalysisState {
  const configPath = join(ROOT, "tsconfig.json");
  const configFile = ts.readConfigFile(configPath, (fileName) => ts.sys.readFile(fileName));
  const parsed = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    ROOT,
    undefined,
    configPath,
  );
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true });
  const checker = program.getTypeChecker();

  const sourceFiles = program
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile && file.fileName.startsWith(SOURCE_ROOT));

  const moduleOf = new Map<string, ts.SourceFile>();
  const codeOf = new Map<string, string>();
  const isClient = new Map<string, boolean>();
  const isServer = new Map<string, boolean>();

  for (const file of sourceFiles) {
    const code = ts.sys.readFile(file.fileName) ?? "";
    moduleOf.set(file.fileName, file);
    codeOf.set(file.fileName, code);
    isClient.set(file.fileName, hasDirective(code, "use client"));
    isServer.set(file.fileName, hasDirective(code, "use server"));
  }

  /**
   * Résout un spécificateur vers un fichier du dépôt.
   *
   * @param specifier Spécificateur écrit dans l'import.
   * @param containingFile Fichier qui porte l'import.
   * @returns Chemin absolu du fichier résolu, ou `undefined`.
   */
  function resolveSpecifier(specifier: string, containingFile: string): string | undefined {
    const resolved = ts.resolveModuleName(
      specifier,
      containingFile,
      parsed.options,
      ts.sys,
    );
    const fileName = resolved.resolvedModule?.resolvedFileName;

    if (fileName === undefined) {
      return undefined;
    }

    return moduleOf.has(fileName) ? fileName : undefined;
  }

  const edges: Edge[] = [];

  for (const file of sourceFiles) {
    for (const statement of file.statements) {
      if (ts.isImportDeclaration(statement) && statement.importClause !== undefined) {
        const specifier = statement.moduleSpecifier;

        if (!ts.isStringLiteral(specifier)) {
          continue;
        }

        const target = resolveSpecifier(specifier.text, file.fileName);

        if (target === undefined) {
          continue;
        }

        const names: string[] = [];
        const bindings = statement.importClause.namedBindings;

        if (bindings !== undefined && ts.isNamedImports(bindings)) {
          for (const element of bindings.elements) {
            names.push((element.propertyName ?? element.name).text);
          }
        }

        if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
          names.push("*");
        }

        if (statement.importClause.name !== undefined) {
          names.push("default");
        }

        edges.push({ from: file.fileName, to: target, names, kind: "import" });
        continue;
      }

      if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined) {
        const specifier = statement.moduleSpecifier;

        if (!ts.isStringLiteral(specifier)) {
          continue;
        }

        const target = resolveSpecifier(specifier.text, file.fileName);

        if (target === undefined) {
          continue;
        }

        const names: string[] = [];

        if (statement.exportClause !== undefined && ts.isNamedExports(statement.exportClause)) {
          for (const element of statement.exportClause.elements) {
            names.push((element.propertyName ?? element.name).text);
          }
        } else {
          names.push("*");
        }

        edges.push({ from: file.fileName, to: target, names, kind: "reexport" });
      }
    }
  }

  const outgoing = new Map<string, Edge[]>();

  for (const edge of edges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }

  /**
   * Modules `"use server"` dont le manifeste **atteint** un module donné,
   * en suivant les **ré-exports** (un import seul ne propage pas : il
   * consomme le manifeste sans le transporter).
   *
   * @param module Module examiné.
   * @param visited Modules déjà visités (garde anti-boucle).
   * @returns Modules `"use server"` atteints.
   */
  function leakedServerModules(module: string, visited: Set<string>): Set<string> {
    if (visited.has(module)) {
      return new Set();
    }

    visited.add(module);

    const result = new Set<string>();

    if (isServer.get(module) === true) {
      result.add(module);
    }

    for (const edge of outgoing.get(module) ?? []) {
      if (edge.kind !== "reexport") {
        continue;
      }

      for (const leaked of leakedServerModules(edge.to, visited)) {
        result.add(leaked);
      }
    }

    return result;
  }

  /* ------------------------------------------------------------------ *
   * M1 — clients exposés
   * ------------------------------------------------------------------ */

  const exposures: Exposure[] = [];
  const clientFiles = [...codeOf.keys()].filter((file) => isClient.get(file) === true).sort();

  for (const client of clientFiles) {
    const seen = new Set<string>();

    for (const edge of outgoing.get(client) ?? []) {
      if (edge.kind !== "import") {
        continue;
      }

      const chain: string[] = [];
      const stack: string[] = [edge.to];

      while (stack.length > 0) {
        const current = stack.pop();

        if (current === undefined) {
          break;
        }

        chain.push(current);

        for (const next of outgoing.get(current) ?? []) {
          if (next.kind === "reexport") {
            stack.push(next.to);
          }
        }
      }

      for (const leaked of leakedServerModules(edge.to, new Set())) {
        const key = `${client}|${leaked}`;

        if (seen.has(key)) {
          continue;
        }

        seen.add(key);
        exposures.push({
          client,
          server: leaked,
          via: chain.filter((module) => module !== leaked),
        });
      }
    }
  }

  exposures.sort(
    (left, right) =>
      left.client.localeCompare(right.client, "fr") ||
      left.server.localeCompare(right.server, "fr"),
  );

  /* ------------------------------------------------------------------ *
   * M3 — routes et permissions
   * ------------------------------------------------------------------ */

  /**
   * Rend la **route** servie par un fichier `page.tsx`.
   *
   * @param pagePath Chemin absolu du fichier de page.
   * @returns Route (segments de groupes retirés), ou `null`.
   */
  function routeOf(pagePath: string): string | null {
    const match = /^src\/app\/(.*)\/page\.tsx$/.exec(toRelative(pagePath));

    if (match === null) {
      return null;
    }

    const segments = (match[1] ?? "")
      .split("/")
      .filter((segment) => !/^\(.+\)$/.test(segment));

    return `/${segments.join("/")}`;
  }

  const routes = new Map<string, string>();

  for (const file of sourceFiles) {
    const route = routeOf(file.fileName);

    if (route !== null) {
      routes.set(file.fileName, route);
    }
  }

  /**
   * Lit la carte **route → permission** dans le code livré.
   *
   * La carte n'est **jamais** recopiée : elle est lue dans
   * `src/server/auth/permissions.ts`, qui est la source de vérité (§16.11).
   *
   * @returns Carte `route` → permission exigée.
   */
  function readRoutePermissions(): Map<string, string> {
    const path = join(SOURCE_ROOT, "server/auth/permissions.ts");
    const content = readFileSync(path, "utf8");
    const map = new Map<string, string>();

    for (const match of content.matchAll(
      /\{\s*prefix:\s*"([^"]+)"\s*,\s*capability:\s*"([^"]+)"\s*\}/g,
    )) {
      const prefix = match[1] ?? "";
      const capability = match[2] ?? "";

      if (prefix !== "" && capability !== "") {
        map.set(prefix, capability);
      }
    }

    return map;
  }

  const routePermissions = readRoutePermissions();

  /**
   * Rend la permission exigée par une route.
   *
   * @param route Route demandée.
   * @returns Permission exigée, ou `—` si la route n'est pas protégée par
   *          une permission métier (route publique, ou route « dans le
   *          shell » qui exige seulement une session).
   */
  function permissionOf(route: string): string {
    const candidates = [...routePermissions.entries()]
      .filter(([prefix]) => route === prefix || route.startsWith(`${prefix}/`))
      .sort((left, right) => right[0].length - left[0].length);

    return candidates[0]?.[1] ?? "—";
  }

  /** Racine de l'arborescence des routes. */
  const ROOT_LAYOUT = join(SOURCE_ROOT, "app/layout.tsx");

  /**
   * Indique si un module est **atteint** depuis un module donné.
   *
   * @param origin Module de départ.
   * @param target Module cherché.
   * @returns `true` si le graphe d'imports relie les deux modules.
   */
  function reaches(origin: string, target: string): boolean {
    const visited = new Set<string>();
    const queue: string[] = [origin];

    while (queue.length > 0) {
      const current = queue.pop();

      if (current === undefined) {
        break;
      }

      if (visited.has(current)) {
        continue;
      }

      visited.add(current);

      if (current === target) {
        return true;
      }

      for (const edge of outgoing.get(current) ?? []) {
        if (edge.kind !== "import" || !moduleOf.has(edge.to)) {
          continue;
        }

        queue.push(edge.to);
      }
    }

    return false;
  }

  /**
   * Rend les routes qui **rendent** un module donné.
   *
   * Le parcours suit le **graphe de rendu** complet : un composant client
   * peut être rendu par un **autre** composant client (`receipt-panel` est
   * rendu par `pos-terminal`, lui-même rendu par la page `/pos`). La route
   * qui rend l'action exposée est donc celle de la page qui rend,
   * **transitivement**, le client.
   *
   * Le **layout racine** (`src/app/layout.tsx`) habille **toutes** les
   * routes : un composant rendu par le shell est donc rendu partout.
   *
   * @param target Module cherché.
   * @returns Routes rendantes.
   */
  function routesRendering(target: string): string[] {
    const found = new Set<string>();

    if (moduleOf.has(ROOT_LAYOUT) && reaches(ROOT_LAYOUT, target)) {
      found.add("** (shell — toutes les routes)");
    }

    for (const [page, route] of routes) {
      if (page === target) {
        found.add(route);
        continue;
      }

      const visited = new Set<string>();
      const queue: string[] = [page];

      while (queue.length > 0) {
        const current = queue.pop();

        if (current === undefined) {
          break;
        }

        if (visited.has(current)) {
          continue;
        }

        visited.add(current);

        if (current === target) {
          found.add(route);
          break;
        }

        /*
         * Le parcours suit le **graphe de rendu** complet : un composant
         * client peut être rendu par un **autre** composant client
         * (`receipt-panel` est rendu par `pos-terminal`, lui-même rendu par
         * la page `/pos`). La route qui rend l'action exposée est donc
         * celle de la page qui rend, **transitivement**, le client.
         */

        for (const edge of outgoing.get(current) ?? []) {
          if (edge.kind !== "import" || !moduleOf.has(edge.to)) {
            continue;
          }

          queue.push(edge.to);
        }
      }
    }

    return [...found].sort();
  }

  const routeCache = new Map<string, string[]>();

  for (const exposure of exposures) {
    if (!routeCache.has(exposure.client)) {
      routeCache.set(exposure.client, routesRendering(exposure.client));
    }
  }

  /* ------------------------------------------------------------------ *
   * M2 / M4 — surface exposée et re-vérification
   * ------------------------------------------------------------------ */

  /**
   * Retrouve la **déclaration** d'une fonction ou constante de fonction dans
   * un module.
   *
   * @param file Module examiné.
   * @param name Nom cherché.
   * @returns Déclaration trouvée, ou `undefined`.
   */
  function findDeclaration(file: ts.SourceFile, name: string): ts.Node | undefined {
    for (const statement of file.statements) {
      if (
        ts.isFunctionDeclaration(statement) &&
        statement.name !== undefined &&
        statement.name.text === name
      ) {
        return statement;
      }

      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (
            ts.isIdentifier(declaration.name) &&
            declaration.name.text === name &&
            declaration.initializer !== undefined
          ) {
            return declaration.initializer;
          }
        }
      }
    }

    return undefined;
  }

  /**
   * Rend les noms **appelés** dans un corps de fonction.
   *
   * @param node Corps examiné.
   * @returns Noms appelés.
   */
  function calledNames(node: ts.Node): string[] {
    const names: string[] = [];

    const visit = (child: ts.Node): void => {
      if (ts.isCallExpression(child)) {
        const expression = child.expression;

        if (ts.isIdentifier(expression)) {
          names.push(expression.text);
        }

        if (ts.isPropertyAccessExpression(expression)) {
          names.push(expression.name.text);
        }
      }

      ts.forEachChild(child, visit);
    };

    visit(node);

    return names;
  }

  /**
   * Résout un nom appelé vers un module importé.
   *
   * @param module Module appelant.
   * @param name Nom appelé.
   * @returns Module et nom de la cible, ou `undefined`.
   */
  function resolveLocalSymbol(
    module: string,
    name: string,
  ): { readonly module: string; readonly name: string } | undefined {
    const file = moduleOf.get(module);

    if (file === undefined) {
      return undefined;
    }

    for (const statement of file.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        statement.importClause === undefined ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      ) {
        continue;
      }

      const target = resolveSpecifier(statement.moduleSpecifier.text, module);

      if (target === undefined) {
        continue;
      }

      const bindings = statement.importClause.namedBindings;

      if (bindings === undefined || !ts.isNamedImports(bindings)) {
        continue;
      }

      for (const element of bindings.elements) {
        const local = element.name.text;
        const imported = element.propertyName?.text ?? element.name.text;

        if (local === name) {
          return { module: target, name: imported };
        }
      }
    }

    return undefined;
  }

  /**
   * Collecte les fonctions **atteignables** depuis une fonction.
   *
   * @param origin Module de départ.
   * @param name Nom de la fonction de départ.
   * @returns Fonctions atteintes (module, nom, déclaration).
   */
  function reachableFunctions(
    origin: string,
    name: string,
  ): { readonly module: string; readonly name: string; readonly node: ts.Node }[] {
    const reached: { module: string; name: string; node: ts.Node }[] = [];
    const visited = new Set<string>();
    const queue: { readonly module: string; readonly name: string }[] = [
      { module: origin, name },
    ];

    while (queue.length > 0) {
      const current = queue.pop();

      if (current === undefined) {
        break;
      }

      const key = `${current.module}#${current.name}`;

      if (visited.has(key)) {
        continue;
      }

      visited.add(key);

      const file = moduleOf.get(current.module);

      if (file === undefined) {
        continue;
      }

      const declaration = findDeclaration(file, current.name);

      if (declaration === undefined) {
        continue;
      }

      reached.push({ module: current.module, name: current.name, node: declaration });

      for (const call of calledNames(declaration)) {
        const imported = resolveLocalSymbol(current.module, call);

        if (imported !== undefined) {
          queue.push(imported);
          continue;
        }

        if (findDeclaration(file, call) !== undefined) {
          queue.push({ module: current.module, name: call });
        }
      }
    }

    return reached;
  }

  /**
   * Rend la signature lisible d'une action exportée.
   *
   * @param file Module qui l'exporte.
   * @param name Nom de l'action.
   * @returns Signature.
   */
  function signatureOf(file: ts.SourceFile, name: string): string {
    const symbol = checker
      .getSymbolsInScope(file, ts.SymbolFlags.Value)
      .find((candidate) => candidate.getName() === name);

    if (symbol === undefined) {
      return `${name}(…)`;
    }

    const declaration = symbol.declarations?.[0];

    if (declaration === undefined) {
      return `${name}(…)`;
    }

    const parameters =
      ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration)
        ? declaration.parameters.map((parameter) => parameter.getText())
        : [];
    const returnType = checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol, declaration));

    return `${name}(${parameters.join(", ")}): ${returnType}`;
  }

  /**
   * Cherche, dans un corps de fonction, la **preuve** d'une re-vérification.
   *
   * @param file Module qui porte le corps.
   * @param node Corps examiné.
   * @param patterns Motifs recherchés (appel de primitive).
   * @returns Preuve citée, ou `null`.
   */
  function findGuard(
    file: ts.SourceFile,
    node: ts.Node,
    patterns: readonly string[],
  ): Guard | null {
    let found: Guard | null = null;

    const visit = (child: ts.Node): void => {
      if (found !== null) {
        return;
      }

      if (ts.isCallExpression(child)) {
        const expression = child.expression;
        const name = ts.isIdentifier(expression)
          ? expression.text
          : ts.isPropertyAccessExpression(expression)
            ? expression.name.text
            : "";

        if (patterns.includes(name)) {
          const position = file.getLineAndCharacterOfPosition(child.getStart(file));
          found = {
            file: toRelative(file.fileName),
            line: position.line + 1,
            excerpt: child.getText(file).replace(/\s+/g, " ").slice(0, 120),
          };
          return;
        }
      }

      ts.forEachChild(child, visit);
    };

    visit(node);

    return found;
  }

  /**
   * Cherche, dans un corps de fonction, une **vérification de permission
   * en ligne** — `…capabilities.includes("…")`.
   *
   * La forme named (un garde-fou tel que `resolveStockActor`) est déjà
   * couverte par `findGuard` ; cette recherche couvre la forme **inline**,
   * dans laquelle l'action relit elle-même la session et contrôle elle-même
   * la permission.
   *
   * @param file Module qui porte le corps.
   * @param node Corps examiné.
   * @returns Preuve citée, ou `null`.
   */
  function findCapabilityCheck(file: ts.SourceFile, node: ts.Node): Guard | null {
    let found: Guard | null = null;

    const visit = (child: ts.Node): void => {
      if (found !== null) {
        return;
      }

      if (
        ts.isCallExpression(child) &&
        ts.isPropertyAccessExpression(child.expression) &&
        child.expression.name.text === "includes"
      ) {
        const receiver = child.expression.expression.getText(file);

        if (receiver.includes("capabilities")) {
          const position = file.getLineAndCharacterOfPosition(child.getStart(file));
          found = {
            file: toRelative(file.fileName),
            line: position.line + 1,
            excerpt: child.getText(file).replace(/\s+/g, " ").slice(0, 120),
          };
          return;
        }
      }

      ts.forEachChild(child, visit);
    };

    visit(node);

    return found;
  }

  /**
   * Cherche, dans un corps de fonction, un **appel de garde-fou nommé**.
   *
   * @param file Module qui porte le corps.
   * @param node Corps examiné.
   * @param names Noms de garde-fous recherchés.
   * @returns Preuve citée, ou `null`.
   */
  function findNamedCall(
    file: ts.SourceFile,
    node: ts.Node,
    names: readonly string[],
  ): Guard | null {
    let found: Guard | null = null;

    const visit = (child: ts.Node): void => {
      if (found !== null) {
        return;
      }

      if (ts.isCallExpression(child)) {
        const expression = child.expression;
        const name = ts.isIdentifier(expression)
          ? expression.text
          : ts.isPropertyAccessExpression(expression)
            ? expression.name.text
            : "";

        if (names.includes(name)) {
          const position = file.getLineAndCharacterOfPosition(child.getStart(file));
          found = {
            file: toRelative(file.fileName),
            line: position.line + 1,
            excerpt: child.getText(file).replace(/\s+/g, " ").slice(0, 120),
          };
          return;
        }
      }

      ts.forEachChild(child, visit);
    };

    visit(node);

    return found;
  }

  /**
   * Extrait la **permission exigée** d'une preuve de permission.
   *
   * @param call Garde-fou nommé appelé par l'action (peut être `null`).
   * @param check Contrôle de capability atteint (peut être `null`).
   * @returns Permission exigée, ou `paramètre de garde-fou` si elle n'est
   *          pas nommée dans le code.
   */
  function demandedCapability(call: Guard | null, check: Guard | null): string {
    if (call !== null) {
      const literal = /\(\s*"([^"]+)"\s*\)/.exec(call.excerpt);

      if (literal !== null) {
        return literal[1] ?? "";
      }
    }

    if (check !== null) {
      const literal = /includes\(\s*"([^"]+)"\s*\)/.exec(check.excerpt);

      if (literal !== null) {
        return literal[1] ?? "";
      }

      return "paramètre de garde-fou";
    }

    return "—";
  }

  const serverModules = [...codeOf.keys()].filter((file) => isServer.get(file) === true).sort();
  const actions: ActionInfo[] = [];

  for (const module of serverModules) {
    const file = moduleOf.get(module);

    if (file === undefined) {
      continue;
    }

    for (const statement of file.statements) {
      if (!ts.isFunctionDeclaration(statement) || statement.name === undefined) {
        continue;
      }

      const isExported =
        statement.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
        ) ?? false;
      const isAsync =
        statement.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
        ) ?? false;

      if (!isExported || !isAsync) {
        continue;
      }

      const name = statement.name.text;
      const reached = reachableFunctions(module, name);
      const bodies = reached.map((entry) => entry.node.getText());
      const all = bodies.join("\n");

      let session: Guard | null = null;
      let permission: Guard | null = null;

      for (const entry of reached) {
        const entryFile = moduleOf.get(entry.module);

        if (entryFile === undefined) {
          continue;
        }

        if (session === null) {
          session = findGuard(entryFile, entry.node, SESSION_PRIMITIVES);
        }

        if (permission === null) {
          permission = findCapabilityCheck(entryFile, entry.node);
        }

        if (session !== null && permission !== null) {
          break;
        }
      }

      /* Le garde-fou **nommé** appelé par l'action elle-même. */
      const permissionCall = findNamedCall(file, statement, PERMISSION_PRIMITIVES);
      const capability = demandedCapability(permissionCall, permission);
      const refuses = REFUSAL_TOKENS.some((token) => all.includes(token));
      const writes = new RegExp(
        `\\.\\s*(?:${WRITE_OPERATIONS.join("|")})\\s*\\(`,
      ).test(all);

      const outOfModel = OUT_OF_MODEL_ACTIONS.has(name);

      let verdict: Verdict;

      if (outOfModel) {
        verdict = "hors modèle";
      } else if (session !== null && permission !== null && refuses) {
        verdict = "sûr";
      } else {
        verdict = "à durcir";
      }

      actions.push({
        module,
        name,
        signature: signatureOf(file, name),
        writes,
        session,
        permission,
        permissionCall,
        capability,
        refuses,
        verdict,
      });
    }
  }

  const exposedModules = new Set(exposures.map((exposure) => exposure.server));
  const exposedActions = actions.filter((action) => exposedModules.has(action.module));
  const routesOfModule = new Map<string, Set<string>>();

  for (const exposure of exposures) {
    const set = routesOfModule.get(exposure.server) ?? new Set<string>();

    for (const route of routeCache.get(exposure.client) ?? []) {
      set.add(route);
    }

    routesOfModule.set(exposure.server, set);
  }

  const byOwner = new Map<string, number>();
  const clientsByOwner = new Map<string, string[]>();

  for (const exposure of exposures) {
    const relativeClient = toRelative(exposure.client);
    const owner = ownerOf(relativeClient);
    const clients = clientsByOwner.get(owner) ?? [];

    if (!clients.includes(relativeClient)) {
      clients.push(relativeClient);
      clientsByOwner.set(owner, clients);
      byOwner.set(owner, clients.length);
    }
  }

  return {
    exposedActions,
    routesOfModule,
    exposures,
    serverModules,
    clientFiles,
    moduleCount: codeOf.size,
    byOwner,
    clientsByOwner,
    routeCache,
    permissionOfRoute: permissionOf,
  };
}




/**
 * Rend le **rapport console**.
 *
 * @param state Analyse du code livré.
 */
function report(state: AnalysisState): void {
  const {
    exposedActions,
    routesOfModule,
    exposures,
    serverModules,
    clientFiles,
    moduleCount,
    byOwner,
    clientsByOwner,
    routeCache,
    permissionOfRoute,
  } = state;

  const exposedModules = new Set(exposures.map((exposure) => exposure.server));

  console.log("quality:actions — audit du manifeste d'actions partagé (P8.3)");
  console.log(`  Modules analysés        : ${String(moduleCount)}`);
  console.log(`  Modules "use server"     : ${String(serverModules.length)}`);
  console.log(`  Modules "use client"     : ${String(clientFiles.length)}`);
  console.log(
    `  Clients exposés (M1)     : ${String(new Set(exposures.map((e) => e.client)).size)} fichiers · ${String(exposures.length)} couples (client, module)`,
  );
  console.log(
    `  Modules "use server" atteints : ${String(exposedModules.size)} · actions exposées (M2) : ${String(exposedActions.length)}`,
  );

  console.log("  Répartition par dépôt (M1) :");
  for (const [owner, count] of [...byOwner.entries()].sort()) {
    console.log(`    ${owner.padEnd(42, ".")} ${String(count).padStart(3, " ")} fichiers clients`);
    for (const client of [...new Set(clientsByOwner.get(owner) ?? [])].sort()) {
      console.log(`        ${client}`);
    }
  }

  console.log("  Détail des clients exposés (M1 · M3) :");
  for (const exposure of exposures) {
    const routesOf = routeCache.get(exposure.client) ?? [];
    const permissions = [...new Set(routesOf.map(permissionOfRoute))].join(", ");
    console.log(
      `    ${toRelative(exposure.client)} → ${toRelative(exposure.server)}` +
        (routesOf.length > 0
          ? ` · routes ${routesOf.join(", ")} · permission ${permissions}`
          : " · route non résolue"),
    );
  }

  console.log("  Surface exposée (M2) et re-vérification (M4) :");
  for (const action of exposedActions) {
    const routesOf = [...(routesOfModule.get(action.module) ?? [])].sort();
    const sessionProof =
      action.session === null
        ? "—"
        : `${action.session.file}:${String(action.session.line)} ${action.session.excerpt}`;
    const permissionProof =
      action.permission === null
        ? "—"
        : `${action.permission.file}:${String(action.permission.line)} ${action.permission.excerpt}`;
    console.log(
      `    ${toRelative(action.module)}#${action.name} · ${action.verdict} · ${action.writes ? "écrit" : "lecture"} · permission « ${action.capability} » · routes ${routesOf.join(", ") || "—"}`,
    );
    console.log(`      session    : ${sessionProof}`);
    console.log(`      permission : ${permissionProof}`);
    if (action.permissionCall !== null) {
      console.log(
        `      garde-fou  : ${action.permissionCall.file}:${String(action.permissionCall.line)} ${action.permissionCall.excerpt}`,
      );
    }
  }

  const hardened = exposedActions.filter((action) => action.verdict === "à durcir");

  if (hardened.length > 0) {
    console.error(
      `quality:actions — ${String(hardened.length)} action(s) exposée(s) sans re-vérification complète :`,
    );

    for (const action of hardened) {
      console.error(
        `  [${ownerOf(toRelative(action.module))}] ${toRelative(action.module)}#${action.name}`,
      );
    }

    process.exitCode = 1;
    return;
  }

}

/**
 * Rend le **tableau de décision** au format Markdown.
 *
 * Le tableau est **reproductible** : il est produit par le même code
 * d'analyse que le rapport console, et il est le support du document
 * `docs/MANIFESTE_ACTIONS.md`.
 */
function renderMarkdown(): void {
  console.log("<!--");
  console.log("  Tableau de décision — produit par `npx tsx scripts/audit-action-manifest.ts --markdown`.");
  console.log("  Ne pas éditer à la main : toute retouche doit être faite dans le code livré.");
  console.log("-->");
  console.log("");
  console.log(
    "| Action exposée | Route | Permission exigée | Session re-vérifiée ? | Permission re-vérifiée ? | Verdict | Preuve (lecture) |",
  );
  console.log("| :--- | :--- | :--- | :--- | :--- | :---: | :--- |");

  const rows = markdownRows();

  for (const row of rows) {
    console.log(
      `| \`${row.action}\` | ${row.route} | \`${row.capability}\` | ${row.session} | ${row.permission} | ${row.verdict} | ${row.proof} |`,
    );
  }
}

/** Ligne du tableau de décision. */
interface DecisionRow {
  /** Action exposée. */
  readonly action: string;
  /** Route qui rend l'action. */
  readonly route: string;
  /** Permission exigée par l'action. */
  readonly capability: string;
  /** Session re-vérifiée ? */
  readonly session: string;
  /** Permission re-vérifiée ? */
  readonly permission: string;
  /** Verdict. */
  readonly verdict: string;
  /** Preuve (lecture du code source). */
  readonly proof: string;
}

/**
 * Construit les lignes du tableau de décision.
 *
 * @returns Lignes du tableau.
 */
function markdownRows(): DecisionRow[] {
  const rows: DecisionRow[] = [];
  const state = analyse();

  for (const action of state.exposedActions) {
    const routes = [...(state.routesOfModule.get(action.module) ?? [])].sort();
    const sessionProof =
      action.session === null
        ? "—"
        : `\`${action.session.file}:${String(action.session.line)}\``;
    const permissionProof =
      action.permission === null
        ? "—"
        : `\`${action.permission.file}:${String(action.permission.line)}\``;

    rows.push({
      action: `${toRelative(action.module)}#${action.name}`,
      route: routes.join(", ") || "—",
      capability: action.capability,
      session: action.session === null ? "non" : "**oui**",
      permission: action.permission === null ? "non" : "**oui**",
      verdict: action.verdict,
      proof: `${sessionProof} · ${permissionProof}`,
    });
  }

  return rows;
}

/** Résultat de l'analyse, partagé par les deux sorties. */
interface AnalysisState {
  /** Actions exposées au client. */
  readonly exposedActions: ActionInfo[];
  /** Routes rendues par module `"use server"` exposé. */
  readonly routesOfModule: Map<string, Set<string>>;
  /** Composants clients exposés. */
  readonly exposures: Exposure[];
  /** Modules `"use server"` du code livré. */
  readonly serverModules: readonly string[];
  /** Modules `"use client"` du code livré. */
  readonly clientFiles: readonly string[];
  /** Modules analysés. */
  readonly moduleCount: number;
  /** Répartition des clients exposés par dépôt. */
  readonly byOwner: Map<string, number>;
  /** Clients exposés, par dépôt. */
  readonly clientsByOwner: Map<string, string[]>;
  /** Routes rendues par composant client exposé. */
  readonly routeCache: Map<string, string[]>;
  /** Permission exigée par une route. */
  readonly permissionOfRoute: (route: string) => string;
}

/** Analyse partagée — calculée une seule fois. */
let analysisCache: AnalysisState | null = null;

/**
 * Calcule (et mémorise) l'analyse du code livré.
 *
 * @returns L'état de l'analyse.
 */
function analyse(): AnalysisState {
  if (analysisCache !== null) {
    return analysisCache;
  }

  analysisCache = runAnalysis();

  return analysisCache;
}

/**
 * Position d'entrée : rapport console ou tableau Markdown.
 */
function dispatch(): void {
  if (process.argv.includes("--markdown")) {
    renderMarkdown();
    return;
  }

  report(analyse());
}

dispatch();
