import "dotenv/config";

import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P2.4` — `FCT-506`, `FCT-507`,
 * `FCT-601`, `FCT-602`, `FCT-603`, `RG-030`.
 *
 * Les autres tests du module (`stocktake.test.ts`, `purchase-orders.test.ts`,
 * `p24-scenario-proof.test.ts`) exercent le service **en base**. Celui-ci
 * interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 *  - (a) les **routes** livrées par `P2.4` sont bien protégées par la
 *    permission attendue : `/suppliers` → `purchases`, `/inventory/movements`
 *    → `stock` (`FCT-105`, `FCT-116`) ;
 *  - (b) un **CASHIER** est refusé **côté serveur** sur une Server Action
 *    d'achat, **même** par le protocole HTTP direct (défense en profondeur —
 *    le middleware n'est jamais le seul garde) ;
 *  - (c) les écrans sont **rendus en français et en anglais** (`I18N-01`) ;
 *  - (d) les montants sont affichés en **FCFA sans décimales**, avec séparateur
 *    de milliers insécable (`RG-029`) ;
 *  - (e) l'**écart d'inventaire** passe bien par une Server Action, produit un
 *    mouvement `ADJUSTMENT` **et** une trace `AuditLog` (`FCT-507`, `SEC-01`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P24_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P24_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P24_HTTP_PROOF"] === "1";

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
  get createSupplier(): string {
    return readActionId("createSupplierAction", SUPPLIERS_BUNDLE);
  },
  get recordStocktake(): string {
    return readActionId("recordStocktakeAction", INVENTORY_BUNDLE);
  },
};

/** Nom du fournisseur de preuve. */
const PROOF_SUPPLIER_NAME = "Fournisseur preuve HTTP P2.4";

/** Téléphone du fournisseur de preuve. */
const PROOF_SUPPLIER_PHONE = "69900112233";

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

  /** Écrit un cookie dans le bocal (choix de langue, par exemple). */
  setCookie(name: string, value: string): void {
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
  const boundary = "----kwameproof0002";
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
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

describe.skipIf(!enabled)("achats et inventaire — preuve HTTP (P2.4)", () => {
  afterAll(async () => {
    // La preuve cree un fournisseur **avec** un solde d'ouverture : le
    // grand livre porte donc une dette rattachee a ce fournisseur
    // (`FCT-603`). La dette est supprimee **avant** le fournisseur, sinon la
    // cle etrangere refuse la suppression.
    await prisma.supplierDebt.deleteMany({
      where: { supplier: { name: PROOF_SUPPLIER_NAME } },
    });

    await prisma.supplier.deleteMany({ where: { name: PROOF_SUPPLIER_NAME } });

    await prisma.auditLog.deleteMany({
      where: {
        action: {
          in: ["SUPPLIER_CREATE", "SUPPLIER_UPDATE", "SUPPLIER_PAYMENT", "STOCK_ADJUST"],
        },
      },
    });

    await prisma.$disconnect();
  });

  it("(a) protège /suppliers par purchases et /inventory/movements par stock", async () => {
    const admin = await login("1234");
    expect((await admin.fetch(`${BASE_URL}/suppliers`)).status).toBe(200);
    expect((await admin.fetch(`${BASE_URL}/inventory/movements`)).status).toBe(200);

    // L'écran `/suppliers` est **atteignable depuis la navigation** pour un
    // porteur de la permission `purchases` : une page livrée mais invisible
    // serait une fonctionnalité à moitié livrée.
    const home = await admin.fetch(`${BASE_URL}/inventory`);
    expect(await home.text()).toContain('href="/suppliers"');

    const manager = await login("1111");
    expect((await manager.fetch(`${BASE_URL}/suppliers`)).status).toBe(200);

    const cashier = await login("2222");
    expect((await cashier.fetch(`${BASE_URL}/suppliers`)).status).toBe(403);
    expect((await cashier.fetch(`${BASE_URL}/inventory/movements`)).status).toBe(403);

    const anonymous = await fetch(`${BASE_URL}/suppliers`, { redirect: "manual" });

    expect([302, 307]).toContain(anonymous.status);
    expect(anonymous.headers.get("location")).toContain("/login");
  });

  it("(b) refuse une écriture d'achat à un CASHIER et n'écrit rien", async () => {
    const cashier = await login("2222");

    const before = await prisma.supplier.count();
    const action = await callAction(cashier, "/suppliers", ACTION_IDS.createSupplier, {
      name: PROOF_SUPPLIER_NAME,
      phone: PROOF_SUPPLIER_PHONE,
      company: "Preuve",
      address: "",
      unpaidBalance: "5000",
    });

    expect(action.status).toBe(403);
    expect(action.body).toContain("forbidden");

    const after = await prisma.supplier.count();
    expect(after).toBe(before);
  });

  it("(c) crée un fournisseur par la Server Action et l'affiche en FCFA", async () => {
    const admin = await login("1234");

    const action = await callAction(admin, "/suppliers", ACTION_IDS.createSupplier, {
      name: PROOF_SUPPLIER_NAME,
      phone: PROOF_SUPPLIER_PHONE,
      company: "Preuve",
      address: "",
      unpaidBalance: "125000",
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    const created = await prisma.supplier.findFirst({
      where: { name: PROOF_SUPPLIER_NAME },
      select: { id: true, unpaidBalance: true },
    });

    expect(created).not.toBeNull();
    expect(created?.unpaidBalance.toString()).toBe("125000");

    const page = await admin.fetch(`${BASE_URL}/suppliers`);
    const text = visibleText(await page.text());

    expect(text).toContain(PROOF_SUPPLIER_NAME);
    // Séparateur de milliers insécable (U+00A0) et aucune décimale — `RG-029`.
    expect(text).toContain("125\u00A0000 FCFA");
    expect(/\d,\d\d\s?FCFA/.test(text)).toBe(false);
  });

  it("(d) rend les écrans en français et en anglais", async () => {
    const admin = await login("1234");

    const french = visibleText(await (await admin.fetch(`${BASE_URL}/suppliers`)).text());
    expect(french).toContain("Fournisseurs et achats");

    // Le choix de langue explicite est porté par le cookie `KWAME_LOCALE`
    // (`I18N-02`) : il prime sur la locale de session.
    admin.setCookie("KWAME_LOCALE", "en");

    const english = visibleText(
      await (await admin.fetch(`${BASE_URL}/suppliers`)).text(),
    );
    expect(english).toContain("Suppliers and purchases");

    const movements = visibleText(
      await (await admin.fetch(`${BASE_URL}/inventory/movements`)).text(),
    );
    // La locale est restée anglaise : l'historique suit la langue active.
    expect(movements).toContain("Stock movement history");

    admin.setCookie("KWAME_LOCALE", "fr");

    const movementsFrench = visibleText(
      await (await admin.fetch(`${BASE_URL}/inventory/movements`)).text(),
    );
    expect(movementsFrench).toContain("Historique des mouvements");
  });

  it("(e) génère un mouvement ADJUSTMENT et sa trace d'audit par inventaire", async () => {
    const admin = await login("1234");

    const product = await prisma.product.findFirstOrThrow({
      where: { barcode: "6134001234501" },
      select: { id: true, currentStock: true },
    });

    const action = await callAction(
      admin,
      "/inventory",
      ACTION_IDS.recordStocktake,
      {
        productId: product.id,
        countedQuantity: String(product.currentStock + 3),
        reason: "Preuve HTTP P2.4",
        surplusExpirationDate: "2030-12-31",
      },
    );

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    const movement = await prisma.stockMovement.findFirst({
      where: { productId: product.id, type: "ADJUSTMENT" },
      orderBy: { createdAt: "desc" },
      select: { quantity: true, reason: true },
    });

    expect(movement).not.toBeNull();
    expect(movement?.quantity).toBeCloseTo(3, 5);
    expect(movement?.reason).toBe("Preuve HTTP P2.4");

    const audit = await prisma.auditLog.findFirst({
      where: { action: "STOCK_ADJUST" },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });

    expect(audit).not.toBeNull();
    expect(audit?.details).toContain("ADJUSTMENT");

    // Remise à l'état : le stock et le lot d'ouverture sont restaurés.
    await prisma.product.update({
      where: { id: product.id },
      data: { currentStock: product.currentStock },
    });

    await prisma.productBatch.deleteMany({
      where: { productId: product.id, batchNumber: { startsWith: "OUVERTURE-" } },
    });

    await prisma.stockMovement.deleteMany({ where: { productId: product.id } });
  });
});
