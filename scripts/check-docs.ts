/**
 * Garde-fou de cohérence **documentation ↔ code** — livrable CDC **6.8**.
 *
 * Le script échoue dès qu'un document de livraison décrit une route, une
 * commande ou une clé d'interface qui **n'existent pas** dans le code livré,
 * ou qu'une route servie reste **non documentée**. Il ferme la dernière
 * porte de la dérive documentaire : un guide qui promet un écran supprimé,
 * ou une étiquette d'interface qui a changé de libellé, sont des fautes
 * *invisibles* à la relecture — ici, elles sont **mécaniques**.
 *
 * ## Les six contrôles
 *
 * | # | Contrôle | Ce qui le fait échouer |
 * | :--- | :--- | :--- |
 * | `D1` | **Routes citées existantes** | une route citée dans un guide ou dans le README n'existe pas dans `src/app/**` |
 * | `D2` | **Commandes `npm run` existantes** | une commande citée n'est pas une entrée de `package.json` |
 * | `D3` | **Clés i18n présentes en FR **et** en EN** | une clé citée manque dans l'une des deux locales |
 * | `D4` | **Parité structurelle des deux guides caissier** | les deux guides n'ont pas les mêmes titres, dans le même ordre |
 * | `D5` | **Zéro route servie non documentée** | une route servie par l'application n'est citée dans aucun document de livraison |
 * | `D6` | **Zéro lien markdown cassé** | un lien relatif pointe vers un fichier absent, ou une route absolue inexistante |
 *
 * ## Périmètre
 *
 * - `D1`, `D3` et `D5` s'exercent sur les **cinq documents de livraison** :
 *   `README.md`, `docs/GUIDE_CAISSIER_FR.md`, `docs/GUIDE_CAISSIER_EN.md`,
 *   `docs/GUIDE_ADMIN.md` et `docs/SIGNOFF.md`.
 * - `D2` et `D6` s'exercent sur **tous** les documents du dépôt (`docs/*.md`
 *   et `README.md`) : une commande inexistante ou un lien cassé dans un
 *   dossier déjà livré reste une faute.
 * - `D4` compare les **deux** guides caissier entre eux.
 *
 * Les dossiers de recette déjà livrés (`docs/RECETTE.md`,
 * `docs/COUVERTURE.md`, `docs/DURCISSEMENT.md`, `docs/PERFORMANCE.md`,
 * `docs/ACCESSIBILITE.md`, `docs/QUALITE.md`) ont **leur propre** garde-fou
 * (`npm run quality:coverage` vérifie que chaque fichier de preuve cité
 * existe) : le présent script ne réinterprète pas leurs verdicts.
 *
 * ## Sortie
 *
 * Un résumé chiffré est imprimé sur la sortie standard. Le code de sortie
 * vaut **0** si les six contrôles sont au vert, **1** sinon.
 *
 * @example
 * npm run quality:docs
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "..");

/** Répertoire des routes de l'App Router. */
const APP_DIR = resolve(ROOT, "src/app");

/**
 * Documents de livraison — périmètre de `D1`, `D3` et `D5`.
 *
 * Ce sont les documents produits par le sous-lot de documentation : le
 * README, les deux guides caissier, le guide administrateur et le dossier de
 * sign-off.
 */
const DELIVERY_DOCS: readonly string[] = [
  "README.md",
  "docs/GUIDE_CAISSIER_FR.md",
  "docs/GUIDE_CAISSIER_EN.md",
  "docs/GUIDE_ADMIN.md",
  "docs/SIGNOFF.md",
];

/**
 * Les deux guides caissier — périmètre de `D4`.
 *
 * `D2` (commandes) et `D6` (liens) s'exercent sur l'ensemble des documents
 * du dépôt : le périmètre est donc calculé à l'exécution, et non figé ici.
 */
const CASHIER_GUIDES: readonly [string, string] = [
  "docs/GUIDE_CAISSIER_FR.md",
  "docs/GUIDE_CAISSIER_EN.md",
];

/**
 * Routes servies **hors** App Router.
 *
 * Le manifeste PWA est produit par `src/app/manifest.ts` (Next 14 le sert
 * sous `/manifest.webmanifest`) et le Service Worker est compilé dans
 * `public/sw.js` : ces deux adresses sont servies sans fichier `page.tsx`.
 */
