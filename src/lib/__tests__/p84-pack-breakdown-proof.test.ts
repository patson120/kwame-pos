import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { MovementType, Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS,
  STOCK_PACK_BREAKDOWN_AUDIT_ACTION,
} from "@/server/stock/pack-breakdown-audit";

/**
 * Preuve d'exécution **HTTP** de la traçabilité des **décompositions de
 * carton** — sous-lot `P8.4` — `SEC-01`, `FCT-503`, `RG-002`, `RG-001`,
 * `NFR-03`.
 *
 * La décomposition de carton **déplace** de la marchandise : un carton-parent
 * devient des unités détail, dans **un autre lot**, avec **un autre stock**.
 * Les mouvements `PACK_BREAKDOWN` portent l'auteur et l'horodatage, mais ils
 * **n'apparaissaient pas** dans le **journal d'audit** — l'écran
 * `/admin/audit`, seule source de réponse à la question « *qui a décomposé
 * quoi, quand et pourquoi ?* ». C'était le **dernier** écart de l'inventaire
 * anti-fraude.
 *
 * Ce test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) une décomposition **écrit** une entrée `AuditLog`
 *   `STOCK_PACK_BREAKDOWN`, **une seule** pour **N** cartons, dont le détail
 *   est **exactement** la liste blanche (le test échoue si un champ sort de
 *   la liste) ;
 * - (b) l'entrée est **consultable** dans `/admin/audit` (session `MANAGER`)
 *   et le filtre par action — **dérivé des données** — propose
 *   `STOCK_PACK_BREAKDOWN` ;
 * - (c) **atomicité** : une décomposition **échouée** ne laisse **ni**
 *   mouvement **ni** trace (`RG-001`, `NFR-03`) ;
 * - (d) la décomposition **déclenchée par une vente** est tracée **dans la
 *   transaction de la vente**, et sa trace porte le `saleId` ;
 * - (e) **non-régression** : la vente **elle-même** conserve **sa** trace
 *   propre — une vente, **une** entrée de vente, et la décomposition **sa**
 *   entrée (pas de doublon, pas de trace écrasée) ;
 * - (f) **restauration** : la preuve restaure **exactement** l'état du seed
 *   (lots, stocks, mouvements, journal, ventes) ; `npm run db:verify` doit
 *   rester à **137/137** après la preuve.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P84_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : les lots créés sont
 * supprimés, les stocks restaurés, les mouvements et les entrées du journal
 * d'audit de la preuve supprimés (filtre **borné** : motif, identifiant de
 * vente, numéro de reçu, identifiant de shift), le couple de produits
 * dédié à la vente de preuve supprimé, ainsi que la caisse et le shift
 * qu'il a créés.
 *
 * @example
 * P84_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p84-pack-breakdown-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P84_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P84_HTTP_PROOF"] === "1";

/** Code PIN de l'`ADMIN` du seed (permission `stock`). */
const ADMIN_PIN = "1234";

/** Code PIN du `MANAGER` du seed (permission `management`). */
const MANAGER_PIN = "1111";

/** Code PIN du `CASHIER` du seed (permission `checkout`). */
const CASHIER_PIN = "2222";

/** Code-barres du carton parent du §14. */
const PARENT_BARCODE = "6134001234504";

/** Code-barres du produit détail du §14. */
const CHILD_BARCODE = "6134001234503";

/** Numéro de lot du carton parent du §14. */
const PARENT_BATCH_NUMBER = "LOT-NIDO-001";

/** Nombre d'unités détail contenues dans un carton du §14. */
const PACK_SIZE = 24;

/** Stock du carton parent du §14 **avant** la preuve. */
const PARENT_STOCK_BEFORE = 12;

/** Quantité du lot parent du §14 **avant** la preuve. */
const PARENT_BATCH_QUANTITY_BEFORE = 12;

/** Stock du détail du §14 **avant** la preuve (en rupture). */
const CHILD_STOCK_BEFORE = 0;

/** Nombre de cartons décomposés par l'action manuelle de la preuve. */
const MANUAL_PACK_COUNT = 2;

/** Motif saisi par l'opérateur — il marque aussi l'entrée du journal. */
const PROOF_REASON = "Preuve HTTP P8.4 — décomposition";

