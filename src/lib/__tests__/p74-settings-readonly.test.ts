import "dotenv/config";

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";
import type { CustomerActor } from "@/server/customers/actor";
import {
  DEFAULT_SHOP_SETTINGS,
  getShopSettings,
  SHOP_SETTINGS_ID,
  updateShopSettings,
} from "@/server/settings/service";

/**
 * Preuve du sous-lot **`P7.4`** — « propreté de l'inventaire anti-fraude » :
 * la **lecture** des paramètres de la boutique **n'écrit plus** — `SEC-01`,
 * `SEC-04`, `FCT-702`, `RG-019`.
 *
 * ## Le défaut corrigé
 *
 * La Server Action de téléchargement du catalogue hors-ligne
 * (`downloadOfflineCatalogAction`) est une action **de lecture** : elle
 * **télécharge** le catalogue vers le poste hors-ligne. Elle était pourtant
 * classée **« en écriture »** par le garde-fou anti-fraude
 * (`npm run quality:security`), parce que sa **clôture transitive** contenait
 * une écriture Prisma :
 *
 * ```
 * downloadOfflineCatalogAction
 *   → readOfflineCatalogBatch (src/server/offline/catalog.ts)
 *     → getShopSettings (src/server/settings/service.ts)
 *       → prisma.shopSettings.upsert(…)   ← écriture
 * ```
 *
 * Au fond, c'était **une lecture qui écrivait** : au premier accès, la
 * boutique était modifiée **sans trace**, **sans audit** et **sans action du
 * gérant**. La lecture est désormais **purement lecteur** et la **création**
 * de la ligne de paramètres appartient au chemin qui écrit — l'action de
 * configuration, déjà sensible, déjà tracée (`SETTINGS_UPDATE`).
 *
 * ## Ce que la preuve vérifie
 *
 * - (a) **statique** — la **clôture d'appels** de
 *   `downloadOfflineCatalogAction` ne contient **aucune** opération d'écriture
 *   Prisma : l'analyse est **auto-portée** dans ce fichier (parcours du
 *   graphe d'imports depuis `src/server/offline/actions.ts`), sans dépendre
 *   de `scripts/check-security.ts` ;
 * - (b) **exécution — lecture** : sur une base **sans** ligne de paramètres,
 *   `getShopSettings()` rend la **vue par défaut** et **ne crée aucune
 *   ligne** ;
 * - (c) **exécution — écriture** : sur cette même base, `updateShopSettings()`
 *   **crée** la ligne avec les valeurs saisies, écrit **une** trace
 *   `SETTINGS_UPDATE` et porte un **diff complet** (tous les champs sont
 *   modifiés, la ligne étant absente) ;
 * - (d) **non-régression** : la base est **restituée à l'identique** — le
 *   seed reste la source de la ligne de paramètres — et l'écran des
 *   paramètres (`/admin/settings`) comme le **taux de fidélité**
 *   (`1 000 FCFA = 1 point`) restent conformes.
 *
 * ## La base est **restituée à l'identique**
 *
 * La preuve **supprime** la ligne de paramètres puis la **restaure**, champ
 * par champ, **y compris `updatedAt`** : l'état final est **celui du seed**.
 * Les entrées de journal créées par la preuve sont **supprimées**. Le
 * contrôle `npm run db:verify` doit rester à **137/137** après elle.
 */

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../..");

/** Racine du code applicatif. */
const SOURCE_ROOT = resolve(ROOT, "src");

/** Module des Server Actions de téléchargement hors-ligne. */
const OFFLINE_ACTIONS_PATH = resolve(SOURCE_ROOT, "server/offline/actions.ts");

/** Module « use server » des paramètres de la boutique. */
const SETTINGS_ACTIONS_PATH = resolve(SOURCE_ROOT, "server/settings/actions.ts");

/** Page des paramètres de la boutique (`/admin/settings`). */
const SETTINGS_PAGE_PATH = resolve(
  SOURCE_ROOT,
  "app/(admin)/admin/settings/page.tsx",
);

/** Opérations Prisma **d'écriture** — les seules qui font « écrire ». */
const WRITE_OPERATIONS: readonly string[] = [
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
];

