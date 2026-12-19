import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ALLOWED_METHODS,
  MAX_REQUEST_BODY_BYTES,
  isBodyTooLarge,
  isDisallowedMethod,
} from "@/lib/access-protocol";

/**
 * Contrat de la **surface d'attaque locale** — sous-lot `P7.5`, `SEC-01`,
 * `NFR-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * La restriction de méthode du middleware (`src/middleware.ts`) ne peut
 * être justifiée que si **aucune** route de l'application n'implémente les
 * verbes refusés. Ce fichier apporte les **sept** preuves **statiques** que
 * le lot exige :
 *
 * - **(a)** les **deux bornes** sont **cohérentes** : la borne de
 *   **réception** (middleware, `Content-Length`) est **strictement
 *   supérieure** à la borne de **traitement** (`next.config.mjs`,
 *   `experimental.serverActions.bodySizeLimit`) — l'ordre des deux refus
 *   est donc exact : le middleware arrête le corps **avant** sa lecture, le
 *   framework arrête le traitement **après** ;
 * - **(b)** la borne de traitement laisse une **marge large** sur le pire
 *   cas légitime **mesuré** (un panier de 120 lignes, chaque ligne portant
 *   la note la plus longue que l'interface autorise) : le POS n'est pas
 *   cassé par la borne (`D2`) ;
 * - **(c)** les verbes que l'application **n'implémente pas** sont refusés,
 *   et ceux qu'elle **implémente** (`GET`, `HEAD`, `POST`, `OPTIONS`) ne le
 *   sont **jamais** : la navigation et les Server Actions sont **inchangées**
 *   (`D5`) ;
 * - **(d)** la borne de réception est appliquée **au seuil exact** : une
 *   requête de la taille exacte passe, une requête d'un octet de plus est
 *   refusée **avant** lecture.
 * - **(e)** l'en-tête `Allow` du refus `405` est conforme à la RFC 9110.
 * - **(f)** **aucun** route handler du dépôt n'expose `PUT`, `PATCH` ou
 *   `DELETE` : le refus `405` ne peut donc rien casser.
 * - **(g)** les points d'entrée **Auth.js** (`/api/auth/**`) ne sont **plus**
 *   exclus du middleware : ce point d'entrée est **non authentifié**, et
 *   `next@16.4.6` ne borne **aucun** corps de route handler — il doit donc
 *   subir, lui aussi, les refus de surface.

 *
 * Les preuves **HTTP** correspondantes (refus réel, absence d'effet de bord,
 * vente qui aboutit) sont dans `src/lib/__tests__/p75-local-surface.test.ts`
 * (opt-in `P75_HTTP_PROOF=1`).
 */

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../..");

/** Configuration Next.js du dépôt. */
const NEXT_CONFIG_PATH = join(ROOT, "next.config.mjs");

/** Dossier des écrans de l'application (`src/app`). */
const APP_DIR = join(ROOT, "src/app");

/** Middleware de l'application (`src/middleware.ts`). */
const MIDDLEWARE_PATH = join(ROOT, "src/middleware.ts");

/**
 * Multiplicateurs de taille acceptés par la notation de Next.js.
 *
 * `next@16.4.6` convertit la valeur par
 * `require("next/dist/compiled/bytes").parse(...)` — mesuré :
 * `parse("256kb")` → **262 144** octets. Le multiplicateur est un exposant
 * en base 2.
 */
const SIZE_MULTIPLIERS: Readonly<Record<string, number>> = {
  b: 1,
  kb: 1024,
  mb: 1024 * 1024,
  gb: 1024 * 1024 * 1024,
};

/**
 * Convertit une taille écrite en octets.
 *
 * @param value Valeur brute (ex. `"256kb"`).
 * @returns La taille en octets.
 */
function parseSizeLimit(value: string): number {
  const match = /^(\d+)(b|kb|mb|gb)$/i.exec(value.trim());

  if (match === null) {
    throw new Error(`taille illisible : ${value}`);
  }

  const amount = Number.parseInt(match[1] ?? "", 10);
  const multiplier = SIZE_MULTIPLIERS[(match[2] ?? "").toLowerCase()];

  if (multiplier === undefined) {
    throw new Error(`multiplicateur inconnu : ${value}`);
  }

  return amount * multiplier;
}

/**
 * Relit la borne de traitement déclarée dans `next.config.mjs`.
 *
 * La valeur peut y être écrite **en ligne** (`bodySizeLimit: "256kb"`) ou
 * **par une constante** (`bodySizeLimit: SERVER_ACTIONS_BODY_SIZE_LIMIT`) :
 * les deux formes sont reconnues, et la constante est résolue.
 *
 * @returns La taille en octets.
 */
function readConfiguredBodySizeLimit(): number {
  const source = readFileSync(NEXT_CONFIG_PATH, "utf8");

  const inline = /bodySizeLimit:\s*"([^"]+)"/.exec(source);

  if (inline !== null) {
    return parseSizeLimit(inline[1] ?? "");
  }

  const reference = /bodySizeLimit:\s*([A-Za-z_$][A-Za-z0-9_$]*)/.exec(source);

  if (reference === null) {
    throw new Error("borne de corps des Server Actions introuvable");
  }

  const constant = new RegExp(
    `const\\s+${reference[1] ?? ""}\\s*=\\s*"([^"]+)"`,
  ).exec(source);

  if (constant === null) {
    throw new Error(`borne de corps des Server Actions illisible : ${reference[1] ?? ""}`);
  }

  return parseSizeLimit(constant[1] ?? "");
}

/**
 * Liste les fichiers d'un dossier, **récursivement**.
 *
 * @param directory Dossier à parcourir.
 * @returns Les chemins absolus des fichiers trouvés.
 */
