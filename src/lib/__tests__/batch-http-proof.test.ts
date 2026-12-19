import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";
import {
  buildStockInAuditDetails,
  STOCK_IN_AUDIT_ACTION,
} from "@/server/stock/stock-in-audit";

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
 * son stock et **aucun** lot, **aucun** mouvement, **aucune** trace d'audit
 * ne subsiste. L'état final est vérifié par `npm run db:verify` (137/137).
 *
 * ## Le nettoyage de la trace d'audit — `SEC-01` — `P8.2`
 *
 * Une réception de lot écrit une **entrée de journal** `STOCK_IN`
 * (`SEC-01`) : cette preuve en produit donc une. Elle est supprimée en fin
 * de preuve, comme les lots et les mouvements. Sans cela, la base restait à
 * **136/137** au contrôle `npm run db:verify` (`SEC-01 · AuditLog vide à
 * l'amorçage`) — une **fausse alerte** dans le protocole de recette
 * terrain (`P8.1`, `docs/RECETTE_TERRAIN.md`).
 *
 * Le nettoyage est **borné à cette preuve** : il ne vise que les entrées
 * dont le détail porte le **numéro de lot reçu par la preuve**
 * (`LOT-PREUVE-HTTP-OUVERTURE`) — un marqueur **unique** dans le dépôt. Un
 * effacement large (« toutes les entrées `STOCK_IN` », « toutes les entrées
 * du produit », « toutes les entrées de l'auteur ») supprimerait les traces
 * d'une **autre** preuve et masquerait un défaut : il est donc **proscrit**.
 *
 * Le caractère **sûr** du nettoyage est **démontré par la preuve elle-même**,
 * et non supposé :
 *
 * 1. la trace de la preuve est **mesurée** avant le nettoyage (elle doit
 *    exister : sans elle, le nettoyage ne prouverait rien) ;
 * 2. une entrée **sentinelle** — de la **même action**, du **même produit**,
 *    mais d'un **autre** numéro de lot (celui du lot d'ouverture) — est
 *    écrite **à côté** ;
 * 3. le nettoyage **borné** est exécuté ;
 * 4. la preuve vérifie que sa **propre** trace a disparu et que la
 *    **sentinelle a survécu** — un effacement large échouerait ici ;
 * 5. la sentinelle est supprimée à son tour, et le journal est comparé à
 *    l'état **mesuré avant** la preuve : la base revient **exactement** à
 *    l'état du seed.
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P23_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P23_HTTP_PROOF"] === "1";

/**
 * Bundle serveur de la route `/inventory` — il porte la Server Action de
 * réception de lot.
 */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/**
 * Identifiant de la Server Action `receiveBatchAction` — il est **relu dans
 * le build** à chaque appel, jamais recopié en dur : la preuve reste donc
 * valide après un rebuild.
 *
 * @returns L'identifiant de l'action.
 */
function receiveBatchActionId(): string {
  return readActionId("receiveBatchAction", INVENTORY_BUNDLE);
}

/** Code-barres de la baguette de pain : produit du seed sans lot, stock 60. */
const BAGUETTE_BARCODE = "6134001234510";

/** Numéro du lot reçu par la preuve. */
const PROOF_BATCH_NUMBER = "LOT-PREUVE-HTTP-OUVERTURE";

/**
 * Numéro du **lot d'ouverture** créé par la réception.
 *
 * Il est **déterministe** (`buildOpeningBatchNumber` : `OUVERTURE-` + code
 * barres du produit) : c'est donc le seul nom possible pour le lot
 * d'ouverture de la baguette. Il est **partagé** avec la preuve
 * `P23_SCENARIO_PROOF` (cas « lot d'ouverture ») : il sert de **sentinelle**,
 * c'est-à-dire d'une trace d'un **autre** lot qui doit **survivre** au
 * nettoyage de cette preuve.
 */
const OPENING_BATCH_NUMBER = "OUVERTURE-6134001234510";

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

/**
 * Identifiant de l'auteur des écritures.
 *
 * Il est **lu** dans le seed (l'ADMIN `admin@kwame.cm`) : la preuve ne le
 * crée pas et ne doit donc **pas** le supprimer — il fait partie de l'état
 * du seed, comme la baguette elle-même.
 */
let actorId = "";

/**
 * Nombre d'entrées de journal présentes **avant** la preuve.
 *
 * La preuve doit retrouver cet état **exactement** : c'est la garantie que
 * la base revient à l'état du seed (le seed ne contient aucune entrée).
 */
let auditCountBefore = 0;