const EXTRA_SERVED_ROUTES: readonly string[] = [
  "/manifest.webmanifest",
  "/sw.js",
];

/**
 * Racine du site — servie par `src/app/page.tsx`.
 *
 * Elle n'est pas extractible comme un jeton de chemin (un segment vide) :
 * sa présence dans un document est donc recherchée par sa forme littérale.
 */
const ROOT_ROUTE = "/";

/** Extension de fichier — un jeton terminé par l'une d'elles est un fichier. */
const FILE_EXTENSIONS: readonly string[] = [
  ".cjs",
  ".css",
  ".js",
  ".json",
  ".map",
  ".md",
  ".mjs",
  ".prisma",
  ".sh",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
];

/**
 * Jeton de chemin candidat.
 *
 * Le jeton doit être **collé** à une frontière ferme (début de ligne,
 * espace, accent grave, parenthèse, chevron, barre verticale…) : c'est ce qui
 * distingue une route citée (`/pos`) d'unesuite de lettres au milieu d'un
 * mot (`payé/impayé`) ou d'un chemin de fichier (`src/app/...`).
 */
const PATH_TOKEN =
  /(?<=^|[\s`"'(<{|,;:(])(?:\/\[[^\]\s]*\]|\/[A-Za-z0-9][A-Za-z0-9._-]*)+/g;

/** Commande `npm run …` citée dans un document. */
const NPM_RUN_PATTERN = /\bnpm\s+run\s+([A-Za-z0-9:_-]+)/g;

/** Commande `npm test` citée dans un document. */
const NPM_TEST_PATTERN = /\bnpm\s+test\b/g;

/**
 * Clé d'interface candidate — `namespace.cle`.
 *
 * Le premier segment doit être un identifiant minuscule : les fichiers
 * (`receipt.ts`, `panel.tsx`) sont donc rejetés par le filtre d'extension.
 */
const I18N_TOKEN_PATTERN =
  /(?<=^|[\s`"'(<{|,;:(])([a-z][a-zA-Z0-9]*(?:\.[A-Za-z0-9_]+)+)(?![\w-])/g;

/** Titre Markdown — niveau et texte. */
const HEADING_PATTERN = /^(#{1,6})\s+(.+)$/;

/** Lien Markdown — cible. */
const LINK_PATTERN = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

/** Erreur de contrôle. */
interface Failure {
  /** Contrôle qui a échoué. */
  readonly kind: string;
  /** Détail lisible. */
  readonly detail: string;
}

/** Document chargé en mémoire. */
interface LoadedDocument {
  /** Chemin relatif à la racine du dépôt. */
  readonly path: string;
  /** Contenu brut. */
  readonly content: string;
}

/**
 * Convertit un chemin relatif de `src/app` en route d'App Router.
 *
 * Les groupes de routes (`(pos)`, `(admin)`, …) ne font pas partie de
 * l'URL : ils sont retirés.
 *
 * @param relativePath Chemin relatif à `src/app`, séparateurs `/`.
 * @returns Route servie (avec `/` initial).
 */
function toRoute(relativePath: string): string {
  const segments = relativePath
    .split("/")
    .filter((segment) => segment !== "" && !/^\(.+\)$/.test(segment));

  return segments.length === 0 ? ROOT_ROUTE : `/${segments.join("/")}`;
}

/**
 * Parcourt `src/app` et relève toutes les routes servies.
 *
 * Les **pages** (`page.tsx`) et les **points d'entrée HTTP** (`route.ts`)
 * sont des routes. Les **`layout.tsx`** correspondent à des préfixes servis
 * (`/admin` est servi par le layout `src/app/admin/layout.tsx`, sans page
 * propre) : ils sont donc relevés comme des routes à part entière.
 *
 * @returns Liste des routes servies, sans doublon.
 */
function collectServedRoutes(): string[] {
  const routes = new Set<string>();

  /**
   * Parcourt un répertoire de l'App Router.
   *
   * @param directory Répertoire courant.
   * @param prefix Préfixe de route déjà construit.
   */
  function walk(directory: string, prefix: string): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = join(directory, entry.name);

      if (entry.isDirectory()) {
        walk(absolute, prefix === "" ? entry.name : `${prefix}/${entry.name}`);
        continue;
      }

      if (
        entry.name === "page.tsx" ||
        entry.name === "route.ts" ||
        entry.name === "layout.tsx"
      ) {
        routes.add(toRoute(prefix));
      }
    }
  }

  walk(APP_DIR, "");

  for (const route of EXTRA_SERVED_ROUTES) {
    routes.add(route);
  }

  return [...routes].sort();
}

/**
 * Charge les documents demandés.
 *
 * @param paths Chemins relatifs à la racine du dépôt.
 * @returns Documents chargés ; les absents sont signalés par un échec.
 */
function loadDocuments(paths: readonly string[]): {
  readonly documents: LoadedDocument[];
  readonly failures: Failure[];
} {
  const documents: LoadedDocument[] = [];
  const failures: Failure[] = [];

  for (const path of paths) {
    const absolute = resolve(ROOT, path);

    if (!existsSync(absolute)) {
      failures.push({
        kind: "document absent",
        detail: `${path} — le document contrôlé n'existe pas`,
      });
      continue;
    }

    documents.push({ path, content: readFileSync(absolute, "utf8") });
  }

  return { documents, failures };
}

/**
 * Liste tous les documents Markdown du dépôt.
 *
 * @returns Chemins relatifs à la racine du dépôt.
 */
function listMarkdownDocuments(): string[] {
  const documents: string[] = [];
  const docsDirectory = resolve(ROOT, "docs");

  if (existsSync(docsDirectory)) {
    for (const entry of readdirSync(docsDirectory, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        documents.push(`docs/${entry.name}`);
      }
    }
  }

  if (existsSync(resolve(ROOT, "README.md"))) {
    documents.unshift("README.md");
  }

  return documents.sort();
}

/**
 * Retire les blocs de code d'un contenu Markdown.
 *
 * Les exemples de code ne portent pas de titre ni de lien de navigation :
 * les analyser fausserait les contrôles de parité et de liens.
 *
 * @param content Contenu Markdown.
 * @returns Contenu hors blocs de code.
 */
function stripCodeFences(content: string): string {
  const lines = content.split("\n");
  const kept: string[] = [];
  let inFence = false;

  for (const line of lines) {
    if (line.trimStart().startsWith("```")) {
      inFence = !inFence;
      continue;
    }

    if (!inFence) {
      kept.push(line);
    }
  }

  return kept.join("\n");
}

/**
 * Extrait les jetons de chemin d'un texte.
 *
 * @param content Texte analysé.
 * @returns Jetons de chemin trouvés.
 */
function extractPathTokens(content: string): string[] {
  const tokens: string[] = [];

  for (const match of content.matchAll(PATH_TOKEN)) {
    tokens.push(match[0]);
  }

  return tokens;
}

/**
 * Indique si un jeton de chemin désigne un fichier plutôt qu'une route.
 *
 * @param token Jeton de chemin.
 * @returns `true` si le jeton porte une extension de fichier.
 */
function looksLikeFile(token: string): boolean {
  return FILE_EXTENSIONS.some((extension) => token.toLowerCase().endsWith(extension));
}

/**
 * Aplatit un catalogue de traduction en chemins de clés.
 *
 * Chaque chemin de feuille est ajouté, ainsi que **tous ses préfixes** :
 * citer `pos.matchModes` est alors valide (c'est un objet de catalogue),
 * tandis qu'une faute de frappe comme `pos.matchMode` reste signalée.
 *
 * @param value Catalogue (objet imbriqué).
 * @param prefix Préfixe du chemin courant.
 * @param output Ensemble des chemins de clés trouves.
 */
function flattenCatalog(
  value: unknown,
  prefix: string,
  output: Set<string>,
): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    if (prefix !== "") {
      output.add(prefix);
    }

    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;

    output.add(path);
    flattenCatalog(child, path, output);
  }
}

