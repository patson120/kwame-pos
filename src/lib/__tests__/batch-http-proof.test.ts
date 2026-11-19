import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du lot d'ouverture — `FCT-505`, `RG-005`,
 * §14.5, `I18N-03`, `RG-001`.
 *
 * Les autres tests du module (`batch-opening.test.ts`) exercent le service
 * **en base**. Celui-ci interroge l'**application réellement servie** (build de
 * production, `npm run start`) et prouve donc :
 *
 * - (a) l'écran `/inventory` affiche la **règle du lot d'ouverture** en
 *   français, et **seulement** le texte qui la décrit — le champ « date de
 *   péremption du stock existant » n'apparaît qu'**après** le choix d'un
 *   produit éligible ;
 * - (b) la même écran est rendue en **anglais**, avec la **parité stricte**
 *   des libellés (`I18N-01`, `I18N-03`) ;
 * - (c) la Server Action de réception **refuse** la réception d'un produit du
 *   seed **sans lot** et au stock **non nul** lorsque la date de péremption du
 *   stock existant **manque** — et **n'écrit rien** ;
 * - (d) la même Server Action **accepte** la réception avec cette date : le
 *   **lot d'ouverture** et le **lot reçu** sont créés, l'invariant
 *   « `Σ lots = currentStock` » tient **exactement**, **un seul** mouvement
 *   `PURCHASE_IN` est écrit et le stock n'est incrémenté que du quantum reçu.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P23_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 *
 * ## Restauration
 *
 * Le test restaure **exactement** l'état du seed : le produit visé retrouve
 * son stock et **aucun** lot, **aucun** mouvement ne subsiste. L'état final
 * est vérifié par `npm run db:verify` (106/106).
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P23_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P23_HTTP_PROOF"] === "1";

/**
 * Identifiant de la Server Action `receiveBatchAction` (extrait du bundle
 * client du build de production).
 */
const RECEIVE_BATCH_ACTION =
  "f5d7223ac3b9b025a2af989cbdd18d189769e74e";

/** Code-barres de la baguette de pain : produit du seed sans lot, stock 60. */
const BAGUETTE_BARCODE = "6134001234510";

/** Numéro du lot reçu par la preuve. */
const PROOF_BATCH_NUMBER = "LOT-PREUVE-HTTP-OUVERTURE";

/** Stock initial de la baguette de pain (seed §14.5). */
const BAGUETTE_STOCK = 60;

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
 * @param pin Code PIN de l'utilisateur.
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
  const boundary = "----kwamebatchproof0001";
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
 * Extrait le **texte visible** d'une page HTML.
 *
 * Les balises `<script>` portent le payload RSC : elles sont retirées pour que
 * les assertions portent sur ce que l'utilisateur **voit** réellement. Les
 * **entités HTML** sont ensuite décodées : React échappe l'apostrophe
 * (`&#x27;`), qui fait partie des libellés affichés.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/g, " ");

  return withoutScripts
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * Appelle une Server Action par le protocole HTTP de Next.js.
 *
 * @param session Session authentifiée.
 * @param actionId Identifiant de l'action.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps de la réponse.
 */
