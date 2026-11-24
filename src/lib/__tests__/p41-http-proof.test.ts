import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTION_LIST } from "@/lib/customers-messages";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.1` — `FCT-701`, `FCT-702`,
 * `FCT-703`, `RG-018`, `RG-029`, `NFR-03`, `SEC-01`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/customers` est **servi** aux profils qui portent la permission
 *   `debts` (`ADMIN`, `MANAGER`, `CASHIER` — §16.11, CDC v2.20), et un
 *   visiteur anonyme est renvoyé vers `/login` ;
 * - (b) le **carnet de dettes** est rendu (clients, statuts 🟢🟡🔴,montants)
 *   et les dettes de **plus de 30 jours** sont **remontées en tête**
 *   (`RG-018`) ;
 * - (c) la **jauge** du plafond consommé est présente et expose sa valeur ;
 * - (d) une **écriture** demandée par un profil **sans** la permission
 *   `management` (le `CASHIER`) est **refusée côté serveur** (`D9`), et
 *   **aucune** ligne n'est écrite en base ;
 * - (e) une écriture par un profil **autorisé** est **acceptée** : le
 *   client créé apparaît dans la liste, puis il est supprimé.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P41_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P41_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p41-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P41_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P41_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du CASHIER du seed (porteur de `debts`, mais pas `management`). */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.1";

/** Téléphone canonique du client de la preuve. */
const PROOF_PHONE = "690000061";

/** Téléphone canonique du client créé par la Server Action. */
const CREATED_PHONE = "690000062";

/**
 * Téléphone de la boutique du **seed** — repère masqué du CDC (`§14.4`),
 * conservé tel quel (`C2`).
 */
const MASKED_SHOP_PHONE = "6XX XXX XXX";

/** Identifiant du client de la preuve. */
let proofCustomerId = "";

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

