import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Preuve de la **frontière serveur → client** de l'écran `/customers` —
 * `AN-P6.2BIS-1`, `FCT-707`, `NFR-03`.
 *
 * ## Le défaut que ce fichier empêche
 *
 * Un **composant serveur** ne peut pas transmettre une **fonction
 * ordinaire** à un **composant client** : React refuse de franchir la
 * frontière avec une fonction (*Event handlers cannot be passed to Client
 * Component props*) et rend le composant client **en erreur** — l'écran est
 * alors cassé, même si la réponse HTTP est `200`.
 *
 * Le `/customers` était précisément dans ce cas : la page passait
 * `onExportBook={() => exportCustomerCsvAction(new FormData())}` et
 * `onExportDebts={() => exportCustomerDebtsCsvAction(new FormData())}`.
 *
 * Ce qui est **légal**, en revanche, c'est de transmettre la **référence**
 * d'une **Server Action** : elle est sérialisable, React l'accepte, et
 * l'action s'exécute côté serveur. Le `FormData` que l'action attend est
 * alors construit **dans le composant client**, au moment du clic.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | La page `/customers` ne passe à `CustomerBookActions` que des **références** — aucune prop n'est construite par une **arrow function** |
 * | (b) | Les références transmises sont bien des **Server Actions** (module `"use server"`) |
 * | (c) | Le composant client construit lui-même le `FormData` attendu par les actions d'export |
 * | (d) | Le composant client **n'importe aucun** module `"use server"` (`AN-P6.2BIS-1`) |
 * | (e) | **Aucune** page serveur de l'application ne passe une fonction ordinaire à un composant client (le défaut est isolé) |
 *
 * ## La preuve d'exécution
 *
 * Un second bloc, **opt-in**, interroge l'application **réellement servie** :
 * il vérifie que `/customers` répond `200` **et** que le corps rendu ne
 * porte pas la trace de l'erreur RSC. Il ne s'exécute que si le serveur
 * tourne et si `P4_RSC_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P4_RSC_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p4-customers-rsc-boundary.test.ts
 */

/** Racine du dépôt. */
const ROOT = process.cwd();

/** Page serveur du carnet clients. */
const PAGE_PATH = join(ROOT, "src", "app", "(admin)", "customers", "page.tsx");

/** Composant client des gestes CSV et impression du carnet clients. */
const COMPONENT_PATH = join(
  ROOT,
  "src",
  "components",
  "customers",
  "customer-book-actions.tsx",
);

/** Module `"use server"` qui porte les actions du carnet clients. */
const ACTIONS_MODULE_PATH = join(
  ROOT,
  "src",
  "server",
  "customers",
  "actions.ts",
);

/** Actions que la page doit transmettre **par référence**. */
const EXPECTED_ACTION_PROPS: readonly (readonly [string, string])[] = [
  ["onExportBook", "exportCustomerCsvAction"],
  ["onExportDebts", "exportCustomerDebtsCsvAction"],
  ["onAnalyse", "analyseCustomerCsvAction"],
  ["onApply", "applyCustomerCsvAction"],
];

/** URL de base de l'application servie (preuve d'exécution). */
const BASE_URL = process.env["P4_RSC_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** La preuve d'exécution est **opt-in**. */
const enabled = process.env["P4_RSC_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/**
 * Lit un fichier du dépôt.
 *
 * @param path Chemin absolu du fichier.
 * @returns Le contenu du fichier.
 */
function read(path: string): string {
  return readFileSync(path, "utf8");
}

/**
 * Extrait le bloc JSX d'un composant, de sa balise ouvrante à sa balise
 * fermante.
 *
 * @param source Texte source.
 * @param tagName Nom du composant.
 * @returns Le bloc JSX, ou `null` si le composant est absent.
 */
function extractJsxBlock(source: string, tagName: string): string | null {
  const start = source.indexOf(`<${tagName}`);

  if (start === -1) {
    return null;
  }

  const end = source.indexOf(">", start);

  if (end === -1) {
    return null;
  }

  return source.slice(start, end + 1);
}

/**
 * Extrait les **props** d'un bloc JSX, avec leur valeur brute.
 *
 * Les accolades sont **équilibrées** : la valeur d'une prop peut contenir
 * des littéraux d'objet (`{item => ({ … })}`), que la lecture naïve
 * tronquerait.
 *
 * @param block Bloc JSX.
 * @returns Les props, dans l'ordre du bloc.
 */
function extractProps(block: string): ReadonlyMap<string, string> {
  const props = new Map<string, string>();
  const pattern = /([A-Za-z][A-Za-z0-9]*)=\{/g;
  let match = pattern.exec(block);

  while (match !== null) {
    const name = match[1];
    const start = match.index + match[0].length;

    if (name !== undefined) {
      let depth = 1;
      let cursor = start;

      while (cursor < block.length && depth > 0) {
        const character = block[cursor];

        if (character === "{") {
          depth += 1;
        } else if (character === "}") {
          depth -= 1;
        }

        cursor += 1;
      }

      const value = block.slice(start, cursor - 1).trim();

      props.set(name, value);

      pattern.lastIndex = cursor;
    }

    match = pattern.exec(block);
  }

  return props;
}

/**
 * Indique si une valeur de prop est une **fonction ordinaire** (arrow
 * function ou déclaration de fonction).
 *
 * Seule l'**expression de tête** de la valeur est examinée : un appel de
 * tableau (`items.map((item) => …)`) est **évalué par le serveur** et
 * produit des données ordinaires — il ne franchit pas la frontière.
 *
 * @param value Valeur brute de la prop.
 * @returns `true` si la valeur construit une fonction.
 */
function isOrdinaryFunction(value: string): boolean {
  if (/^(async\s+)?function\b/.test(value)) {
    return true;
  }

  if (/^async\s*\(\s*[^)]*\)\s*=>/.test(value)) {
    return true;
  }

  if (/^\(\s*[^)]*\)\s*=>/.test(value)) {
    return true;
  }

  return /^[A-Za-z_$][A-Za-z0-9_$]*\s*=>/.test(value);
}

/**
 * Résout un spécificateur d'import du dépôt vers un fichier.
 *
 * @param specifier Spécificateur (`@/…` ou relatif à `src`).
 * @returns Le chemin absolu du fichier, ou `null` s'il n'est pas résolu.
 */
function resolveSpecifier(specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? join(ROOT, "src", specifier.slice(2))
    : join(ROOT, "src", specifier);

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
 * Liste les fichiers `.tsx` d'un répertoire, récursivement.
 *
 * @param directory Répertoire à parcourir.
 * @returns Les chemins absolus des fichiers trouvés.
 */
function listTsxFiles(directory: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...listTsxFiles(path));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".tsx")) {
      files.push(path);
    }
  }

  return files;
}

/**
 * Extrait les imports d'un module, en distinguant les imports de **type**.
 *
 * @param source Texte source.
 * @returns Les imports, avec leur caractère « type-only ».
 */
function extractImports(
  source: string,
): ReadonlyMap<string, boolean> {
  const imports = new Map<string, boolean>();
  const pattern = /^import\s+(type\s+)?([\s\S]*?)\s+from\s+"([^"]+)";/gm;
  let match = pattern.exec(source);

  while (match !== null) {
    const typeOnly = match[1] !== undefined;
    const specifier = match[3];

    if (specifier !== undefined) {
      imports.set(specifier, typeOnly);
    }

    match = pattern.exec(source);
  }

  return imports;
}

describe("frontière serveur → client de `/customers` — AN-P6.2BIS-1, FCT-707", () => {
  it("(a) ne passe que des références d'action, jamais une fonction ordinaire", () => {
    const source = read(PAGE_PATH);
    const block = extractJsxBlock(source, "CustomerBookActions");

    expect(block).not.toBeNull();

    if (block === null) {
      return;
    }

    const props = extractProps(block);

    for (const [name, expected] of EXPECTED_ACTION_PROPS) {
      const value = props.get(name);

      expect(value).toBe(expected);
      expect(isOrdinaryFunction(value ?? "")).toBe(false);
    }

    /* La prop d'autorisation reste une valeur simple, jamais une fonction. */
    expect(props.get("canImport")).toBe("canManage");
  });

  it("(b) transmet bien des Server Actions (module « use server »)", () => {
    const actions = read(ACTIONS_MODULE_PATH);

    expect(actions.startsWith('"use server"')).toBe(true);

    const source = read(PAGE_PATH);

    for (const [, action] of EXPECTED_ACTION_PROPS) {
      expect(source).toContain(action);
    }
  });

  it("(c) construit le FormData dans le composant client", () => {
    const source = read(COMPONENT_PATH);

    /* Les props sont typées sur la signature réelle des actions. */
    expect(source).toContain(
      "readonly onExportBook: (formData: FormData) => Promise<CsvExportResult>;",
    );
    expect(source).toContain(
      "readonly onExportDebts: (formData: FormData) => Promise<CsvExportResult>;",
    );

    /* Le `FormData` est construit ici, et non dans la page. */
    expect(source).toContain("onExport={() => onExportBook(new FormData())}");
    expect(source).toContain("onExport={() => onExportDebts(new FormData())}");
  });

  it("(d) n'importe aucun module « use server » (AN-P6.2BIS-1)", () => {
    const source = read(COMPONENT_PATH);
    const violations: string[] = [];

    for (const [specifier, typeOnly] of extractImports(source)) {
      if (typeOnly) {
        continue;
      }

      const path = resolveSpecifier(specifier);

      if (path === null) {
        continue;
      }

      if (read(path).startsWith('"use server"')) {
        violations.push(specifier);
      }
    }

    expect(violations).toEqual([]);
  });

  it("(e) ne laisse aucune page serveur passer une fonction ordinaire", () => {
    const violations: string[] = [];

    for (const path of listTsxFiles(join(ROOT, "src", "app"))) {
      const source = read(path);

      /* Les composants clients sont hors périmètre : leurs gestionnaires
       * d'événements sont légitimes. */
      if (source.startsWith('"use client"')) {
        continue;
      }

      for (const [name, value] of extractProps(source)) {
        if (isOrdinaryFunction(value)) {
          violations.push(`${path} — ${name}={${value}}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