async function callAction(
  session: Session,
  actionId: string,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/inventory`, {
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

/** Identifiant de la baguette de pain (produit du seed). */
let baguetteId = "";

describe.skipIf(!enabled)("lot d'ouverture — preuve HTTP (P2.3)", () => {
  beforeAll(async () => {
    const baguette = await prisma.product.findUniqueOrThrow({
      where: { barcode: BAGUETTE_BARCODE },
      select: { id: true },
    });

    baguetteId = baguette.id;
  });

  afterAll(async () => {
    // Les lots crees par la preuve sont supprimes, le stock du seed est
    // restaure, et aucun mouvement ne subsiste.
    await prisma.productBatch.deleteMany({
      where: {
        productId: baguetteId,
        OR: [
          { batchNumber: PROOF_BATCH_NUMBER },
          { batchNumber: { startsWith: "OUVERTURE-" } },
        ],
      },
    });

    await prisma.product.update({
      where: { id: baguetteId },
      data: { currentStock: BAGUETTE_STOCK },
    });

    await prisma.stockMovement.deleteMany({
      where: { productId: baguetteId },
    });

    await prisma.$disconnect();
  });

  it("(a) explique la regle du lot d'ouverture en francais", async () => {
    const admin = await login("1234");

    const page = await admin.fetch(`${BASE_URL}/inventory`);
    const text = visibleText(await page.text());

    // La regle est expliquee a l'ecran.
    expect(text).toContain("un lot d'ouverture est créé pour ce stock");

    // Le champ « date de peremption du stock existant » n'est affiche
    // qu'apres le choix d'un produit eligible : il est donc absent du
    // rendu initial.
    expect(text).not.toContain("Date de péremption du stock existant");
  }, 30_000);

  it("(b) rend le meme ecran en anglais, avec la parite stricte", async () => {
    const admin = await login("1234");
    admin.set("KWAME_LOCALE", "en");

    const page = await admin.fetch(`${BASE_URL}/inventory`);
    const text = visibleText(await page.text());

    expect(text).toContain("an opening batch is created for that stock");
    expect(text).not.toContain("Expiry date of the existing stock");
    expect(text).not.toContain("un lot d'ouverture est créé pour ce stock");
  }, 30_000);

  it("(c) refuse la reception sans la date du stock existant, sans ecrire", async () => {
    const admin = await login("1234");

    const before = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });
    const batchesBefore = await prisma.productBatch.count({
      where: { productId: baguetteId },
    });
    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: baguetteId },
    });

    const action = await callAction(admin, RECEIVE_BATCH_ACTION, {
      productId: baguetteId,
      quantity: "24",
      batchNumber: PROOF_BATCH_NUMBER,
      expirationDate: "2099-06-30",
      reason: "Preuve HTTP du lot d'ouverture",
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain("missing-opening-expiration-date");

    const after = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    expect(after.currentStock).toBe(before.currentStock);
    expect(
      await prisma.productBatch.count({ where: { productId: baguetteId } }),
    ).toBe(batchesBefore);
    expect(
      await prisma.stockMovement.count({ where: { productId: baguetteId } }),
    ).toBe(movementsBefore);
  }, 30_000);

  it("(d) accepte la reception avec la date du stock existant", async () => {
    const admin = await login("1234");

    const action = await callAction(admin, RECEIVE_BATCH_ACTION, {
      productId: baguetteId,
      quantity: "24",
      batchNumber: PROOF_BATCH_NUMBER,
      expirationDate: "2099-06-30",
      openingExpirationDate: "2099-05-31",
      reason: "Preuve HTTP du lot d'ouverture",
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');
    expect(action.body).toContain("OUVERTURE-6134001234510");

    const batches = await prisma.productBatch.findMany({
      where: { productId: baguetteId },
      select: { batchNumber: true, quantity: true },
    });

    // Deux lots : l'ouverture (60) et le lot recu (24).
    expect(batches).toHaveLength(2);

    const sum = batches.reduce((total, batch) => total + batch.quantity, 0);
    const stock = await prisma.product.findUniqueOrThrow({
      where: { id: baguetteId },
      select: { currentStock: true },
    });

    // L'invariant « somme des lots = currentStock » tient exactement, et le
    // stock n'est incremente que du quantum recu.
    expect(sum).toBe(stock.currentStock);
    expect(stock.currentStock).toBe(BAGUETTE_STOCK + 24);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: baguetteId },
      select: { quantity: true },
    });

    // Un seul mouvement, pour le seul quantum recu.
    expect(movements).toHaveLength(1);
    expect(movements[0]?.quantity).toBe(24);
  }, 30_000);
});
