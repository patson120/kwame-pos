import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import { readActionResult } from "@/lib/__tests__/action-payload-reader";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.8c` — `FCT-408`, `RG-001`,
 * `RG-022`, `RG-025`, `SEC-01`, `SEC-02`, `NFR-06`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) une vente réelle est encaissée par le **caissier** ;
 * - (b) le **caissier** ne peut **pas** s'auto-valider : la portée `REFUND`
 *   exige la permission `management` (`D3`) ;
 * - (c) le **responsable** valide le remboursement : le jeton est **lié à la
 *   vente** (`D2`) ;
 * - (d) le remboursement s'écrit : stock réintégré, lot de restitution créé,
 *   sortie de caisse de type `REFUND`, vente passée à `REFUNDED`, trace
 *   d'audit (`D5`, `D8`, `D10`) ;
 * - (e) l'écran `/pos/refunds` est **servi** au caissier et propose la vente
 *   à rembourser (`D12`) ;
 * - (f) un jeton **lié à une autre vente** est **refusé** (`D2`) ;
 * - (g) l'agrégat de **caisse** et l'agrégat **commercial** sont distincts
 *   (`D9`, `RG-022`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P38C_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P38C_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p38c-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P38C_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P38C_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code PIN du MANAGER du seed (porteur de `management`). */
const MANAGER_PIN = "1111";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.8c";

/** Prix de vente du produit de la preuve, en centimes (11 500 FCFA). */
const PRICE_CENTS = 1_150_000;

/** Coût unitaire du produit de la preuve, en centimes (9 000 FCFA). */
const COST_CENTS = 900_000;

/** Péremption du lot de restitution. */
const RESTOCK_EXPIRATION = "2027-06-30";

/** Motif signé de la preuve. */
const REASON = "Marchandise défectueuse";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du produit vendu par la preuve. */
let productId = "";

/** Identifiant de la vente encaissée par la preuve. */
let saleId = "";

/** Numéro de reçu de la vente encaissée par la preuve. */
let invoiceNo = "";

/** Identifiant d'une seconde vente, utilisée pour éprouver la liaison. */
let otherSaleId = "";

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
 * Appelle une Server Action et renvoie son payload brut.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur portant l'action.
 * @param path Route appelée.
 * @param args Arguments transmis à l'action.
 * @returns Le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  bundlePath: string,
  path: string,
  ...args: readonly unknown[]
): Promise<string> {
  const actionId = readActionId(actionName, bundlePath);

  const response = await session.fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      "content-type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify(args),
  });

  return response.text();
}

/** Bundle serveur de l'écran `/pos`. */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/** Bundle serveur de l'écran `/pos/refunds`. */
const REFUNDS_BUNDLE = ".next/server/app/(pos)/pos/refunds/page.js";

describe.skipIf(!enabled)("Remboursement d'une vente — preuve HTTP (P3.8c)", () => {
  beforeAll(async () => {
    const cashier = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true, name: true },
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
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    const product = await prisma.product.create({
      data: {
        name: "Article de preuve HTTP P3.8c",
        barcode: "6999900004001",
        categoryId: category.id,
        unit: "pièce",
        costPrice: new Prisma.Decimal(COST_CENTS).div(100),
        sellPrice: new Prisma.Decimal(PRICE_CENTS).div(100),
        currentStock: 10,
        batches: {
          create: {
            batchNumber: "LOT-P38C-HTTP",
            quantity: 10,
            expirationDate: new Date(Date.now() + 180 * 86_400_000),
          },
        },
      },
      select: { id: true },
    });

    productId = product.id;
  });

  afterAll(async () => {
    /*
     * Les traces de la preuve sont nettoyées : celles de l'**encaissement**
     * portent le shift, celle du **remboursement** porte le numéro de reçu
     * — l'argent du remboursement sort du shift **courant**, qui n'est pas
     * forcément celui de la vente.
     */
    await prisma.auditLog.deleteMany({
      where: { details: { contains: shiftId } },
    });

    const sales = await prisma.sale.findMany({
      where: { shiftId },
      select: { invoiceNo: true },
    });

    for (const sale of sales) {
      await prisma.auditLog.deleteMany({
        where: {
          action: "SALE_REFUNDED",
          details: { contains: sale.invoiceNo },
        },
      });
    }

    await prisma.stockMovement.deleteMany({ where: { productId } });
    await prisma.productBatch.deleteMany({ where: { productId } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.$disconnect();
  });

  it("(a) encaisse une vente réelle de 11 500 FCFA", async () => {
    const cashier = await login(CASHIER_PIN);

    const result = readActionResult(
      await callAction(
        cashier,
        "validatePosSaleAction",
        POS_BUNDLE,
        "/pos",
        {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId,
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
        },
      ),
    ) as {
      readonly ok: boolean;
      readonly code: string | null;
      readonly data: { readonly saleId: string; readonly invoiceNo: string } | null;
    };

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    saleId = result.data.saleId;
    invoiceNo = result.data.invoiceNo;

    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true, totalAmount: true },
    });

    expect(sale.status).toBe("PAID");
    expect(sale.totalAmount.toFixed(2)).toBe("11500.00");
  });

  it("(b) refuse l'auto-validation du caissier (D3)", async () => {
    const cashier = await login(CASHIER_PIN);

    const result = readActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        POS_BUNDLE,
        "/pos",
        {
          pin: CASHIER_PIN,
          scope: "REFUND",
          reason: REASON,
          sale: { saleId },
        },
      ),
    ) as {
      readonly ok: boolean;
      readonly code: string | null;
      readonly token: string | null;
    };

    // Le caissier ne porte pas `management` : la demande est **refusée**,
    // et **aucun jeton** n'est émis.
    expect(result.ok).toBe(false);
    expect(result.token).toBeNull();
  });

  it("(c) fait valider le remboursement par un responsable (D2, D3)", async () => {
    const cashier = await login(CASHIER_PIN);

    const result = readActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        POS_BUNDLE,
        "/pos",
        {
          pin: MANAGER_PIN,
          scope: "REFUND",
          reason: REASON,
          sale: { saleId },
        },
      ),
    ) as {
      readonly ok: boolean;
      readonly token: string | null;
      readonly reason: string | null;
    };

    expect(result.ok).toBe(true);
    expect(result.token).not.toBeNull();

    // Le motif est **scellé** dans la signature (`E1`) : c'est lui que
    // l'action sensible revérifiera.
    expect(result.reason).toBe(REASON);
  });

  it("(d) écrit le remboursement : stock, lot, sortie de caisse, statut, audit", async () => {
    const cashier = await login(CASHIER_PIN);

    const grant = readActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        POS_BUNDLE,
        "/pos",
        {
          pin: MANAGER_PIN,
          scope: "REFUND",
          reason: REASON,
          sale: { saleId },
        },
      ),
    ) as { readonly token: string | null };

    const stockBefore = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    const result = readActionResult(
      await callAction(
        cashier,
        "refundSaleAction",
        REFUNDS_BUNDLE,
        "/pos/refunds",
        {
          saleId,
          reason: REASON,
          token: grant.token ?? "",
          restockExpirations: [
            { productId, expirationDate: RESTOCK_EXPIRATION },
          ],
        },
      ),
    ) as {
      readonly ok: boolean;
      readonly code: string | null;
      readonly data: { readonly cashAmount: string } | null;
    };

    expect(result.ok).toBe(true);
    expect(result.data?.cashAmount).toBe("11500.00");

    // La vente est **remboursée**.
    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id: saleId },
      select: { status: true },
    });

    expect(sale.status).toBe("REFUNDED");

    // Le stock est **réintégré**.
    const stockAfter = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    expect(stockAfter.currentStock).toBe(stockBefore.currentStock + 1);

    // Le mouvement de réintégration est **positif**, au **coût figé**.
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { saleId, type: "SALE_CANCEL" },
      select: { quantity: true, unitCost: true, reason: true },
    });

    expect(movement.quantity).toBe(1);
    expect(movement.unitCost.toFixed(2)).toBe("9000.00");
    expect(movement.reason).toBe(invoiceNo);

    // Le **lot de restitution** est créé, au numéro déterministe.
    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId, batchNumber: `REST-${invoiceNo}-1` },
      select: { quantity: true },
    });

    expect(batch.quantity).toBe(1);

    // L'invariant « Σ lots = `currentStock` » est **vrai**.
    const sum = await prisma.productBatch.aggregate({
      where: { productId },
      _sum: { quantity: true },
    });

    expect(sum._sum.quantity).toBe(stockAfter.currentStock);

    // La **sortie** d'espèces est un mouvement de type `REFUND`.
    const cashMovement = await prisma.shiftCashMovement.findFirstOrThrow({
      where: { shiftId },
      select: { type: true, amount: true, reason: true },
    });

    expect(cashMovement.type).toBe("REFUND");
    expect(cashMovement.amount.toFixed(2)).toBe("11500.00");
    expect(cashMovement.reason).toBe(REASON);

    // La **trace** d'audit est écrite (`SEC-01`).
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { action: "SALE_REFUNDED", details: { contains: saleId } },
      select: { details: true },
    });

    const details = JSON.parse(entry.details) as Record<string, unknown>;

    expect(details["saleId"]).toBe(saleId);
    expect(details["reason"]).toBe(REASON);
    expect(details["totalAmount"]).toBe("11500.00");
    expect(entry.details).not.toContain(MANAGER_PIN);
  });

  it("(e) sert l'écran /pos/refunds au caissier (D12)", async () => {
    const cashier = await login(CASHIER_PIN);

    // Une vente **encaissée** — et donc **proposée** à la remise — est
    // affichée par l'écran.
    const listed = readActionResult(
      await callAction(
        cashier,
        "validatePosSaleAction",
        POS_BUNDLE,
        "/pos",
        {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId,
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
        },
      ),
    ) as {
      readonly ok: boolean;
      readonly data: { readonly invoiceNo: string } | null;
    };

    expect(listed.ok).toBe(true);

    if (!listed.ok || listed.data === null) {
      return;
    }

    const response = await cashier.fetch(`${BASE_URL}/pos/refunds`);

    expect(response.status).toBe(200);

    const body = await response.text();

    // L'écran est **traduit** et propose la vente à rembourser.
    expect(body).toContain("Remboursements");
    expect(body).toContain(listed.data.invoiceNo);
  });

  it("(f) refuse un jeton lié à une autre vente (D2)", async () => {
    const cashier = await login(CASHIER_PIN);

    const other = readActionResult(
      await callAction(
        cashier,
        "validatePosSaleAction",
        POS_BUNDLE,
        "/pos",
        {
          shiftId,
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId,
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
        },
      ),
    ) as { readonly ok: boolean; readonly data: { readonly saleId: string } | null };

    expect(other.ok).toBe(true);

    if (!other.ok || other.data === null) {
      return;
    }

    otherSaleId = other.data.saleId;

    // Le jeton est émis pour **la première** vente.
    const grant = readActionResult(
      await callAction(
        cashier,
        "requestPosManagerAuthorizationAction",
        POS_BUNDLE,
        "/pos",
        {
          pin: MANAGER_PIN,
          scope: "REFUND",
          reason: REASON,
          sale: { saleId },
        },
      ),
    ) as { readonly token: string | null };

    expect(grant.token).not.toBeNull();

    // Il est présenté pour la **seconde** vente : le remboursement est
    // **refusé**.
    const result = readActionResult(
      await callAction(
        cashier,
        "refundSaleAction",
        REFUNDS_BUNDLE,
        "/pos/refunds",
        {
          saleId: otherSaleId,
          reason: REASON,
          token: grant.token ?? "",
          restockExpirations: [
            { productId, expirationDate: RESTOCK_EXPIRATION },
          ],
        },
      ),
    ) as { readonly ok: boolean; readonly code: string | null };

    expect(result.ok).toBe(false);
    expect(result.code).toBe("manager-authorization-invalid");

    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id: otherSaleId },
      select: { status: true },
    });

    expect(sale.status).toBe("PAID");
  });

  it("(g) sépare l'agrégat de caisse et l'agrégat commercial (D9, RG-022)", async () => {
    const sales = await prisma.sale.findMany({
      where: { shiftId },
      select: { status: true, totalAmount: true },
    });

    // Agrégat **commercial** : la vente remboursée en **sort**.
    const commercial = sales
      .filter((sale) => sale.status === "PAID")
      .reduce(
        (total, sale) => total.plus(sale.totalAmount),
        new Prisma.Decimal(0),
      );

    // Agrégat de **caisse** : les ventes **encaissées** y sont comptées —
    // y compris celle qui a été remboursée depuis.
    const cash = sales
      .filter((sale) => sale.status === "PAID" || sale.status === "REFUNDED")
      .reduce(
        (total, sale) => total.plus(sale.totalAmount),
        new Prisma.Decimal(0),
      );

    // La sortie du remboursement est portée par un mouvement `REFUND`.
    const cashMovements = await prisma.shiftCashMovement.findMany({
      where: { shiftId },
      select: { type: true, amount: true },
    });

    const refundTotal = cashMovements
      .filter((movement) => movement.type === "REFUND")
      .reduce(
        (total, movement) => total.plus(movement.amount),
        new Prisma.Decimal(0),
      );

    expect(refundTotal.toFixed(2)).toBe("11500.00");

    // Les deux agrégats **diffèrent** : la vente remboursée est comptée dans
    // l'agrégat de caisse, et **exclue** de l'agrégat commercial.
    expect(cash.minus(commercial).toFixed(2)).toBe("11500.00");

    // La sortie du remboursement neutralise **exactement** la vente
    // remboursée : une vente n'est **jamais** comptée deux fois.
    expect(cash.minus(refundTotal).toFixed(2)).toBe(commercial.toFixed(2));
  });
});
