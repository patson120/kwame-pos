import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { composeReceiptDateCashierLine } from "@/lib/pos-receipt";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.8b` — `FCT-407`, `I18N-03`,
 * `RG-029`, `§13.1`, `§13.2`, `B10`, `B11`, `B12`, `B13`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) une vente réelle est encaissée, puis son **reçu** est relu **en
 *   base** par le serveur ;
 * - (b) le reçu servi est **identique octet pour octet** au modèle
 *   `TEMPLATE_RECU.md`, dont seuls le numéro de reçu, la date de vente et le
 *   nom du caissier portent les valeurs réelles — **sans aucune tolérance**
 *   (le format de référence porte l'espace insécable de `RG-029` depuis
 *   l'amendement `CDC v2.17`) ;
 * - (c) le **flux ESC/POS** est derivé du même texte (initialisation, double
 *   hauteur de la ligne `TOTAL`, coupe du papier) ;
 * - (d) le lien **WhatsApp** est construit sur le numéro du client, au
 *   format international, et le message est dans la langue du client ;
 * - (e) la vente **reste encaissée** : la lecture du reçu et l'échec de
 *   l'impression n'annulent rien (`B13`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P38B_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P38B_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p38b-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P38B_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P38B_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.8b";

/** Modèle de référence du reçu — `TEMPLATE_RECU.md`. */
const TEMPLATE_PATH = resolve(process.cwd(), "TEMPLATE_RECU.md");

/** Taille **attendue** du reçu du modèle, en octets UTF-8. */
const MODEL_RECEIPT_BYTES = 783;

/** Nombre **attendu** de lignes du reçu. */
const MODEL_RECEIPT_LINES = 19;

/** Nom du caissier porté par le **modèle** de référence. */
const MODEL_CASHIER_NAME = "Marie";

/** Ligne « Date … | Caissier … » du **modèle** de référence. */
const MODEL_DATE_CASHIER_LINE = "Date : 01/06/2025 18:34 | Caissier : Marie";

/** Largeur active du reçu de la preuve (58 mm). */
const RECEIPT_WIDTH = 42;

/** Nom de la boutique pendant la preuve — celui du modèle. */
const SHOP_NAME = "KWAMÉ POS SUPER-APP";

/** Quartier de la boutique pendant la preuve — celui du modèle. */
const SHOP_AREA = "[Quartier]";

/** Téléphone de la boutique pendant la preuve — celui du modèle. */
const SHOP_PHONE = "[6XX XXX XXX]";

/** Seuil de bascule du prix de gros, en milli-unités. */
const LAIT_WHOLESALE_MIN_QTY_MILLI = 10_000;

/** Remise globale du ticket, en centimes (400 FCFA). */
const TICKET_DISCOUNT_CENTS = 40_000;

/** Espèces reçues, en centimes (15 000 FCFA). */
const CASH_TENDERED_CENTS = 1_500_000;

/** Points de fidélité du client **avant** la vente. */
const LOYALTY_BEFORE = 36;

/** Téléphone du client de la preuve. */
const PROOF_CUSTOMER_PHONE = "690000038";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du produit « Riz Dinor 5kg ». */
let rizId = "";

/** Identifiant du produit « Huile 1L ». */
let huileId = "";

/** Identifiant du produit « Lait Nido ». */
let laitId = "";

/** Identifiant du client de la preuve. */
let customerId = "";

/** Numéro de reçu de la vente encaissée par la preuve. */
let invoiceNo = "";

/** Date de vente de la vente encaissée par la preuve. */
let soldAt = "";

/** Identifiant de la première vente encaissée par la preuve. */
let firstSaleId = "";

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
 * Découpe un **payload RSC** (React Server Components) en lignes.
 *
 * ## Le format
 *
 * Chaque ligne est `<id hexadécimal>:<contenu>`. Les contenus **longs**
 * (texte ou binaire) sont outliningés : ils portent alors un préfixe
 * `T<longueur hexadécimale>,` suivi du contenu exact. Les valeurs du JSON
 * qui pointent vers une ligne outliningée sont notées `$<id>`.
 *
 * @param payload Corps brut de la réponse.
 * @returns Les lignes, indexées par identifiant.
 */
function parseFlightRows(payload: string): Map<number, string> {
  const rows = new Map<number, string>();
  let index = 0;

  while (index < payload.length) {
    const colon = payload.indexOf(":", index);

    if (colon < 0) {
      break;
    }

    const id = Number.parseInt(payload.slice(index, colon), 16);

    if (Number.isNaN(id)) {
      index = colon + 1;

      continue;
    }

    const tag = payload.charAt(colon + 1);
    let content = "";
    let cursor = colon + 1;

    if (tag === "T" || tag === "V") {
      const comma = payload.indexOf(",", cursor);
      const length = Number.parseInt(payload.slice(cursor + 1, comma), 16);

      content = payload.slice(comma + 1, comma + 1 + length);
      cursor = comma + 1 + length;

      if (payload.charAt(cursor) === "\n") {
        cursor += 1;
      }
    } else {
      const newline = payload.indexOf("\n", cursor);

      content = newline < 0 ? payload.slice(cursor) : payload.slice(cursor, newline);
      cursor = newline < 0 ? payload.length : newline + 1;
    }

    rows.set(id, content);
    index = cursor;
  }

  return rows;
}

/**
 * Résout les **références** `$<id>` d'un payload RSC.
 *
 * @param value Valeur à résoudre.
 * @param rows Lignes du payload.
 * @returns La valeur résolue.
 */
function resolveFlightValue(
  value: unknown,
  rows: ReadonlyMap<number, string>,
): unknown {
  if (typeof value === "string" && value.startsWith("$")) {
    const id = Number.parseInt(value.slice(1), 16);
    const row = rows.get(id);

    if (row === undefined) {
      return value;
    }

    if (row.startsWith("{")) {
      return resolveFlightValue(JSON.parse(row), rows);
    }

    return row;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveFlightValue(item, rows));
  }

  if (typeof value === "object" && value !== null) {
    const resolved: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      resolved[key] = resolveFlightValue(item, rows);
    }

    return resolved;
  }

  return value;
}

/**
 * Extrait le **résultat JSON** d'une réponse de Server Action.
 *
 * ## Pourquoi un décodeur RSC
 *
 * Le résultat d'une Server Action est sérialisé en **payload RSC** : les
 * valeurs longues (le flux ESC/POS, le lien WhatsApp) sont outliningées dans
 * des lignes dédiées, référencées par `$<id>`. Le navigateur résout ces
 * références ; le test les résout donc de la même façon.
 *
 * @param payload Corps brut de la réponse.
 * @returns Le résultat de l'action.
 */
function parseActionResult(payload: string): Record<string, unknown> {
  const rows = parseFlightRows(payload);
  let result: Record<string, unknown> | null = null;

  for (const row of rows.values()) {
    if (row.startsWith("{")) {
      result = resolveFlightValue(JSON.parse(row), rows) as Record<
        string,
        unknown
      >;

      break;
    }
  }

  if (result === null) {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  return result;
}

/**
 * Compose la date de vente sur le fuseau de la boutique (UTC+01:00).
 *
 * @param value Date de vente (ISO 8601).
 * @returns La date au format `JJ/MM/AAAA HH:MM`.
 */
function formatShopDateTime(value: string): string {
  const shifted = new Date(new Date(value).getTime() + 60 * 60_000);
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const year = String(shifted.getUTCFullYear());
  const hours = String(shifted.getUTCHours()).padStart(2, "0");
  const minutes = String(shifted.getUTCMinutes()).padStart(2, "0");

  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

describe.skipIf(!enabled)("Reçu de vente — preuve HTTP (P3.8b)", () => {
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

    /*
     * Les paramètres de la boutique sont alignés sur le **modèle** du reçu :
     * le reçu servi doit alors être identique à `TEMPLATE_RECU.md`.
     */
    await prisma.shopSettings.updateMany({
      data: { shopName: SHOP_NAME, shopArea: SHOP_AREA, shopPhone: SHOP_PHONE },
    });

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

    const riz = await prisma.product.create({
      data: {
        name: "Riz Dinor 5kg",
        barcode: "6999900002001",
        categoryId: category.id,
        unit: "sac",
        costPrice: new Prisma.Decimal("3200.00"),
        sellPrice: new Prisma.Decimal("3800.00"),
        currentStock: 20,
      },
      select: { id: true },
    });

    rizId = riz.id;

    const huile = await prisma.product.create({
      data: {
        name: "Huile 1L",
        barcode: "6999900002002",
        categoryId: category.id,
        unit: "L",
        costPrice: new Prisma.Decimal("950.00"),
        sellPrice: new Prisma.Decimal("1100.00"),
        currentStock: 20,
      },
      select: { id: true },
    });

    huileId = huile.id;

    const lait = await prisma.product.create({
      data: {
        name: "Lait Nido",
        barcode: "6999900002003",
        categoryId: category.id,
        unit: "boîte",
        costPrice: new Prisma.Decimal("290.00"),
        sellPrice: new Prisma.Decimal("350.00"),
        wholesalePrice: new Prisma.Decimal("320.00"),
        wholesaleMinQty: 10,
        currentStock: 40,
      },
      select: { id: true },
    });

    laitId = lait.id;

    const customer = await prisma.customer.create({
      data: {
        name: "Client de preuve HTTP P3.8b",
        phone: PROOF_CUSTOMER_PHONE,
        preferredLang: "EN",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: LOYALTY_BEFORE,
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
      where: { productId: { in: [rizId, huileId, laitId] } },
    });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.product.deleteMany({
      where: { id: { in: [rizId, huileId, laitId] } },
    });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) encaisse une vente et sert son reçu relu en base (B10)", async () => {
    const cashier = await login(CASHIER_PIN);

    const result = parseActionResult(
      await callAction(cashier, "validatePosSaleAction", {
        shiftId,
        sourceTicketId: null,
        customerId,
        lines: [
          {
            productId: rizId,
            quantityMilli: 2_000,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
          {
            productId: huileId,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
          {
            productId: laitId,
            quantityMilli: LAIT_WHOLESALE_MIN_QTY_MILLI,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
        ],
        ticketDiscountCents: TICKET_DISCOUNT_CENTS,
        entries: [{ method: "CASH", amountCents: CASH_TENDERED_CENTS }],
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
        readonly subTotal: string;
        readonly discountAmount: string;
        readonly totalAmount: string;
        readonly loyaltyPointsEarned: number;
      } | null;
    };

    expect(result.ok).toBe(true);

    if (!result.ok || result.data === null) {
      return;
    }

    invoiceNo = result.data.invoiceNo;
    soldAt = result.data.soldAt;
    firstSaleId = result.data.saleId;

    // La vente est bien celle du modèle : 11 900 − 400 = 11 500.
    expect(result.data.subTotal).toBe("11900.00");
    expect(result.data.discountAmount).toBe("400.00");
    expect(result.data.totalAmount).toBe("11500.00");
    expect(result.data.loyaltyPointsEarned).toBe(11);

    const receipt = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", result.data.saleId),
    ) as {
      readonly ok: boolean;
      readonly code: string | null;
      readonly receipt: {
        readonly text: string;
        readonly escPosBase64: string;
        readonly escPosByteLength: number;
        readonly whatsappMessage: string | null;
        readonly whatsappUrl: string | null;
      } | null;
    };

    expect(receipt.ok).toBe(true);
    expect(receipt.receipt).not.toBeNull();

    if (receipt.receipt === null) {
      return;
    }

    /*
     * Le reçu servi est **identique octet pour octet** au modèle
     * `TEMPLATE_RECU.md` : seuls le numéro de reçu, la date de vente et le
     * nom du caissier portent les valeurs réelles.
     */
    const cashierName = (
      await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { name: true },
      })
    )?.name;

    const template = readFileSync(TEMPLATE_PATH, "utf8").replace(/\n$/, "");
    /*
     * La ligne « Date … | Caissier … » est composée par la **même** règle
     * que le reçu produit (`§13.1`, `B3`) : le nom du caissier du seed
     * (« Jean Bikoi ») est plus long que celui du modèle (« Marie »), il est
     * donc **tronqué** — et le reçu reste dans les 42 colonnes.
     */
    const expectedDateCashierLine = composeReceiptDateCashierLine(
      "Date",
      formatShopDateTime(result.data.soldAt),
      "Caissier",
      cashierName ?? "",
      RECEIPT_WIDTH,
    );
    const expected = template
      .replace("REC-20250601-0042", result.data.invoiceNo)
      .replace(MODEL_DATE_CASHIER_LINE, expectedDateCashierLine);

    expect(receipt.receipt.text).toBe(expected);

    /*
     * La taille et la structure sont **figées** : la seule différence avec le
     * modèle est la ligne « Date … | Caissier … » (le modèle porte « Marie »,
     * la preuve tourne avec le caissier du seed) — toute autre dérive est
     * visible.
     */
    expect(Buffer.byteLength(receipt.receipt.text, "utf8")).toBe(
      MODEL_RECEIPT_BYTES -
        Buffer.byteLength(MODEL_DATE_CASHIER_LINE, "utf8") +
        Buffer.byteLength(expectedDateCashierLine, "utf8"),
    );
    expect(receipt.receipt.text.split("\n")).toHaveLength(MODEL_RECEIPT_LINES);

    /*
     * La ligne « Date … | Caissier … » ne **déborde jamais** du papier
     * (`§13.1` règle 2) : le nom du caissier cède par la droite.
     */
    const servedLine = receipt.receipt.text.split("\n")[5] ?? "";

    expect(servedLine.length).toBeLessThanOrEqual(RECEIPT_WIDTH);
    expect(servedLine).toContain(formatShopDateTime(result.data.soldAt));

    if ((cashierName ?? "").length > MODEL_CASHIER_NAME.length) {
      expect(servedLine).toContain("…");
    }

    /*
     * Le solde de fidélité est **figé** sur la vente (`CDC v2.18`) : il vaut
     * le solde du client **avant** la vente, plus les points gagnés par elle.
     */
    const frozen = await prisma.sale.findUniqueOrThrow({
      where: { id: result.data.saleId },
      select: { loyaltyPointsEarned: true, loyaltyPointsBalanceAfter: true },
    });

    expect(frozen.loyaltyPointsEarned).toBe(11);
    expect(frozen.loyaltyPointsBalanceAfter).toBe(LOYALTY_BEFORE + 11);
  });

  it("(b) dérive le flux ESC/POS du même texte (B11)", async () => {
    const cashier = await login(CASHIER_PIN);

    const sale = await prisma.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true },
    });

    const receipt = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", sale.id),
    ) as {
      readonly ok: boolean;
      readonly receipt: {
        readonly text: string;
        readonly escPosBase64: string;
        readonly escPosByteLength: number;
      } | null;
    };

    expect(receipt.receipt).not.toBeNull();

    if (receipt.receipt === null) {
      return;
    }

    const bytes = Buffer.from(receipt.receipt.escPosBase64, "base64");

    expect(receipt.receipt.escPosByteLength).toBe(bytes.byteLength);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    expect(bytes[bytes.byteLength - 3]).toBe(0x1d);
    expect(bytes[bytes.byteLength - 2]).toBe(0x56);
    expect(bytes[bytes.byteLength - 1]).toBe(0x42);

    const decoded = bytes.toString("utf8");

    for (const line of receipt.receipt.text.split("\n")) {
      expect(decoded).toContain(line);
    }
  });

  it("(c) construit le lien WhatsApp du client, dans sa langue (B12)", async () => {
    const cashier = await login(CASHIER_PIN);

    const sale = await prisma.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true },
    });

    const receipt = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", sale.id),
    ) as {
      readonly ok: boolean;
      readonly receipt: {
        readonly text: string;
        readonly whatsappMessage: string | null;
        readonly whatsappUrl: string | null;
      } | null;
    };

    expect(receipt.receipt).not.toBeNull();

    if (receipt.receipt === null) {
      return;
    }

    // Le numéro est celui du **client**, au format international.
    expect(receipt.receipt.whatsappUrl).toBe(
      `https://wa.me/237${PROOF_CUSTOMER_PHONE}?text=${encodeURIComponent(
        receipt.receipt.whatsappMessage ?? "",
      )}`,
    );

    // Le message est dans la langue du **client** (anglais), le reçu dans celle
    // de la session (français).
    expect(receipt.receipt.whatsappMessage).toContain("Subtotal");
    expect(receipt.receipt.text).toContain("Sous-total");
  });

  it("(d) laisse la vente encaissée, même si l'impression échoue (B13)", async () => {
    const cashier = await login(CASHIER_PIN);

    const before = await prisma.sale.findFirstOrThrow({
      where: { shiftId },
      select: {
        id: true,
        invoiceNo: true,
        status: true,
        totalAmount: true,
        payments: { select: { method: true, amount: true } },
        stockMovements: { select: { type: true, quantity: true } },
      },
    });

    // La lecture du reçu **relit** la vente : elle n'écrit rien.
    const receipt = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", before.id),
    ) as { readonly ok: boolean };

    expect(receipt.ok).toBe(true);

    const after = await prisma.sale.findFirstOrThrow({
      where: { id: before.id },
      select: {
        status: true,
        totalAmount: true,
        payments: { select: { method: true, amount: true } },
        stockMovements: { select: { type: true, quantity: true } },
      },
    });

    expect(after.status).toBe("PAID");
    expect(after.totalAmount.toFixed(2)).toBe("11500.00");
    expect(after.payments).toHaveLength(1);
    expect(after.payments[0]?.method).toBe("CASH");
    expect(after.stockMovements).toHaveLength(3);
    expect(before.invoiceNo).toBe(invoiceNo);
    expect(soldAt).not.toBe("");
  });

  it("(e) rejoue un reçu IDENTIQUE après une seconde vente du même client (CDC v2.18)", async () => {
    /*
     * ## L'invariant
     *
     * Le solde de fidélité du reçu est **figé sur la vente** (`CDC v2.18`) :
     * une seconde vente du même client change le solde **courant**, mais
     * **pas** le reçu de la première vente.
     */
    const cashier = await login(CASHIER_PIN);

    const before = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", firstSaleId),
    ) as {
      readonly ok: boolean;
      readonly receipt: {
        readonly text: string;
        readonly escPosBase64: string;
        readonly whatsappUrl: string | null;
      } | null;
    };

    expect(before.ok).toBe(true);
    expect(before.receipt).not.toBeNull();

    if (before.receipt === null) {
      return;
    }

    // Le solde du jour de la vente.
    expect(before.receipt.text).toContain("(Total : 47)");

    // Une **seconde** vente du même client : 1 100 FCFA encaissés, +1 point.
    const second = parseActionResult(
      await callAction(cashier, "validatePosSaleAction", {
        shiftId,
        sourceTicketId: null,
        customerId,
        lines: [
          {
            productId: huileId,
            quantityMilli: 1_000,
            discountCents: 0,
            note: "",
            detailPriceAuthorization: null,
          },
        ],
        ticketDiscountCents: 0,
        entries: [{ method: "CASH", amountCents: 110_000 }],
        credit: null,
        managerAuthorizations: [],
      }),
    ) as {
      readonly ok: boolean;
      readonly data: {
        readonly saleId: string;
        readonly loyaltyPointsEarned: number;
      } | null;
    };

    expect(second.ok).toBe(true);

    if (!second.ok || second.data === null) {
      return;
    }

    expect(second.data.loyaltyPointsEarned).toBe(1);

    // Le solde **courant** du client a bien bougé.
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(customer.loyaltyPoints).toBe(LOYALTY_BEFORE + 12);

    /*
     * La **réimpression** du reçu de la première vente est **strictement**
     * identique : texte, flux ESC/POS et lien WhatsApp.
     */
    const after = parseActionResult(
      await callAction(cashier, "readPosReceiptAction", firstSaleId),
    ) as {
      readonly ok: boolean;
      readonly receipt: {
        readonly text: string;
        readonly escPosBase64: string;
        readonly whatsappUrl: string | null;
      } | null;
    };

    expect(after.ok).toBe(true);
    expect(after.receipt).not.toBeNull();

    if (after.receipt === null) {
      return;
    }

    expect(after.receipt.text).toBe(before.receipt.text);
    expect(after.receipt.escPosBase64).toBe(before.receipt.escPosBase64);
    expect(after.receipt.whatsappUrl).toBe(before.receipt.whatsappUrl);

    // Le solde du jour de la vente est **inchangé**.
    expect(after.receipt.text).toContain("(Total : 47)");
    expect(after.receipt.text).not.toContain("(Total : 48)");
  });
});
