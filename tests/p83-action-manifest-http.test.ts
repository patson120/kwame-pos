import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot **`P8.3`** — **audit du manifeste
 * d'actions partagé** — `SEC-01`, `SEC-04`, `SEC-05`, `FCT-105`, `FCT-112`,
 * `FCT-116`, `NFR-03`, `NFR-05`.
 *
 * ## Ce que la preuve démontre
 *
 * Le **manifeste d'actions** est joint au chunk client dès qu'un composant
 * `"use client"` importe un module `"use server"` : le navigateur reçoit
 * alors la **liste des actions** de ce module et peut les **invoquer
 * directement**, sans passer par l'interface.
 *
 * La question que la preuve tranche est donc : **chaque action exposée
 * re-vérifie-t-elle sa session et sa permission côté serveur ?**
 *
 * La preuve répond par **exécution**, sur l'application **réellement
 * servie** (build de production, `npm run start`) :
 *
 * - (a) **sans session** — un appel direct à une action d'**écriture**
 *   (`createProductAction`, dépôt `p2-stock`) est **refusé** (`403`,
 *   `{"error":"unauthorized"}`) et **n'écrit rien** ;
 * - (b) **session sans la permission** — un `CASHIER` (qui porte
 *   `checkout` et `debts`, **pas** `stock`) appelle la **même** action
 *   directement : l'appel est **refusé** (`403`, `{"error":"forbidden"}`) et
 *   **n'écrit rien** ;
 * - (c) **l'action elle-même refuse** — cas **différentiel** : la route
 *   `/admin/users` exige la permission `management` (§16.11) et l'action
 *   `createUserAction` exige, elle, la permission **`users`** (`FCT-112`).
 *   Un `MANAGER` porte `management` mais **pas** `users` : le **middleware
 *   laisse donc passer** l'appel, et c'est **l'action** qui refuse
 *   (`forbidden`). Aucun compte n'est créé ;
 * - (d) **contrôle de (c)** — l'`ADMIN`, qui porte `users`, atteint l'action :
 *   elle répond alors par un refus **métier** (`duplicate-email`), et non
 *   par un refus de permission. Cela prouve que l'action **est** atteinte
 *   dans le cas (c) : le refus `forbidden` de (c) vient bien d'elle, et non
 *   du middleware ;
 * - (e) **lecture protégée** — le rapport d'anomalies (`SEC-04`,
 *   `exportAnomalyReportCsvAction`) est **refusé** sans session, et **aucun**
 *   contenu de rapport ne fuit ;
 * - (f) **action « hors modèle »** — `setLocaleAction` (bascule de langue,
 *   `I18N-02`) est jointe au chunk client par le shell : elle est donc
 *   **invoquable sans session**. La preuve **mesure** son effet réel : le
 *   seul effet est l'écriture d'un **cookie de présentation** pour
 *   l'appelant (`KWAME_LOCALE`), et **aucune** donnée métier n'est touchée.
 *
 * ## Méthode — le **protocole** des Server Actions
 *
 * L'appel est celui du navigateur : `POST` sur la route, en-tête
 * `next-action: <identifiant>`, corps `multipart/form-data` conforme à
 * `encodeReply` de React (pour une action qui reçoit un `FormData`) ou
 * corps JSON (pour une action qui reçoit un scalaire). L'identifiant de
 * l'action est **lu dans le build de production** : il n'existe que là.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P83_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P83_HTTP_PROOF=1 npx vitest run --config tests/vitest.config.ts
 *
 * ## Restauration
 *
 * La preuve **n'écrit rien** dans la base : tous les cas sont des **refus**.
 * Elle vérifie donc, après chaque cas, qu'aucune écriture n'a eu lieu
 * (`npm run db:verify` doit rester à **137/137**).
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P83_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P83_HTTP_PROOF"] === "1";

/** Code PIN de l'`ADMIN` du seed (porte `users`). */
const ADMIN_PIN = "1234";

/** Code PIN du `MANAGER` du seed (porte `management`, **pas** `users`). */
const MANAGER_PIN = "1111";

/** Code PIN du `CASHIER` du seed (porte `checkout`, **pas** `stock`). */
const CASHIER_PIN = "2222";

/** Adresse e-mail **déjà prise** par l'`ADMIN` du seed. */
const TAKEN_EMAIL = "admin@kwame.cm";

/** Nom de la fixture de produit (jamais créé : la preuve n'écrit rien). */
const PRODUCT_NAME = "Preuve P8.3 produit";

/** Nom de la fixture de compte (jamais créé : la preuve n'écrit rien). */
const USER_NAME = "Preuve P8.3 compte";

