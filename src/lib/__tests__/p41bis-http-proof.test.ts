import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { isLoyaltyConversionAvailable } from "@/lib/pos-loyalty";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.1 bis` — `FCT-702`,
 * `FCT-407`, `RG-001`, `RG-019`, `SEC-01`, `D1`, `D2`, `D5`, `D9`, `D15`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/pos` sert l'écran de caisse, avec la section **client** où vit
 *   l'entrée de conversion (`D1`) ;
 * - (a2) l'entrée de conversion n'est proposée qu'au client qui a des
 *   points (`D1`) ;
 * - (b) la **conversion s'applique** : la vente est enregistrée avec la
 *   remise, les points sont débités, les points consommés sont **figés** sur
 *   la vente (`CDC v2.21`) ;
 * - (c) une vente **sans conversion** ne porte aucune ligne de fidélité sur
 *   son reçu (`D9`) ;
 * - (d) une conversion **refusée** fait échouer la vente **entière**, avec un
 *   **code dédié** et la **cause** du refus (`C3`) — le ticket n'est donc
 *   **jamais** encaissé au prix plein après l'annulation d'une conversion.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P41BIS_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P41BIS_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p41bis-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P41BIS_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P41BIS_HTTP_PROOF"] === "1";

/**
 * Code PIN du **MANAGER** du seed : il porte `checkout` **et** `discounts`,
 * les deux permissions exigées par la conversion (`D12`).
 */
const MANAGER_PIN = "1111";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P4.1 bis";

/** Nom du produit vendu par la preuve. */
const ARTICLE_NAME = "Article de preuve HTTP P4.1 bis";

/** Prix de vente du produit, en centimes (3 800 FCFA). */
const PRICE_CENTS = 380_000;

/** Coût unitaire du produit, en centimes (3 200 FCFA). */
const COST_CENTS = 320_000;

/** Nombre de points convertis par la preuve. */
const REDEEMED_POINTS = 2;

/** Remise attendue, en centimes (2 points × 1 000 FCFA). */
const DISCOUNT_CENTS = 200_000;

/** Téléphone du client de la preuve (unique au §12). */
const PROOF_CUSTOMER_PHONE = "690000061";

/** Téléphone du client **sans points** de la preuve (unique au §12). */
const PLAIN_CUSTOMER_PHONE = "690000062";

/** Solde de points du client de la preuve. */
const CUSTOMER_POINTS = 12;

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du produit principal. */
let articleId = "";

/** Identifiant du client de la preuve. */
let customerId = "";

/** Identifiant du client **sans points** de la preuve. */
let plainCustomerId = "";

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