/**
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Chemin du bundle qui porte l'action.
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string, bundlePath: string): string {
  const bundle = readFileSync(resolve(process.cwd(), bundlePath), "utf8");

  const marker = `.then(e=>e.${actionName})`;
  const index = bundle.indexOf(marker);

  if (index < 0) {
    throw new Error(`action ${actionName} introuvable dans le build`);
  }

  const idPattern = /(?:"([a-f0-9]{40})"|([a-f0-9]{40})):/g;
  let actionId: string | null = null;
  let match: RegExpExecArray | null = idPattern.exec(bundle.slice(0, index));

  while (match !== null) {
    actionId = match[1] ?? match[2] ?? null;
    match = idPattern.exec(bundle.slice(0, index));
  }

  if (actionId === null) {
    throw new Error(`identifiant de l'action ${actionName} introuvable`);
  }

  return actionId;
}

/**
 * Construit un corps `multipart/form-data` conforme au protocole React des
 * Server Actions (`encodeReply`).
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwameproof0041";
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
 * Appelle une Server Action du carnet clients.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param fields Champs du formulaire.
 * @param target Route et bundle qui portent l'action.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  fields: Readonly<Record<string, string>>,
  target: {
    readonly url: string;
    readonly bundlePath: string;
  } = {
    url: "/customers",
    bundlePath: ".next/server/app/(admin)/customers/page.js",
  },
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}${target.url}`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(actionName, target.bundlePath),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  return { status: response.status, body: await response.text() };
}

/**
 * Extrait le **texte visible** d'une page HTML.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

describe.skipIf(!enabled)(
  "carnet clients — preuve HTTP (P4.1)",
  () => {
    beforeAll(async () => {
      const customer = await prisma.customer.create({
        data: {
          name: `${MARKER} — endetté`,
          phone: PROOF_PHONE,
          address: "Bamboushe",
          preferredLang: "FR",
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      proofCustomerId = customer.id;

      await prisma.debt.createMany({
        data: [
          {
            customerId: proofCustomerId,
            totalAmount: new Prisma.Decimal("20000.00"),
            paidAmount: new Prisma.Decimal("0.00"),
            dueDate: new Date("2026-12-20T12:00:00.000Z"),
            status: "PENDING",
          },
          {
            customerId: proofCustomerId,
            totalAmount: new Prisma.Decimal("30000.00"),
            paidAmount: new Prisma.Decimal("0.00"),
            dueDate: new Date("2026-05-01T12:00:00.000Z"),
            status: "PENDING",
          },
        ],
      });
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({
        where: { action: { in: [...CUSTOMER_AUDIT_ACTION_LIST] } },
      });
      await prisma.debt.deleteMany({ where: { customerId: proofCustomerId } });
      await prisma.customer.deleteMany({
        where: { phone: { in: [PROOF_PHONE, CREATED_PHONE] } },
      });
      await prisma.$disconnect();
    });

    it("(a) sert l'écran /customers aux profils porteurs de `debts`", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      expect(response.status).toBe(200);

      const html = await response.text();

      expect(html).toContain("Carnet clients");

      // Le `CASHIER` porte la permission `debts` (§14.4) : il accède au
      // carnet, sans pouvoir écrire le fichier client.
      const cashier = await login(CASHIER_PIN);

      expect((await cashier.fetch(`${BASE_URL}/customers`)).status).toBe(200);

      const anonymous = await fetch(`${BASE_URL}/customers`, {
        redirect: "manual",
      });

      expect([302, 307]).toContain(anonymous.status);
      expect(anonymous.headers.get("location")).toContain("/login");
    });

    it("(b) rend le carnet de dettes et la jauge du plafond", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);
      const html = await response.text();
      const text = visibleText(html);

      // Le client de la preuve et ses dettes sont rendus.
      expect(text).toContain(`${MARKER} — endetté`);

      // La **jauge** est présente : elle expose sa valeur aux technologies
      // d'assistance (`D8`).
      expect(html).toContain('role="progressbar"');
      expect(html).toContain("Part du plafond de crédit consommée");

      // Les montants sont formatés en FCFA (`RG-029`).
      expect(text).toContain("20");
      expect(text).toContain("FCFA");
    });

    it("(c) remonte en tête la dette de plus de 30 jours (RG-018)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);
      const text = visibleText(await response.text());

      const urgent = text.indexOf("Urgente");
      const client = text.indexOf(`${MARKER} — endetté`);

      expect(urgent).toBeGreaterThan(-1);
      expect(client).toBeGreaterThan(-1);
      // La dette urgente est **annoncée avant** le reste du carnet.
      expect(urgent).toBeLessThan(text.lastIndexOf("En cours"));
    });

    it("(d) refuse l'écriture d'un profil sans `management` (D9)", async () => {
      const cashier = await login(CASHIER_PIN);
      const before = await prisma.customer.count();

      const action = await callAction(cashier, "createCustomerAction", {
        name: `${MARKER} — refusé`,
        phone: CREATED_PHONE,
        address: "Akwa",
        preferredLang: "FR",
        creditLimit: "10000",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":false');
      expect(action.body).toContain("forbidden");

      // **Aucune** écriture : le refus est décision du serveur, pas de
      // l'interface.
      expect(await prisma.customer.count()).toBe(before);
      expect(
        await prisma.customer.count({ where: { phone: CREATED_PHONE } }),
      ).toBe(0);
    });

    it("(e) accepte l'écriture d'un profil autorisé et la rend dans la liste", async () => {
      const admin = await login(ADMIN_PIN);

      const action = await callAction(admin, "createCustomerAction", {
        name: `${MARKER} — créé`,
        phone: "+237 6 90 00 00 62",
        address: "Akwa",
        preferredLang: "FR",
        creditLimit: "10000",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      // Le téléphone est stocké **normalisé** (`D3`).
      const created = await prisma.customer.findUnique({
        where: { phone: CREATED_PHONE },
        select: { id: true },
      });

      expect(created).not.toBeNull();

      const page = await admin.fetch(`${BASE_URL}/customers`);
      const text = visibleText(await page.text());

      expect(text).toContain(`${MARKER} — créé`);

      const deleted = await callAction(admin, "deleteCustomerAction", {
        targetId: created?.id ?? "",
      });

      expect(deleted.status).toBe(200);
      expect(deleted.body).toContain('"ok":true');

      expect(
        await prisma.customer.count({ where: { phone: CREATED_PHONE } }),
      ).toBe(0);
    });

    it("(f) sert l'écran /admin/settings aux profils porteurs de `settings`", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/admin/settings`);

      expect(response.status).toBe(200);

      const text = visibleText(await response.text());

      expect(text).toContain("Paramètres de la boutique");
      // La valeur du point de fidélité est **affichée** et **modifiable**
      // (`FCT-702`, `D4`).
      expect(text).toContain("point de fidélité");
      expect(text).toContain("1000");

      // Le `CASHIER` ne porte pas la permission `settings` (§14.4) : la page
      // 403 lui est servie (`FCT-105`).
      const cashier = await login(CASHIER_PIN);

      expect((await cashier.fetch(`${BASE_URL}/admin/settings`)).status).toBe(
        403,
      );

      /*
       * `C2` : les paramètres du **seed** sont **enregistrables**. Le
       * téléphone du seed (`6XX XXX XXX`) est le repère masqué du CDC : il
       * est **accepté** et **conservé tel quel**, et la valeur du point de
       * fidélité reste **modifiable** — sans jamais réécrire les ventes
       * passées (`D4`).
       */
      const before = await prisma.shopSettings.findFirst({
        select: {
          shopName: true,
          shopArea: true,
          shopPhone: true,
          loyaltyPointValue: true,
        },
      });

      try {
        const action = await callAction(
          admin,
          "updateShopSettingsAction",
          {
            shopName: before?.shopName ?? "KWAMÉ POS SUPER-APP",
            shopArea: before?.shopArea ?? "",
            shopPhone: MASKED_SHOP_PHONE,
            loyaltyPointValue: "2000",
          },
          {
            url: "/admin/settings",
            bundlePath: ".next/server/app/(admin)/admin/settings/page.js",
          },
        );

        expect(action.status).toBe(200);
        expect(action.body).toContain('"ok":true');

        const after = await prisma.shopSettings.findFirst({
          select: { shopPhone: true, loyaltyPointValue: true },
        });

        // Le repère masqué est **conservé tel quel** ; la valeur du point de
        // fidélité est **modifiée**.
        expect(after?.shopPhone).toBe(MASKED_SHOP_PHONE);
        expect(after?.loyaltyPointValue).toBe(2000);
      } finally {
        // Les paramètres d'origine sont restitués : la preuve ne laisse
        // aucune trace.
        await prisma.shopSettings.updateMany({
          data: {
            shopName: before?.shopName ?? "KWAMÉ POS SUPER-APP",
            shopArea: before?.shopArea ?? null,
            shopPhone: before?.shopPhone ?? null,
            loyaltyPointValue: before?.loyaltyPointValue ?? 1000,
          },
        });
      }
    });
  },
);
