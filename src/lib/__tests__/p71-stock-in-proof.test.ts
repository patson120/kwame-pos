import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import {
  STOCK_IN_AUDIT_ACTION,
  STOCK_IN_AUDIT_DETAIL_FIELDS,
} from "@/server/stock/stock-in-audit";

/**
 * Preuve d'exécution **HTTP** de la traçabilité des **réceptions de stock** —
 * sous-lot `P7.1` — `SEC-01`, `FCT-505`, `FCT-504`, `RG-004`, `NFR-03`.
 *
 * La réception de lot faite à la main (panneau « Réception de lot » de
 * `/inventory`) est le geste **le plus fréquent** en boutique : elle
 * **augmente** le stock sans qu'aucun journal ne dise *qui* a reçu *quoi*,
 * *combien* et *à quel coût*. C'est le vecteur du « stock fantôme ».
 *
 * Ce test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) une réception de lot **écrit** une entrée `AuditLog` `STOCK_IN`, et
 *   **une seule**, dont le détail est une **liste blanche** (produit, n° de
 *   lot, quantité, coût unitaire, coût total, péremption, bon de commande,
 *   stock avant/après, motif, auteur) ;
 * - (b) l'entrée est **consultable** dans `/admin/audit` (session `MANAGER`),
 *   et le filtre par action — **dérivé des données** — propose `STOCK_IN`
 *   **sans** que l'écran ait été modifié ;
 * - (c) **atomicité** : une réception **échouée** ne laisse **ni** mouvement
 *   **ni** trace (`RG-001`, `NFR-03`) ;
 * - (d) **non-régression** : une **sortie** de stock n'écrit **pas** d'entrée
 *   `STOCK_IN`, et la réception d'un **bon de commande** conserve **sa** trace
 *   propre (`PURCHASE_ORDER_RECEIVE`) — **une** réception, **une** entrée.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P71_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : les lots créés sont
 * supprimés, les stocks restaurés, le fournisseur de preuve et son bon
 * supprimés, et **aucune** entrée du journal d'audit ne subsiste — l'état
 * final est vérifié par `npm run db:verify` (137/137).
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P71_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P71_HTTP_PROOF"] === "1";

/**
 * Bundle serveur de la route `/inventory` — il porte les Server Actions du
 * stock.
 */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/**
 * Bundle serveur de la route `/suppliers` — il porte les Server Actions des
 * fournisseurs et des bons de commande.
 */
const SUPPLIERS_BUNDLE = ".next/server/app/(inventory)/suppliers/page.js";

/**
 * Identifiants des Server Actions — ils sont **relus dans le build** (jamais
 * recopiés en dur) : la preuve reste donc valide après un rebuild.
 */
const ACTION_IDS = {
  get receiveBatch(): string {
    return readActionId("receiveBatchAction", INVENTORY_BUNDLE);
  },
  get recordLoss(): string {
    return readActionId("recordLossAction", INVENTORY_BUNDLE);
  },
  get createSupplier(): string {
    return readActionId("createSupplierAction", SUPPLIERS_BUNDLE);
  },
  get createPurchaseOrder(): string {
    return readActionId("createPurchaseOrderAction", SUPPLIERS_BUNDLE);
  },
  get receivePurchaseOrder(): string {
    return readActionId("receivePurchaseOrderAction", SUPPLIERS_BUNDLE);
  },
};

/** Code-barres du produit reçu par la preuve (produit du seed **avec** lot). */
const RECEIVED_BARCODE = "6134001234502";

/** Code-barres du produit dont le stock est sorti par perte. */
const LOSS_BARCODE = "6134001234506";

/** Code-barres du produit reçu par le bon de commande de la preuve. */
const ORDER_BARCODE = "6134001234512";

/** Numéro de lot reçu par la réception manuelle. */
const PROOF_BATCH_NUMBER = "LOT-P71-HTTP-001";

/** Numéro de lot reçu par le bon de commande. */
const PROOF_ORDER_BATCH_NUMBER = "LOT-P71-CMD-001";

/** Motif saisi par l'opérateur — il marque aussi les entrées du journal. */
const PROOF_REASON = "Preuve HTTP P7.1 — reception";

/** Motif de la sortie par perte. */
const PROOF_LOSS_REASON = "Preuve HTTP P7.1 — perte";

/** Nom du fournisseur créé par la preuve. */
const PROOF_SUPPLIER_NAME = "Fournisseur preuve P7.1";

