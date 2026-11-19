import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.5` — `FCT-201`…`FCT-205`,
 * `RG-020`…`RG-024`, `SEC-03`, `AD-09`, `AD-10`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la route `/pos/shift` est servie **200** à un porteur de `cashClose` ;
 * - (b) la route `/pos/shift` est **refusée** (403) à un profil sans
 *   `cashClose` — le `CASHIER` de référence ne la porte pas (§14.4) ;
 * - (c) la route `/reports/shifts` est servie **200** à un porteur de
 *   `reports`, et **refusée** sinon ;
 * - (d) le **HTML** de l'écran de clôture — et le payload RSC qu'il contient —
 *   ne comporte **aucune occurrence** de `expectedCash` ni de
 *   `cashDifference` : le caissier ne voit pas le montant attendu (`RG-021`) ;
 * - (e) le **payload de la Server Action de clôture** ne comporte, lui non
 *   plus, aucune occurrence de `expectedCash` ni de `cashDifference` ;
 * - (f) le Rapport Z affiche les **7 blocs** du CDC §13.3.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P35_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P35_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p35-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P35_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P35_HTTP_PROOF"] === "1";

/** Code PIN du MANAGER du seed (porteur de `cashClose` et `reports`). */
const MANAGER_PIN = "1111";

/** Code PIN du CASHIER du seed (ni `cashClose` ni `reports`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.5";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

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
        this.cookies.set(
          pair.slice(0, index).trim(),
          pair.slice(index + 1).trim(),
        );
      }
    }
  }

  /**
   * Construit l'en-tête `Cookie`.
   *
   * @returns L'en-tête.
   */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /**
   * Effectue une requête HTTP avec le bocal de cookies.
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
    callbackUrl: `${BASE_URL}/pos`,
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
 * Lit l'identifiant de la Server Action de clôture dans le **build**.
 *
 * Le build de production associe chaque Server Action à un identifiant
 * (`server-reference-manifest.json`) ; l'identifiant de l'action de clôture
 * est lu dans le bundle serveur de la page `/pos/shift`, qui mappe les
 * identifiants aux actions exportées.
 *
 * @returns L'identifiant de `closeShiftBlindAction`.
 */
function readCloseActionId(): string {
  const bundle = readFileSync(
    resolve(process.cwd(), ".next/server/app/(pos)/pos/shift/page.js"),
    "utf8",
  );

  const explicit =
    /["']?([a-f0-9]{40})["']?:\(\)=>[^;]{0,160}?closeShiftBlindAction/.exec(bundle);

  if (explicit !== null && explicit[1] !== undefined) {
    return explicit[1];
  }

  const index = bundle.indexOf("closeShiftBlindAction");

  if (index < 0) {
    throw new Error("action de clôture introuvable dans le build");
  }

  const before = bundle.slice(0, index);
  const candidates = before.match(/"([a-f0-9]{40})"/g) ?? [];
  const last = candidates[candidates.length - 1];

  if (last === undefined) {
    throw new Error("identifiant de l'action de clôture introuvable");
  }

  return last.replace(/"/g, "");
}

/**
 * Appelle la Server Action de clôture **à l'aveugle** et renvoie son payload.
 *
 * Le corps de la requête est encodé comme le fait le client React : le
 * formulaire est transported dans un corps `multipart/form-data`, la
 * référence de l'action dans le champ `0` (`["$K1"]`).
 *
 * @param session Session authentifiée du manager.
 * @param values Champs du formulaire de clôture.
 * @returns Le corps brut de la réponse de l'action.
 */
async function callCloseAction(
  session: Session,
  values: Readonly<Record<string, string>>,
): Promise<string> {
  const actionId = readCloseActionId();
  const form = new FormData();

  /*
   * L'ordre des champs est **significant** : le corps de la réponse
   * (`0`) doit être lu **après** les entrées du formulaire, faute de quoi le
   * `FormData` transmis à l'action arrive vide. C'est le format produit par
   * le client React (`encodeReply`).
   */
  for (const [key, value] of Object.entries(values)) {
    form.set(`1_${key}`, value);
  }

  form.set("0", '["$K1"]');

  const response = await session.fetch(`${BASE_URL}/pos/shift`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      Accept: "text/x-component",
    },
    body: form,
  });

  return response.text();
}

describe.skipIf(!enabled)("caisse — preuve HTTP (P3.5)", () => {
  beforeAll(async () => {
    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true },
    });

    if (manager === null) {
      throw new Error("MANAGER du seed introuvable");
    }

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: manager.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    await prisma.register.update({
      where: { id: registerId },
      data: { isOpen: true },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) sert l'écran de caisse à un porteur de `cashClose`", async () => {
    const manager = await login(MANAGER_PIN);
    const response = await manager.fetch(
      `${BASE_URL}/pos/shift?register=${registerId}`,
    );

    expect(response.status).toBe(200);

    const html = await response.text();

    // Le pavé tactile du fond de caisse et les coupures rapides (`FCT-201`).
    expect(html).toContain("Pavé tactile de saisie du montant");
    expect(html).toContain("Coupures rapides");
    // Le shift de preuve est ouvert : l'écran affiche la clôture (`FCT-203`).
    expect(html).toContain("Clôture à l'aveugle");
  });

  it("(b) refuse l'écran de caisse à un profil sans `cashClose`", async () => {
    const cashier = await login(CASHIER_PIN);
    const response = await cashier.fetch(`${BASE_URL}/pos/shift`);

    expect(response.status).toBe(403);
  });

  it("(c) sert l'historique des shifts à un porteur de `reports` et le refuse sinon", async () => {
    const manager = await login(MANAGER_PIN);
    const allowed = await manager.fetch(`${BASE_URL}/reports/shifts`);

    expect(allowed.status).toBe(200);
    expect(await allowed.text()).toContain("Historique des shifts");

    const cashier = await login(CASHIER_PIN);
    const refused = await cashier.fetch(`${BASE_URL}/reports/shifts`);

    expect(refused.status).toBe(403);
  });

  it("(d) ne livre ni montant attendu ni écart dans le HTML de clôture", async () => {
    const manager = await login(MANAGER_PIN);
    const html = await (
      await manager.fetch(`${BASE_URL}/pos/shift?register=${registerId}`)
    ).text();

    // Le montant compté est saisi, le montant attendu n'est pas calculé ni
    // transmis (`RG-021`, `AD-10`).
    expect(html).not.toContain("expectedCash");
    expect(html).not.toContain("cashDifference");
  });

  it("(e) ne livre ni montant attendu ni écart dans le payload de l'action", async () => {
    const manager = await login(MANAGER_PIN);
    const payload = await callCloseAction(manager, {
      shiftId,
      counted: "10000",
      note: "Clôture de preuve HTTP P3.5",
    });

    expect(payload).not.toContain("expectedCash");
    expect(payload).not.toContain("cashDifference");

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { closedAt: true, expectedCash: true },
    });

    // La clôture a bien eu lieu côté serveur.
    expect(shift?.closedAt).not.toBeNull();
    expect(shift?.expectedCash?.toString()).toBe("10000");
  });

  it("(f) affiche les 7 blocs du Rapport Z", async () => {
    const manager = await login(MANAGER_PIN);
    const response = await manager.fetch(`${BASE_URL}/reports/shifts/${shiftId}`);

    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain("1. Identité");
    expect(html).toContain("2. Chiffre d&#x27;affaires");
    expect(html).toContain("3. Encaissements par mode");
    expect(html).toContain("4. Caisse");
    expect(html).toContain("5. Mouvements de caisse");
    expect(html).toContain("6. Dettes du shift");
    expect(html).toContain("7. Alertes");
  });
});