/**
 * Charge les deux catalogues de traduction et leurs namespaces.
 *
 * @returns Ensembles des clés française et anglaise, et namespaces communs.
 */
function loadLocales(): {
  readonly fr: Set<string>;
  readonly en: Set<string>;
  readonly namespaces: Set<string>;
} {
  const fr = new Set<string>();
  const en = new Set<string>();
  const namespaces = new Set<string>();

  const frCatalog: unknown = JSON.parse(
    readFileSync(resolve(ROOT, "locales/fr.json"), "utf8"),
  );
  const enCatalog: unknown = JSON.parse(
    readFileSync(resolve(ROOT, "locales/en.json"), "utf8"),
  );

  flattenCatalog(frCatalog, "", fr);
  flattenCatalog(enCatalog, "", en);

  if (typeof frCatalog === "object" && frCatalog !== null) {
    for (const key of Object.keys(frCatalog)) {
      namespaces.add(key);
    }
  }

  return { fr, en, namespaces };
}

/**
 * Relève les titres d'un document Markdown.
 *
 * @param content Contenu Markdown.
 * @returns Niveaux des titres, dans l'ordre du document.
 */
function extractHeadingLevels(content: string): number[] {
  const levels: number[] = [];

  for (const line of stripCodeFences(content).split("\n")) {
    const match = HEADING_PATTERN.exec(line);

    if (match !== null) {
      levels.push((match[1] ?? "#").length);
    }
  }

  return levels;
}