/** Nom de la boutique saisi par la preuve. */
const PROOF_SHOP_NAME = "Boutique preuve P7.4";

/** Quartier saisi par la preuve. */
const PROOF_SHOP_AREA = "Bamboushe";

/** Téléphone saisi par la preuve — numéro canonique camerounais. */
const PROOF_SHOP_PHONE = "690000099";

/** Valeur du point de fidélité saisie par la preuve. */
const PROOF_POINT_VALUE = "1500";

/**
 * Module analysé — l'analyse statique est **auto-portée**.
 */
interface AnalysedModule {
  /** Chemin absolu du module. */
  readonly path: string;
  /** Contenu **masqué** : littéraux et commentaires neutralisés. */
  readonly masked: string;
  /** Imports **locaux** : nom local → module importé et nom exporté. */
  readonly imports: Map<string, { readonly module: string; readonly export: string }>;
  /** Corps des fonctions déclarées : nom → corps masqué. */
  readonly functions: Map<string, string>;
}

/**
 * Écriture Prisma repérée dans la clôture d'appels.
 */
interface ClosureWrite {
  /** Module dans lequel l'écriture a été relevée. */
  readonly module: string;
  /** Fonction dans laquelle l'écriture a été relevée. */
  readonly function: string;
  /** Opération d'écriture relevée. */
  readonly operation: string;
}

/**
 * Neutralise les commentaires et les littéraux **sans déplacer** les
 * positions : les numéros de ligne et la structure du code restent
 * analysables.
 *
 * @param code Contenu d'origine.
 * @returns Contenu masqué.
 */