/**
 * Marqueur commun aux écritures de la preuve.
 *
 * Il permet un nettoyage **borné** du journal d'audit : les entrées de la
 * preuve sont supprimées, les autres restent.
 */
const PROOF_MARKER = "Preuve HTTP P8.4";

/** Code-barres du carton **dédié à la vente** de la preuve. */
const SALE_PARENT_BARCODE = "6999900084001";

/** Code-barres du détail **dédié à la vente** de la preuve. */
const SALE_CHILD_BARCODE = "6999900084002";

/** Numéro de lot du carton dédié à la vente de la preuve. */
const SALE_PARENT_BATCH_NUMBER = "LOT-P84-SALE";

/** Stock du carton dédié à la vente de la preuve (un carton). */
const SALE_PARENT_STOCK = 1;

/** Quantité du lot du carton dédié à la vente de la preuve. */
const SALE_PARENT_BATCH_QUANTITY = 1;

/** Quantité **vendue** de détail — supérieure au stock (0). */
const SOLD_QUANTITY = 3;

/** Prix unitaire du détail dédié à la vente, en centimes (150 FCFA). */
const SALE_CHILD_UNIT_PRICE_CENTS = 15_000;

/** Total de la vente témoin, en centimes (3 × 150 = 450 FCFA). */
const SALE_TOTAL_CENTS = SALE_CHILD_UNIT_PRICE_CENTS * SOLD_QUANTITY;

/** Bundle serveur de l'écran `/inventory`. */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/** Bundle serveur de l'écran `/pos`. */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/** Identifiant du carton parent du §14. */
let parentId = "";

/** Identifiant du produit détail du §14. */
let childId = "";

/** Identifiant du carton dédié à la vente de la preuve. */
let saleParentId = "";

/** Identifiant du détail dédié à la vente de la preuve. */
let saleChildId = "";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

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
   * Effectue une requête HTTP avec le bocal de cookies.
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
  const boundary = "----kwamep84proof0001";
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
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * L'identifiant dépend du **module** qui porte l'action : il est relu dans
 * le bundle servi, jamais recopié en dur — la preuve reste donc valide
 * après un rebuild.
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
 * Appelle une Server Action **de formulaire** par le protocole HTTP de
 * Next.js.
 *
 * @param session Session authentifiée.
 * @param path Chemin de la page qui héberge l'action.
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur portant l'action.
 * @param fields Champs du formulaire.
 * @returns Le corps brut de la réponse.
 */
