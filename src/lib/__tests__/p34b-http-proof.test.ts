import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma, TicketStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { buildManagerAuthorizationPayload } from "@/lib/manager-authorization";
import { signManagerAuthorization } from "@/server/sales/manager-authorization";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.4 bis` — `RG-008` (dernière
 * clause), `FCT-309`, `SEC-01`, `SEC-02`, et les arbitrages `B1` à `B6`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) le retour au prix de détail est **refusé** sans validation du PIN
 *   Manager (`detail-price-requires-pin`), et **aucune écriture** n'est
 *   faite ;
 * - (b) le PIN Manager émet un jeton de portée `DETAIL_PRICE` **lié à la
 *   ligne**, et le serveur l'accepte ;
 * - (c) la suspension **enregistre** la ligne au prix de détail, avec
 *   l'indicateur « prix de gros » **cohérent** (`isWholesale = false`), et
 *   laisse la trace `LINE_DETAIL_PRICE_AUTHORIZED` (`SEC-01`) ;
 * - (d) un jeton **rejoué**, **d'une autre portée** ou **expiré** est
 *   **refusé** : la ligne est re-tarifiée au prix de gros automatique, sans
 *   plantage ;
 * - (e) un **changement de quantité** après l'autorisation **annule** la
 *   dérogation : le prix de gros automatique revient ;
 * - (f) **aucune** vente `PAID`, **aucun** mouvement de stock et **aucun**
 *   paiement ne sont écrits.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P34B_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P34B_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p34b-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P34B_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P34B_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code PIN du MANAGER du seed (porteur de `discounts` et `management`). */
const MANAGER_PIN = "1111";

/** Code-barres du lait Nido du seed (prix de gros dès 10 boîtes). */
const LAIT_BARCODE = "6134001234503";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.4 bis";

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

describe.skipIf(!enabled)(
  "retour au prix de détail autorisé — preuve HTTP (P3.4 bis)",
  () => {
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

    it("(a) refuse le retour au prix de détail sans PIN Manager, et n'écrit rien", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);

      const refusals = await prisma.sale.count({ where: { shiftId } });
      const audits = await prisma.auditLog.count({
        where: { details: { contains: shiftId } },
      });

      const result = parseActionResult(
        await callAction(cashier, "authorizePosLineDetailPriceAction", {
          productId: lait,
          quantityMilli: 10_000,
          reason: "Accord commercial",
          token: null,
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("detail-price-requires-pin");

      // **Aucune** écriture : le refus est total.
      expect(await prisma.sale.count({ where: { shiftId } })).toBe(refusals);
      expect(
        await prisma.auditLog.count({ where: { details: { contains: shiftId } } }),
      ).toBe(audits);
    });

    it("(b) émet un jeton DETAIL_PRICE lié à la ligne et l'accepte", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);
      const reason = "Accord commercial exceptionnel";

      const issued = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DETAIL_PRICE",
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(issued.ok).toBe(true);
      expect(issued.token).not.toBeNull();

      if (issued.token === null) {
        return;
      }

      const authorized = parseActionResult(
        await callAction(cashier, "authorizePosLineDetailPriceAction", {
          productId: lait,
          quantityMilli: 10_000,
          reason,
          token: issued.token,
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly detailUnitPriceCents: number;
          readonly wholesaleUnitPriceCents: number | null;
          readonly managerName: string;
        } | null;
      };

      expect(authorized.ok).toBe(true);
      expect(authorized.data?.detailUnitPriceCents).toBe(35_000);
      expect(authorized.data?.wholesaleUnitPriceCents).toBe(32_000);
      expect(authorized.data?.managerName).not.toBe("");
    });

    it("(c) enregistre la ligne au prix de détail et la trace (RG-008, SEC-01)", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);
      const reason = "Accord commercial exceptionnel";

      const issued = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DETAIL_PRICE",
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(issued.ok).toBe(true);

      if (issued.token === null) {
        return;
      }

      const suspended = parseActionResult(
        await callAction(cashier, "suspendPosTicketAction", {
          shiftId,
          ticketName: "Preuve (c) dérogation autorisée",
          customerId: null,
          sourceSaleId: null,
          lines: [
            {
              productId: lait,
              quantityMilli: 10_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: { token: issued.token, reason },
            },
          ],
        }),
      ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

      expect(suspended.ok).toBe(true);

      if (!suspended.ok || suspended.data === null) {
        return;
      }

      const sale = await prisma.sale.findUnique({
        where: { id: suspended.data.saleId },
        include: { items: true },
      });

      // La ligne est enregistrée au **prix de détail**, et l'indicateur
      // figé reste **cohérent** avec le prix appliqué.
      expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("350.00");
      expect(sale?.items[0]?.isWholesale).toBe(false);
      expect(sale?.totalAmount.toFixed(2)).toBe("3500.00");

      const audit = await prisma.auditLog.findFirst({
        where: {
          action: "LINE_DETAIL_PRICE_AUTHORIZED",
          details: { contains: suspended.data.saleId },
        },
        orderBy: { createdAt: "desc" },
      });

      expect(audit).not.toBeNull();
      expect(audit?.details).toContain(reason);
      expect(audit?.details).not.toContain(MANAGER_PIN);
    });

    it("(d) refuse un jeton rejoué, d'une autre portée ou expiré", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);
      const reason = "Essai refusé";

      const secret = process.env["AUTH_SECRET"];

      if (typeof secret !== "string" || secret.length === 0) {
        throw new Error("AUTH_SECRET absent");
      }

      const expired = signManagerAuthorization(
        buildManagerAuthorizationPayload({
          sub: "utilisateur-fantome",
          scope: "DETAIL_PRICE",
          jti: "jti-expire",
          exp: 1_000_000_000,
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
        secret,
      );

      const wrongScope = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DISCOUNT",
          reason,
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(wrongScope.ok).toBe(true);

      const candidates: readonly { readonly label: string; readonly token: string }[] =
        [
          { label: "expiré", token: expired },
          ...(wrongScope.token === null
            ? []
            : [{ label: "mauvais périmètre", token: wrongScope.token }]),
        ];

      for (const candidate of candidates) {
        const refused = parseActionResult(
          await callAction(cashier, "authorizePosLineDetailPriceAction", {
            productId: lait,
            quantityMilli: 10_000,
            reason,
            token: candidate.token,
          }),
        ) as { readonly ok: boolean; readonly code: string | null };

        expect(refused.ok).toBe(false);
        expect(refused.code).toBe("detail-price-authorization-invalid");
      }

      /*
       * Un jeton **rejoué** : la suspension qui a consommé le jeton ne peut
       * plus l'utiliser — la ligne est re-tarifiée au prix de gros.
       */
      const issued = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DETAIL_PRICE",
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(issued.ok).toBe(true);

      if (issued.token === null) {
        return;
      }

      const first = parseActionResult(
        await callAction(cashier, "suspendPosTicketAction", {
          shiftId,
          ticketName: "Preuve (d) rejeu — premier usage",
          customerId: null,
          sourceSaleId: null,
          lines: [
            {
              productId: lait,
              quantityMilli: 10_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: { token: issued.token, reason },
            },
          ],
        }),
      ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

      expect(first.ok).toBe(true);

      const second = parseActionResult(
        await callAction(cashier, "suspendPosTicketAction", {
          shiftId,
          ticketName: "Preuve (d) rejeu — second usage",
          customerId: null,
          sourceSaleId: null,
          lines: [
            {
              productId: lait,
              quantityMilli: 10_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: { token: issued.token, reason },
            },
          ],
        }),
      ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

      expect(second.ok).toBe(true);

      if (!second.ok || second.data === null) {
        return;
      }

      const sale = await prisma.sale.findUnique({
        where: { id: second.data.saleId },
        include: { items: true },
      });

      expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
      expect(sale?.items[0]?.isWholesale).toBe(true);
    });

    it("(e) annule la dérogation après un changement de quantité (RG-008)", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);
      const reason = "Quantité modifiée après validation";

      const issued = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DETAIL_PRICE",
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(issued.ok).toBe(true);

      if (issued.token === null) {
        return;
      }

      const suspended = parseActionResult(
        await callAction(cashier, "suspendPosTicketAction", {
          shiftId,
          ticketName: "Preuve (e) quantité modifiée",
          customerId: null,
          sourceSaleId: null,
          lines: [
            {
              productId: lait,
              quantityMilli: 12_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: { token: issued.token, reason },
            },
          ],
        }),
      ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

      expect(suspended.ok).toBe(true);

      if (!suspended.ok || suspended.data === null) {
        return;
      }

      const sale = await prisma.sale.findUnique({
        where: { id: suspended.data.saleId },
        include: { items: true },
      });

      // Le prix de gros automatique **revient**.
      expect(sale?.items[0]?.unitPrice.toFixed(2)).toBe("320.00");
      expect(sale?.items[0]?.isWholesale).toBe(true);
    });

    it("(f) n'a créé aucune vente encaissée, aucun mouvement, aucun paiement", async () => {
      expect(
        await prisma.sale.count({ where: { shiftId, status: TicketStatus.PAID } }),
      ).toBe(0);

      expect(
        await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
      ).toBe(0);

      expect(
        await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
      ).toBe(0);
    });

    it("(g) fige l'indicateur de dérogation et le restitue à la reprise", async () => {
      const cashier = await login(CASHIER_PIN);
      const lait = await productId(LAIT_BARCODE);
      const reason = "Accord commercial exceptionnel";

      const issued = parseActionResult(
        await callAction(cashier, "requestPosManagerAuthorizationAction", {
          pin: MANAGER_PIN,
          scope: "DETAIL_PRICE",
          reason,
          line: { productId: lait, quantityMilli: 10_000 },
        }),
      ) as { readonly ok: boolean; readonly token: string | null };

      expect(issued.ok).toBe(true);

      if (issued.token === null) {
        return;
      }

      const suspended = parseActionResult(
        await callAction(cashier, "suspendPosTicketAction", {
          shiftId,
          ticketName: "Preuve (g) dérogation figée",
          customerId: null,
          sourceSaleId: null,
          lines: [
            {
              productId: lait,
              quantityMilli: 10_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: { token: issued.token, reason },
            },
          ],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: { readonly saleId: string; readonly lines: readonly { readonly isDetailPriceAuthorized?: boolean }[] } | null;
      };

      expect(suspended.ok).toBe(true);

      if (!suspended.ok || suspended.data === null) {
        return;
      }

      // L'aperçu de la suspension porte le badge de la dérogation.
      expect(suspended.data.lines[0]?.isDetailPriceAuthorized).toBe(true);

      // L'indicateur est **figé en base** (`CDC v2.13`).
      const sale = await prisma.sale.findUnique({
        where: { id: suspended.data.saleId },
        include: { items: true },
      });

      expect(sale?.items[0]?.detailPriceAuthorized).toBe(true);
      expect(sale?.items[0]?.isWholesale).toBe(false);

      // La **reprise** restitue la dérogation : la ligne reste identifiable,
      // et le responsable est nommé.
      const resumed = parseActionResult(
        await callAction(cashier, "resumePosTicketAction", suspended.data.saleId),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly lines: readonly {
            readonly isDetailPriceAuthorized?: boolean;
            readonly detailPriceManagerName?: string | null;
            readonly isWholesale: boolean;
          }[];
        } | null;
      };

      expect(resumed.ok).toBe(true);
      expect(resumed.data?.lines[0]?.isDetailPriceAuthorized).toBe(true);
      expect(resumed.data?.lines[0]?.isWholesale).toBe(false);
      expect(resumed.data?.lines[0]?.detailPriceManagerName).not.toBe("");
      expect(resumed.data?.lines[0]?.detailPriceManagerName).not.toBeNull();

      // La liste « Tickets (N) » expose le même indicateur figé.
      const list = await callAction(cashier, "listPosTicketsAction", shiftId);

      expect(list).toContain('"isDetailPriceAuthorized":true');
    });
  },
);