/** Bundle serveur de la route `/inventory`. */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/** Bundle serveur de la route `/admin/users`. */
const USERS_BUNDLE = ".next/server/app/admin/users/page.js";

/** Bundle serveur de la route `/admin/audit`. */
const AUDIT_BUNDLE = ".next/server/app/(admin)/admin/audit/page.js";

/** Bundle serveur de la route `/pos` (porte le shell et son action de langue). */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/**
 * Client HTTP avec bocal à cookies.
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

      if (index > 0) {
        this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
      }
    }
  }

  /**
   * Rend l'en-tête `Cookie`.
   *
   * @returns L'en-tête.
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
    callbackUrl: `${BASE_URL}/inventory`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

/**
 * Construit un corps `multipart/form-data` conforme au protocole React des
 * Server Actions (`encodeReply`) : les champs du formulaire sont numérotés
 * `1_<nom>`, et l'argument `0` désigne le `FormData` (`["$K1"]`).
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwameproof0083";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="1_${name}"\r\n\r\n${value}\r\n`,
    );
  }

  parts.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="0"\r\n\r\n["$K1"]\r\n`,
  );
  parts.push(`--${boundary}--\r\n`);

  return {
    body: Buffer.from(parts.join(""), "utf8"),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/**
 * Lit l'identifiant d'une Server Action **dans le build de production**.
 *
 * L'identifiant n'existe que dans le build : il est lu au marqueur
 * `.then(<v>=><v>.<action>)`, suivi du dernier identifiant hexadécimal qui
 * le précède. La recherche est **stricte** : l'absence d'identifiant est
 * une **erreur**, jamais une chaîne vide (une comparaison à vide serait
 * toujours vraie).
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur qui porte le manifeste.
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string, bundlePath: string): string {
  const content = readFileSync(resolve(process.cwd(), bundlePath), "utf8");
  const marker = new RegExp(`\\.then\\(([A-Za-z_$][\\w$]*)=>\\1\\.${actionName}\\)`);
  const match = marker.exec(content);

  if (match === null) {
    throw new Error(`action ${actionName} introuvable dans ${bundlePath}`);
  }

  const head = content.slice(0, match.index);
  const idPattern = /(?:"([a-f0-9]{40})"|([a-f0-9]{40})):/g;
  let actionId: string | null = null;
  let found: RegExpExecArray | null = idPattern.exec(head);

  while (found !== null) {
    actionId = found[1] ?? found[2] ?? actionId;
    found = idPattern.exec(head);
  }

  if (actionId === null) {
    throw new Error(`identifiant d'action absent pour ${actionName}`);
  }

  return actionId;
}

/**
 * Appelle une Server Action **directement**, sans passer par l'interface.
 *
 * @param session Session utilisée (vide pour un appel anonyme).
 * @param route Route servie sur laquelle l'action est déclarée.
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur qui porte le manifeste.
 * @param fields Champs du formulaire transmis à l'action.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  route: string,
  actionName: string,
  bundlePath: string,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}${route}`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(actionName, bundlePath),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  return { status: response.status, body: await response.text() };
}

/**
 * Appelle une Server Action qui reçoit un **scalaire** (corps JSON).
 *
 * @param session Session utilisée (vide pour un appel anonyme).
 * @param route Route servie sur laquelle l'action est déclarée.
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur qui porte le manifeste.
 * @param argument Argument transmis à l'action.
 * @returns Le statut, le corps brut et les en-têtes de la réponse.
 */