/**
 * Point d'entrée du contrôle.
 */
function main(): void {
  const failures: Failure[] = [];
  const servedRoutes = collectServedRoutes();
  const routeSet = new Set(servedRoutes);

  // --- Chargement des documents -------------------------------------------
  const delivery = loadDocuments(DELIVERY_DOCS);
  failures.push(...delivery.failures);

  const allDocuments = listMarkdownDocuments();
  const global = loadDocuments(allDocuments);
  failures.push(...global.failures);

  const deliveryText = delivery.documents
    .map((document) => document.content)
    .join("\n");

  // --- D1 — routes citées existantes --------------------------------------
  const citedRoutes = new Set<string>();

  for (const document of delivery.documents) {
    for (const token of extractPathTokens(stripCodeFences(document.content))) {
      if (looksLikeFile(token)) {
        continue;
      }

      citedRoutes.add(token);

      if (!routeSet.has(token)) {
        failures.push({
          kind: "route inexistante",
          detail: `${document.path} — route citée absente de l'application : ${token}`,
        });
      }
    }
  }

  // --- D2 — commandes `npm run` existantes ---------------------------------
  const packageJson: unknown = JSON.parse(
    readFileSync(resolve(ROOT, "package.json"), "utf8"),
  );
  const scripts = new Set<string>();

  if (
    typeof packageJson === "object" &&
    packageJson !== null &&
    typeof (packageJson as { scripts?: unknown }).scripts === "object" &&
    (packageJson as { scripts?: unknown }).scripts !== null
  ) {
    for (const name of Object.keys(
      (packageJson as { scripts: Record<string, string> }).scripts,
    )) {
      scripts.add(name);
    }
  }

  let citedCommands = 0;

  for (const document of global.documents) {
    for (const match of document.content.matchAll(NPM_RUN_PATTERN)) {
      const name = match[1] ?? "";
      citedCommands += 1;

      if (!scripts.has(name)) {
        failures.push({
          kind: "commande inexistante",
          detail: `${document.path} — commande « npm run ${name} » absente de package.json`,
        });
      }
    }

    const testCitations = document.content.match(NPM_TEST_PATTERN);

    if (testCitations !== null) {
      citedCommands += testCitations.length;

      if (!scripts.has("test")) {
        failures.push({
          kind: "commande inexistante",
          detail: `${document.path} — commande « npm test » absente de package.json`,
        });
      }
    }
  }

  // --- D3 — clés i18n présentes en FR et en EN ----------------------------
  const locales = loadLocales();
  let citedKeys = 0;

  for (const document of delivery.documents) {
    for (const match of stripCodeFences(document.content).matchAll(
      I18N_TOKEN_PATTERN,
    )) {
      const token = match[1] ?? "";
      const namespace = token.split(".")[0] ?? "";

      if (!locales.namespaces.has(namespace)) {
        continue;
      }

      if (looksLikeFile(token)) {
        continue;
      }

      citedKeys += 1;

      if (!locales.fr.has(token)) {
        failures.push({
          kind: "clé i18n absente",
          detail: `${document.path} — « ${token} » est absente de locales/fr.json`,
        });
      }

      if (!locales.en.has(token)) {
        failures.push({
          kind: "clé i18n absente",
          detail: `${document.path} — « ${token} » est absente de locales/en.json`,
        });
      }
    }
  }

  // --- D4 — parité structurelle des deux guides caissier -------------------
  const [frGuidePath, enGuidePath] = CASHIER_GUIDES;
  const frGuide = delivery.documents.find(
    (document) => document.path === frGuidePath,
  );
  const enGuide = delivery.documents.find(
    (document) => document.path === enGuidePath,
  );

  let parity = "non mesurable";

  if (frGuide !== undefined && enGuide !== undefined) {
    const frLevels = extractHeadingLevels(frGuide.content);
    const enLevels = extractHeadingLevels(enGuide.content);
    const sameShape =
      frLevels.length === enLevels.length &&
      frLevels.every((level, index) => level === enLevels[index]);

    parity = sameShape
      ? `${String(frLevels.length)} titres, même ordre`
      : `${String(frLevels.length)} titres (FR) contre ${String(enLevels.length)} titres (EN)`;

    if (!sameShape) {
      failures.push({
        kind: "parité rompue",
        detail: `${frGuidePath} et ${enGuidePath} — ${parity} ; les deux guides doivent avoir les mêmes sections, dans le même ordre`,
      });
    }
  }

  // --- D5 — zéro route servie non documentée ------------------------------
  for (const route of servedRoutes) {
    if (route === ROOT_ROUTE) {
      if (!deliveryText.includes("`/`")) {
        failures.push({
          kind: "route non documentée",
          detail: `${route} — la racine du site n'est citée dans aucun document de livraison`,
        });
      }

      continue;
    }

    if (!deliveryText.includes(route)) {
      failures.push({
        kind: "route non documentée",
        detail: `${route} — route servie par l'application, citée dans aucun document de livraison`,
      });
    }
  }

  // --- D6 — zéro lien markdown cassé ---------------------------------------
  let checkedLinks = 0;

  for (const document of global.documents) {
    for (const match of document.content.matchAll(LINK_PATTERN)) {
      const target = match[1] ?? "";

      if (target === "") {
        continue;
      }

      checkedLinks += 1;

      if (
        target.startsWith("http://") ||
        target.startsWith("https://") ||
        target.startsWith("mailto:") ||
        target.startsWith("#")
      ) {
        continue;
      }

      const [path] = target.split("#");

      if (path === undefined || path === "") {
        continue;
      }

      if (path.startsWith("/")) {
        if (!routeSet.has(path)) {
          failures.push({
            kind: "lien cassé",
            detail: `${document.path} — le lien pointe vers une route inexistante : ${path}`,
          });
        }

        continue;
      }

      const absolute = resolve(dirname(resolve(ROOT, document.path)), path);

      if (!existsSync(absolute)) {
        failures.push({
          kind: "lien cassé",
          detail: `${document.path} — le lien pointe vers un fichier absent : ${path}`,
        });
      }
    }
  }

  // --- Résumé --------------------------------------------------------------
  console.log("quality:docs — cohérence documentation ↔ code");
  console.log(
    `  Documents de livraison : ${String(delivery.documents.length)} (${DELIVERY_DOCS.join(", ")})`,
  );
  console.log(
    `  Documents Markdown    : ${String(global.documents.length)} analysés (commandes et liens)`,
  );
  console.log(
    `  Routes servies         : ${String(servedRoutes.length)} (${servedRoutes.join(" ")})`,
  );
  console.log(`  D1 routes citées       : ${String(citedRoutes.size)} routes distinctes citées`);
  console.log(`  D2 commandes npm       : ${String(citedCommands)} citations vérifiées`);
  console.log(`  D3 clés i18n           : ${String(citedKeys)} citations vérifiées (FR et EN)`);
  console.log(`  D4 parité guides       : ${parity}`);
  console.log(`  D5 routes documentées  : ${String(servedRoutes.length)} routes servies, ${String(servedRoutes.length - failures.filter((failure) => failure.kind === "route non documentée").length)} documentées`);
  console.log(`  D6 liens markdown      : ${String(checkedLinks)} liens vérifiés`);

  if (failures.length > 0) {
    console.error(
      `quality:docs — ÉCHEC : ${String(failures.length)} anomalie(s) :`,
    );

    for (const failure of failures) {
      console.error(`  [${failure.kind}] ${failure.detail}`);
    }

    process.exitCode = 1;
    return;
  }

  console.log("quality:docs — 0 anomalie : la documentation décrit le code livré.");
}

main();