describe.skipIf(!enabled)("lot d'ouverture — preuve HTTP (P2.3)", () => {
  beforeAll(async () => {
    const baguette = await prisma.product.findUniqueOrThrow({
      where: { barcode: BAGUETTE_BARCODE },
      select: { id: true },
    });

    baguetteId = baguette.id;

    /*
     * L'auteur des ecritures est **lu**, pas cree : la preuve emprunte
     * l'ADMIN du seed sans jamais le modifier — il fait partie de l'etat du
     * seed, au meme titre que la baguette.
     */
    const author = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@kwame.cm" },
      select: { id: true },
    });

    actorId = author.id;

    // L'état du journal **avant** la preuve : il doit être retrouvé à l'identique.
    auditCountBefore = await prisma.auditLog.count();
  });

  afterAll(async () => {
    try {
      /*
       * Les lots crees par la preuve sont supprimes : le lot **recu** et le
       * **lot d'ouverture**. Le nom de ce dernier est deterministe
       * (`buildOpeningBatchNumber`) : le nettoyage reste donc **borne** aux
       * seules ecritures de cette preuve.
       */
      await prisma.productBatch.deleteMany({
        where: {
          productId: baguetteId,
          OR: [
            { batchNumber: PROOF_BATCH_NUMBER },
            { batchNumber: OPENING_BATCH_NUMBER },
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

      /*
       * La trace d'audit de la reception (`STOCK_IN`, `SEC-01`) est supprimee,
       * elle aussi : sans cela, la base restait a **136/137** au controle
       * `npm run db:verify` (`SEC-01 · AuditLog vide a l'amorçage`), et la
       * campagne de recette terrain y lisait une **fausse alerte**.
       *
       * Le nettoyage est **borne a cette preuve** : il ne vise que les
       * entrees dont le detail porte le **numero de lot recu par la preuve**,
       * un marqueur unique dans le depot.
       */
      const ownTraceBefore = await prisma.auditLog.count({
        where: {
          details: { contains: `"batchNumber":"${PROOF_BATCH_NUMBER}"` },
        },
      });

      /*
       * La reception a bien ete tracee. Cette mesure est indispensable :
       * sans elle, un nettoyage qui ne supprimerait **rien** passerait le
       * controle de la sentinelle — la preuve ne prouverait plus que le
       * nettoyage est sur, mais qu'il est sans effet.
       *
       * La mesure est volontairement **plus large** que le filtre de
       * nettoyage (elle ne filtre pas sur l'action) : toute trace portant le
       * numero de lot de la preuve doit disparaitre.
       */
      expect(ownTraceBefore).toBe(1);

      /*
       * La **sentinelle** : une entree de **meme action**, de **meme
       * produit**, mais d'un **autre** numero de lot — celui du lot
       * d'ouverture.
       *
       * Elle tient lieu de **temoin** : l'application ne trace que le lot
       * **recu** (`src/server/stock/batches.ts`), la sentinelle est donc une
       * entree **construite**, dont le seul role est de mesurer la portee du
       * nettoyage. Un effacement large — par action, par produit ou par
       * auteur — la supprimerait, et la preuve le detecterait ci-dessous.
       */
      const sentinel = await prisma.auditLog.create({
        data: {
          userId: actorId,
          action: STOCK_IN_AUDIT_ACTION,
          details: buildStockInAuditDetails({
            productId: baguetteId,
            productName: "Baguette de pain",
            batchNumber: OPENING_BATCH_NUMBER,
            quantity: BAGUETTE_STOCK,
            unitCost: "100",
            totalCost: "6000",
            expirationDate: "2099-05-31T23:00:00.000Z",
            purchaseOrderId: null,
            stockBefore: BAGUETTE_STOCK,
            stockAfter: BAGUETTE_STOCK,
            reason: "Sentinelle de la preuve HTTP",
            actorId,
          }),
        },
        select: { id: true },
      });

      /*
       * Les deux entrees **coexistent** : meme action, meme produit, deux
       * lots differents. C'est cette coexistence que le nettoyage doit
       * trancher — et lui seul.
       */
      expect(
        await prisma.auditLog.count({ where: { id: sentinel.id } }),
      ).toBe(1);

      await prisma.auditLog.deleteMany({
        where: {
          action: STOCK_IN_AUDIT_ACTION,
          details: { contains: `"batchNumber":"${PROOF_BATCH_NUMBER}"` },
        },
      });

      // La trace de la preuve a disparu…
      expect(
        await prisma.auditLog.count({
          where: {
            details: { contains: `"batchNumber":"${PROOF_BATCH_NUMBER}"` },
          },
        }),
      ).toBe(0);

      // … et le nettoyage n'a touche **aucune** autre ecriture : la
      // sentinelle, de meme action et de meme produit, a survecu.
      expect(
        await prisma.auditLog.count({ where: { id: sentinel.id } }),
      ).toBe(1);

      // La sentinelle est supprimee a son tour : la base revient a l'etat du
      // seed.
      await prisma.auditLog.delete({ where: { id: sentinel.id } });

      // Le journal retrouve **exactement** l'etat mesure avant la preuve.
      expect(await prisma.auditLog.count()).toBe(auditCountBefore);

      // L'etat metier du produit retrouve, lui aussi, l'etat du seed.
      expect(
        await prisma.productBatch.count({ where: { productId: baguetteId } }),
      ).toBe(0);

      expect(
        await prisma.stockMovement.count({ where: { productId: baguetteId } }),
      ).toBe(0);

      const restored = await prisma.product.findUniqueOrThrow({
        where: { id: baguetteId },
        select: { currentStock: true },
      });

      expect(restored.currentStock).toBe(BAGUETTE_STOCK);
    } finally {
      await prisma.$disconnect();
    }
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

    const action = await callAction(admin, receiveBatchActionId(), {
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

    const action = await callAction(admin, receiveBatchActionId(), {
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