/**
 * Client HTTP avec bocal à cookies (preuve d'exécution).
 */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /**
   * Enregistre les cookies d'une réponse.
   *
   * @param response Réponse reçue.
   */
  private store(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0] ?? "";
      const index = pair.indexOf("=");

      if (index <= 0) {
        continue;
      }

      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);

      if (value === "") {
        this.cookies.delete(name);
        continue;
      }

      this.cookies.set(name, value);
    }
  }

  /**
   * Construit l'en-tête `cookie` de la session.
   *
   * @returns L'en-tête `cookie`.
   */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /**
   * Effectue une requête HTTP avec le bocal à cookies.
   *
   * @param url URL demandée.
   * @param options Options de la requête.
   * @returns La réponse.
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);
    headers.set("cookie", this.header());

    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      headers,
    });

    this.store(response);

    return response;
  }
}

/**
 * Se connecte avec un code PIN.
 *
 * @param pin Code PIN de l'utilisateur du seed.
 * @returns La session authentifiée.
 */
async function login(pin: string): Promise<Session> {
  const session = new Session();

  const csrfResponse = await session.fetch(`${BASE_URL}/api/auth/csrf`);
  const payload = (await csrfResponse.json()) as { csrfToken?: string };

  if (typeof payload.csrfToken !== "string") {
    throw new Error("jeton CSRF absent");
  }

  const body = new URLSearchParams({
    csrfToken: payload.csrfToken,
    flow: "pin",
    pin,
    callbackUrl: `${BASE_URL}/customers`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

describe.skipIf(!enabled)(
  "exécution — `/customers` se rend sans erreur RSC",
  () => {
    it(
      "répond 200 et ne porte aucune trace de l'erreur de frontière",
      async () => {
        const session = await login(ADMIN_PIN);
        const response = await session.fetch(`${BASE_URL}/customers`);
        const body = await response.text();

        expect(response.status).toBe(200);

        /* La trace de l'erreur RSC ne doit plus figurer dans le rendu. */
        expect(body).not.toContain("Event handlers cannot be passed");
        expect(body).not.toContain("onExportBook={function");

        /* L'écran est bien rendu : les gestes CSV du carnet sont présents. */
        expect(body).toContain("/customers/print");
      },
      60_000,
    );
  },
);
