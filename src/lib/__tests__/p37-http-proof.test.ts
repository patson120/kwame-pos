import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.7` — `FCT-404`, `FCT-405`,
 * `RG-015`, `RG-016`, `RG-019`, `CTX-04`, et les arbitrages `A1` à `A9`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/pos` sert le mode **Crédit** et la **répartition du total** ;
 * - (b) un crédit **sans client** est **refusé** (`RG-016`) ;
 * - (c) un crédit **au-delà du plafond** est **refusé**, avec son code
 *   applicatif (`RG-015`) ;
 * - (d) un crédit **dans la limite** est **accepté**, et le serveur **re-resout**
 *   l'encours et le plafond du client (`A3`, `A8`) ;
 * - (e) une **échéance passée** est **refusée** (`RG-016`) ;
 * - (f) un **split non exact** est **refusé** (`FCT-405`) ;
 * - (g) un **split exact** est **accepté** (`FCT-405`) ;
 * - (h) la **caisse et les flottants restent inchangés** avec une ligne de
 *   crédit (`RG-019`, `A6`) ;
 * - (i) **aucune** vente, **aucun** paiement, **aucune** dette, **aucun**
 *   règlement de dette, **aucun** mouvement de stock et **aucune** trace
 *   d'audit ne sont écrits (`A9`) : la transaction unique appartient à
 *   `P3.8` ;
 * - (j) la **recherche de client** par nom et par téléphone est servie par le
 *   serveur, avec l'encours et le plafond (`A8`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P37_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P37_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p37-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P37_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P37_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code-barres du riz Dinor du seed (3 800 FCFA, sans prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Prix de vente du riz Dinor, en centimes. */
const RIZ_PRICE_CENTS = 380_000;

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.7";

/** Téléphone du client créditeur de la preuve (unique au §12). */
const PROOF_CUSTOMER_PHONE = "690000037";

/** Nom du client créditeur de la preuve. */
const PROOF_CUSTOMER_NAME = "Client de preuve HTTP P3.7";

/** Plafond de crédit du client créditeur, en centimes (100 000 FCFA). */
const PROOF_CREDIT_LIMIT_CENTS = 10_000_000;

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du client créditeur de la preuve. */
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
 * Lit l'identifiant du riz Dinor du seed.
 *
 * @returns L'identifiant du produit.
 */
async function rizId(): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { barcode: RIZ_BARCODE },
    select: { id: true },
  });

  if (product === null) {
    throw new Error(`produit ${RIZ_BARCODE} introuvable`);
  }

  return product.id;
}

/**
 * Ligne de panier transmise à l'action — une boîte de riz.
 *
 * @param productId Produit de la ligne.
 * @returns La ligne.
 */