async function callFormAction(
  session: Session,
  path: string,
  actionName: string,
  bundlePath: string,
  fields: Readonly<Record<string, string>>,
): Promise<string> {
  const actionId = readActionId(actionName, bundlePath);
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

  return response.text();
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

      content = payload.slice(cursor, newline);
      cursor = newline + 1;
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
 * @param rows Lignes du payload RSC.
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
 * Appelle une Server Action **à arguments JSON** par le protocole HTTP de
 * Next.js.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Bundle serveur portant l'action.
 * @param path Route appelée.
 * @param args Arguments transmis à l'action.
 * @returns Le corps brut de la réponse.
 */
async function callJsonAction(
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

/**
 * Nettoie **toutes** les données de la preuve et restitue le seed.
 *
 * La fonction est **idempotente** : elle est appelée par le test de
 * restauration, puis par `afterAll` (qui garantit le nettoyage même si un
 * test échoue).
 */
async function cleanup(): Promise<void> {
  const proofProducts = [parentId, childId, saleParentId, saleChildId].filter(
    (id) => id !== "",
  );

  // Journal d'audit : **filtre borné** — seules les écritures de la preuve
  // sont supprimées (motif, identifiant de vente, numéro de reçu, shift).
  const scopes: { details: { contains: string } }[] = [
    { details: { contains: PROOF_REASON } },
    { details: { contains: PROOF_MARKER } },
  ];

  if (saleId !== "") {
    scopes.push({ details: { contains: saleId } });
  }

  if (invoiceNo !== "") {
    scopes.push({ details: { contains: invoiceNo } });
  }

  if (shiftId !== "") {
    scopes.push({ details: { contains: shiftId } });
  }

  await prisma.auditLog.deleteMany({ where: { OR: scopes } });

  // Mouvements de stock : ceux de la preuve (le seed n'en porte aucun sur
  // ces produits).
  await prisma.stockMovement.deleteMany({
    where: { productId: { in: proofProducts } },
  });

  // Lots : ceux **créés** par la décomposition (le lot du §14 est restauré,
  // pas supprimé).
  await prisma.productBatch.deleteMany({
    where: { productId: { in: [childId, saleParentId, saleChildId] } },
  });

  await prisma.productBatch.updateMany({
    where: { productId: parentId, batchNumber: PARENT_BATCH_NUMBER },
    data: { quantity: PARENT_BATCH_QUANTITY_BEFORE },
  });

  // Stocks du §14.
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

  // Vente, shift, caisse et couple de produits dédié à la preuve.
  if (shiftId !== "") {
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
  }

  if (registerId !== "") {
    await prisma.register.deleteMany({ where: { id: registerId } });
  }

  if (saleParentId !== "" && saleChildId !== "") {
    await prisma.product.deleteMany({
      where: { id: { in: [saleParentId, saleChildId] } },
    });
  }
}

describe.skipIf(!enabled)(
  "traçabilité de la décomposition de carton — preuve HTTP (P8.4)",
  () => {
    beforeAll(async () => {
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

      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (cashier === null) {
        throw new Error("CASHIER du seed introuvable");
      }

      const category = await prisma.category.findFirst({ select: { id: true } });

      if (category === null) {
        throw new Error("catégorie du seed introuvable");
      }

      const register = await prisma.register.create({
        data: { name: "Caisse de preuve HTTP P8.4", isOpen: true },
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

      /*
       * Couple **dédié à la vente** : le §14 est réservé à la décomposition
       * manuelle. Ce couple permet de prouver la décomposition **déclenchée
       * par une vente** sans troubler les comptages du §14.
       */
      const saleParent = await prisma.product.create({
        data: {
          name: "Carton de preuve HTTP P8.4 (vente)",
          barcode: SALE_PARENT_BARCODE,
          categoryId: category.id,
          unit: "carton",
          costPrice: new Prisma.Decimal("1000.00"),
          sellPrice: new Prisma.Decimal("1500.00"),
          currentStock: SALE_PARENT_STOCK,
          isParentPack: true,
          packSize: PACK_SIZE,
          batches: {
            create: {
              batchNumber: SALE_PARENT_BATCH_NUMBER,
              quantity: SALE_PARENT_BATCH_QUANTITY,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      saleParentId = saleParent.id;

      const saleChild = await prisma.product.create({
        data: {
          name: "Détail de preuve HTTP P8.4 (vente)",
          barcode: SALE_CHILD_BARCODE,
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("100.00"),
          sellPrice: new Prisma.Decimal("150.00"),
          currentStock: 0,
        },
        select: { id: true },
      });

      saleChildId = saleChild.id;

      await prisma.product.update({
        where: { id: saleParentId },
        data: { childProductId: saleChildId },
      });
    });

    afterAll(async () => {
      await cleanup();
      await prisma.$disconnect();
    });

    it("(a) ecrit une entree STOCK_PACK_BREAKDOWN, une seule, en liste blanche", async () => {
      const admin = await login(ADMIN_PIN);

      const body = await callFormAction(
        admin,
        "/inventory",
        "breakdownPackAction",
        INVENTORY_BUNDLE,
        {
          targetId: parentId,
          packCount: String(MANUAL_PACK_COUNT),
          reason: PROOF_REASON,
        },
      );

      expect(body).toContain('"ok":true');

      // Les mouvements : **deux** paires (parent −1, détail +24).
      const movements = await prisma.stockMovement.findMany({
        where: { productId: { in: [parentId, childId] } },
        orderBy: { createdAt: "asc" },
        select: { productId: true, type: true, quantity: true },
      });

      expect(movements).toHaveLength(MANUAL_PACK_COUNT * 2);

      expect(
        movements.filter((movement) => movement.type === MovementType.PACK_BREAKDOWN),
      ).toHaveLength(MANUAL_PACK_COUNT * 2);

      // **Une** entrée de journal, et une seule : N cartons → **une** trace.
      const entries = await prisma.auditLog.findMany({
        where: {
          action: STOCK_PACK_BREAKDOWN_AUDIT_ACTION,
          details: { contains: PROOF_REASON },
        },
        select: { id: true, userId: true, details: true },
      });

      expect(entries).toHaveLength(1);

      const entry = entries[0];
      expect(entry).toBeDefined();

      const details = JSON.parse(entry?.details ?? "{}") as Record<
        string,
        unknown
      >;

      // Le détail est une **liste blanche** : aucun champ en dehors.
      expect(Object.keys(details).sort()).toEqual(
        [...PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS].sort(),
      );

      const parent = await prisma.product.findUniqueOrThrow({
        where: { id: parentId },
        select: { name: true, currentStock: true },
      });

      const child = await prisma.product.findUniqueOrThrow({
        where: { id: childId },
        select: { name: true, currentStock: true },
      });

      expect(details["parentProductId"]).toBe(parentId);
      expect(details["parentName"]).toBe(parent.name);
      expect(details["parentBatchNumber"]).toBe(PARENT_BATCH_NUMBER);
      expect(details["childProductId"]).toBe(childId);
      expect(details["childName"]).toBe(child.name);
      expect(details["childBatchNumber"]).toBe(PARENT_BATCH_NUMBER);
      expect(details["packCount"]).toBe(MANUAL_PACK_COUNT);
      expect(details["packSize"]).toBe(PACK_SIZE);
      expect(details["unitsAdded"]).toBe(MANUAL_PACK_COUNT * PACK_SIZE);
      expect(details["parentStockBefore"]).toBe(PARENT_STOCK_BEFORE);
      expect(details["parentStockAfter"]).toBe(PARENT_STOCK_BEFORE - MANUAL_PACK_COUNT);
      expect(details["childStockBefore"]).toBe(CHILD_STOCK_BEFORE);
      expect(details["childStockAfter"]).toBe(
        CHILD_STOCK_BEFORE + MANUAL_PACK_COUNT * PACK_SIZE,
      );
      expect(details["reason"]).toBe(PROOF_REASON);
      expect(details["actorId"]).toBe(entry?.userId);
      // Décomposition **manuelle** : aucune vente rattachée.
      expect(details["saleId"]).toBeNull();

      // Le stock a bien bougé : carton 12 → 10, détail 0 → 48.
      expect(parent.currentStock).toBe(PARENT_STOCK_BEFORE - MANUAL_PACK_COUNT);
      expect(child.currentStock).toBe(
        CHILD_STOCK_BEFORE + MANUAL_PACK_COUNT * PACK_SIZE,
      );

      const parentBatch = await prisma.productBatch.findFirstOrThrow({
        where: { productId: parentId, batchNumber: PARENT_BATCH_NUMBER },
        select: { quantity: true },
      });

      expect(parentBatch.quantity).toBe(
        PARENT_BATCH_QUANTITY_BEFORE - MANUAL_PACK_COUNT,
      );

      console.log(
        [
          "Preuve HTTP — traçabilité de la décomposition (P8.4) :",
          `  carton : ${String(PARENT_STOCK_BEFORE)} → ${String(parent.currentStock)} (${String(MANUAL_PACK_COUNT)} cartons décomposés)`,
          `  détail : ${String(CHILD_STOCK_BEFORE)} → ${String(child.currentStock)} (+${String(MANUAL_PACK_COUNT * PACK_SIZE)} unités)`,
          `  journal : 1 entrée ${STOCK_PACK_BREAKDOWN_AUDIT_ACTION} (packCount = ${String(MANUAL_PACK_COUNT)}, ${String(PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS.length)} champs en liste blanche)`,
        ].join("\n"),
      );
    }, 60_000);

    it("(b) rend l'entree consultable dans /admin/audit", async () => {
      const manager = await login(MANAGER_PIN);

      const page = await manager.fetch(`${BASE_URL}/admin/audit`);
      expect(page.status).toBe(200);

      const text = visibleText(await page.text());

      // L'action est proposée par le filtre — **dérivé des données** : l'écran
      // n'a pas été modifié pour connaître `STOCK_PACK_BREAKDOWN`.
      expect(text).toContain(STOCK_PACK_BREAKDOWN_AUDIT_ACTION);
      // Le détail de l'entrée est affiché tel quel.
      expect(text).toContain(PROOF_REASON);

      // Le filtre par action isole l'entrée.
      const filtered = await manager.fetch(
        `${BASE_URL}/admin/audit?action=${STOCK_PACK_BREAKDOWN_AUDIT_ACTION}`,
      );
      expect(filtered.status).toBe(200);

      const filteredText = visibleText(await filtered.text());

      expect(filteredText).toContain(PROOF_REASON);
    }, 60_000);

    it("(c) n laisse ni mouvement ni trace quand la decomposition echoue", async () => {
      const admin = await login(ADMIN_PIN);

      const movementsBefore = await prisma.stockMovement.count({
        where: { productId: { in: [parentId, childId] } },
      });

      const entriesBefore = await prisma.auditLog.count({
        where: { action: STOCK_PACK_BREAKDOWN_AUDIT_ACTION },
      });

      const parentBefore = await prisma.product.findUniqueOrThrow({
        where: { id: parentId },
        select: { currentStock: true },
      });

      // Plus de cartons demandés que de cartons disponibles : la décomposition
      // est **refusée** et **tout** est annulé (`RG-001`).
      //
      // Le code de refus dépend de l'ordre des contrôles du moteur : le lot
      // du carton s'épuise **avant** son stock (le §14 porte 12 cartons et 12
      // unités de lot), le refus est donc `parent-has-no-batch` ; si le stock
      // était le facteur limitant, il serait `parent-unavailable`.
      const body = await callFormAction(
        admin,
        "/inventory",
        "breakdownPackAction",
        INVENTORY_BUNDLE,
        {
          targetId: parentId,
          packCount: String(PARENT_STOCK_BEFORE + 1),
          reason: PROOF_REASON,
        },
      );

      expect(body).toContain('"ok":false');
      expect(
        body.includes("parent-has-no-batch") ||
          body.includes("parent-unavailable"),
      ).toBe(true);

      // Ni mouvement, ni trace : la décomposition **refusée** n'a rien laissé.
      expect(
        await prisma.stockMovement.count({
          where: { productId: { in: [parentId, childId] } },
        }),
      ).toBe(movementsBefore);

      expect(
        await prisma.auditLog.count({
          where: { action: STOCK_PACK_BREAKDOWN_AUDIT_ACTION },
        }),
      ).toBe(entriesBefore);

      // Le stock est intact.
      const parentAfter = await prisma.product.findUniqueOrThrow({
        where: { id: parentId },
        select: { currentStock: true },
      });

      expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
    }, 60_000);

    it("(d) trace la decomposition declenchee par une vente, avec le saleId", async () => {
      const cashier = await login(CASHIER_PIN);

      const result = parseActionResult(
        await callJsonAction(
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
                productId: saleChildId,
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
        } | null;
      };

      // La vente **aboutit** : le détail était en rupture, le carton parent a
      // été décomposé et la vente s'est poursuivie (`RG-002`).
      expect(result.ok).toBe(true);
      expect(result.code).toBeNull();

      if (!result.ok || result.data === null) {
        return;
      }

      saleId = result.data.saleId;
      invoiceNo = result.data.invoiceNo;

      // Les mouvements de la vente : **deux** de décomposition, **un** de
      // sortie — tous dans la **même** transaction que la vente.
      const movements = await prisma.stockMovement.findMany({
        where: { saleId },
        select: { productId: true, type: true, quantity: true },
      });

      expect(movements).toHaveLength(3);

      expect(
        movements.filter((movement) => movement.type === MovementType.PACK_BREAKDOWN),
      ).toHaveLength(2);

      expect(
        movements.filter((movement) => movement.type === MovementType.SALE_OUT),
      ).toHaveLength(1);

      // La trace de la décomposition porte le `saleId` de la vente.
      const entries = await prisma.auditLog.findMany({
        where: { action: STOCK_PACK_BREAKDOWN_AUDIT_ACTION },
        select: { id: true, userId: true, details: true },
      });

      expect(entries).toHaveLength(2);

      const breakdowns = entries.filter((entry) =>
        entry.details.includes(saleId),
      );

      // **Une seule** trace pour **une** décomposition.
      expect(breakdowns).toHaveLength(1);

      const details = JSON.parse(breakdowns[0]?.details ?? "{}") as Record<
        string,
        unknown
      >;

      expect(Object.keys(details).sort()).toEqual(
        [...PACK_BREAKDOWN_AUDIT_DETAIL_FIELDS].sort(),
      );

      expect(details["saleId"]).toBe(saleId);
      expect(details["parentProductId"]).toBe(saleParentId);
      expect(details["childProductId"]).toBe(saleChildId);
      expect(details["packCount"]).toBe(1);
      expect(details["packSize"]).toBe(PACK_SIZE);
      expect(details["unitsAdded"]).toBe(PACK_SIZE);
      expect(details["parentStockBefore"]).toBe(SALE_PARENT_STOCK);
      expect(details["parentStockAfter"]).toBe(SALE_PARENT_STOCK - 1);
      expect(details["childStockBefore"]).toBe(0);
      expect(details["childStockAfter"]).toBe(PACK_SIZE);
      expect(details["parentBatchNumber"]).toBe(SALE_PARENT_BATCH_NUMBER);
      expect(details["childBatchNumber"]).toBe(SALE_PARENT_BATCH_NUMBER);
      expect(details["actorId"]).toBe(breakdowns[0]?.userId);
    }, 90_000);

    it("(e) conserve la trace propre de la vente, sans doublon", async () => {
      // La vente porte **sa** trace : `SALE_VALIDATED`, **une** entrée.
      const saleEntries = await prisma.auditLog.findMany({
        where: { action: "SALE_VALIDATED", details: { contains: invoiceNo } },
        select: { id: true, details: true },
      });

      expect(saleEntries).toHaveLength(1);

      // Et la décomposition porte **sa** trace : une entrée **distincte** —
      // aucune des deux n'écrase l'autre.
      const breakdownEntries = await prisma.auditLog.findMany({
        where: { action: STOCK_PACK_BREAKDOWN_AUDIT_ACTION },
        select: { id: true, details: true },
      });

      expect(breakdownEntries).toHaveLength(2);

      const saleEntryId = saleEntries[0]?.id;
      const breakdownIds = breakdownEntries.map((entry) => entry.id);

      expect(breakdownIds).not.toContain(saleEntryId);

      // La trace de la décomposition est **distincte** de celle de la vente :
      // elle porte le `saleId`, elle n'est pas la trace de la vente.
      const breakdownDetails = JSON.parse(
        breakdownEntries.find((entry) => entry.details.includes(saleId))
          ?.details ?? "{}",
      ) as Record<string, unknown>;

      expect(breakdownDetails["saleId"]).toBe(saleId);
      expect(breakdownDetails["reason"]).toBe(invoiceNo);
    }, 60_000);

    it("(f) restitue la base a l'etat du seed (rejouabilite)", async () => {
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
          where: { productId: { in: [parentId, childId] } },
        }),
      ).toBe(0);

      expect(await prisma.auditLog.count()).toBe(0);

      expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
      expect(await prisma.shift.count({ where: { id: shiftId } })).toBe(0);
      expect(await prisma.register.count({ where: { id: registerId } })).toBe(0);

      // Le couple dédié à la vente de preuve a disparu.
      expect(
        await prisma.product.count({
          where: { id: { in: [saleParentId, saleChildId] } },
        }),
      ).toBe(0);

      // Les compteurs du seed sont restitués.
      expect(await prisma.product.count()).toBe(20);
      expect(await prisma.productBatch.count()).toBe(7);
      expect(await prisma.register.count()).toBe(1);
      expect(await prisma.shift.count()).toBe(0);

      console.log(
        [
          "Preuve HTTP — restauration (P8.4) :",
          `  §14 : carton ${String(PARENT_STOCK_BEFORE)}, lot ${String(PARENT_BATCH_QUANTITY_BEFORE)}, détail ${String(CHILD_STOCK_BEFORE)}`,
          "  journal d'audit : 0 entrée · mouvements : 0 · ventes : 0",
          "  compteurs du seed : 20 produits · 7 lots · 1 caisse · 0 shift",
        ].join("\n"),
      );
    }, 60_000);
  },
);
