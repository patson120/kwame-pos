import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Mesure du **budget machine** d'une vente complète — `NFR-01`, `AC-01`,
 * `FCT-303`, `FCT-406`, `FCT-407`, `FCT-405`, `B10`, `B11`.
 *
 * ## Ce que cette mesure établit — et ce qu'elle n'établit pas
 *
 * Le critère `AC-01` (gate P3) est : « **Vente complète** (scan → panier →
 * split Cash+MoMo → reçu) **en moins de 30 secondes** ». Ce seuil est un
 * **budget de geste humain** : il couvre le temps de scan de l'opérateur, la
 * saisie du panier, la manipulation du terminal de paiement et l'impression.
 *
 * Une Machine ne peut mesurer **que** la part **serveur** du parcours. Cette
 * preuve mesure donc, sur l'**application réellement servie** (build de
 * production, `npm run start`), les **aller-retours HTTP** du cycle :
 *
 * | Étape | Chemin serveur mesuré |
 * | :--- | :--- |
 * | **scan** | `resolvePosBarcodeAction` (`FCT-303`) |
 * | **recherche** | rendu serveur de `/pos?q=…` (`FCT-302`, filtre en base) |
 * | **panier** | **aucun temps serveur** : le panier est un état client (`AD-01`) |
 * | **encaissement** | `validatePosSaleAction` (`FCT-406`), split Cash + MoMo (`FCT-405`) |
 * | **reçu** | `readPosReceiptAction` (`FCT-407`) — texte **et** flux ESC/POS (`B11`) |
 *
 * Les durées relevées sont des **aller-retours HTTP** mesurés en boucle
 * locale : elles **encadrent** le temps serveur (traitement + sérialisation +
 * transport) et constituent donc une **borne haute** de la charge machine.
 *
 * ## Ce qui reste à prouver — et par qui
 *
 * Le **geste humain** (scan physique, saisie, choix du mode de paiement,
 * impression) ne **peut pas** être simulé par un test : il n'est ni
 * observable, ni reproductible en Machine. Il relève de la **recette
 * terrain** chronométrée de `P6.1` / `P6.2`. Ce fichier ne l'invente pas et
 * ne le simule pas : il mesure la part machine et **énonce** la limite.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P38C_TIMING_PROOF=1` est positionnée.
 *
 * @example
 * P38C_TIMING_PROOF=1 npx vitest run src/lib/__tests__/p38c-sale-timing.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P38C_TIMING_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la mesure HTTP n'est pas demandée explicitement. */
const enabled = process.env["P38C_TIMING_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la mesure. */
const PROOF_REGISTER_NAME = "Caisse de mesure P3.8c";

/** Nombre d'itérations du cycle mesuré. */
const ITERATIONS = 5;

/**
 * Taille du catalogue visé pour la mesure de recherche.
 *
 * `NFR-01` fixe le budget de recherche « sur 1 000 produits » : le
 * catalogue de mesure en compte donc exactement 1 000.
 */
const CATALOG_SIZE = 1_000;

/** Nombre de produits de mesure **ajoutés** au catalogue du seed (20). */
const MEASURED_PRODUCTS = CATALOG_SIZE - 20;

/** Préfixe des noms des produits de mesure (recherche par préfixe). */
const MEASURED_NAME_PREFIX = "Mesure catalogue P3.8c";

/** Terme de recherche mesuré. */
const SEARCH_TERM = "Mesure catalogue";

/** Code-barres du produit vendu par la mesure. */
const SOLD_BARCODE = "6999900039001";

/** Nom du produit vendu par la mesure. */
const SOLD_NAME = "Article de mesure P3.8c";

/** Prix unitaire du produit vendu, en centimes (1 000 FCFA). */
const UNIT_PRICE_CENTS = 100_000;

/** Quantité vendue à chaque itération. */
const SOLD_QUANTITY = 2;

/** Total de la vente d'une itération, en centimes (2 × 1 000 FCFA). */
const SALE_TOTAL_CENTS = UNIT_PRICE_CENTS * SOLD_QUANTITY;

/** Part **espèces** du split, en centimes. */
const CASH_PART_CENTS = 120_000;

/** Part **MoMo** du split, en centimes. */
const MOMO_PART_CENTS = SALE_TOTAL_CENTS - CASH_PART_CENTS;

/** Référence de transaction MoMo présentée à chaque itération. */
const MOMO_REFERENCE = "MP260624.000001";

/**
 * Budget **machine** du cycle complet — garde-fou de non-régression.
 *
 * Il est **très** supérieur à la charge observée : c'est un **plafond**, pas
 * une mesure. Le seuil `AC-01` (30 s) porte sur le **geste humain**, pas sur
 * la machine.
 */
const MACHINE_BUDGET_MS = 5_000;

/**
 * Budget de **recherche** — `NFR-01` : « recherche produit < 200 ms sur
 * 1 000 produits ».
 */
const SEARCH_BUDGET_MS = 200;

/** Bundle serveur de l'écran `/pos`. */
const POS_BUNDLE = ".next/server/app/(pos)/pos/page.js";

/** Identifiant de la caisse de mesure. */
let registerId = "";

/** Identifiant du shift de mesure. */
let shiftId = "";

/** Identifiant du produit vendu par la mesure. */
let soldProductId = "";

/**
 * Relevé de durées d'une itération, en millisecondes.
 */
interface IterationTiming {
  /** Résolution du code-barres (scan). */
  readonly scanMs: number;
  /** Rendu serveur de la grille filtrée (recherche). */
  readonly searchMs: number;
  /** Validation de la vente (encaissement split Cash + MoMo). */
  readonly checkoutMs: number;
  /** Relecture du reçu et dérivation du flux ESC/POS. */
  readonly receiptMs: number;
  /** Somme des étapes serveur du cycle. */
  readonly totalMs: number;
}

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
 * Médiane d'une série de durées.
 *
 * @param values Durées mesurées.
 * @returns La médiane (deuxième valeur centrale pour une série paire).
 */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle] ?? 0;
  }

  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/**
 * Extrémités d'une série de durées.
 *
 * @param values Durées mesurées.
 * @returns Le minimum et le maximum.
 */
function bounds(values: readonly number[]): { min: number; max: number } {
  if (values.length === 0) {
    return { min: 0, max: 0 };
  }

  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

describe.skipIf(!enabled)(
  "Budget machine d'une vente complète — mesure HTTP (P3.8c)",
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

      const sold = await prisma.product.create({
        data: {
          name: SOLD_NAME,
          barcode: SOLD_BARCODE,
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("600.00"),
          sellPrice: new Prisma.Decimal("1000.00"),
          currentStock: ITERATIONS * SOLD_QUANTITY,
          batches: {
            create: {
              batchNumber: "LOT-P38C-TIMING",
              quantity: ITERATIONS * SOLD_QUANTITY,
              expirationDate: new Date(Date.now() + 180 * 86_400_000),
            },
          },
        },
        select: { id: true },
      });

      soldProductId = sold.id;

      /*
       * Catalogue de **1 000 produits** : c'est la taille que le CDC fixe
       * pour le budget de recherche (`NFR-01`).
       */
      await prisma.product.createMany({
        data: Array.from({ length: MEASURED_PRODUCTS }, (_unused, index) => ({
          name: `${MEASURED_NAME_PREFIX} ${String(index + 1).padStart(4, "0")}`,
          barcode: `699990004${String(index + 1).padStart(4, "0")}`,
          categoryId: category.id,
          unit: "pièce",
          costPrice: new Prisma.Decimal("100.00"),
          sellPrice: new Prisma.Decimal("150.00"),
          currentStock: 0,
        })),
      });
    });

    afterAll(async () => {
      if (shiftId !== "") {
        await prisma.auditLog.deleteMany({
          where: { details: { contains: shiftId } },
        });
      }

      await prisma.stockMovement.deleteMany({
        where: { productId: soldProductId },
      });

      await prisma.productBatch.deleteMany({ where: { productId: soldProductId } });

      await prisma.sale.deleteMany({ where: { shiftId } });

      await prisma.product.deleteMany({
        where: { name: { startsWith: MEASURED_NAME_PREFIX } },
      });

      await prisma.product.deleteMany({ where: { id: soldProductId } });

      if (shiftId !== "") {
        await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
        await prisma.shift.deleteMany({ where: { id: shiftId } });
      }

      if (registerId !== "") {
        await prisma.register.deleteMany({ where: { id: registerId } });
      }

      await prisma.$disconnect();
    });

    it("(a) mesure le cycle serveur scan → recherche → split → reçu", async () => {
      const cashier = await login(CASHIER_PIN);

      const timings: IterationTiming[] = [];

      for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
        // **Scan** : résolution du code-barres par le serveur (`FCT-303`).
        const scanStartedAt = performance.now();

        const scan = parseActionResult(
          await callAction(
            cashier,
            "resolvePosBarcodeAction",
            POS_BUNDLE,
            "/pos",
            SOLD_BARCODE,
          ),
        ) as { readonly ok: boolean };

        const scanMs = performance.now() - scanStartedAt;

        expect(scan.ok).toBe(true);

        // **Recherche** : rendu serveur de la grille filtrée (`FCT-302`).
        const searchStartedAt = performance.now();

        const search = await cashier.fetch(
          `${BASE_URL}/pos?q=${encodeURIComponent(SEARCH_TERM)}`,
        );

        const searchMs = performance.now() - searchStartedAt;

        expect(search.status).toBe(200);

        // **Encaissement** : split Cash + MoMo (`FCT-405`).
        const checkoutStartedAt = performance.now();

        const checkout = parseActionResult(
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
                  productId: soldProductId,
                  quantityMilli: SOLD_QUANTITY * 1_000,
                  discountCents: 0,
                  note: "",
                  detailPriceAuthorization: null,
                },
              ],
              ticketDiscountCents: 0,
              entries: [
                { method: "CASH", amountCents: CASH_PART_CENTS },
                {
                  method: "MOMO",
                  amountCents: MOMO_PART_CENTS,
                  reference: MOMO_REFERENCE,
                },
              ],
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

        const checkoutMs = performance.now() - checkoutStartedAt;

        expect(checkout.ok).toBe(true);

        if (!checkout.ok || checkout.data === null) {
          return;
        }

        // **Reçu** : relecture en base + dérivation du flux ESC/POS.
        const receiptStartedAt = performance.now();

        const receipt = parseActionResult(
          await callAction(
            cashier,
            "readPosReceiptAction",
            POS_BUNDLE,
            "/pos",
            checkout.data.saleId,
          ),
        ) as {
          readonly ok: boolean;
          readonly receipt: {
            readonly text: string;
            readonly escPosBase64: string;
            readonly escPosByteLength: number;
          } | null;
        };

        const receiptMs = performance.now() - receiptStartedAt;

        expect(receipt.ok).toBe(true);
        expect(receipt.receipt).not.toBeNull();
        expect(receipt.receipt?.escPosByteLength ?? 0).toBeGreaterThan(0);

        // Le reçu est bien celui de la vente **juste encaissée** (`B10`).
        expect(receipt.receipt?.text ?? "").toContain(checkout.data.invoiceNo);

        timings.push({
          scanMs,
          searchMs,
          checkoutMs,
          receiptMs,
          totalMs: scanMs + searchMs + checkoutMs + receiptMs,
        });
      }

      expect(timings).toHaveLength(ITERATIONS);

      const scans = timings.map((timing) => timing.scanMs);
      const searches = timings.map((timing) => timing.searchMs);
      const checkouts = timings.map((timing) => timing.checkoutMs);
      const receipts = timings.map((timing) => timing.receiptMs);
      const totals = timings.map((timing) => timing.totalMs);

      const scanBounds = bounds(scans);
      const searchBounds = bounds(searches);
      const checkoutBounds = bounds(checkouts);
      const receiptBounds = bounds(receipts);
      const totalBounds = bounds(totals);

      const searchMedian = median(searches);
      const totalMedian = median(totals);

      console.log(
        [
          "",
          "Mesure du budget machine — cycle serveur d'une vente complète",
          `  itérations : ${String(ITERATIONS)} · catalogue : ${String(CATALOG_SIZE)} produits · serveur : ${BASE_URL}`,
          "",
          "  étape            min (ms)   médiane (ms)   max (ms)",
          `  scan             ${scanBounds.min.toFixed(1).padStart(9)}   ${median(scans).toFixed(1).padStart(12)}   ${scanBounds.max.toFixed(1).padStart(9)}`,
          `  recherche        ${searchBounds.min.toFixed(1).padStart(9)}   ${searchMedian.toFixed(1).padStart(12)}   ${searchBounds.max.toFixed(1).padStart(9)}`,
          `  encaissement     ${checkoutBounds.min.toFixed(1).padStart(9)}   ${median(checkouts).toFixed(1).padStart(12)}   ${checkoutBounds.max.toFixed(1).padStart(9)}`,
          `  reçu             ${receiptBounds.min.toFixed(1).padStart(9)}   ${median(receipts).toFixed(1).padStart(12)}   ${receiptBounds.max.toFixed(1).padStart(9)}`,
          `  TOTAL serveur    ${totalBounds.min.toFixed(1).padStart(9)}   ${totalMedian.toFixed(1).padStart(12)}   ${totalBounds.max.toFixed(1).padStart(9)}`,
          "",
          `  budget NFR-01 (recherche < ${String(SEARCH_BUDGET_MS)} ms sur ${String(CATALOG_SIZE)} produits) : médiane ${searchMedian.toFixed(1)} ms → ${searchMedian < SEARCH_BUDGET_MS ? "TENU" : "NON TENU"}`,
          `  budget machine du cycle (< ${String(MACHINE_BUDGET_MS)} ms) : médiane ${totalMedian.toFixed(1)} ms → ${totalMedian < MACHINE_BUDGET_MS ? "TENU" : "NON TENU"}`,
          `  marge sur le seuil AC-01 (30 000 ms) : ${(30_000 - totalBounds.max).toFixed(1)} ms sur le pire cas mesuré`,
          "",
        ].join("\n"),
      );

      // Le budget de recherche de `NFR-01` est tenu.
      expect(searchMedian).toBeLessThan(SEARCH_BUDGET_MS);

      // Le budget machine du cycle complet est tenu, avec une large marge.
      expect(totalMedian).toBeLessThan(MACHINE_BUDGET_MS);
    }, 120_000);
  },
);