function rizLine(productId: string): {
  readonly productId: string;
  readonly quantityMilli: number;
  readonly discountCents: number;
} {
  return { productId, quantityMilli: 1_000, discountCents: 0 };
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
  "Encaissement Crédit et Split Payment — preuve HTTP (P3.7)",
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

      /*
       * Le client créditeur de la preuve : plafond de 100 000 FCFA, **sans**
       * dette — l'encours lu par le serveur est donc nul.
       */
      const customer = await prisma.customer.create({
        data: {
          name: PROOF_CUSTOMER_NAME,
          phone: PROOF_CUSTOMER_PHONE,
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      customerId = customer.id;
    });

    afterAll(async () => {
      await prisma.debt.deleteMany({ where: { customerId } });
      await prisma.customer.deleteMany({ where: { id: customerId } });
      await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
      await prisma.sale.deleteMany({ where: { shiftId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });
      await prisma.$disconnect();
    });

    it("(a) sert le mode Crédit et la répartition du total", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // Le mode **Crédit** (`FCT-404`) et la **couverture** du plan
      // (`FCT-405`) sont servis dans le panneau d'encaissement.
      expect(html).toContain("Crédit");
      expect(html).toContain("Répartition du total");
      expect(html).toContain("Rechercher un client");
      expect(html).toContain("Date d");
    });

    it("(b) refuse un crédit sans client (RG-016)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
          credit: { customerId: null, dueDate: dueDate() },
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("credit-customer-required");
    });

    it("(c) refuse un crédit au-delà du plafond (RG-015)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CREDIT", amountCents: 20_000_000 }],
          credit: { customerId, dueDate: dueDate() },
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("credit-limit-exceeded");
    });

    it("(d) accepte un crédit dans la limite et re-resout le client (A3, A8)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
          credit: { customerId, dueDate: dueDate() },
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly creditCents: number;
          readonly receivedCents: number;
          readonly coveredCents: number;
          readonly credit: {
            readonly customerId: string;
            readonly outstandingCents: number;
            readonly creditLimitCents: number;
          } | null;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.creditCents).toBe(RIZ_PRICE_CENTS);
      expect(result.data.credit?.customerId).toBe(customerId);
      expect(result.data.credit?.outstandingCents).toBe(0);
      expect(result.data.credit?.creditLimitCents).toBe(
        PROOF_CREDIT_LIMIT_CENTS,
      );

      // Le crédit ne rapporte **aucun** argent (`RG-019`) : il couvre le
      // total, mais il n'est pas encaissé.
      expect(result.data.receivedCents).toBe(0);
      expect(result.data.coveredCents).toBe(RIZ_PRICE_CENTS);
    });

    it("(e) refuse une échéance déjà passée (RG-016)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
          credit: { customerId, dueDate: "2020-01-01" },
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("credit-due-date-invalid");
    });

    it("(f) refuse un split payment qui ne couvre pas le total (FCT-405)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [
            { method: "CASH", amountCents: 100_000 },
            { method: "MOMO", amountCents: 180_000, reference: "MP-SPLIT-1" },
          ],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("payment-incomplete");
    });

    it("(g) accepte un split payment exact (FCT-405)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [
            { method: "CASH", amountCents: 200_000 },
            { method: "MOMO", amountCents: 180_000, reference: "MP-SPLIT-2" },
          ],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: { readonly changeCents: number } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.changeCents).toBe(0);
    });

    it("(h) laisse la caisse et les flottants inchangés (RG-019, A6)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CREDIT", amountCents: RIZ_PRICE_CENTS }],
          credit: { customerId, dueDate: dueDate() },
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly floatIncrements: {
            readonly cashCents: number;
            readonly momoCents: number;
            readonly orangeCents: number;
          };
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.floatIncrements.cashCents).toBe(0);
      expect(result.data.floatIncrements.momoCents).toBe(0);
      expect(result.data.floatIncrements.orangeCents).toBe(0);

      const shift = await prisma.shift.findUnique({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      expect(shift?.momoFloat.toString()).toBe("0");
      expect(shift?.orangeFloat.toString()).toBe("0");
    });

    it("(i) n'a créé aucune vente, aucun paiement, aucune dette ni trace (A9)", async () => {
      expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
      expect(
        await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
      ).toBe(0);
      expect(
        await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
      ).toBe(0);
      expect(await prisma.debt.count({ where: { sale: { shiftId } } })).toBe(0);
      expect(
        await prisma.debtPayment.count({ where: { debt: { customerId } } }),
      ).toBe(0);
      expect(
        await prisma.auditLog.count({ where: { details: { contains: shiftId } } }),
      ).toBe(0);
    });

    it("(j) sert la recherche de client par nom et par téléphone (A8)", async () => {
      const cashier = await login(CASHIER_PIN);

      const byName = parseActionResult(
        await callAction(cashier, "searchPosCustomersAction", "preuve HTTP"),
      ) as {
        readonly ok: boolean;
        readonly customers?: readonly {
          readonly id: string;
          readonly name: string;
          readonly outstandingCents: number;
          readonly creditLimitCents: number;
        }[];
      };

      expect(byName.ok).toBe(true);
      expect(byName.customers?.[0]?.id).toBe(customerId);
      expect(byName.customers?.[0]?.outstandingCents).toBe(0);
      expect(byName.customers?.[0]?.creditLimitCents).toBe(
        PROOF_CREDIT_LIMIT_CENTS,
      );

      const byPhone = parseActionResult(
        await callAction(cashier, "searchPosCustomersAction", PROOF_CUSTOMER_PHONE),
      ) as {
        readonly ok: boolean;
        readonly customers?: readonly { readonly id: string }[];
      };

      expect(byPhone.customers?.[0]?.id).toBe(customerId);
    });
  },
);