function maskSource(code: string): string {
  const output = code.split("");
  let index = 0;

  while (index < code.length) {
    const character = code[index];

    if (character === "/" && code[index + 1] === "/") {
      let cursor = index;

      while (cursor < code.length && code[cursor] !== "\n") {
        output[cursor] = " ";
        cursor += 1;
      }

      index = cursor;
      continue;
    }

    if (character === "/" && code[index + 1] === "*") {
      let cursor = index + 2;

      while (
        cursor < code.length &&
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

      while (cursor < code.length) {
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
 * Trouve la parenthèse fermante qui correspond à une parenthèse ouvrante.
 *
 * @param text Texte masqué.
 * @param open Position de la parenthèse ouvrante.
 * @returns Position de la parenthèse fermante, `-1` si introuvable.
 */
function findClosingParenthesis(text: string, open: number): number {
  let depth = 0;

  for (let index = open; index < text.length; index += 1) {
    const character = text[index];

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
 * Trouve l'accolade fermante qui correspond à une accolade ouvrante.
 *
 * @param text Texte masqué.
 * @param open Position de l'accolade ouvrante.
 * @returns Position de l'accolade fermante, `-1` si introuvable.
 */
function findClosingBrace(text: string, open: number): number {
  let depth = 0;

  for (let index = open; index < text.length; index += 1) {
    const character = text[index];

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
 * Trouve le début du **corps** d'une fonction, après sa liste de paramètres.
 *
 * @param masked Texte masqué.
 * @param afterParameters Position juste après la parenthèse fermante.
 * @returns Position de l'accolade ouvrante, `-1` si introuvable.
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
          : findClosingBrace(masked, index);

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
 * Résout un spécificateur d'import vers un fichier du code livré.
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
    if (existsSync(candidate)) {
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
    string, { readonly module: string; readonly export: string }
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
 * Repère les déclarations de fonctions d'un module.
 *
 * @param masked Contenu masqué du module.
 * @returns Corps des fonctions déclarées.
 */
function extractFunctions(masked: string): Map<string, string> {
  const functions = new Map<string, string>();

  const declarationPattern =
    /(?:^|\n)([ \t]*)(export\s+)?(?:default\s+)?(async\s+)?function\s+(\w+)/g;

  for (const match of masked.matchAll(declarationPattern)) {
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

    functions.set(name, masked.slice(bodyStart, closing + 1));
  }

  const arrowPattern =
    /(?:^|\n)([ \t]*)(export\s+)?(?:const|let)\s+(\w+)\s*(?::[^=\n]+)?=\s*(async\s+)?/g;

  for (const match of masked.matchAll(arrowPattern)) {
    const name = match[3] ?? "";

    if (name === "" || functions.has(name)) {
      continue;
    }

    let cursor = match.index + match[0].length;

    while (cursor < masked.length && /\s/.test(masked[cursor] ?? "")) {
      cursor += 1;
    }

    if (masked[cursor] !== "(") {
      continue;
    }

    const parametersEnd = findClosingParenthesis(masked, cursor);

    if (parametersEnd < 0) {
      continue;
    }

    const bodyStart = findBodyStart(masked, parametersEnd + 1);

    if (bodyStart < 0) {
      continue;
    }

    const arrowToken = masked.lastIndexOf("=>", bodyStart);

    if (arrowToken < 0 || arrowToken < parametersEnd) {
      continue;
    }

    const brace = masked.indexOf("{", arrowToken + 2);

    if (brace < 0) {
      continue;
    }

    const closing = findClosingBrace(masked, brace);

    if (closing < 0) {
      continue;
    }

    functions.set(name, masked.slice(brace, closing + 1));
  }

  return functions;
}

/**
 * Charge un module du code livré et l'analyse.
 *
 * @param absolutePath Chemin absolu du module.
 * @returns Module analysé.
 */
function loadModule(absolutePath: string): AnalysedModule {
  const code = readFileSync(absolutePath, "utf8");
  const masked = maskSource(code);

  return {
    path: absolutePath,
    masked,
    imports: extractImports(absolutePath, code),
    functions: extractFunctions(masked),
  };
}

/**
 * Repère les opérations d'écriture Prisma dans un corps de fonction.
 *
 * @param body Corps masqué de la fonction.
 * @returns Opérations d'écriture relevées.
 */
function writeOperationsIn(body: string): string[] {
  const pattern = new RegExp(
    `\\b\\w+\\s*\\.\\s*\\w+\\s*\\.\\s*(${WRITE_OPERATIONS.join("|")})\\s*\\(`,
    "g",
  );

  const operations: string[] = [];

  for (const match of body.matchAll(pattern)) {
    operations.push(match[1] ?? "");
  }

  return operations;
}

/**
 * Rend la liste des appels effectués dans un corps de fonction.
 *
 * @param body Corps masqué de la fonction.
 * @returns Noms appelés.
 */
function callsIn(body: string): string[] {
  const calls: string[] = [];

  for (const match of body.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = match[1];

    if (name !== undefined) {
      calls.push(name);
    }
  }

  return calls;
}

/**
 * Résultat de l'analyse de la **clôture d'appels** d'une fonction.
 */
interface ClosureAnalysis {
  /** Écritures Prisma relevées dans la clôture. */
  readonly writes: readonly ClosureWrite[];
  /** Fonctions **atteignables** depuis la fonction analysée. */
  readonly visited: readonly string[];
}

/**
 * Reconstitue la **clôture transitive d'appels** d'une fonction et y repère
 * les écritures Prisma.
 *
 * @param entryPath Chemin absolu du module de départ.
 * @param entryFunction Nom de la fonction de départ.
 * @returns Écritures relevées et fonctions atteintes.
 */
function analyseClosure(
  entryPath: string,
  entryFunction: string,
): ClosureAnalysis {
  const modules = new Map<string, AnalysedModule>();
  const writes: ClosureWrite[] = [];
  const visited = new Set<string>();
  const queue: { readonly path: string; readonly name: string }[] = [
    { path: entryPath, name: entryFunction },
  ];

  const load = (path: string): AnalysedModule => {
    const cached = modules.get(path);

    if (cached !== undefined) {
      return cached;
    }

    const loaded = loadModule(path);
    modules.set(path, loaded);

    return loaded;
  };

  while (queue.length > 0) {
    const current = queue.pop();

    if (current === undefined) {
      break;
    }

    const key = `${current.path}#${current.name}`;

    if (visited.has(key)) {
      continue;
    }

    visited.add(key);

    const module = load(current.path);
    const body = module.functions.get(current.name);

    if (body === undefined) {
      continue;
    }

    for (const operation of writeOperationsIn(body)) {
      writes.push({
        module: module.path,
        function: current.name,
        operation,
      });
    }

    for (const call of callsIn(body)) {
      const imported = module.imports.get(call);

      if (imported !== undefined) {
        const target = load(imported.module);
        const name = target.functions.has(imported.export)
          ? imported.export
          : call;

        queue.push({ path: target.path, name });
        continue;
      }

      if (module.functions.has(call)) {
        queue.push({ path: module.path, name: call });
      }
    }
  }

  return { writes, visited: [...visited] };
}

describe("preuve P7.4 — la lecture des paramètres de la boutique n'écrit plus", () => {
  let admin: CustomerActor;
  let original: {
    readonly id: string;
    readonly shopName: string;
    readonly shopArea: string | null;
    readonly shopPhone: string | null;
    readonly loyaltyPointValue: number;
    readonly currency: string;
    readonly updatedAt: Date;
  } | null = null;

  /**
   * Restaure la ligne de paramètres **à l'identique** — `updatedAt`
   * compris.
   */
  async function restoreSeedRow(): Promise<void> {
    if (original === null) {
      return;
    }

    await prisma.shopSettings.upsert({
      where: { id: original.id },
      update: {
        shopName: original.shopName,
        shopArea: original.shopArea,
        shopPhone: original.shopPhone,
        loyaltyPointValue: original.loyaltyPointValue,
        currency: original.currency,
        updatedAt: original.updatedAt,
      },
      create: {
        id: original.id,
        shopName: original.shopName,
        shopArea: original.shopArea,
        shopPhone: original.shopPhone,
        loyaltyPointValue: original.loyaltyPointValue,
        currency: original.currency,
        updatedAt: original.updatedAt,
      },
    });
  }

  beforeAll(async () => {
    const adminUser = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });

    if (adminUser === null) {
      throw new Error("utilisateur ADMIN du seed introuvable");
    }

    admin = {
      id: adminUser.id,
      name: adminUser.name,
      capabilities: [
        "checkout",
        "debts",
        "stock",
        "purchases",
        "discounts",
        "cashClose",
        "reports",
        "management",
        "users",
        "settings",
      ],
    };

    const row = await prisma.shopSettings.findUnique({
      where: { id: SHOP_SETTINGS_ID },
    });

    if (row === null) {
      throw new Error("ligne de paramètres du seed introuvable");
    }

    original = {
      id: row.id,
      shopName: row.shopName,
      shopArea: row.shopArea,
      shopPhone: row.shopPhone,
      loyaltyPointValue: row.loyaltyPointValue,
      currency: row.currency,
      updatedAt: row.updatedAt,
    };
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: {
        action: CUSTOMER_AUDIT_ACTIONS.settingsUpdate,
        userId: admin.id,
      },
    });

    await restoreSeedRow();

    await prisma.$disconnect();
  });

  it("(a) la clôture de l'action de téléchargement ne contient aucune écriture Prisma", () => {
    const closure = analyseClosure(OFFLINE_ACTIONS_PATH, "downloadOfflineCatalogAction");

    /*
     * L'analyse doit **traverser** le service des paramètres : sans cela,
     * l'absence d'écriture ne prouverait rien.
     */
    expect(
      closure.visited.some((entry) =>
        entry.includes("src/server/settings/service.ts#getShopSettings"),
      ),
    ).toBe(true);

    expect(closure.writes).toEqual([]);

    /*
     * Le chemin qui écrit reste **écrivant** : l'action de configuration de
     * la boutique reste une action sensible, tracée et inventoriable.
     */
    const writingClosure = analyseClosure(
      SETTINGS_ACTIONS_PATH,
      "updateShopSettingsAction",
    );

    expect(writingClosure.writes.length).toBeGreaterThan(0);
  });

  it("(b) la lecture rend la vue par défaut et ne crée aucune ligne", async () => {
    await prisma.shopSettings.delete({ where: { id: SHOP_SETTINGS_ID } });

    const before = await prisma.shopSettings.count();
    expect(before).toBe(0);

    const view = await getShopSettings();

    expect(view.shopName).toBe("KWAME POS");
    expect(view.shopArea).toBeNull();
    expect(view.shopPhone).toBeNull();
    expect(view.loyaltyPointValue).toBe(1000);
    expect(view.currency).toBe("FCFA");

    expect(view.shopName).toBe(DEFAULT_SHOP_SETTINGS.shopName);
    expect(view.loyaltyPointValue).toBe(DEFAULT_SHOP_SETTINGS.loyaltyPointValue);
    expect(view.currency).toBe(DEFAULT_SHOP_SETTINGS.currency);

    /* La lecture **n'écrit rien** : aucune ligne n'a été créée. */
    expect(await prisma.shopSettings.count()).toBe(before);
  });

  it("(c) l'action de configuration crée la ligne, la trace et le diff complet", async () => {
    const result = await updateShopSettings(admin, {
      shopName: PROOF_SHOP_NAME,
      shopArea: PROOF_SHOP_AREA,
      shopPhone: PROOF_SHOP_PHONE,
      loyaltyPointValue: PROOF_POINT_VALUE,
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeNull();

    const created = await prisma.shopSettings.findUnique({
      where: { id: SHOP_SETTINGS_ID },
    });

    expect(created).not.toBeNull();
    expect(created?.shopName).toBe(PROOF_SHOP_NAME);
    expect(created?.shopArea).toBe(PROOF_SHOP_AREA);
    expect(created?.shopPhone).toBe(PROOF_SHOP_PHONE);
    expect(created?.loyaltyPointValue).toBe(1500);
    expect(created?.currency).toBe("FCFA");

    const entry = await prisma.auditLog.findFirst({
      where: {
        action: CUSTOMER_AUDIT_ACTIONS.settingsUpdate,
        userId: admin.id,
      },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(entry).not.toBeNull();

    const details = JSON.parse(entry?.details ?? "{}") as {
      readonly changedFields?: readonly string[];
      readonly changes?: Readonly<
        Record<string, { readonly from: string | null; readonly to: string | null }>
      >;
    };

    /*
     * La ligne étant **absente**, **tous** les champs sont modifiés : le
     * diff ne porterait sinon aucun changement pour une boutique neuve qui
     * enregistre les valeurs par défaut.
     */
    expect(details.changedFields).toEqual([
      "loyaltyPointValue",
      "shopArea",
      "shopName",
      "shopPhone",
    ]);

    expect(details.changes?.["shopName"]?.from).toBeNull();
    expect(details.changes?.["shopName"]?.to).toBe(PROOF_SHOP_NAME);
    expect(details.changes?.["shopArea"]?.from).toBeNull();
    expect(details.changes?.["shopArea"]?.to).toBe(PROOF_SHOP_AREA);
    expect(details.changes?.["shopPhone"]?.from).toBeNull();
    expect(details.changes?.["shopPhone"]?.to).toBe(PROOF_SHOP_PHONE);
    expect(details.changes?.["loyaltyPointValue"]?.from).toBeNull();
    expect(details.changes?.["loyaltyPointValue"]?.to).toBe("1500");
  });

  it("(d) la base est restituée à l'identique : le seed reste la source", async () => {
    await restoreSeedRow();

    const restored = await prisma.shopSettings.findUnique({
      where: { id: SHOP_SETTINGS_ID },
    });

    expect(restored).not.toBeNull();
    expect(restored?.shopName).toBe(original?.shopName);
    expect(restored?.shopArea).toBe(original?.shopArea);
    expect(restored?.shopPhone).toBe(original?.shopPhone);
    expect(restored?.loyaltyPointValue).toBe(original?.loyaltyPointValue);
    expect(restored?.currency).toBe(original?.currency);
    expect(restored?.updatedAt.toISOString()).toBe(original?.updatedAt.toISOString());

    expect(await prisma.shopSettings.count()).toBe(1);

    /* Le taux de fidélité du seed reste en vigueur : 1 000 FCFA = 1 point. */
    const view = await getShopSettings();
    expect(view.loyaltyPointValue).toBe(1000);

    /*
     * L'écran des paramètres lit les paramètres **par le service** : il ne
     * porte aucun accès direct à la base, et la lecture reste **sans
     * écriture**.
     */
    const page = readFileSync(SETTINGS_PAGE_PATH, "utf8");

    expect(page).toContain("getShopSettings");
    expect(page).not.toContain("prisma.");
  });
});