describe.skipIf(!enabled)(
  "Conversion de fidélité à la caisse — preuve HTTP (P4.1 bis)",
  () => {
    beforeAll(async () => {
      const manager = await prisma.user.findFirst({
        where: { role: "MANAGER" },
        select: { id: true },
      });

      if (manager === null) {
        throw new Error("MANAGER du seed introuvable");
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
          cashierId: manager.id,
          startingCash: new Prisma.Decimal("10000.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      const article = await prisma.product.create({
        data: {
          name: ARTICLE_NAME,
          barcode: "6999900010101",
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal(COST_CENTS).div(100),
          sellPrice: new Prisma.Decimal(PRICE_CENTS).div(100),
          currentStock: 20,
          batches: {
            create: {
              batchNumber: "LOT-P41BIS-HTTP-1",
              quantity: 20,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      articleId = article.id;

      const customer = await prisma.customer.create({
        data: {
          name: "Client de preuve HTTP P4.1 bis",
          phone: PROOF_CUSTOMER_PHONE,
          creditLimit: new Prisma.Decimal("100000.00"),
          loyaltyPoints: CUSTOMER_POINTS,
        },
        select: { id: true },
      });

      customerId = customer.id;

      /*
       * Un second client, **sans points** : il sert à prouver que l'entrée de
       * conversion n'est **pas** proposée pour lui (`D1`).
       */
      const plain = await prisma.customer.create({
        data: {
          name: "Client sans points P4.1 bis",
          phone: PLAIN_CUSTOMER_PHONE,
          creditLimit: new Prisma.Decimal("100000.00"),
          loyaltyPoints: 0,
        },
        select: { id: true },
      });

      plainCustomerId = plain.id;
    });

    afterAll(async () => {
      await prisma.debt.deleteMany({ where: { customerId } });
      await prisma.customer.deleteMany({ where: { id: customerId } });
      await prisma.customer.deleteMany({ where: { id: plainCustomerId } });
      await prisma.auditLog.deleteMany({
        where: { details: { contains: shiftId } },
      });
      await prisma.stockMovement.deleteMany({ where: { productId: articleId } });
      await prisma.sale.deleteMany({ where: { shiftId } });
      await prisma.product.deleteMany({ where: { id: articleId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });
      await prisma.$disconnect();
    });

    it("(a) sert l'écran de caisse et la section client de l'encaissement (D1)", async () => {
      const manager = await login(MANAGER_PIN);
      const response = await manager.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // La **modale d'encaissement** et la section **client** sont servies.
      expect(html).toContain("Client (optionnel)");
      expect(html).toContain("Points de fidélité");
      expect(html).toContain("Encaissement");
    });

    it("(a2) l'entrée de conversion n'est proposée qu'au client qui a des points (D1)", async () => {
      const manager = await login(MANAGER_PIN);

      /*
       * Les **fiches clients** sont relues par la **vraie** Server Action de
       * recherche : les points affichés par l'interface sont donc ceux que le
       * serveur a lus (`A8`).
       */
      const withPoints = parseActionResult(
        await callAction(manager, "searchPosCustomersAction", PROOF_CUSTOMER_PHONE),
      ) as {
        readonly ok: boolean;
        readonly customers: readonly {
          readonly id: string;
          readonly loyaltyPoints: number;
        }[];
      };

      const withoutPoints = parseActionResult(
        await callAction(manager, "searchPosCustomersAction", PLAIN_CUSTOMER_PHONE),
      ) as {
        readonly ok: boolean;
        readonly customers: readonly {
          readonly id: string;
          readonly loyaltyPoints: number;
        }[];
      };

      expect(withPoints.ok).toBe(true);
      expect(withoutPoints.ok).toBe(true);

      const faithful = withPoints.customers.find(
        (entry) => entry.id === customerId,
      );
      const plain = withoutPoints.customers.find(
        (entry) => entry.id === plainCustomerId,
      );

      expect(faithful?.loyaltyPoints).toBe(CUSTOMER_POINTS);
      expect(plain?.loyaltyPoints).toBe(0);

      /*
       * L'entrée de conversion est **conditionnelle** (`D1`) : elle est rendue
       * pour le client qui a des points, et **pas** pour celui qui n'en a pas.
       * La règle appliquée est **exactement** celle de l'interface.
       */
      const pointValue = 1000;

      expect(
        isLoyaltyConversionAvailable({
          customerId: faithful?.id ?? null,
          customerPoints: faithful?.loyaltyPoints ?? 0,
          pointValue,
        }),
      ).toBe(true);

      expect(
        isLoyaltyConversionAvailable({
          customerId: plain?.id ?? null,
          customerPoints: plain?.loyaltyPoints ?? 0,
          pointValue,
        }),
      ).toBe(false);
    });

    it("(b) la conversion s'applique : remise, débit et points figés (D2, D5)", async () => {
      const manager = await login(MANAGER_PIN);

      const result = parseActionResult(
        await callAction(manager, "validatePosSaleAction", {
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
            { method: "CASH", amountCents: PRICE_CENTS - DISCOUNT_CENTS },
          ],
          credit: null,
          managerAuthorizations: [],
          loyaltyPointsToRedeem: REDEEMED_POINTS,
        }),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly data: {
          readonly saleId: string;
          readonly invoiceNo: string;
          readonly totalAmount: string;
          readonly discountAmount: string;
          readonly loyaltyPointsRedeemed: number;
          readonly loyaltyConversionAmount: string;
          readonly loyaltyPointsEarned: number;
          readonly loyaltyPointsBalanceAfter: number | null;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // Le total à payer est **réduit** de la remise de fidélité (`D6`).
      expect(result.data.totalAmount).toBe("1800.00");
      expect(result.data.discountAmount).toBe("2000.00");
      expect(result.data.loyaltyPointsRedeemed).toBe(REDEEMED_POINTS);
      expect(result.data.loyaltyConversionAmount).toBe("2000.00");

      /*
       * Une vente **encaissée** ne porte **aucun** refus de conversion : le
       * refus est **fatal** (`C3`) — il n'existe donc pas de canal de refus
       * dans un résultat de succès.
       */
      expect("loyaltyConversionRefusal" in result.data).toBe(false);

      /*
       * La **valeur réglée** vaut 1 800 + 2 000 = 3 800 FCFA : la vente
       * rapporte 3 points (`D7`).
       */
      expect(result.data.loyaltyPointsEarned).toBe(3);

      const written = await prisma.sale.findUniqueOrThrow({
        where: { id: result.data.saleId },
        select: {
          discountAmount: true,
          totalAmount: true,
          loyaltyPointsRedeemed: true,
          loyaltyPointsEarned: true,
          loyaltyPointsBalanceAfter: true,
          payments: { select: { method: true, amount: true } },
        },
      });

      expect(written.discountAmount.toFixed(2)).toBe("2000.00");
      expect(written.totalAmount.toFixed(2)).toBe("1800.00");
      expect(written.loyaltyPointsRedeemed).toBe(REDEEMED_POINTS);
      expect(written.loyaltyPointsEarned).toBe(3);
      expect(written.payments[0]?.amount.toFixed(2)).toBe("1800.00");

      /*
       * Le **nombre exact** de points débités et le **solde final** : 12 − 2
       * (débit) + 3 (gain) = 13 (`D15`).
       */
      expect(written.loyaltyPointsBalanceAfter).toBe(13);

      const customer = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(customer.loyaltyPoints).toBe(13);

      const audit = await prisma.auditLog.findFirst({
        where: {
          action: "LOYALTY_CONVERSION_APPLIED",
          details: { contains: result.data.saleId },
        },
        select: { details: true },
      });

      expect(audit).not.toBeNull();

      const details = JSON.parse(audit?.details ?? "{}") as Record<
        string,
        unknown
      >;

      expect(details["loyaltyPointsRedeemed"]).toBe(REDEEMED_POINTS);
      expect(details["loyaltyConversionAmount"]).toBe("2000.00");

      // Le reçu serveur porte la ligne **conditionnelle** (`D9`).
      const receipt = parseActionResult(
        await callAction(manager, "readPosReceiptAction", result.data.saleId),
      ) as {
        readonly ok: boolean;
        readonly receipt: { readonly text: string } | null;
      };

      expect(receipt.ok).toBe(true);

      const text = receipt.receipt?.text ?? "";

      expect(text).toContain("Dont fidélité");
      expect(text).toContain(`-${String(REDEEMED_POINTS)} points`);
      expect(text).toContain("(-2\u00A0000 FCFA)");

      const lines = text.split("\n");
      const discountIndex = lines.findIndex((line) =>
        line.startsWith("Remise"),
      );
      const redeemedIndex = lines.findIndex((line) =>
        line.startsWith("Dont fidélité"),
      );
      const totalIndex = lines.findIndex((line) => line.startsWith("TOTAL"));

      expect(redeemedIndex).toBe(discountIndex + 1);
      expect(totalIndex).toBe(redeemedIndex + 1);
    });

    it("(c) une vente sans conversion ne porte aucune ligne de fidélité (D9)", async () => {
      const manager = await login(MANAGER_PIN);

      const result = parseActionResult(
        await callAction(manager, "validatePosSaleAction", {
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
          loyaltyPointsToRedeem: 0,
        }),
      ) as {
        readonly ok: boolean;
        readonly data: { readonly saleId: string } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      const receipt = parseActionResult(
        await callAction(manager, "readPosReceiptAction", result.data.saleId),
      ) as {
        readonly ok: boolean;
        readonly receipt: { readonly text: string } | null;
      };

      expect(receipt.receipt?.text).not.toContain("Dont fidélité");
    });

    it("(d) une conversion refusée fait échouer la vente entière, avec sa cause (C3)", async () => {
      const manager = await login(MANAGER_PIN);

      const salesBefore = await prisma.sale.count({ where: { shiftId } });

      const pointsBefore = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      /*
       * Le plan couvre le **total plein** (3 800 FCFA) et la conversion
       * demandée est **refusée** (solde insuffisant). Avant la correction
       * `C3`, la conversion était annulée en silence et la vente était
       * encaissée au prix plein : le client payait le prix annoncé au
       * caissier, sans que personne ne soit informé.
       *
       * Le refus est désormais **fatal** : la vente est refusée **entière**,
       * avec un **code dédié** et la **cause** du refus.
       */
      const result = parseActionResult(
        await callAction(manager, "validatePosSaleAction", {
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
          loyaltyPointsToRedeem: 9_999,
        }),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly loyaltyConversionRefusal?: string | null;
        readonly data: unknown;
      };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("loyalty-conversion-refused");

      // La **cause** du refus atteint le caissier.
      expect(result.loyaltyConversionRefusal).toBe("insufficient-points");

      // **Aucune** vente n'a été écrite : le ticket n'est pas encaissé.
      const salesAfter = await prisma.sale.count({ where: { shiftId } });

      expect(salesAfter).toBe(salesBefore);

      // Le **solde du client** est inchangé.
      const pointsAfter = await prisma.customer.findUniqueOrThrow({
        where: { id: customerId },
        select: { loyaltyPoints: true },
      });

      expect(pointsAfter.loyaltyPoints).toBe(pointsBefore.loyaltyPoints);
    });
  },
);
