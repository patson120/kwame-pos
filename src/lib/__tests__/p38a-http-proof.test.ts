import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.8a` — `FCT-406` (volet
 * validation), `FCT-310`, `RG-001`, `RG-020`, `RG-025`, `RG-026`, `SEC-01`,
 * `NFR-03`, et les arbitrages `A1` à `A14`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/pos` sert l'écran de **validation de vente** et le sélecteur de
 *   client optionnel ;
 * - (b) une vente **cash** simple est encaissée : numéro `REC-`, date de
 *   vente, ligne de paiement, mouvement `SALE_OUT` et trace d'audit ;
 * - (c) une vente **split** cash + MoMo incrémente le **flottant MoMo**, et
 *   les espèces du tiroir **ne** reçoivent **pas** la part MoMo (`RG-025`) ;
 * - (d) une vente à **crédit** ouvre une **dette** et ne rapporte **rien** au
 *   tiroir ni aux flottants (`RG-019`, `A6`) ;
 * - (e) le **client optionnel** est absent puis présent : les points de
 *   fidélité sont alors crédités (`FCT-310`, `A7`) ;
 * - (f) une **remise de ticket** et le **prix de gros** sont persistés
 *   (`FCT-308`, `RG-008`) ;
 * - (g) un **stock insuffisant** annule la vente **entièrement** : aucune
 *   vente, aucun paiement, aucune dette, aucun mouvement de stock (`A13`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P38A_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P38A_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p38a-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P38A_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P38A_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.8a";

/** Nom du produit vendu par la preuve. */
const ARTICLE_NAME = "Article de preuve HTTP P3.8a";

/** Nom du produit vendu au prix de gros. */
const WHOLESALE_NAME = "Article de gros de preuve HTTP P3.8a";

/** Nom du produit dont le stock est insuffisant. */
const SHORT_NAME = "Article en rupture de preuve HTTP P3.8a";

/** Prix de vente du produit principal, en centimes (3 800 FCFA). */
const PRICE_CENTS = 380_000;

/** Prix de gros du produit de gros, en centimes (1 050 FCFA). */
const WHOLESALE_PRICE_CENTS = 105_000;

/** Seuil de bascule du prix de gros, en milli-unités. */
const WHOLESALE_MIN_QTY_MILLI = 12_000;

/** Téléphone du client de la preuve (unique au §12). */
const PROOF_CUSTOMER_PHONE = "690000038";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du produit principal. */
let articleId = "";

/** Identifiant du produit vendu au prix de gros. */
let wholesaleId = "";

/** Identifiant du produit en rupture de stock. */
let shortId = "";

/** Identifiant du client de la preuve. */
let customerId = "";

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
 * Échéance valide, calculée **à partir du jour du serveur**.
 *
 * @returns La date d'échéance au format `AAAA-MM-JJ`.
 */
function dueDate(): string {
  const date = new Date(Date.now() + 30 * 86_400_000);
  const year = date.getFullYear().toString().padStart(4, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");

  return `${year}-${month}-${day}`;
}

describe.skipIf(!enabled)(
  "Validation de vente — preuve HTTP (P3.8a)",
  () => {
    beforeAll(async () => {
      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (cashier === null) {
        throw new Error("CASHIER du seed introuvable");
      }

      const category = await prisma.category.findFirst({
        select: { id: true },
      });

      if (category === null) {
        throw new Error("catégorie du seed introuvable");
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

      const article = await prisma.product.create({
        data: {
          name: ARTICLE_NAME,
          barcode: "6999900010001",
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("3200.00"),
          sellPrice: new Prisma.Decimal("3800.00"),
          currentStock: 20,
          batches: {
            create: {
              batchNumber: "LOT-P38A-HTTP-1",
              quantity: 20,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      articleId = article.id;

      const wholesale = await prisma.product.create({
        data: {
          name: WHOLESALE_NAME,
          barcode: "6999900010002",
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("900.00"),
          sellPrice: new Prisma.Decimal("1100.00"),
          wholesalePrice: new Prisma.Decimal("1050.00"),
          wholesaleMinQty: 12,
          currentStock: 30,
          batches: {
            create: {
              batchNumber: "LOT-P38A-HTTP-2",
              quantity: 30,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      wholesaleId = wholesale.id;

      const short = await prisma.product.create({
        data: {
          name: SHORT_NAME,
          barcode: "6999900010003",
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("500.00"),
          sellPrice: new Prisma.Decimal("1000.00"),
          currentStock: 1,
          batches: {
            create: {
              batchNumber: "LOT-P38A-HTTP-3",
              quantity: 1,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      shortId = short.id;

      const customer = await prisma.customer.create({
        data: {
          name: "Client de preuve HTTP P3.8a",
          phone: PROOF_CUSTOMER_PHONE,
          creditLimit: new Prisma.Decimal("100000.00"),
          loyaltyPoints: 4,
        },
        select: { id: true },
      });

      customerId = customer.id;
    });

    afterAll(async () => {
      await prisma.debt.deleteMany({ where: { customerId } });
      await prisma.customer.deleteMany({ where: { id: customerId } });
      await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
      await prisma.stockMovement.deleteMany({
        where: { productId: { in: [articleId, wholesaleId, shortId] } },
      });
      await prisma.sale.deleteMany({ where: { shiftId } });
      await prisma.product.deleteMany({
        where: { id: { in: [articleId, wholesaleId, shortId] } },
      });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });
      await prisma.$disconnect();
    });

    it("(a) sert l'écran de validation de vente et le client optionnel", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // Le bouton de **validation** (`FCT-406`) et le sélecteur de **client
      // optionnel** (`FCT-310`) sont servis par l'écran de caisse.
      expect(html).toContain("Valider la vente");
      expect(html).toContain("Client (optionnel)");
      expect(html).toContain("Points de fidélité");
    });

    it("(b) encaisse une vente cash simple (RG-001, A3, A4)", async () => {
      const cashier = await login(CASHIER_PIN);

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly data: {
          readonly saleId: string;
          readonly invoiceNo: string;
          readonly soldAt: string;
          readonly totalAmount: string;
          readonly paymentMethod: string;
          readonly loyaltyPointsEarned: number;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // Le numéro de **reçu** est attribué à la vente (`A3`) et la date de
      // **vente** est renseignée (`A4`, `CDC v2.11`).
      expect(result.data.invoiceNo).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
      expect(result.data.soldAt).not.toBe("");
      expect(result.data.totalAmount).toBe("3800.00");
      expect(result.data.paymentMethod).toBe("CASH");

      /*
       * La vente est **sans client** : elle ne crédite **aucun** point, et
       * n'en porte donc **aucun** (`A7`).
       */
      expect(result.data.loyaltyPointsEarned).toBe(0);

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: {
          status: true,
          soldAt: true,
          customerId: true,
          loyaltyPointsEarned: true,
          items: { select: { unitPrice: true, unitCost: true } },
          payments: { select: { method: true, amount: true } },
          stockMovements: { select: { type: true, quantity: true } },
        },
      });

      expect(written.status).toBe("PAID");
      expect(written.soldAt).not.toBeNull();
      expect(written.customerId).toBeNull();
      expect(written.loyaltyPointsEarned).toBe(0);
      expect(written.items[0]?.unitPrice.toFixed(2)).toBe("3800.00");
      expect(written.items[0]?.unitCost.toFixed(2)).toBe("3200.00");
      expect(written.payments[0]?.method).toBe("CASH");
      expect(written.payments[0]?.amount.toFixed(2)).toBe("3800.00");
      expect(written.stockMovements[0]?.type).toBe("SALE_OUT");
      expect(written.stockMovements[0]?.quantity).toBe(-1);

      const audit = await prisma.auditLog.findFirst({
        where: {
          action: "SALE_VALIDATED",
          details: { contains: result.data.saleId },
        },
        select: { details: true },
      });

      expect(audit).not.toBeNull();

      // La trace porte la **même** valeur : aucun point « gagné » fantôme.
      const details = JSON.parse(audit?.details ?? "{}") as Record<
        string,
        unknown
      >;

      expect(details["loyaltyPointsEarned"]).toBe(0);
      expect(details["customerId"]).toBeNull();
    });

    it("(c) incrémente le flottant MoMo et laisse les espèces du tiroir (RG-025)", async () => {
      const cashier = await login(CASHIER_PIN);

      const before = await prisma.shift.findUniqueOrThrow({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [
            { method: "CASH", amountCents: 200_000 },
            { method: "MOMO", amountCents: 180_000, reference: "MP-P38A-HTTP" },
          ],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly saleId: string;
          readonly paymentMethod: string;
          readonly amountTendered: string;
          readonly changeGiven: string;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.paymentMethod).toBe("SPLIT");
      expect(result.data.amountTendered).toBe("2000.00");
      expect(result.data.changeGiven).toBe("0.00");

      const after = await prisma.shift.findUniqueOrThrow({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      // Le **flottant MoMo** est incrémenté de la part MoMo…
      expect(after.momoFloat.minus(before.momoFloat).toFixed(2)).toBe(
        "1800.00",
      );

      // …et le **flottant Orange Money** ne bouge pas.
      expect(after.orangeFloat.minus(before.orangeFloat).toFixed(2)).toBe(
        "0.00",
      );

      /*
       * Les **espèces du tiroir** ne reçoivent que la part espèces : le
       * total de la vente est atteint par les deux modes, mais le tiroir ne
       * reçoit que les 2 000 FCFA remis en espèces.
       */
      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: {
          amountTendered: true,
          changeGiven: true,
          payments: { select: { method: true, amount: true } },
        },
      });

      const cash = written.payments
        .filter((payment) => payment.method === "CASH")
        .reduce((total, payment) => total + Number(payment.amount.toString()), 0);

      expect(cash).toBe(2000);
      expect(written.amountTendered.minus(written.changeGiven).toFixed(2)).toBe(
        "2000.00",
      );
    });

    it("(d) ouvre la dette de crédit sans rien rapporter à la caisse ni produire de fidélité (A6, A7, RG-019)", async () => {
      const cashier = await login(CASHIER_PIN);

      const before = await prisma.shift.findUniqueOrThrow({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      const pointsBefore = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CREDIT", amountCents: PRICE_CENTS }],
          credit: { customerId: null, dueDate: dueDate() },
          managerAuthorizations: [],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      // Le crédit **sans client** est refusé (`RG-016`).
      expect(result.ok).toBe(false);
      expect(result.code).toBe("credit-customer-required");

      const credited = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CREDIT", amountCents: PRICE_CENTS }],
          credit: { customerId, dueDate: dueDate() },
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly saleId: string;
          readonly paymentMethod: string;
          readonly amountTendered: string;
          readonly loyaltyPointsEarned: number;
          readonly debt: { readonly amount: string } | null;
        } | null;
      };

      expect(credited.ok).toBe(true);

      if (!credited.ok || credited.data === null) {
        return;
      }

      expect(credited.data.paymentMethod).toBe("CREDIT");
      expect(credited.data.amountTendered).toBe("0.00");
      expect(credited.data.debt?.amount).toBe("3800.00");

      /*
       * La fidélité ne se gagne que sur l'argent **encaissé** : une vente
       * **100 % créditée** n'encaisse rien, elle ne produit donc **aucun**
       * point (`A7`).
       */
      expect(credited.data.loyaltyPointsEarned).toBe(0);

      const debt = await prisma.debt.findUniqueOrThrow({
        where: { saleId: credited.data.saleId },
        select: { status: true, totalAmount: true },
      });

      expect(debt.status).toBe("PENDING");
      expect(debt.totalAmount.toFixed(2)).toBe("3800.00");

      const after = await prisma.shift.findUniqueOrThrow({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      // Le crédit ne touche **aucun** flottant (`RG-019`).
      expect(after.momoFloat.minus(before.momoFloat).toFixed(2)).toBe("0.00");
      expect(after.orangeFloat.minus(before.orangeFloat).toFixed(2)).toBe(
        "0.00",
      );

      // La vente ne porte **aucun** point, et n'en crédite aucun.
      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: credited.data.saleId },
        select: { loyaltyPointsEarned: true, totalAmount: true },
      });

      expect(written.loyaltyPointsEarned).toBe(0);
      expect(written.totalAmount.toFixed(2)).toBe("3800.00");

      const pointsAfter = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
    });

    it("(e) crédite les points de fidélité du client optionnel (FCT-310, A7)", async () => {
      const cashier = await login(CASHIER_PIN);

      const before = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly saleId: string;
          readonly customerId: string | null;
          readonly loyaltyPointsEarned: number;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.customerId).toBe(customerId);

      /*
       * L'invariant `A7` : les points **portés** par la vente sont
       * **exactement** les points **crédités** au client — ici
       * `⌊3 800 FCFA ÷ 1 000 FCFA⌋ = 3` points.
       */
      expect(result.data.loyaltyPointsEarned).toBe(3);

      const after = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(after.loyaltyPoints - before.loyaltyPoints).toBe(
        result.data.loyaltyPointsEarned,
      );

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: { customerId: true, loyaltyPointsEarned: true },
      });

      expect(written.customerId).toBe(customerId);
      expect(written.loyaltyPointsEarned).toBe(result.data.loyaltyPointsEarned);
    });

    it("(f) persiste la remise de ticket et le prix de gros (FCT-308, RG-008)", async () => {
      const cashier = await login(CASHIER_PIN);

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: wholesaleId,
              quantityMilli: WHOLESALE_MIN_QTY_MILLI,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          // 10 % du total : la remise est **exactement** au seuil de
          // `RG-009`, elle est donc acceptée sans PIN Manager.
          ticketDiscountCents: 126_000,
          entries: [{ method: "CASH", amountCents: 1_134_000 }],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly data: {
          readonly saleId: string;
          readonly discountAmount: string;
          readonly totalAmount: string;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // 12 × 1 050 = 12 600 FCFA au **prix de gros**, moins 1 260 FCFA de
      // remise de ticket.
      expect(result.data.totalAmount).toBe("11340.00");
      expect(result.data.discountAmount).toBe("1260.00");

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: {
          items: { select: { unitPrice: true, isWholesale: true } },
        },
      });

      expect(written.items[0]?.unitPrice.toFixed(2)).toBe(
        new Prisma.Decimal(WHOLESALE_PRICE_CENTS).div(100).toFixed(2),
      );
      expect(written.items[0]?.isWholesale).toBe(true);
    });

    it("(g) annule la vente entière quand le stock est insuffisant (A13)", async () => {
      const cashier = await login(CASHIER_PIN);

      const before = {
        sales: await prisma.sale.count({ where: { shiftId } }),
        payments: await prisma.paymentDetail.count({
          where: { sale: { shiftId } },
        }),
        debts: await prisma.debt.count({ where: { sale: { shiftId } } }),
        movements: await prisma.stockMovement.count({
          where: { sale: { shiftId } },
        }),
      };

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: shortId,
              quantityMilli: 5_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: 500_000 }],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("stock-unavailable");

      const after = {
        sales: await prisma.sale.count({ where: { shiftId } }),
        payments: await prisma.paymentDetail.count({
          where: { sale: { shiftId } },
        }),
        debts: await prisma.debt.count({ where: { sale: { shiftId } } }),
        movements: await prisma.stockMovement.count({
          where: { sale: { shiftId } },
        }),
      };

      // **Rollback intégral** : aucune écriture n'a survécu.
      expect(after.sales).toBe(before.sales);
      expect(after.payments).toBe(before.payments);
      expect(after.debts).toBe(before.debts);
      expect(after.movements).toBe(before.movements);
    });

    it("(h) ne crédite aucun point à une vente sans client (A7)", async () => {
      const cashier = await login(CASHIER_PIN);

      /*
       * Le client de la preuve est lu **avant** la vente : une vente **sans
       * client** ne doit créditer **aucun** point à personne — ni à ce
       * client, ni à un autre.
       */
      const before = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [{ method: "CASH", amountCents: PRICE_CENTS }],
          credit: null,
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly saleId: string;
          readonly customerId: string | null;
          readonly loyaltyPointsEarned: number;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // La vente ne porte **aucun** point : elle n'en a crédité aucun.
      expect(result.data.customerId).toBeNull();
      expect(result.data.loyaltyPointsEarned).toBe(0);

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: { customerId: true, loyaltyPointsEarned: true },
      });

      expect(written.customerId).toBeNull();
      expect(written.loyaltyPointsEarned).toBe(0);

      // Le points du client de la preuve sont **inchangés**.
      const after = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(after.loyaltyPoints).toBe(before.loyaltyPoints);
    });

    it("(i) ne rapporte que les points du cash dans une vente cash + crédit (A7)", async () => {
      const cashier = await login(CASHIER_PIN);

      const before = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      /*
       * Vente **fractionnée** : 2 000 FCFA en espèces et 1 800 FCFA à
       * crédit, pour un ticket de 3 800 FCFA. Seule la part **encaissée**
       * produit des points : `⌊2 000 ÷ 1 000⌋ = 2` points.
       */
      const result = parseActionResult(
        await callAction(cashier, "validatePosSaleAction", {
          shiftId,
          sourceTicketId: null,
          customerId,
          lines: [
            {
              productId: articleId,
              quantityMilli: 1_000,
              discountCents: 0,
              note: "",
              detailPriceAuthorization: null,
            },
          ],
          ticketDiscountCents: 0,
          entries: [
            { method: "CASH", amountCents: 200_000 },
            { method: "CREDIT", amountCents: 180_000 },
          ],
          credit: { customerId, dueDate: dueDate() },
          managerAuthorizations: [],
        }),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly data: {
          readonly saleId: string;
          readonly paymentMethod: string;
          readonly totalAmount: string;
          readonly loyaltyPointsEarned: number;
          readonly debt: { readonly amount: string } | null;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.paymentMethod).toBe("SPLIT");

      // Le total de la vente et la part créditée restent **inchangés**.
      expect(result.data.totalAmount).toBe("3800.00");
      expect(result.data.debt?.amount).toBe("1800.00");

      // Seule la part **encaissée** produit des points.
      expect(result.data.loyaltyPointsEarned).toBe(2);

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: {
          loyaltyPointsEarned: true,
          totalAmount: true,
          payments: { select: { method: true, amount: true } },
        },
      });

      expect(written.loyaltyPointsEarned).toBe(2);
      expect(written.totalAmount.toFixed(2)).toBe("3800.00");

      // L'invariant « points portés = points **crédités** » reste vrai.
      const after = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(after.loyaltyPoints - before.loyaltyPoints).toBe(
        result.data.loyaltyPointsEarned,
      );
    });
  },
);