async function callActionWithScalar(
  session: Session,
  route: string,
  actionName: string,
  bundlePath: string,
  argument: string,
): Promise<{ status: number; body: string; headers: Headers }> {
  const response = await session.fetch(`${BASE_URL}${route}`, {
    method: "POST",
    headers: {
      "content-type": "text/plain;charset=UTF-8",
      "next-action": readActionId(actionName, bundlePath),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body: JSON.stringify([argument]),
  });

  return { status: response.status, body: await response.text(), headers: response.headers };
}

/** Champs du formulaire de création de produit. */
const PRODUCT_FIELDS: Readonly<Record<string, string>> = {
  name: PRODUCT_NAME,
  barcode: "P83-PROOF",
  categoryId: "",
  unit: "PIECE",
  costPrice: "100",
  sellPrice: "150",
  wholesalePrice: "140",
  wholesaleMinQty: "10",
  alertThreshold: "3",
};

/**
 * Champs du formulaire de création de compte.
 *
 * @param email Adresse e-mail saisie.
 * @returns Les champs.
 */
function userFields(email: string): Readonly<Record<string, string>> {
  return {
    name: USER_NAME,
    email,
    phone: "690000083",
    role: "CASHIER",
    language: "FR",
    pin: "4455",
    password: "",
  };
}

describe.skipIf(!enabled)("manifeste d'actions partagé — preuve HTTP (P8.3)", () => {
  it("(a) sans session, un appel direct à une action d'écriture est refusé", async () => {
    const anonymous = new Session();
    const before = await prisma.product.count();

    const response = await callAction(
      anonymous,
      "/inventory",
      "createProductAction",
      INVENTORY_BUNDLE,
      PRODUCT_FIELDS,
    );

    expect(response.status).toBe(403);
    expect(response.body).toContain("unauthorized");

    const after = await prisma.product.count();
    expect(after).toBe(before);
    expect(await prisma.product.count({ where: { name: PRODUCT_NAME } })).toBe(0);
  });

  it("(b) session sans la permission requise, l'appel direct est refusé", async () => {
    const cashier = await login(CASHIER_PIN);
    const before = await prisma.product.count();

    const response = await callAction(
      cashier,
      "/inventory",
      "createProductAction",
      INVENTORY_BUNDLE,
      PRODUCT_FIELDS,
    );

    expect(response.status).toBe(403);
    expect(response.body).toContain("forbidden");

    const after = await prisma.product.count();
    expect(after).toBe(before);
    expect(await prisma.product.count({ where: { name: PRODUCT_NAME } })).toBe(0);
  });

  it("(c) l'action elle-même refuse quand la session passe la route mais pas l'action", async () => {
    const manager = await login(MANAGER_PIN);
    const before = await prisma.user.count();

    const response = await callAction(
      manager,
      "/admin/users",
      "createUserAction",
      USERS_BUNDLE,
      userFields("preuve.p83@kwame.cm"),
    );

    /* Le middleware laisse passer : la route exige `management`, que le
       `MANAGER` porte. Le refus ne peut donc venir que de l'action. */
    expect(response.status).toBe(200);
    expect(response.body).toContain("forbidden");

    const after = await prisma.user.count();
    expect(after).toBe(before);
    expect(
      await prisma.user.count({ where: { email: "preuve.p83@kwame.cm" } }),
    ).toBe(0);
  });

  it("(d) contrôle : l'ADMIN atteint bien l'action (refus métier, pas de permission)", async () => {
    const admin = await login(ADMIN_PIN);
    const before = await prisma.user.count();

    const response = await callAction(
      admin,
      "/admin/users",
      "createUserAction",
      USERS_BUNDLE,
      userFields(TAKEN_EMAIL),
    );

    expect(response.status).toBe(200);
    expect(response.body).toContain("duplicate-email");
    expect(response.body).not.toContain('"forbidden"');

    const after = await prisma.user.count();
    expect(after).toBe(before);
  });

  it("(e) le rapport d'anomalies (SEC-04) est refusé sans session", async () => {
    const anonymous = new Session();

    const response = await callAction(
      anonymous,
      "/admin/audit",
      "exportAnomalyReportCsvAction",
      AUDIT_BUNDLE,
      {},
    );

    expect(response.status).toBe(403);
    expect(response.body).toContain("unauthorized");
    expect(response.body).not.toContain("csv");
  });

  it("(f) la bascule de langue est exposée mais sans effet métier", async () => {
    const anonymous = new Session();

    const products = await prisma.product.count();
    const users = await prisma.user.count();
    const sales = await prisma.sale.count();
    const auditEntries = await prisma.auditLog.count();

    const response = await callActionWithScalar(
      anonymous,
      "/login",
      "setLocaleAction",
      POS_BUNDLE,
      "en",
    );

    /* L'action **s'exécute** : elle n'exige pas de session — c'est le
       comportement « hors modèle » mesuré, et non une faille. */
    expect(response.status).toBe(200);
    expect(response.body).toContain('"locale":"en"');

    /* Le seul effet : le cookie de présentation de l'appelant. */
    const cookies = response.headers.getSetCookie();
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.some((cookie) => cookie.startsWith("KWAME_LOCALE=en"))).toBe(true);
    expect(
      cookies.some(
        (cookie) =>
          !cookie.startsWith("KWAME_LOCALE=") &&
          !cookie.startsWith("authjs.") &&
          !cookie.startsWith("__Secure-authjs."),
      ),
    ).toBe(false);

    /* Aucune donnée métier n'est touchée. */
    expect(await prisma.product.count()).toBe(products);
    expect(await prisma.user.count()).toBe(users);
    expect(await prisma.sale.count()).toBe(sales);
    expect(await prisma.auditLog.count()).toBe(auditEntries);
  });
});
