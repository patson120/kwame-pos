import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { MovementType, Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du chemin complet **vente + décomposition** —
 * `RG-002`, `RG-001`, `CTX-06`, `FCT-503`, `AC-03`, `NFR-03`.
 *
 * ## Ce que cette preuve établit
 *
 * Le moteur de décomposition a été prouvé **au niveau du stock** par
 * `pack-http-proof.test.ts` (`P2.2`) : carton 12 → 11, détail 0 → 24, deux
 * mouvements `PACK_BREAKDOWN`. Le **5ᵉ critère de la gate P2** exige autre
 * chose : « la vente d'un produit en rupture **décompose le carton parent** et
 * la vente **se poursuit** ».
 *
 * Cette preuve interroge l'**application réellement servie** (build de
 * production, `npm run start`) et prouve donc, sur le **seed §14** :
 *
 * - (a) la vente d'un **détail en rupture** (stock 0) décompose le carton
 *   parent du §14 (`Carton Nido (24 boîtes)`) : **deux** mouvements
 *   `PACK_BREAKDOWN` (parent **−1**, détail **+24**) sont écrits ;
 * - (b) la vente **se poursuit** : elle est `PAID`, porte un numéro de reçu
 *   `REC-…`, une date de vente, et des lignes aux bonnes quantités et prix ;
 * - (c) les mouvements `SALE_OUT` (quantités **négatives**) sont écrits
 *   **dans la même transaction** que les mouvements `PACK_BREAKDOWN` : ils
 *   portent le **même** `saleId` ;
 * - (d) le **stock** est réconcilié : `Product.currentStock` du parent et du
 *   détail est cohérent avec la somme des mouvements, et l'invariant
 *   « Σ lots = `currentStock` » est vrai pour les deux produits ;
 * - (e) **0 vente orpheline** : chaque ligne de vente porte son mouvement de
 *   sortie, et aucun mouvement `SALE_OUT` ne traîne sans ligne ;
 * - (f) **rollback intégral** : quand la décomposition **échoue** (stock
 *   parent insuffisant), la vente est refusée et **rien** n'est écrit — ni
 *   vente, ni mouvement, ni stock, ni lot ;
 * - (g) la preuve est **rejouable** : le nettoyage restitue la base à son
 *   état initial, et le numéro de reçu attribué est **unique** en base.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P38C_PACK_SALE_PROOF=1` est positionnée. Les preuves HTTP se
 * rejouent **une par une** : elles partagent la même base.
 *
 * @example
 * P38C_PACK_SALE_PROOF=1 npx vitest run src/lib/__tests__/p38c-pack-sale-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL =
  process.env["P38C_PACK_SALE_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P38C_PACK_SALE_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.8c — décomposition";

/** Code-barres du carton parent du §14. */
const PARENT_BARCODE = "6134001234504";

/** Code-barres du produit détail du §14. */
const CHILD_BARCODE = "6134001234503";

/** Numéro de lot du carton parent du §14. */
const PARENT_BATCH_NUMBER = "LOT-NIDO-001";

/** Nombre d'unités détail contenues dans un carton du §14. */
const PACK_SIZE = 24;

/** Quantité **vendue** de détail (en unités) — supérieure au stock (0). */
const SOLD_QUANTITY = 3;

/** Prix unitaire du détail du §14, en centimes (350 FCFA). */
const CHILD_UNIT_PRICE_CENTS = 35_000;

/** Total de la vente témoin, en centimes (3 × 350 = 1 050 FCFA). */
const SALE_TOTAL_CENTS = CHILD_UNIT_PRICE_CENTS * SOLD_QUANTITY;

/** Stock du carton parent du §14 **avant** la preuve. */
const PARENT_STOCK_BEFORE = 12;

/** Quantité du lot parent du §14 **avant** la preuve. */
const PARENT_BATCH_QUANTITY_BEFORE = 12;

/** Stock du détail du §14 **avant** la preuve (en rupture). */
const CHILD_STOCK_BEFORE = 0;

/** Nombre de cartons du couple **dédié au rollback**. */
const ROLLBACK_PACK_SIZE = 24;

/** Stock du carton du couple dédié au rollback. */
const ROLLBACK_PARENT_STOCK = 1;

/** Quantité du lot du carton du couple dédié au rollback. */
const ROLLBACK_PARENT_BATCH_QUANTITY = 1;

/**
 * Quantité demandée au couple dédié au rollback.
 *
 * Elle dépasse **deux** cartons : la première décomposition réussit, la
 * seconde échoue (`parent-unavailable`) — c'est ce qui prouve que
 * l'échec **annule** la décomposition déjà effectuée.
 */
const ROLLBACK_QUANTITY = ROLLBACK_PACK_SIZE * 2 + 1;

/** Prix unitaire du détail du couple dédié au rollback, en centimes. */
const ROLLBACK_UNIT_PRICE_CENTS = 15_000;

/** Code-barres du carton du couple dédié au rollback. */
const ROLLBACK_PARENT_BARCODE = "6999900038001";

/** Code-barres du détail du couple dédié au rollback. */
const ROLLBACK_CHILD_BARCODE = "6999900038002";

/** Bundle serveur de l'écran `/pos`. */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

/** Identifiant du carton parent du §14. */
let parentId = "";

/** Identifiant du produit détail du §14. */
let childId = "";

/** Identifiant du carton du couple dédié au rollback. */
let rollbackParentId = "";

/** Identifiant du détail du couple dédié au rollback. */
let rollbackChildId = "";

/** Identifiant de la vente encaissée par la preuve. */
let saleId = "";

/** Numéro de reçu de la vente encaissée par la preuve. */
let invoiceNo = "";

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
 * @param bundlePath Chemin du bundle serveur qui porte l'action.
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
 * Découpe un **payload RSC** (React Server Components) en lignes.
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

/**
 * Nettoie **toutes** les données de la preuve et restitue le seed.
 *
 * La fonction est **idempotente** : elle est appelée par le test de
 * restauration, puis par `afterAll` (qui garantit le nettoyage même si un
 * test échoue).
 */
async function cleanup(): Promise<void> {
  /*
   * Journal d'audit : filtre **borné** — le shift, la vente et le numéro de
   * reçu de la preuve. La **trace de décomposition** (`STOCK_PACK_BREAKDOWN`,
   * sous-lot `P8.4`) porte le `saleId` : elle est supprimée avec la vente,
   * sans quoi la base resterait à 136/137 au contrôle.
   */
  const auditScopes: { details: { contains: string } }[] = [];

  if (shiftId !== "") {
    auditScopes.push({ details: { contains: shiftId } });
  }

  if (saleId !== "") {
    auditScopes.push({ details: { contains: saleId } });
  }

  if (invoiceNo !== "") {
    auditScopes.push({ details: { contains: invoiceNo } });
  }

  if (auditScopes.length > 0) {
    await prisma.auditLog.deleteMany({ where: { OR: auditScopes } });
  }

  await prisma.stockMovement.deleteMany({
    where: {
      productId: {
        in: [parentId, childId, rollbackParentId, rollbackChildId].filter(
          (id) => id !== "",
        ),
      },
    },
  });

  await prisma.productBatch.deleteMany({
    where: { productId: { in: [childId, rollbackParentId, rollbackChildId] } },
  });

  await prisma.productBatch.updateMany({
    where: { productId: parentId, batchNumber: PARENT_BATCH_NUMBER },
    data: { quantity: PARENT_BATCH_QUANTITY_BEFORE },
  });

  if (parentId !== "") {
    await prisma.product.update({
      where: { id: parentId },
      data: { currentStock: PARENT_STOCK_BEFORE },
    });
  }

  if (childId !== "") {
    await prisma.product.update({
      where: { id: childId },
      data: { currentStock: CHILD_STOCK_BEFORE },
    });
  }

  if (shiftId !== "") {
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
  }

  await prisma.product.deleteMany({
    where: { id: { in: [rollbackParentId, rollbackChildId] } },
  });

  if (registerId !== "") {
    await prisma.register.deleteMany({ where: { id: registerId } });
  }
}

describe.skipIf(!enabled)(
  "Vente d'un produit en rupture — décomposition du carton parent (P3.8c)",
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
          startingCash: new Prisma.Decimal("0.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      const parent = await prisma.product.findUniqueOrThrow({
        where: { barcode: PARENT_BARCODE },
        select: { id: true, childProductId: true, packSize: true },
      });

      parentId = parent.id;

      if (parent.childProductId === null || parent.packSize !== PACK_SIZE) {
        throw new Error("la relation carton → détail du §14 est absente");
      }

      childId = parent.childProductId;

      const child = await prisma.product.findUniqueOrThrow({
        where: { barcode: CHILD_BARCODE },
        select: { id: true },
      });

      if (child.id !== childId) {
        throw new Error("le détail du §14 n'est pas celui du carton parent");
      }

      /*
       * Couple **dédié au rollback** : le carton ne peut fournir qu'un seul
       * carton, alors que la vente en demande deux — la seconde décomposition
       * échoue, et l'ensemble doit être annulé.
       */
      const rollbackParent = await prisma.product.create({
        data: {
          name: "Carton de preuve HTTP P3.8c (rollback)",
          barcode: ROLLBACK_PARENT_BARCODE,
          categoryId: category.id,
          unit: "carton",
          costPrice: new Prisma.Decimal("1000.00"),
          sellPrice: new Prisma.Decimal("1500.00"),
          currentStock: ROLLBACK_PARENT_STOCK,
          isParentPack: true,
          packSize: ROLLBACK_PACK_SIZE,
          batches: {
            create: {
              batchNumber: "LOT-P38C-ROLLBACK",
              quantity: ROLLBACK_PARENT_BATCH_QUANTITY,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      rollbackParentId = rollbackParent.id;

      const rollbackChild = await prisma.product.create({
        data: {
          name: "Détail de preuve HTTP P3.8c (rollback)",
          barcode: ROLLBACK_CHILD_BARCODE,
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("100.00"),
          sellPrice: new Prisma.Decimal("150.00"),
          currentStock: 0,
        },
        select: { id: true },
      });

      rollbackChildId = rollbackChild.id;

      await prisma.product.update({
        where: { id: rollbackParentId },
        data: { childProductId: rollbackChildId },
      });
    });

    afterAll(async () => {
      await cleanup();
      await prisma.$disconnect();
    });

    it("(a) décompose le carton parent et poursuit la vente", async () => {
      const cashier = await login(CASHIER_PIN);

      const result = parseActionResult(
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
                productId: childId,
                quantityMilli: SOLD_QUANTITY * 1_000,
                discountCents: 0,
                note: "",
                detailPriceAuthorization: null,
              },
            ],
            ticketDiscountCents: 0,
            entries: [{ method: "CASH", amountCents: SALE_TOTAL_CENTS }],
            credit: null,
            managerAuthorizations: [],
          },
        ),
      ) as {
        readonly ok: boolean;
        readonly code: string | null;
        readonly data: {
          readonly saleId: string;
          readonly invoiceNo: string;
          readonly soldAt: string;
          readonly totalAmount: string;
        } | null;
      };

      // La vente **aboutit** : elle n'est pas refusée pour rupture de stock.
      expect(result.ok).toBe(true);
      expect(result.code).toBeNull();

      if (!result.ok || result.data === null) {
        return;
      }

      saleId = result.data.saleId;
      invoiceNo = result.data.invoiceNo;

      expect(result.data.totalAmount).toBe("1050.00");

      // Le numéro de reçu est **unique** en base (`REC-AAAAmmjj-XXXX`).
      expect(invoiceNo).toMatch(/^REC-\d{8}-\d{4}$/);
      expect(
        await prisma.sale.count({ where: { invoiceNo } }),
      ).toBe(1);

      const sale = await prisma.sale.findUniqueOrThrow({
        where: { id: saleId },
        select: {
          status: true,
          soldAt: true,
          totalAmount: true,
          items: {
            select: {
              productId: true,
              quantity: true,
              unitPrice: true,
              totalPrice: true,
            },
          },
        },
      });

      // La vente est **encaissée**, datée, et ses lignes sont exactes.
      expect(sale.status).toBe("PAID");
      expect(sale.soldAt).not.toBeNull();
      expect(sale.totalAmount.toFixed(2)).toBe("1050.00");
      expect(sale.items).toHaveLength(1);
      expect(sale.items[0]?.productId).toBe(childId);
      expect(sale.items[0]?.quantity).toBe(SOLD_QUANTITY);
      expect(sale.items[0]?.unitPrice.toFixed(2)).toBe("350.00");
      expect(sale.items[0]?.totalPrice.toFixed(2)).toBe("1050.00");

      const movements = await prisma.stockMovement.findMany({
        where: { saleId },
        orderBy: { createdAt: "asc" },
        select: {
          productId: true,
          type: true,
          quantity: true,
          unitCost: true,
          reason: true,
          userId: true,
        },
      });

      // Trois mouvements : **deux** de décomposition, **un** de sortie.
      expect(movements).toHaveLength(3);

      const breakdown = movements.filter(
        (movement) => movement.type === MovementType.PACK_BREAKDOWN,
      );
      const saleOut = movements.filter(
        (movement) => movement.type === MovementType.SALE_OUT,
      );

      expect(breakdown).toHaveLength(2);
      expect(saleOut).toHaveLength(1);

      const parentBreakdown = breakdown.find(
        (movement) => movement.productId === parentId,
      );
      const childBreakdown = breakdown.find(
        (movement) => movement.productId === childId,
      );

      // Le carton parent sort de **−1**, le détail entre de **+packSize**.
      expect(parentBreakdown?.quantity).toBe(-1);
      expect(parentBreakdown?.unitCost.toFixed(2)).toBe("6500.00");
      expect(childBreakdown?.quantity).toBe(PACK_SIZE);
      expect(childBreakdown?.unitCost.toFixed(2)).toBe("290.00");

      // Les mouvements portent le **même** `saleId` : ils sont écrits dans la
      // **même transaction** que la vente (`RG-001`).
      expect(parentBreakdown?.userId).not.toBeNull();
      expect(parentBreakdown?.reason).toBe(invoiceNo);
      expect(childBreakdown?.reason).toBe(invoiceNo);

      // La sortie de vente est **négative**.
      expect(saleOut[0]?.productId).toBe(childId);
      expect(saleOut[0]?.quantity).toBe(-SOLD_QUANTITY);
      expect(saleOut[0]?.reason).toBe(invoiceNo);

      // **0 vente orpheline** : une ligne de vente, un mouvement de sortie.
      expect(saleOut).toHaveLength(sale.items.length);

      /*
       * Aucune ligne de vente n'est **orpheline** : chacune porte son
       * mouvement de sortie, de quantité exactement opposée.
       */
      for (const item of sale.items) {
        const matching = saleOut.filter(
          (movement) =>
            movement.productId === item.productId &&
            movement.quantity === -item.quantity,
        );

        expect(matching).toHaveLength(1);
      }

      const parent = await prisma.product.findUniqueOrThrow({
        where: { id: parentId },
        select: { currentStock: true },
      });

      const child = await prisma.product.findUniqueOrThrow({
        where: { id: childId },
        select: { currentStock: true },
      });

      // Le stock est **réconcilié** : le carton a cédé une unité, le détail
      // a reçu le carton puis a cédé les unités vendues.
      expect(parent.currentStock).toBe(PARENT_STOCK_BEFORE - 1);
      expect(child.currentStock).toBe(
        CHILD_STOCK_BEFORE + PACK_SIZE - SOLD_QUANTITY,
      );

      // Le stock est **cohérent avec la somme des mouvements** de la vente.
      for (const [productId, before] of [
        [parentId, PARENT_STOCK_BEFORE],
        [childId, CHILD_STOCK_BEFORE],
      ] as const) {
        const sum = movements
          .filter((movement) => movement.productId === productId)
          .reduce((total, movement) => total + movement.quantity, 0);

        const after = await prisma.product.findUniqueOrThrow({
          where: { id: productId },
          select: { currentStock: true },
        });

        expect(after.currentStock).toBe(before + sum);
      }

      const parentBatch = await prisma.productBatch.findFirstOrThrow({
        where: { productId: parentId, batchNumber: PARENT_BATCH_NUMBER },
        select: { quantity: true },
      });

      expect(parentBatch.quantity).toBe(PARENT_BATCH_QUANTITY_BEFORE - 1);

      // L'invariant « Σ lots = `currentStock` » est vrai des deux côtés.
      for (const productId of [parentId, childId]) {
        const sum = await prisma.productBatch.aggregate({
          where: { productId },
          _sum: { quantity: true },
        });

        const stock = await prisma.product.findUniqueOrThrow({
          where: { id: productId },
          select: { currentStock: true },
        });

        expect(sum._sum.quantity).toBe(stock.currentStock);
      }

      // Le lot du détail **hérite** du numéro et de la péremption du parent.
      const childBatch = await prisma.productBatch.findFirstOrThrow({
        where: { productId: childId },
        select: { batchNumber: true, quantity: true },
      });

      expect(childBatch.batchNumber).toBe(PARENT_BATCH_NUMBER);
      expect(childBatch.quantity).toBe(PACK_SIZE - SOLD_QUANTITY);

      // La trace d'audit de la vente est écrite (`SEC-01`).
      const audit = await prisma.auditLog.findFirst({
        where: { action: "SALE_VALIDATED", details: { contains: invoiceNo } },
        select: { details: true },
      });

      expect(audit).not.toBeNull();
    }, 60_000);

    it("(b) annule tout quand la décomposition échoue (rollback intégral)", async () => {
      const cashier = await login(CASHIER_PIN);

      const parentBefore = await prisma.product.findUniqueOrThrow({
        where: { id: rollbackParentId },
        select: { currentStock: true },
      });

      const childBefore = await prisma.product.findUniqueOrThrow({
        where: { id: rollbackChildId },
        select: { currentStock: true },
      });

      const salesBefore = await prisma.sale.count({ where: { shiftId } });

      const result = parseActionResult(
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
                productId: rollbackChildId,
                quantityMilli: ROLLBACK_QUANTITY * 1_000,
                discountCents: 0,
                note: "",
                detailPriceAuthorization: null,
              },
            ],
            ticketDiscountCents: 0,
            entries: [
              {
                method: "CASH",
                amountCents:
                  ROLLBACK_QUANTITY * ROLLBACK_UNIT_PRICE_CENTS,
              },
            ],
            credit: null,
            managerAuthorizations: [],
          },
        ),
      ) as { readonly ok: boolean; readonly code: string | null };

      // La vente est **refusée** : le stock parent ne suffit pas.
      expect(result.ok).toBe(false);
      expect(result.code).toBe("stock-unavailable");

      // **0 écriture** : aucune vente, aucun mouvement, aucun lot créé.
      expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);

      const movements = await prisma.stockMovement.findMany({
        where: { productId: { in: [rollbackParentId, rollbackChildId] } },
        select: { id: true },
      });

      expect(movements).toHaveLength(0);

      const parentAfter = await prisma.product.findUniqueOrThrow({
        where: { id: rollbackParentId },
        select: { currentStock: true },
      });

      const childAfter = await prisma.product.findUniqueOrThrow({
        where: { id: rollbackChildId },
        select: { currentStock: true },
      });

      // Les stocks sont **inchangés** : la première décomposition, qui avait
      // réussi, a été annulée avec le reste.
      expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
      expect(childAfter.currentStock).toBe(childBefore.currentStock);

      const batches = await prisma.productBatch.findMany({
        where: { productId: rollbackChildId },
        select: { id: true },
      });

      expect(batches).toHaveLength(0);

      const parentBatch = await prisma.productBatch.findFirstOrThrow({
        where: { productId: rollbackParentId },
        select: { quantity: true },
      });

      expect(parentBatch.quantity).toBe(ROLLBACK_PARENT_BATCH_QUANTITY);

      // Aucune trace d'audit de vente n'est laissée par l'opération refusée.
      const audits = await prisma.auditLog.findMany({
        where: { action: "SALE_VALIDATED", details: { contains: shiftId } },
        select: { id: true },
      });

      expect(audits).toHaveLength(1);
    }, 60_000);

    it("(c) restitue la base à son état initial (rejouabilité)", async () => {
      await cleanup();

      // Le §14 est **restitué** à l'identique.
      const parent = await prisma.product.findUniqueOrThrow({
        where: { id: parentId },
        select: { currentStock: true },
      });

      const child = await prisma.product.findUniqueOrThrow({
        where: { id: childId },
        select: { currentStock: true },
      });

      expect(parent.currentStock).toBe(PARENT_STOCK_BEFORE);
      expect(child.currentStock).toBe(CHILD_STOCK_BEFORE);

      const parentBatch = await prisma.productBatch.findFirstOrThrow({
        where: { productId: parentId, batchNumber: PARENT_BATCH_NUMBER },
        select: { quantity: true },
      });

      expect(parentBatch.quantity).toBe(PARENT_BATCH_QUANTITY_BEFORE);

      // Le détail ne porte **plus aucun lot** : l'invariant du §14.5 est
      // rétabli.
      expect(
        await prisma.productBatch.count({ where: { productId: childId } }),
      ).toBe(0);

      // Aucun mouvement, aucune vente, aucune trace d'audit ne subsiste.
      expect(
        await prisma.stockMovement.count({
          where: {
            productId: {
              in: [parentId, childId, rollbackParentId, rollbackChildId],
            },
          },
        }),
      ).toBe(0);

      expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);

      expect(
        await prisma.auditLog.count({
          where: { details: { contains: shiftId } },
        }),
      ).toBe(0);

      expect(await prisma.shift.count({ where: { id: shiftId } })).toBe(0);
      expect(await prisma.register.count({ where: { id: registerId } })).toBe(0);

      // Le couple dédié au rollback a disparu.
      expect(
        await prisma.product.count({
          where: { id: { in: [rollbackParentId, rollbackChildId] } },
        }),
      ).toBe(0);

      // Le numéro de reçu attribué n'est **plus** porté par aucune vente.
      expect(await prisma.sale.count({ where: { invoiceNo } })).toBe(0);

      console.log(
        [
          "Preuve HTTP — décomposition du carton parent sur une vente réelle :",
          `  vente ${invoiceNo} : 3 boîtes vendues, détail en rupture (stock 0)`,
          `  carton : ${String(PARENT_STOCK_BEFORE)} → ${String(PARENT_STOCK_BEFORE - 1)} (mouvement PACK_BREAKDOWN −1)`,
          `  détail : ${String(CHILD_STOCK_BEFORE)} → ${String(CHILD_STOCK_BEFORE + PACK_SIZE - SOLD_QUANTITY)} (PACK_BREAKDOWN +${String(PACK_SIZE)}, SALE_OUT −${String(SOLD_QUANTITY)})`,
          "  rollback : décomposition impossible → 0 écriture (ni vente, ni mouvement, ni stock)",
        ].join("\n"),
      );
    }, 60_000);
  },
);