function listFiles(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }

  const files: string[] = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      files.push(...listFiles(path));
      continue;
    }

    files.push(path);
  }

  return files;
}

/**
 * Relève les verbes HTTP **exportés** par un route handler.
 *
 * Trois formes sont reconnues : `export async function PUT(…)`,
 * `export function POST(…)` et `export const { GET, POST } = handlers`.
 *
 * @param source Source du route handler.
 * @returns Les verbes exportés.
 */
function readExportedMethods(source: string): string[] {
  const methods = new Set<string>();

  const functionPattern =
    /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;

  for (const match of source.matchAll(functionPattern)) {
    methods.add(match[1] ?? "");
  }

  const constPattern =
    /export\s+const\s*\{([^}]*)\}\s*=/g;

  for (const match of source.matchAll(constPattern)) {
    for (const name of (match[1] ?? "").split(",")) {
      const verb = name.trim();

      if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(verb)) {
        methods.add(verb);
      }
    }
  }

  return [...methods].sort();
}

describe("surface d'attaque locale — contrat statique (P7.5)", () => {
  it("(a) aligne la borne de réception du middleware sur celle de traitement", () => {
    const configured = readConfiguredBodySizeLimit();

    // La borne de **traitement** est celle du framework.
    expect(configured).toBe(262_144);

    // La borne de **réception** est celle du middleware.
    expect(MAX_REQUEST_BODY_BYTES).toBe(1_048_576);

    // L'ordre est **exact** : le middleware arrête le corps **avant** sa
    // lecture (sur `Content-Length`), le framework arrête le traitement
    // **après** lecture. Une borne de réception **inférieure** à celle de
    // traitement rendrait la seconde inatteignable.
    expect(MAX_REQUEST_BODY_BYTES).toBeGreaterThan(configured);
  });

  it("(b) laisse une marge large sur le pire cas légitime mesuré", () => {
    const configured = readConfiguredBodySizeLimit();

    /*
     * Pire cas légitime **mesuré** (voir `next.config.mjs`) : un panier de
     * 120 lignes, chaque ligne portant la note la plus longue que
     * l'interface autorise (`TICKET_MAX_NOTE_LENGTH` = 240 caractères).
     */
    const worstLegitimateBody = 43_814;

    expect(worstLegitimateBody).toBeLessThan(configured);

    // La marge doit rester **large** : une borne trop basse casserait une
    // vente en boutique (`D2`).
    expect(configured / worstLegitimateBody).toBeGreaterThan(3);
  });

  it("(c) refuse les verbes que l'application n'implémente pas", () => {
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      expect(isDisallowedMethod(method)).toBe(true);
    }

    // Les verbes réellement implémentés ne sont **jamais** refusés.
    for (const method of ["GET", "HEAD", "POST", "OPTIONS"]) {
      expect(isDisallowedMethod(method)).toBe(false);
    }
  });

  it("(d) borne la réception du corps, au seuil exact", () => {
    // Exactement à la borne : la requête **passe** (elle est refusée plus
    // loin, par la borne de traitement du framework).
    expect(isBodyTooLarge(String(MAX_REQUEST_BODY_BYTES))).toBe(false);

    // Un octet de plus : la requête est refusée **avant** lecture.
    expect(isBodyTooLarge(String(MAX_REQUEST_BODY_BYTES + 1))).toBe(true);

    // Un corps absent ou en transfert par morceaux : la borne ne peut pas
    // s'appliquer — c'est le risque résiduel assumé.
    expect(isBodyTooLarge(null)).toBe(false);
    expect(isBodyTooLarge("0")).toBe(false);
  });

  it("(e) publie un en-tête Allow conforme à la RFC 9110", () => {
    // Liste de méthodes séparées par des virgules : chaque élément est un
    // token (RFC 9110 §5.6.1).
    expect(ALLOWED_METHODS).toBe("GET, HEAD, POST");

    for (const token of ALLOWED_METHODS.split(",")) {
      expect(token.trim()).toMatch(/^[A-Z]+$/);
    }
  });

  it("(f) n'expose aucun route handler PUT, PATCH ou DELETE", () => {
    const routeHandlers = listFiles(APP_DIR).filter((path) =>
      path.endsWith("/route.ts"),
    );

    // Le dépôt en contient **au moins** un : la preuve ne doit pas passer
    // par défaut, faute de route à examiner.
    expect(routeHandlers.length).toBeGreaterThan(0);

    for (const routeHandler of routeHandlers) {
      const source = readFileSync(routeHandler, "utf8");
      const methods = readExportedMethods(source);

      expect(methods).not.toContain("PUT");
      expect(methods).not.toContain("PATCH");
      expect(methods).not.toContain("DELETE");
    }
  });

  it("(g) fait traverser les points d'entrée Auth.js par le middleware", () => {
    const source = readFileSync(MIDDLEWARE_PATH, "utf8");
    const matcher = /matcher:\s*\[([\s\S]*?)\]/.exec(source);

    // Le matcher est trouvé : la preuve ne doit pas passer par défaut, faute
    // de lecture.
    expect(matcher).not.toBeNull();

    const patterns = matcher?.[1] ?? "";

    // Le matcher est bien celui attendu — la preuve ne doit pas passer par
    // défaut, sur un motif vide.
    expect(patterns).toContain("_next/static");
    expect(patterns).toContain("swe-worker");

    /*
     * `/api/auth/**` ne doit **plus** être exclu : ce point d'entrée est
     * **non authentifié**, et `next@16.4.6` ne borne **aucun** corps de
     * route handler. Il doit donc subir les refus de surface du middleware
     * (405 sur les verbes non implémentés, 413 sur un corps volumineux).
     */
    expect(patterns).not.toContain("api/auth");
  });
});
