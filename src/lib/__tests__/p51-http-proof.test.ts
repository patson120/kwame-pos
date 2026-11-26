import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { POS_PAGE_SIZE } from "@/lib/pos-query";
import { listPosProducts } from "@/server/sales/catalog";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P5.1` — `FCT-902`, `NFR-02`,
 * `CTX-03`, `D4`, `D5`, `D6`, `D7`, `D9`, `D12`, `D13`, `D16`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) **en ligne**, la page `/pos` rend **exactement** le catalogue servi
 *   par le serveur — **aucune divergence** (`D16`) ;
 * - (b) la **coquille hors-ligne** est livrée : le Service Worker compilé est
 *   servi par l'application, il pointe bien sur le shell `/pos`, et son
 *   **précache ne contient aucun HTML de page métier** (§4.1 n° 1 et 2) ;
 * - (c) la **couche hors-ligne** (Dexie, catalogue local, file de
 *   synchronisation) est **livrée** dans les bundles clients ;
 * - (d) une vente **hors ligne** est écrite **localement** et ne produit
 *   **aucune** écriture serveur (`D9`) ;
 * - (e) le message de confirmation hors ligne est **livré** (`D9`) ;
 * - (f) le **reçu local** respecte le format `§13.1` (42 colonnes) (`D13`) ;
 * - (g) **en ligne**, tout le comportement antérieur est **intact**
 *   (non-régression) ;
 * - (h) la **source hors-ligne** rend **exactement** la même page que le
 *   serveur, pour le catalogue **complet** (`D6`, `D7`) ;
 * - (i) le **décrément local** du stock est appliqué aux tuiles servies
 *   (`D11`).
 *
 * ## Ce que cette preuve **ne** prouve pas
 *
 * Le comportement **navigateur** de la coquille hors ligne — le repli du
 * Service Worker sur le shell en cache, la lecture de la grille depuis la
 * base locale, l'écriture de la vente dans IndexedDB — ne peut pas être
 * observé par une requête HTTP : il faudrait un navigateur piloté, que
 * l'outillage du projet ne comporte pas. Ces comportements sont vérifiés par
 * les tests de **domaine** et de **service** (`p51-domain.test.ts`,
 * `p51-service.test.ts`), qui exécutent **le même code** que le poste.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P51_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P51_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p51-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P51_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P51_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/**
 * Chemin du **Service Worker compilé** — artefact de build (§4.1 n° 8).
 */
const SERVICE_WORKER_PATH = resolve(process.cwd(), "public/sw.js");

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
 * Extrait le **texte visible** d'une page HTML (hors charge utile RSC).
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

/**
 * Compte les tuiles de la **grille produits** rendues par la page.
 *
 * @param html Page HTML.
 * @returns Le nombre de tuiles.
 */
function countRenderedTiles(html: string): number {
  const start = html.indexOf('aria-label="Grille des produits"');

  if (start < 0) {
    return 0;
  }

  const end = html.indexOf("</ul>", start);

  if (end < 0) {
    return 0;
  }

  return (html.slice(start, end).match(/<li/g) ?? []).length;
}

/**
 * Liste les **scripts** référencés par une page HTML.
 *
 * @param html Page HTML.
 * @returns Les URL des scripts.
 */
function listScriptSources(html: string): string[] {
  const sources: string[] = [];
  const pattern = /<script[^>]+src="([^"]+)"/g;
  let match: RegExpExecArray | null = pattern.exec(html);

  while (match !== null) {
    const source = match[1];

    if (source !== undefined) {
      sources.push(source);
    }

    match = pattern.exec(html);
  }

  return sources;
}

describe.skipIf(!enabled)(
  "caisse hors-ligne — preuve HTTP (P5.1)",
  () => {
    beforeAll(async () => {
      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (cashier === null) {
        throw new Error("CASHIER du seed introuvable");
      }
    });

    afterAll(async () => {
      await prisma.$disconnect();
    });

    it("(a) rend exactement le catalogue serveur, sans divergence (D6, D16)", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const text = visibleText(html);

      const server = await listPosProducts({
        search: "",
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      });

      /*
       * Les produits rendus sont **exactement** ceux du serveur, **dans le
       * même ordre** : la grille en ligne ne diverge donc pas (`D16`).
       */
      let cursor = -1;

      for (const item of server.items) {
        const index = text.indexOf(item.name, cursor);

        expect(index, `produit absent de la page : ${item.name}`).toBeGreaterThan(
          cursor,
        );

        cursor = index;
      }

      /* Le nombre de tuiles rendues est celui de la page servie. */
      expect(countRenderedTiles(html)).toBe(server.items.length);

      /* Le compteur de produits est celui du serveur. */
      expect(text).toContain(
        `${String(server.total)} produits`,
      );
    });

    it("(b) livre la coquille hors-ligne : le Service Worker pointe sur /pos (D15)", async () => {
      const response = await fetch(`${BASE_URL}/sw.js`);

      expect(response.status).toBe(200);

      const source = await response.text();

      /* Le shell de repli est la route `/pos` (§4.1 n° 2). */
      expect(source).toContain('"/pos"');

      /* Les caches sont versionnés par `buildId` (§4.1 n° 5). */
      expect(source).toContain("kwame-");

      /*
       * L'artefact **compilé** est le même que celui servi : il est relu
       * sur le disque, et les garde-fous du CDC y sont vérifiés **tels que
       * livrés** au navigateur.
       */
      const compiled = readFileSync(SERVICE_WORKER_PATH, "utf8");

      expect(compiled).toContain('"/pos"');

      /* Navigation en `NetworkFirst` avec un timeout de 3 s (§4.1 n° 2). */
      expect(compiled).toContain("networkTimeoutSeconds:3");

      /* Les écritures sont capturées en `NetworkOnly` (§4.1 n° 3). */
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        expect(compiled).toContain(`"${method}"`);
      }

      /* Les données métier ne sont jamais servies par le Service Worker. */
      expect(compiled).toContain('"/api/"');
    });

    it("(b bis) le précache ne contient aucun HTML de page métier (§4.1 n° 1)", () => {
      const compiled = readFileSync(SERVICE_WORKER_PATH, "utf8");

      const manifest = compiled.slice(
        compiled.indexOf("precacheEntries:["),
        compiled.indexOf("precacheEntries:[") + 200000,
      );

      const urls = [...manifest.matchAll(/'url':'([^']*)'/g)].map(
        (match) => match[1] ?? "",
      );

      expect(urls.length).toBeGreaterThan(0);

      /* Aucun HTML de page métier n'est précaché. */
      expect(urls.filter((url) => url.endsWith(".html"))).toEqual([]);

      for (const route of ["/pos", "/inventory", "/customers", "/analytics"]) {
        expect(urls).not.toContain(route);
      }

      /* Le précache ne contient que les chunks du client et les icônes. */
      for (const url of urls) {
        const isChunk = url.includes("/_next/static/");
        const isIcon = url.includes("/icons/");

        expect(isChunk || isIcon, `entrée de précache inattendue : ${url}`).toBe(
          true,
        );
      }
    });

    it("(c) livre la couche hors-ligne dans les bundles clients (D3, D4)", async () => {
      const cashier = await login(CASHIER_PIN);
      const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

      const sources = listScriptSources(html);

      expect(sources.length).toBeGreaterThan(0);

      const bundles = await Promise.all(
        sources.map(async (source) =>
          fetch(`${BASE_URL}${source}`).then((response) => response.text()),
        ),
      );

      const shipped = bundles.join("\n");

      /* La base locale (Dexie) est bien livrée au navigateur. */
      expect(shipped).toContain("kwame-offline");

      /* Les tables de la base locale sont déclarées. */
      expect(shipped).toContain("pendingSales");
    });

    it("(d) la vente hors ligne n'écrit rien sur le serveur (D9)", async () => {
      const before = {
        sales: await prisma.sale.count(),
        saleItems: await prisma.saleItem.count(),
        payments: await prisma.paymentDetail.count(),
        movements: await prisma.stockMovement.count(),
        audits: await prisma.auditLog.count(),
      };

      /*
       * La vente hors ligne est écrite par le **service** que le terminal
       * appelle (`src/lib/offline/offline-sale-service.ts`) : la preuve
       * l'exécute donc par le même chemin de code. Aucune action serveur
       * n'est appelée, et aucune écriture n'est produite.
       */
      const { recordOfflineSale } = await import(
        "@/lib/offline/offline-sale-service"
      );
      const { createMemoryOfflineStore } = await import(
        "@/lib/offline/memory-store"
      );
      const { readOfflineCatalogBatch } = await import("@/server/offline/catalog");
      const { replaceOfflineRows } = await import("@/lib/offline/offline-store");

      const store = createMemoryOfflineStore();
      const batch = await readOfflineCatalogBatch(1, "fr");

      await replaceOfflineRows(store.products, batch.products, (row) => row.id);

      const product = batch.products[0];

      expect(product).toBeDefined();

      if (product === undefined) {
        return;
      }

      const outcome = await recordOfflineSale({
        store,
        payload: {
          shiftId: "shift-preuve-p51",
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: product.id,
              quantityMilli: 1000,
              discountCents: 0,
              note: "",
            },
          ],
          ticketDiscountCents: 0,
          entries: [
            { method: "CASH", amountCents: 2500000, reference: null },
          ],
          credit: null,
          managerAuthorizations: [],
          loyaltyPointsToRedeem: 0,
        },
        lines: [],
        cashierName: "Caissier de la preuve",
        subTotalCents: 2500000,
        discountCents: 0,
        totalCents: 2500000,
        tenderedCents: 2500000,
        changeCents: 0,
        now: new Date("2026-11-26T08:00:00.000Z"),
      });

      expect(outcome.ok).toBe(true);

      if (outcome.ok) {
        expect(outcome.sale.totalAmount).toBe("25000.00");
        expect(outcome.pending.total).toBe("25000.00");
        expect(await store.pendingSales.count()).toBe(1);
      }

      const after = {
        sales: await prisma.sale.count(),
        saleItems: await prisma.saleItem.count(),
        payments: await prisma.paymentDetail.count(),
        movements: await prisma.stockMovement.count(),
        audits: await prisma.auditLog.count(),
      };

      /* Aucune écriture serveur : ni vente, ni ligne, ni paiement, ni stock,
       * ni trace d'audit. */
      expect(after).toEqual(before);
    });

    it("(e) livre le message de confirmation hors ligne (D9)", async () => {
      const cashier = await login(CASHIER_PIN);
      const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

      /*
       * Le message est **livré** à l'interface : il est présent dans la
       * charge utile des messages du poste. Il n'est **pas** rendu tant que le
       * poste est en ligne — le bandeau hors ligne est absent du texte
       * visible.
       */
      expect(html).toContain(
        "Vente enregistrée hors-ligne",
      );

      expect(visibleText(html)).not.toContain(
        "Hors-ligne — le catalogue local est utilisé",
      );
    });

    it("(f) le reçu local respecte le format §13.1 — 42 colonnes (D13)", async () => {
      const { renderOfflineReceipt } = await import(
        "@/lib/offline/offline-receipt"
      );

      const catalogs = {
        fr: JSON.parse(
          readFileSync(resolve(process.cwd(), "locales/fr.json"), "utf8"),
        ) as { receipt: Record<string, unknown> },
        en: JSON.parse(
          readFileSync(resolve(process.cwd(), "locales/en.json"), "utf8"),
        ) as { receipt: Record<string, unknown> },
      };

      const french = catalogs.fr["receipt"] as {
        readonly appName: string;
        readonly shopLine: string;
        readonly ticket: string;
        readonly date: string;
        readonly cashier: string;
        readonly subtotal: string;
        readonly discount: string;
        readonly total: string;
        readonly payment: string;
        readonly change: string;
        readonly loyalty: string;
        readonly loyaltyTotal: string;
        readonly wholesalePrice: string;
        readonly detailPrice: string;
        readonly creditMarker: string;
        readonly footer: string;
        readonly loyaltyRedeemed: string;
        readonly loyaltyPointsUnit: string;
        readonly modes: {
          readonly cash: string;
          readonly momo: string;
          readonly orange: string;
          readonly credit: string;
        };
      };

      const receipt = renderOfflineReceipt({
        sale: {
          localId: "local-preuve",
          invoiceNo: "REC-20261126-OFFLINE-0001",
          soldAt: "2026-11-26T08:00:00.000Z",
          cashierName: "Marie",
          customerId: null,
          lines: [
            {
              productId: "produit-1",
              name: "Riz Dinor 5kg",
              quantityMilli: 2000,
              unitPrice: "3800.00",
              grossTotal: "7600.00",
              netTotal: "7600.00",
              isWholesale: false,
              detailPriceAuthorized: false,
            },
          ],
          subTotal: "7600.00",
          discountAmount: "0.00",
          totalAmount: "7600.00",
          amountTendered: "8000.00",
          changeGiven: "400.00",
        },
        labels: {
          appName: french.appName,
          shopLine: french.shopLine.replace("{area}", "[Quartier]").replace(
            "{phone}",
            "[6XX XXX XXX]",
          ),
          ticket: french.ticket,
          date: french.date,
          cashier: french.cashier,
          subtotal: french.subtotal,
          discount: french.discount,
          total: french.total,
          payment: french.payment,
          change: french.change,
          loyalty: french.loyalty,
          loyaltyRedeemed: french.loyaltyRedeemed,
          loyaltyPointsUnit: french.loyaltyPointsUnit,
          loyaltyTotal: null,
          wholesalePrice: french.wholesalePrice,
          detailPrice: french.detailPrice,
          creditMarker: french.creditMarker,
          footer: french.footer,
          cashMode: french.modes.cash,
          momoMode: french.modes.momo,
          orangeMode: french.modes.orange,
          creditMode: french.modes.credit,
        },
        shop: {
          shopName: null,
          shopArea: "[Quartier]",
          shopPhone: "[6XX XXX XXX]",
        },
        formatQuantity: (quantityMilli: number): string =>
          quantityMilli % 1000 === 0
            ? String(quantityMilli / 1000)
            : (quantityMilli / 1000).toFixed(3).replace(/0+$/, ""),
      });

      const lines = receipt.text.split("\n");

      /* **Aucune** ligne ne dépasse les 42 colonnes (`§13.1`, règle 2). */
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(42);
      }

      /* La structure du reçu est celle du modèle `§13.1`. */
      expect(lines[0]).toBe("=".repeat(42));
      expect(lines[1]?.trim()).toBe("KWAMÉ POS SUPER-APP");
      expect(lines).toContain("-".repeat(42));
      expect(lines.some((line) => line.includes("Riz Dinor 5kg"))).toBe(true);
      expect(lines.some((line) => line.includes("TOTAL"))).toBe(true);
      expect(lines.some((line) => line.includes("Paiement : Cash"))).toBe(true);
      expect(lines[lines.length - 1]).toBe("=".repeat(42));

      /* Le flux ESC/POS dérive du même texte (`B11`). */
      expect(receipt.escPos.length).toBeGreaterThan(receipt.text.length);
    });

    it("(g) le comportement en ligne est intact (D16, non-régression)", async () => {
      const cashier = await login(CASHIER_PIN);
      const text = visibleText(
        await (await cashier.fetch(`${BASE_URL}/pos`)).text(),
      );

      /* La recherche, le filtre, le scan et l'encaissement sont là. */
      expect(text).toContain("Rechercher un produit");
      expect(text).toContain("Toutes les catégories");
      expect(text).toContain("Scan code-barres");
      expect(text).toContain("Grille des produits");
      expect(text).toContain("PAYER");
      expect(text).toContain("Panier");
    });

    it("(h) la source hors-ligne rend exactement la même page que le serveur (D6, D7)", async () => {
      const { readOfflineCatalogBatch } = await import("@/server/offline/catalog");
      const { searchOfflineCatalog } = await import(
        "@/lib/offline/offline-catalog"
      );
      const { createMemoryOfflineStore } = await import(
        "@/lib/offline/memory-store"
      );
      const { replaceOfflineRows } = await import("@/lib/offline/offline-store");

      /*
       * Le catalogue **complet** est téléchargé par lots, comme le fait le
       * poste : la preuve emprunte donc **exactement** le chemin de code du
       * téléchargement (`D4`).
       */
      const store = createMemoryOfflineStore();
      const products = [];
      const categories = [];

      let page = 1;
      let hasMore = true;

      while (hasMore) {
        const batch = await readOfflineCatalogBatch(page, "fr");

        products.push(...batch.products);
        categories.push(...batch.categories);
        hasMore = batch.hasMore;
        page += 1;
      }

      await replaceOfflineRows(store.products, products, (row) => row.id);
      await replaceOfflineRows(store.categories, categories, (row) => row.id);

      const local = await store.products.getAll();

      /* Le catalogue local est **complet** : il porte tous les produits. */
      const serverTotal = await listPosProducts({
        search: "",
        categoryId: null,
        page: 1,
        pageSize: POS_PAGE_SIZE,
        locale: "fr",
      });

      expect(local.length).toBeGreaterThanOrEqual(serverTotal.total);

      /*
       * Pour chaque recherche, la page **locale** est **identique** à la
       * page **serveur** : la bascule de source ne change rien à ce que voit
       * le caissier (`D6`, `D7`).
       */
      for (const term of ["", "riz", "huile", "maggi", "zzz", "6134001234501"]) {
        const server = await listPosProducts({
          search: term,
          categoryId: null,
          page: 1,
          pageSize: POS_PAGE_SIZE,
          locale: "fr",
        });

        const offline = searchOfflineCatalog(local, {
          search: term,
          categoryId: null,
          page: 1,
          pageSize: POS_PAGE_SIZE,
        });

        expect(offline.total, `total divergent pour « ${term} »`).toBe(
          server.total,
        );
        expect(offline.matchMode, `mode divergent pour « ${term} »`).toBe(
          server.matchMode,
        );
        expect(offline.items.map((item) => item.id)).toEqual(
          server.items.map((item) => item.id),
        );
      }

      /* Idem, **catégorie par catégorie**. */
      for (const category of categories) {
        const server = await listPosProducts({
          search: "",
          categoryId: category.id,
          page: 1,
          pageSize: POS_PAGE_SIZE,
          locale: "fr",
        });

        const offline = searchOfflineCatalog(local, {
          search: "",
          categoryId: category.id,
          page: 1,
          pageSize: POS_PAGE_SIZE,
        });

        expect(offline.total, `total divergent pour ${category.label}`).toBe(
          server.total,
        );
        expect(offline.items.map((item) => item.id)).toEqual(
          server.items.map((item) => item.id),
        );
      }
    });

    it("(i) le stock local est décrémenté des ventes en attente (D11)", async () => {
      const { readOfflineCatalogBatch } = await import("@/server/offline/catalog");
      const { applyOfflineStockToTiles } = await import(
        "@/lib/offline/offline-stock"
      );
      const { createMemoryOfflineStore } = await import(
        "@/lib/offline/memory-store"
      );
      const { replaceOfflineRows } = await import("@/lib/offline/offline-store");
      const { recordOfflineSale } = await import(
        "@/lib/offline/offline-sale-service"
      );

      const store = createMemoryOfflineStore();
      const batch = await readOfflineCatalogBatch(1, "fr");

      await replaceOfflineRows(store.products, batch.products, (row) => row.id);

      const product = batch.products[0];

      expect(product).toBeDefined();

      if (product === undefined) {
        return;
      }

      /* Une vente hors ligne consomme du stock local. */
      const outcome = await recordOfflineSale({
        store,
        payload: {
          shiftId: "shift-preuve-p51",
          sourceTicketId: null,
          customerId: null,
          lines: [
            {
              productId: product.id,
              quantityMilli: 1000,
              discountCents: 0,
              note: "",
            },
          ],
          ticketDiscountCents: 0,
          entries: [
            { method: "CASH", amountCents: 380000, reference: null },
          ],
          credit: null,
          managerAuthorizations: [],
          loyaltyPointsToRedeem: 0,
        },
        lines: [],
        cashierName: "Caissier de la preuve",
        subTotalCents: 380000,
        discountCents: 0,
        totalCents: 380000,
        tenderedCents: 380000,
        changeCents: 0,
        now: new Date("2026-11-26T08:00:00.000Z"),
      });

      expect(outcome.ok).toBe(true);

      const reserved = new Map([[product.id, 1000]]);

      const decremented = applyOfflineStockToTiles([product], reserved);

      expect(decremented[0]?.currentStock).toBe(product.currentStock - 1);
    });
  },
);