/** Téléphone du fournisseur créé par la preuve. */
const PROOF_SUPPLIER_PHONE = "69900778899";

/** Client HTTP avec bocal à cookies. */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /** Enregistre les cookies d'une réponse. */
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

  /** Impose un cookie (langue active). */
  set(name: string, value: string): void {
    this.cookies.set(name, value);
  }

  /** Construit l'en-tête `Cookie`. */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /** Effectue une requête HTTP avec le bocal de cookies. */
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
 * Server Actions (`encodeReply`).
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwamep71proof0001";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="_1_${name}"\r\n\r\n${value}\r\n`,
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
 * Appelle une Server Action par le protocole HTTP de Next.js.
 *
 * @param session Session authentifiée.
 * @param path Chemin de la page qui héberge l'action.
 * @param actionId Identifiant de l'action.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps de la réponse.
 */
async function callAction(
  session: Session,
  path: string,
  actionId: string,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": actionId,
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
 * Les balises `<script>` portent le payload RSC : elles sont retirées pour que
 * les assertions portent sur ce que l'utilisateur **voit** réellement. Les
 * **entités HTML** sont ensuite décodées (le détail du journal est affiché
 * tel quel, `D14`).
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Produit reçu par la réception manuelle. */
let receivedProductId = "";
/** Stock initial du produit reçu par la réception manuelle. */
let receivedStock = 0;
/** Produit dont le stock est sorti par perte. */
let lossProductId = "";
/** Stock initial du produit dont le stock est sorti par perte. */
let lossStock = 0;
/** Produit reçu par le bon de commande. */
let orderProductId = "";
/** Stock initial du produit reçu par le bon de commande. */
let orderStock = 0;
/** Identifiant du fournisseur créé par la preuve. */
let supplierId = "";
/** Identifiant du bon de commande créé par la preuve. */
let purchaseOrderId = "";
/** Instant de début de la preuve — il borne les écritures à nettoyer. */
const startedAt = new Date();

describe.skipIf(!enabled)("réceptions de stock — preuve HTTP (P7.1)", () => {
  beforeAll(async () => {
    const received = await prisma.product.findUniqueOrThrow({
      where: { barcode: RECEIVED_BARCODE },
      select: { id: true, currentStock: true },
    });
    const loss = await prisma.product.findUniqueOrThrow({
      where: { barcode: LOSS_BARCODE },
      select: { id: true, currentStock: true },
    });
    const ordered = await prisma.product.findUniqueOrThrow({
      where: { barcode: ORDER_BARCODE },
      select: { id: true, currentStock: true },
    });

    receivedProductId = received.id;
    receivedStock = received.currentStock;
    lossProductId = loss.id;
    lossStock = loss.currentStock;
    orderProductId = ordered.id;
    orderStock = ordered.currentStock;
  });

  afterAll(async () => {
    // Les écritures de la preuve sont supprimées : le journal d'audit, les
    // lots, les mouvements et le bon de commande sont restitués à l'état du
    // seed (`npm run db:verify` doit rester à 137/137).
    const auditScopes: { details: { contains: string } }[] = [
      { details: { contains: "Preuve HTTP P7.1" } },
    ];

    if (supplierId.length > 0) {
      auditScopes.push({ details: { contains: supplierId } });
    }

    await prisma.auditLog.deleteMany({ where: { OR: auditScopes } });

    if (supplierId.length > 0) {
      await prisma.supplierDebt.deleteMany({ where: { supplierId } });
    }

    if (purchaseOrderId.length > 0) {
      await prisma.purchaseOrder.deleteMany({ where: { id: purchaseOrderId } });
    }

    await prisma.productBatch.deleteMany({
      where: {
        OR: [
          { batchNumber: { startsWith: "LOT-P71-" } },
          {
            productId: {
              in: [receivedProductId, lossProductId, orderProductId],
            },
            createdAt: { gte: startedAt },
          },
        ],
      },
    });

    await prisma.stockMovement.deleteMany({
      where: {
        productId: { in: [receivedProductId, lossProductId, orderProductId] },
        createdAt: { gte: startedAt },
      },
    });

    await prisma.product.update({
      where: { id: receivedProductId },
      data: { currentStock: receivedStock },
    });
    await prisma.product.update({
      where: { id: lossProductId },
      data: { currentStock: lossStock },
    });
    await prisma.product.update({
      where: { id: orderProductId },
      data: { currentStock: orderStock },
    });

    if (supplierId.length > 0) {
      await prisma.supplier.deleteMany({ where: { id: supplierId } });
    }

    await prisma.$disconnect();
  });

  it("(a) ecrit une entree STOCK_IN, une seule, en liste blanche", async () => {
    const admin = await login("1234");

    const action = await callAction(admin, "/inventory", ACTION_IDS.receiveBatch, {
      productId: receivedProductId,
      quantity: "5",
      batchNumber: PROOF_BATCH_NUMBER,
      expirationDate: "2099-06-30",
      reason: PROOF_REASON,
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    // Le mouvement `PURCHASE_IN` accompagne la trace.
    const movement = await prisma.stockMovement.findFirst({
      where: {
        productId: receivedProductId,
        type: "PURCHASE_IN",
        reason: PROOF_REASON,
      },
      select: { quantity: true, unitCost: true },
    });

    expect(movement).not.toBeNull();
    expect(movement?.quantity).toBe(5);

    // **Une** entrée d'audit, et une seule.
    const entries = await prisma.auditLog.findMany({
      where: {
        action: STOCK_IN_AUDIT_ACTION,
        details: { contains: PROOF_BATCH_NUMBER },
      },
      select: { userId: true, details: true },
    });

    expect(entries).toHaveLength(1);

    const entry = entries[0];
    expect(entry).toBeDefined();

    const details = JSON.parse(entry?.details ?? "{}") as Record<string, unknown>;

    // Le détail est une **liste blanche** : aucun champ en dehors.
    expect(Object.keys(details).sort()).toEqual(
      [...STOCK_IN_AUDIT_DETAIL_FIELDS].sort(),
    );

    expect(details["productId"]).toBe(receivedProductId);
    expect(details["batchNumber"]).toBe(PROOF_BATCH_NUMBER);
    expect(details["quantity"]).toBe(5);
    // La peremption est portee par l'instant **fige** (minuit local).
    expect(details["expirationDate"]).toBe(new Date(2099, 5, 30).toISOString());
    expect(details["purchaseOrderId"]).toBeNull();
    expect(details["stockBefore"]).toBe(receivedStock);
    expect(details["stockAfter"]).toBe(receivedStock + 5);
    expect(details["reason"]).toBe(PROOF_REASON);
    expect(details["actorId"]).toBe(entry?.userId);

    // Les montants sont des **chaines decimales exactes** (`RG-014`) : jamais
    // un `Float`, jamais de notation exponentielle.
    const unitCost = details["unitCost"];
    const totalCost = details["totalCost"];

    expect(typeof unitCost).toBe("string");
    expect(typeof totalCost).toBe("string");
    expect(String(unitCost)).toMatch(/^\d+(\.\d{1,2})?$/);
    expect(String(totalCost)).toMatch(/^\d+(\.\d{1,2})?$/);
    expect(Number(totalCost)).toBeCloseTo(Number(unitCost) * 5, 2);

    // Le nom du produit est celui **stocké** (`I18N-04`).
    const product = await prisma.product.findUniqueOrThrow({
      where: { id: receivedProductId },
      select: { name: true },
    });

    expect(details["productName"]).toBe(product.name);
  }, 30_000);

  it("(b) rend l'entree consultable dans /admin/audit", async () => {
    const manager = await login("1111");

    const page = await manager.fetch(`${BASE_URL}/admin/audit`);
    expect(page.status).toBe(200);

    const text = visibleText(await page.text());

    // L'action est proposée par le filtre — **dérivé des données** : l'écran
    // n'a pas été modifié pour connaître `STOCK_IN`.
    expect(text).toContain(STOCK_IN_AUDIT_ACTION);
    // Le détail de l'entrée est affiché tel quel.
    expect(text).toContain(PROOF_BATCH_NUMBER);

    // Le filtre par action isole l'entrée.
    const filtered = await manager.fetch(
      `${BASE_URL}/admin/audit?action=${STOCK_IN_AUDIT_ACTION}`,
    );
    expect(filtered.status).toBe(200);

    const filteredText = visibleText(await filtered.text());

    expect(filteredText).toContain(PROOF_BATCH_NUMBER);
    expect(filteredText).not.toContain(PROOF_LOSS_REASON);
  }, 30_000);

  it("(c) n laisse ni mouvement ni trace quand la reception echoue", async () => {
    const admin = await login("1234");

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: receivedProductId },
    });
    const entriesBefore = await prisma.auditLog.count({
      where: {
        action: STOCK_IN_AUDIT_ACTION,
        details: { contains: PROOF_BATCH_NUMBER },
      },
    });

    // Le meme numero de lot : la reception est **refusee**.
    const action = await callAction(admin, "/inventory", ACTION_IDS.receiveBatch, {
      productId: receivedProductId,
      quantity: "5",
      batchNumber: PROOF_BATCH_NUMBER,
      expirationDate: "2099-06-30",
      reason: PROOF_REASON,
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain("duplicate-batch");

    // Ni mouvement, ni trace : la reception **refusee** n'a rien laisse.
    expect(
      await prisma.stockMovement.count({
        where: { productId: receivedProductId },
      }),
    ).toBe(movementsBefore);
    expect(
      await prisma.auditLog.count({
        where: {
          action: STOCK_IN_AUDIT_ACTION,
          details: { contains: PROOF_BATCH_NUMBER },
        },
      }),
    ).toBe(entriesBefore);

    // Le stock est intact.
    const product = await prisma.product.findUniqueOrThrow({
      where: { id: receivedProductId },
      select: { currentStock: true },
    });

    expect(product.currentStock).toBe(receivedStock + 5);
  }, 30_000);

  it("(d) n'ecrit pas STOCK_IN sur une sortie de stock", async () => {
    const admin = await login("1234");

    const entriesBefore = await prisma.auditLog.count({
      where: { action: STOCK_IN_AUDIT_ACTION },
    });

    const action = await callAction(admin, "/inventory", ACTION_IDS.recordLoss, {
      productId: lossProductId,
      quantity: "1",
      type: "LOSS_DAMAGED",
      reason: PROOF_LOSS_REASON,
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    // La sortie est tracee par `STOCK_ADJUST` — et **seulement** par elle.
    const adjusted = await prisma.auditLog.findFirst({
      where: {
        action: "STOCK_ADJUST",
        details: { contains: PROOF_LOSS_REASON },
      },
      select: { details: true },
    });

    expect(adjusted).not.toBeNull();
    expect(
      await prisma.auditLog.count({ where: { action: STOCK_IN_AUDIT_ACTION } }),
    ).toBe(entriesBefore);
  }, 30_000);

  it("(e) conserve la trace propre du bon de commande, sans doublon", async () => {
    const admin = await login("1234");

    // Le fournisseur de la preuve.
    const supplier = await callAction(
      admin,
      "/suppliers",
      ACTION_IDS.createSupplier,
      {
        name: PROOF_SUPPLIER_NAME,
        phone: PROOF_SUPPLIER_PHONE,
        company: "Preuve P7.1",
        address: "",
        unpaidBalance: "0",
      },
    );

    expect(supplier.status).toBe(200);
    expect(supplier.body).toContain('"ok":true');

    const created = await prisma.supplier.findFirstOrThrow({
      where: { name: PROOF_SUPPLIER_NAME },
      select: { id: true },
    });

    supplierId = created.id;

    // Le bon de commande.
    const order = await callAction(
      admin,
      "/suppliers",
      ACTION_IDS.createPurchaseOrder,
      {
        supplierId,
        lineCount: "1",
        productId_0: orderProductId,
        quantity_0: "3",
        unitCost_0: "180.00",
      },
    );

    expect(order.status).toBe(200);
    expect(order.body).toContain('"ok":true');

    const purchaseOrder = await prisma.purchaseOrder.findFirstOrThrow({
      where: { supplierId },
      select: { id: true },
    });

    purchaseOrderId = purchaseOrder.id;

    // La reception du bon.
    const receipt = await callAction(
      admin,
      "/suppliers",
      ACTION_IDS.receivePurchaseOrder,
      {
        purchaseOrderId,
        lineCount: "1",
        batchNumber_0: PROOF_ORDER_BATCH_NUMBER,
        expirationDate_0: "2099-06-30",
        openingExpirationDate_0: "2099-06-30",
      },
    );

    expect(receipt.status).toBe(200);
    expect(receipt.body).toContain('"ok":true');

    // La reception du bon conserve **sa** trace propre.
    const received = await prisma.auditLog.findMany({
      where: {
        action: "PURCHASE_ORDER_RECEIVE",
        details: { contains: purchaseOrderId },
      },
      select: { details: true },
    });

    expect(received).toHaveLength(1);

    // Et **une seule** trace par reception : aucun doublon `STOCK_IN`.
    expect(
      await prisma.auditLog.count({
        where: {
          action: STOCK_IN_AUDIT_ACTION,
          details: { contains: PROOF_ORDER_BATCH_NUMBER },
        },
      }),
    ).toBe(0);
  }, 30_000);
});
