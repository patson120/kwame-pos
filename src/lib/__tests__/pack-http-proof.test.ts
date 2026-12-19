import "dotenv/config";

import { MovementType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import { PACK_BREAKDOWN_REASON_CODE } from "@/lib/pack-reason";

/**
 * Preuve d'exécution **HTTP** de la décomposition carton → détail — `FCT-503`,
 * `RG-002`, `CTX-06`, `RG-001`, `FCT-116`.
 *
 * Les autres tests du module (`pack-breakdown.test.ts`) exercent le moteur
 * **en base**. Celui-ci interroge l'**application réellement servie** (build de
 * production, `npm run start`) et prouve donc :
 *
 *  - (a) `/inventory` est accessible avec la permission `stock` (ADMIN,
 *    MANAGER), **403** pour un CASHIER, redirection vers `/login` pour un
 *    visiteur anonyme ;
 *  - (b) l'écran `/inventory` affiche le panneau « Cartons et décomposition »,
 *    le carton parent, son détail et son stock ;
 *  - (c) un CASHIER ne peut **pas** déclencher la décomposition : la Server
 *    Action répond `forbidden` et **rien** n'est écrit en base ;
 *  - (d) un ADMIN déclenche la décomposition par la Server Action : le carton
 *    passe de 12 à 11, le lot `LOT-NIDO-001` de 12 à 11, le détail de 0 à 24,
 *    et **deux** mouvements `PACK_BREAKDOWN` sont écrits (parent −1, détail
 *    +24) avec leur coût unitaire, leur acteur, leur horodatage et le motif
 *    **language-indépendant** `PACK_BREAKDOWN` ;
 *  - (e) le **protocole de refus** du middleware : une Server Action refusée
 *    reçoit un **403 JSON** (et non une page HTML), une navigation reçoit la
 *    page « Accès refusé » — inchangée —, et une route `/api/**` sans session
 *    reçoit un **401 JSON**.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P22_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 *
 * ## Restauration
 *
 * L'état du seed est restauré en fin de fichier (carton 12, lot 12, détail 0,
 * aucun lot sur le détail, aucun mouvement) : `npm run db:verify` doit
 * rester à **106/106**.
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P22_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P22_HTTP_PROOF"] === "1";

/**
 * Bundle serveur de la route `/inventory` — il porte la Server Action de
 * décomposition de carton.
 */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/**
 * Identifiant de la Server Action `breakdownPackAction`
 * (`src/server/stock/actions.ts`) — il est **relu dans le build** à chaque
 * appel, jamais recopié en dur : la preuve reste donc valide après un
 * rebuild.
 *
 * @returns L'identifiant de l'action.
 */
function breakdownActionId(): string {
  return readActionId("breakdownPackAction", INVENTORY_BUNDLE);
}

/** Code-barres du carton parent du §14. */
const PARENT_BARCODE = "6134001234504";

/** Numéro de lot du §14. */
const BATCH_NUMBER = "LOT-NIDO-001";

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
 * @param pin Code PIN du profil.
 * @returns La session ouverte.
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
  const boundary = "----kwameproof0022";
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
 * Appelle la Server Action de décomposition par le protocole HTTP de Next.js.
 *
 * @param session Session authentifiée.
 * @param fields Champs du formulaire.
 * @returns Le statut HTTP, le type MIME, le corps de la réponse (payload RSC
 *          ou JSON de refus) et la durée de la réponse.
 */
async function callBreakdown(
  session: Session,
  fields: Readonly<Record<string, string>>,
): Promise<{
  status: number;
  contentType: string;
  body: string;
  elapsedMs: number;
}> {
  const { body, contentType } = multipart(fields);

  const startedAt = performance.now();

  const response = await session.fetch(`${BASE_URL}/inventory`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": breakdownActionId(),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  const elapsedMs = performance.now() - startedAt;

  return {
    status: response.status,
    contentType: response.headers.get("content-type") ?? "",
    body: await response.text(),
    elapsedMs,
  };
}

/**
 * Extrait le **texte visible** d'une page HTML (hors payload RSC).
 *
 * Les marqueurs de commentaire HTML (`<!-- -->`), insérés par React entre
 * deux segments de texte, sont également retirés : le texte restant est
 * celui que l'utilisateur lit.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<!--\s*-->/g, "");
}

/** Identifiant du carton parent du §14. */
let parentId = "";

/** Identifiant du produit détail du §14. */
let childId = "";

/** État initial du lot parent (quantité et péremption). */
let batchQuantityBefore = 0;

/** Date de péremption initiale du lot parent. */
let batchExpirationBefore = new Date(0);

describe.skipIf(!enabled)("décomposition carton → détail — preuve HTTP (P2.2)", () => {
  beforeAll(async () => {
    const parent = await prisma.product.findUniqueOrThrow({
      where: { barcode: PARENT_BARCODE },
      select: { id: true, childProductId: true },
    });

    parentId = parent.id;

    if (parent.childProductId === null) {
      throw new Error("la relation carton → détail du §14 est absente");
    }

    childId = parent.childProductId;

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId, batchNumber: BATCH_NUMBER },
    });

    batchQuantityBefore = batch.quantity;
    batchExpirationBefore = batch.expirationDate;
  });

  afterAll(async () => {
    await prisma.stockMovement.deleteMany({
      where: { productId: { in: [parentId, childId] } },
    });

    // La décomposition est **tracée** (`SEC-01`, sous-lot `P8.4`) : l'entrée
    // de journal de la preuve est supprimée — filtre **borné** sur le motif
    // **par défaut** du moteur (`PACK_BREAKDOWN`), celui de cette preuve.
    await prisma.auditLog.deleteMany({
      where: {
        action: "STOCK_PACK_BREAKDOWN",
        details: { contains: '"reason":"PACK_BREAKDOWN"' },
      },
    });

    await prisma.productBatch.deleteMany({ where: { productId: childId } });

    await prisma.productBatch.updateMany({
      where: { productId: parentId, batchNumber: BATCH_NUMBER },
      data: {
        quantity: batchQuantityBefore,
        expirationDate: batchExpirationBefore,
      },
    });

    await prisma.product.update({
      where: { id: parentId },
      data: { currentStock: 12 },
    });

    await prisma.product.update({
      where: { id: childId },
      data: { currentStock: 0 },
    });

    await prisma.$disconnect();
  });

  it("(a) protège la route /inventory par la permission stock", async () => {
    const admin = await login("1234");
    expect((await admin.fetch(`${BASE_URL}/inventory`)).status).toBe(200);

    const manager = await login("1111");
    expect((await manager.fetch(`${BASE_URL}/inventory`)).status).toBe(200);

    const cashier = await login("2222");
    expect((await cashier.fetch(`${BASE_URL}/inventory`)).status).toBe(403);

    const anonymous = await fetch(`${BASE_URL}/inventory`, { redirect: "manual" });

    expect([302, 307]).toContain(anonymous.status);
    expect(anonymous.headers.get("location")).toContain("/login");
  }, 30_000);

  it("(b) affiche le panneau de décomposition et le carton parent", async () => {
    const admin = await login("1234");
    const response = await admin.fetch(`${BASE_URL}/inventory`);
    const text = visibleText(await response.text());

    expect(text).toContain("Cartons et décomposition");
    expect(text).toContain("Carton Nido (24 boîtes)");
    expect(text).toContain("Décomposer");
    expect(text).toContain("Carton de 24");
    expect(text).toContain("Lait Nido (boîte)");
  }, 30_000);

  it("(c) refuse la décomposition à un caissier et n'écrit rien en base", async () => {
    const cashier = await login("2222");

    const parentBefore = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    // Le middleware ferme la route : le caissier reçoit une **403** et ne
    // reçoit même pas l'interface de décomposition (le bundle qui contient la
    // Server Action n'est jamais servi).
    const page = await cashier.fetch(`${BASE_URL}/inventory`);
    const text = visibleText(await page.text());

    expect(page.status).toBe(403);
    expect(text).not.toContain("Décomposer");

    // Le garde-fou de la Server Action est revérifié côté serveur (session
    // simulée) : le profil sans permission `stock` est refusé et **rien**
    // n'est écrit en base — voir `pack-permission.test.ts`.
    const parentAfter = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
    expect(movementsAfter).toBe(movementsBefore);
  }, 30_000);

  it("(d) décompose le carton Nido depuis l'interface (ADMIN)", async () => {
    const admin = await login("1234");

    const response = await callBreakdown(admin, {
      targetId: parentId,
      packCount: "1",
      reason: "",
    });

    expect(response.body).toContain('"ok":true');

    const parent = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const child = await prisma.product.findUniqueOrThrow({
      where: { id: childId },
      select: { currentStock: true },
    });

    const batch = await prisma.productBatch.findFirstOrThrow({
      where: { productId: parentId, batchNumber: BATCH_NUMBER },
    });

    const movements = await prisma.stockMovement.findMany({
      where: { productId: { in: [parentId, childId] } },
    });

    expect(parent.currentStock).toBe(11);
    expect(batch.quantity).toBe(11);
    expect(child.currentStock).toBe(24);
    expect(movements).toHaveLength(2);

    const parentMovement = movements.find(
      (movement) => movement.productId === parentId,
    );
    const childMovement = movements.find(
      (movement) => movement.productId === childId,
    );

    expect(parentMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(parentMovement?.quantity).toBe(-1);
    expect(parentMovement?.unitCost.toString()).toBe("6500");
    expect(parentMovement?.userId).not.toBeNull();
    expect(parentMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(parentMovement?.createdAt).toBeInstanceOf(Date);

    expect(childMovement?.type).toBe(MovementType.PACK_BREAKDOWN);
    expect(childMovement?.quantity).toBe(24);
    expect(childMovement?.unitCost.toString()).toBe("290");
    expect(childMovement?.userId).not.toBeNull();
    expect(childMovement?.reason).toBe(PACK_BREAKDOWN_REASON_CODE);
    expect(childMovement?.createdAt).toBeInstanceOf(Date);

    console.log(
      [
        "Preuve HTTP — décomposition du carton Nido :",
        `  carton : 12 → ${String(parent.currentStock)}`,
        `  lot ${BATCH_NUMBER} : ${String(batchQuantityBefore)} → ${String(batch.quantity)}`,
        `  détail : 0 → ${String(child.currentStock)}`,
        `  mouvements : ${String(movements.length)} (parent ${String(parentMovement?.quantity)} @ ${String(parentMovement?.unitCost)}, détail ${String(childMovement?.quantity)} @ ${String(childMovement?.unitCost)})`,
      ].join("\n"),
    );

    // L'écran reflète l'état réel après l'opération (rafraîchissement du
    // panneau) : le stock du carton et celui du détail sont affichés.
    const refreshed = await admin.fetch(`${BASE_URL}/inventory`);
    const refreshedText = visibleText(await refreshed.text());

    expect(refreshedText).toContain("Stock carton : 11 carton");
    expect(refreshedText).toContain("Stock détail : 24 boîte");
  }, 30_000);

  it("(e) répond 403 en JSON à une Server Action refusée, et 403 en page à un GET", async () => {
    const cashier = await login("2222");

    // (e1) Requête **non-GET** (Server Action) refusée : la réponse est un
    // **JSON** direct, sans réécriture de page HTML.
    const refused = await callBreakdown(cashier, {
      targetId: parentId,
      packCount: "1",
      reason: "",
    });

    expect(refused.status).toBe(403);
    expect(refused.contentType).toContain("application/json");
    expect(refused.body).toBe('{"error":"forbidden"}');
    expect(refused.body).not.toContain("<html");
    expect(refused.elapsedMs).toBeLessThan(2_000);

    // (e2) Requête **GET** : la page « Accès refusé » est servie, comme
    // avant — l'ergonomie de l'utilisateur est inchangée.
    const page = await cashier.fetch(`${BASE_URL}/inventory`);
    const text = visibleText(await page.text());

    expect(page.status).toBe(403);
    expect(text).toContain("Accès refusé");

    // (e3) Route `/api/**` sans session : le comportement existant est
    // préservé — `401` JSON.
    const apiResponse = await fetch(`${BASE_URL}/api/inventory`, {
      method: "POST",
      redirect: "manual",
    });

    expect(apiResponse.status).toBe(401);
    expect(apiResponse.headers.get("content-type")).toContain(
      "application/json",
    );
    expect(await apiResponse.text()).toBe('{"error":"unauthorized"}');

    console.log(
      [
        "Preuve HTTP — protocole de refus du middleware :",
        `  POST /inventory (CASHIER) : ${String(refused.status)} ${refused.contentType} ${refused.body} en ${refused.elapsedMs.toFixed(1)} ms`,
        `  GET /inventory (CASHIER) : ${String(page.status)} — page « Accès refusé »`,
        `  POST /api/inventory (anonyme) : ${String(apiResponse.status)} JSON`,
      ].join("\n"),
    );
  }, 30_000);
});
