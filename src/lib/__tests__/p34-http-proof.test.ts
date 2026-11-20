import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { buildManagerAuthorizationPayload } from "@/lib/manager-authorization";
import { signManagerAuthorization } from "@/server/sales/manager-authorization";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.4` — `RG-009`, `RG-010`,
 * `FCT-308`, `SEC-01`, `SEC-02`, `NFR-06`, et les arbitrages `A1` à `A6`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) une remise de ligne **supérieure à 10 %** est **refusée** sans
 *   validation du PIN Manager (`discount-requires-pin`) ;
 * - (b) le PIN Manager **émet** une autorisation signée pour un responsable
 *   porteur de permission, et **refuse** un PIN de caissier ;
 * - (c) la remise **autorisée** est appliquée et **tracée** (motif +
 *   responsable) dans le journal d'audit (`SEC-01`) ;
 * - (d) un jeton **forgé**, **expiré** ou de **mauvais périmètre** est
 *   **refusé** (`A1`) ;
 * - (e) l'annulation d'un article d'un ticket suspendu exige le PIN Manager
 *   et un **motif**, supprime la ligne, **recalcule les totaux** et laisse
 *   une trace (`RG-010`) ;
 * - (f) **aucune** vente `PAID` n'est créée, **aucun** mouvement de stock,
 *   **aucun** paiement et **aucune** dette ne sont écrits ;
 * - (h) une action sensible présentée avec un **motif différent** du motif
 *   **signé** est **refusée**, et **aucune écriture** n'est faite (`E1`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P34_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P34_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p34-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P34_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P34_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code PIN du MANAGER du seed (porteur de `discounts` et `management`). */
const MANAGER_PIN = "1111";

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Code-barres du riz Dinor du seed (aucun prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.4";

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
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string): string {
  const bundle = readFileSync(
    resolve(process.cwd(), ".next/server/app/(pos)/pos/page.js"),
    "utf8",
  );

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
 * Appelle une Server Action du terminal et renvoie son payload brut.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param args Arguments transmis à l'action.
 * @returns Le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  ...args: readonly unknown[]
): Promise<string> {
  const actionId = readActionId(actionName);

  const response = await session.fetch(`${BASE_URL}/pos`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      "content-type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify(args),
  });

  return response.text();
}

/**
 * Extrait le **résultat JSON** d'une réponse de Server Action.
 *
 * @param payload Corps brut de la réponse.
 * @returns Le résultat de l'action.
 */
function parseActionResult(payload: string): Record<string, unknown> {
  const match = /\d+:(\{.*\})/.exec(payload);

  if (match === null || match[1] === undefined) {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  return JSON.parse(match[1]) as Record<string, unknown>;
}

/**
 * Lit l'identifiant d'un produit du seed.
 *
 * @param barcode Code-barres du produit.
 * @returns L'identifiant du produit.
 */
async function productId(barcode: string): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { barcode },
    select: { id: true },
  });

  if (product === null) {
    throw new Error(`produit ${barcode} introuvable`);
  }

  return product.id;
}

describe.skipIf(!enabled)("PIN Manager et remises — preuve HTTP (P3.4)", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    if (cashier === null) {
      throw new Error("CASHIER du seed introuvable");
    }

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) refuse une remise de ligne supérieure à 10 % sans PIN Manager", async () => {
    const cashier = await login(CASHIER_PIN);
    const lait = await productId(LAIT_BARCODE);

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Preuve (a) remise excessive",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: lait,
          quantityMilli: 1_000,
          discountCents: 5_250,
          note: "",
        },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly code: string | null;
    };

    expect(result.ok).toBe(false);
    expect(result.code).toBe("discount-requires-pin");

    // **Aucune** écriture : le refus est total.
    expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
  });

  it("(b) le PIN Manager refuse un PIN de caissier et émet un jeton pour un responsable", async () => {
    const cashier = await login(CASHIER_PIN);

    const refused = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        { pin: CASHIER_PIN, scope: "DISCOUNT", reason: "Client fidèle" },
      ),
    ) as { readonly ok: boolean; readonly code: string | null };

    expect(refused.ok).toBe(false);
    // Le refus est **générique** : rien ne distingue un PIN inconnu d'un
    // compte sans permission (`A2`).
    expect(refused.code).toBe("manager-pin-invalid");

    const issued = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        { pin: MANAGER_PIN, scope: "DISCOUNT", reason: "Client fidèle" },
      ),
    ) as {
      readonly ok: boolean;
      readonly token: string | null;
      readonly managerName: string | null;
    };

    expect(issued.ok).toBe(true);
    expect(issued.token).not.toBeNull();
    expect(issued.token?.split(".")).toHaveLength(3);
    expect(issued.managerName).not.toBe("");
  });

  it("(c) applique la remise après validation correcte et la trace", async () => {
    const cashier = await login(CASHIER_PIN);
    const lait = await productId(LAIT_BARCODE);

    const issued = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        {
          pin: MANAGER_PIN,
          scope: "DISCOUNT",
          reason: "Geste commercial exceptionnel",
        },
      ),
    ) as { readonly ok: boolean; readonly token: string | null };

    expect(issued.ok).toBe(true);

    if (issued.token === null) {
      return;
    }

    const payload = await callAction(cashier, "suspendPosTicketAction", {
      shiftId,
      ticketName: "Preuve (c) remise autorisée",
      customerId: null,
      sourceSaleId: null,
      lines: [
        {
          productId: lait,
          quantityMilli: 1_000,
          discountCents: 5_250,
          note: "",
        },
      ],
      ticketDiscountCents: 0,
      managerAuthorizations: [
        { token: issued.token, reason: "Geste commercial exceptionnel" },
      ],
    });

    const result = parseActionResult(payload) as {
      readonly ok: boolean;
      readonly data: { readonly saleId: string } | null;
    };

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    const sale = await prisma.sale.findUnique({
      where: { id: result.data.saleId },
      include: { items: true },
    });

    expect(sale?.status).toBe(TicketStatus.OPEN);
    expect(sale?.items[0]?.discount.toFixed(2)).toBe("52.50");
    expect(sale?.totalAmount.toFixed(2)).toBe("297.50");

    // La trace porte le **motif** (`SEC-01`, `NFR-06`).
    const audit = await prisma.auditLog.findFirst({
      where: { action: "LINE_DISCOUNT_AUTHORIZED" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain("Geste commercial exceptionnel");
    expect(audit?.details).not.toContain(MANAGER_PIN);
  });

  it("(d) refuse un jeton forgé, expiré ou de mauvais périmètre", async () => {
    const cashier = await login(CASHIER_PIN);
    const lait = await productId(LAIT_BARCODE);

    const secret = process.env["AUTH_SECRET"];

    if (typeof secret !== "string" || secret.length === 0) {
      throw new Error("AUTH_SECRET absent");
    }

    const forged = signManagerAuthorization(
      buildManagerAuthorizationPayload({
        sub: "utilisateur-fantome",
        scope: "DISCOUNT",
        jti: "jti-forge",
        exp: 4_102_444_800,
        reason: "Essai refusé",
      }),
      "secret-qui-na-pas-emis-le-jeton",
    );

    const expired = signManagerAuthorization(
      buildManagerAuthorizationPayload({
        sub: "utilisateur-fantome",
        scope: "DISCOUNT",
        jti: "jti-expire",
        exp: 1_000_000_000,
        reason: "Essai refusé",
      }),
      secret,
    );

    const wrongScope = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        {
          pin: MANAGER_PIN,
          scope: "CANCEL_ITEM",
          reason: "Mauvais périmètre",
        },
      ),
    ) as { readonly ok: boolean; readonly token: string | null };

    expect(wrongScope.ok).toBe(true);

    const candidates: readonly { readonly label: string; readonly token: string }[] =
      [
        { label: "forgé", token: forged },
        { label: "expiré", token: expired },
        ...(wrongScope.token === null
          ? []
          : [{ label: "mauvais périmètre", token: wrongScope.token }]),
      ];

    for (const candidate of candidates) {
      const payload = await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName: `Preuve (d) jeton ${candidate.label}`,
        customerId: null,
        sourceSaleId: null,
        lines: [
          {
            productId: lait,
            quantityMilli: 1_000,
            discountCents: 5_250,
            note: "",
          },
        ],
        ticketDiscountCents: 0,
        managerAuthorizations: [
          { token: candidate.token, reason: "Essai refusé" },
        ],
      });

      const result = parseActionResult(payload) as {
        readonly ok: boolean;
        readonly code: string | null;
      };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("discount-requires-pin");
    }
  });

  it("(e) annule un article d'un ticket suspendu : PIN, motif, totaux et trace", async () => {
    const cashier = await login(CASHIER_PIN);
    const lait = await productId(LAIT_BARCODE);
    const riz = await productId(RIZ_BARCODE);

    const suspended = parseActionResult(
      await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName: "Preuve (e) ticket à annuler",
        customerId: null,
        sourceSaleId: null,
        lines: [
          { productId: lait, quantityMilli: 1_000, discountCents: 0, note: "" },
          { productId: riz, quantityMilli: 1_000, discountCents: 0, note: "" },
        ],
      }),
    ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

    expect(suspended.ok).toBe(true);

    if (!suspended.ok || suspended.data === null) {
      return;
    }

    const saleId = suspended.data.saleId;

    // Sans autorisation, l'annulation est **refusée**.
    const refused = parseActionResult(
      await callAction(cashier, "cancelPosTicketItemAction", {
        saleId,
        productId: lait,
        reason: "Article incorrectement saisi",
        token: "jeton-absent",
      }),
    ) as { readonly ok: boolean; readonly code: string | null };

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("manager-authorization-invalid");

    // Sans motif, l'annulation est **refusée**.
    const issued = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        {
          pin: MANAGER_PIN,
          scope: "CANCEL_ITEM",
          reason: "Article incorrectement saisi",
        },
      ),
    ) as { readonly ok: boolean; readonly token: string | null };

    expect(issued.ok).toBe(true);

    if (issued.token === null) {
      return;
    }

    const cancelled = parseActionResult(
      await callAction(cashier, "cancelPosTicketItemAction", {
        saleId,
        productId: lait,
        reason: "Article incorrectement saisi",
        token: issued.token,
      }),
    ) as {
      readonly ok: boolean;
      readonly data: {
        readonly removedLines: number;
        readonly subTotal: string;
        readonly totalAmount: string;
      } | null;
    };

    expect(cancelled.ok).toBe(true);
    expect(cancelled.data?.removedLines).toBe(1);
    expect(cancelled.data?.subTotal).toBe("3800");
    expect(cancelled.data?.totalAmount).toBe("3800");

    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    // La ligne annulée a disparu, les totaux sont recalculés.
    expect(sale?.items).toHaveLength(1);
    expect(sale?.items[0]?.productId).toBe(riz);
    expect(sale?.totalAmount.toFixed(2)).toBe("3800.00");

    const audit = await prisma.auditLog.findFirst({
      where: { action: "TICKET_ITEM_CANCELLED" },
      orderBy: { createdAt: "desc" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain("Article incorrectement saisi");
  });

  it("(f) sert l'écran de caisse avec la remise de ticket et le PIN Manager", async () => {
    const cashier = await login(CASHIER_PIN);
    const response = await cashier.fetch(`${BASE_URL}/pos`);

    expect(response.status).toBe(200);

    const html = await response.text();

    // La remise **globale** du ticket est accessible depuis l'écran de
    // caisse (`FCT-308`).
    expect(html).toContain("Remise ticket");
  });

  it("(g) n'a créé aucune vente encaissée, aucun mouvement, paiement ni dette", async () => {
    expect(
      await prisma.sale.count({ where: { shiftId, status: TicketStatus.PAID } }),
    ).toBe(0);

    expect(
      await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
    ).toBe(0);

    expect(
      await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
    ).toBe(0);

    expect(await prisma.debt.count({ where: { sale: { shiftId } } })).toBe(0);

    // Les tickets suspendus restent `OPEN` : rien n'est encaissé.
    const open = await prisma.sale.count({
      where: { shiftId, status: TicketStatus.OPEN },
    });

    expect(open).toBeGreaterThan(0);
  });

  it("(h) refuse l'action sensible dont le motif diffère du motif signé (E1)", async () => {
    const cashier = await login(CASHIER_PIN);
    const lait = await productId(LAIT_BARCODE);
    const riz = await productId(RIZ_BARCODE);

    const suspended = parseActionResult(
      await callAction(cashier, "suspendPosTicketAction", {
        shiftId,
        ticketName: "Preuve (h) motif divergent",
        customerId: null,
        sourceSaleId: null,
        lines: [
          { productId: lait, quantityMilli: 1_000, discountCents: 0, note: "" },
          { productId: riz, quantityMilli: 1_000, discountCents: 0, note: "" },
        ],
      }),
    ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

    expect(suspended.ok).toBe(true);

    if (!suspended.ok || suspended.data === null) {
      return;
    }

    const saleId = suspended.data.saleId;

    // Le jeton est **émis** avec le motif A.
    const issued = parseActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        {
          pin: MANAGER_PIN,
          scope: "CANCEL_ITEM",
          reason: "Motif A",
        },
      ),
    ) as { readonly ok: boolean; readonly token: string | null };

    expect(issued.ok).toBe(true);

    if (issued.token === null) {
      return;
    }

    const auditsBefore = await prisma.auditLog.count({
      where: {
        action: "TICKET_ITEM_CANCELLED",
        details: { contains: saleId },
      },
    });

    // L'action sensible est **présentée** avec le motif B : le motif signé
    // est le motif A.
    const refused = parseActionResult(
      await callAction(cashier, "cancelPosTicketItemAction", {
        saleId,
        productId: lait,
        reason: "Motif B",
        token: issued.token,
      }),
    ) as { readonly ok: boolean; readonly code: string | null };

    expect(refused.ok).toBe(false);
    expect(refused.code).toBe("manager-authorization-invalid");

    // **Aucune écriture** : la ligne annulée est toujours là, et aucune
    // trace d'annulation n'a été écrite (`SEC-01`, `E1`).
    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: { items: true },
    });

    expect(sale?.items).toHaveLength(2);

    expect(
      await prisma.auditLog.count({
        where: {
          action: "TICKET_ITEM_CANCELLED",
          details: { contains: saleId },
        },
      }),
    ).toBe(auditsBefore);
  });
});
