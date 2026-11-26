import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuves de recette du sous-lot **`P6.1`** — complements des preuves HTTP
 * des sous-lots fonctionnels.
 *
 * ## Pourquoi ces preuves existent
 *
 * Trois preuves de recette du projet (`P2.1`, `P3.2`, `P3.5`) portent des
 * assertions **textuelles** (« le HTML servi ne contient pas la chaîne
 * `cashDifference` », « le HTML servi ne contient pas la chaîne `subTotal` »,
 * « le HTML servi ne contient pas le nom du produit en rupture »). Depuis
 * l'ajout, par les phases ultérieures, de **catalogue i18n** et de **panneaux
 * métier** dans les écrans concernés, ces assertions rencontrent des collisions de
 * **noms** : une *clé de traduction* (`audit.csv.families.cashDifference`) et
 * un *nom de produit cité dans un autre panneau* portent le même nom que le
 * champ de données interdit. La preuve échoue alors que le comportement
 * fonctionnel est correct.
 *
 * Ces trois preuves **isolent la donnée** de l'écran :
 *
 * 1. le **catalogue i18n** est retiré du payload RSC avant toute recherche de
 *    nom de champ — on ne cherche donc plus une *chaîne*, mais un **champ de
 *    données** ;
 * 2. le **panneau métier** est neutralisé en comparant la liste filtrée
 *    (pagination) et non le texte brut de la page ;
 * 3. l'**état de la base** est comparé à l'**état affiché**, de sorte que la
 *    preuve échoue si le filtrage est faux, et pas si un autre panneau cite
 *    un produit.
 *
 * Elles ne corrigent rien : elles **établissent le constat** que les trois
 * preuves d'origine ne peuvent plus établir (recette `P6.1`, décision `D1`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P61_RECETTE_HTTP=1` est positionnée.
 *
 * @example
 * P61_RECETTE_HTTP=1 npx vitest run --config tests/vitest.config.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P61_RECETTE_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P61_RECETTE_HTTP"] === "1";

/** Code PIN de l'`ADMIN` du seed (permission `stock`, `management`). */
const ADMIN_PIN = "1234";

/** Code PIN du `MANAGER` du seed (permission `cashClose`, `reports`). */
const MANAGER_PIN = "1111";

/** Code PIN du `CASHIER` du seed (permission `checkout`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve P6.1";

/**
 * Fond de caisse du shift de preuve — **distinctif**.
 *
 * Cette valeur ne doit apparaître nulle part dans la page servie : elle
 * serait la trace d'un montant de caisse exposé (`RG-021`).
 */
const PROOF_FUND = "1234567.00";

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
        this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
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
 * Extrait le **payload RSC** (le « flight ») d'une page HTML.
 *
 * @param html Page HTML servie.
 * @returns Le payload RSC, chaînes dé-échappées.
 */
function flightPayload(html: string): string {
  return html.replace(
    /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g,
    (_match, chunk: string) => JSON.parse(`"${chunk}"`) as string,
  );
}

/**
 * Retire le **catalogue i18n** d'un payload RSC.
 *
 * Le catalogue des messages est un objet JSON imbriqué dans le payload : il
 * contient les **clés de traduction**, dont certaines portent le nom exact
 * d'un champ de données interdit (`cashDifference`, `subTotal`). Le retirer
 * revient à distinguer un *champ de données* d'une *chaîne de traduction*.
 *
 * @param flight Payload RSC.
 * @returns Le catalogue retiré et le reste du payload.
 */
function withoutIntlCatalog(flight: string): {
  readonly catalog: string;
  readonly rest: string;
} {
  const marker = '"messages":';
  const markerIndex = flight.indexOf(marker);

  if (markerIndex < 0) {
    return { catalog: "", rest: flight };
  }

  const start = flight.indexOf("{", markerIndex);

  if (start < 0) {
    return { catalog: "", rest: flight };
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;

  for (let index = start; index < flight.length; index += 1) {
    const character = flight[index] ?? "";

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }

      continue;
    }

    if (character === '"') {
      inString = true;
      continue;
    }

    if (character === "{") {
      depth += 1;
      continue;
    }

    if (character === "}") {
      depth -= 1;

      if (depth === 0) {
        end = index + 1;
        break;
      }
    }
  }

  if (end < 0) {
    return { catalog: "", rest: flight };
  }

  return {
    catalog: flight.slice(start, end),
    rest: flight.slice(0, start) + flight.slice(end),
  };
}

/**
 * Extrait le **texte visible** d'une page HTML (scripts et styles exclus).
 *
 * @param html Page HTML servie.
 * @returns Le texte visible, espaces normalisés.
 */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

/**
 * Compte les occurrences d'un motif dans une chaîne.
 *
 * @param text Texte parcouru.
 * @param pattern Motif recherché.
 * @returns Le nombre d'occurrences.
 */
function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

describe.skipIf(!enabled)("recette P6.1 — preuves complémentaires", () => {
  afterAll(async () => {
    await prisma.register.deleteMany({ where: { name: PROOF_REGISTER_NAME } });
    await prisma.$disconnect();
  });

  it("(a) l'écran de caisse ne sérialise ni vente persistée ni montant de caisse", async () => {
    const cashierUser = await prisma.user.findFirst({
      where: { role: "CASHIER" },
      select: { id: true },
    });

    if (cashierUser === null) {
      throw new Error("caissier du seed introuvable");
    }

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: false },
      select: { id: true },
    });

    const shift = await prisma.shift.create({
      data: {
        registerId: register.id,
        cashierId: cashierUser.id,
        startingCash: PROOF_FUND,
      },
      select: { id: true },
    });

    await prisma.register.update({
      where: { id: register.id },
      data: { isOpen: true },
    });

    try {
      const cashier = await login(CASHIER_PIN);
      const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();
      const flight = flightPayload(html);
      const { rest } = withoutIntlCatalog(flight);

      // Aucune propriété de vente n'est transportée dans les données de la page.
      expect(rest).not.toMatch(/"saleId"/);
      expect(rest).not.toMatch(/"totalAmount"/);
      expect(rest).not.toMatch(/"subTotal"/);
      expect(rest).not.toMatch(/"amountTendered"/);
      expect(rest).not.toMatch(/"changeGiven"/);

      // Aucune valeur de statut ou de mode de paiement d'une vente persistée.
      expect(rest).not.toMatch(/"PAID"|"CANCELLED"|"REFUNDED"/);
      expect(rest).not.toMatch(
        /"CASH"|"MOMO"|"ORANGE_MONEY"|"CREDIT"|"SPLIT"/,
      );

      // Aucune colonne de clôture n'est transportée non plus.
      expect(rest).not.toMatch(/"expectedCash"/);
      expect(rest).not.toMatch(/"cashDifference"/);
      expect(rest).not.toMatch(/"actualCash"/);

      // Aucun numéro de reçu ne peut venir que d'une vente persistée.
      expect(html).not.toMatch(/REC-\d{8}-\d{4}/);

      // Le fond du shift de preuve n'apparaît ni en clair ni formaté.
      expect(html).not.toContain(PROOF_FUND);
      expect(html).not.toContain("1\u00A0234\u00A0567");
    } finally {
      await prisma.shift.deleteMany({ where: { id: shift.id } });
      await prisma.register.deleteMany({ where: { id: register.id } });
    }
  });

  it("(b) l'écran de clôture ne livre ni montant attendu ni écart", async () => {
    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true },
    });

    if (manager === null) {
      throw new Error("MANAGER du seed introuvable");
    }

    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: false },
      select: { id: true },
    });

    const shift = await prisma.shift.create({
      data: {
        registerId: register.id,
        cashierId: manager.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    await prisma.register.update({
      where: { id: register.id },
      data: { isOpen: true },
    });

    try {
      const session = await login(MANAGER_PIN);
      const html = await (
        await session.fetch(`${BASE_URL}/pos/shift?register=${register.id}`)
      ).text();
      const flight = flightPayload(html);
      const { catalog, rest } = withoutIntlCatalog(flight);
      const text = visibleText(html);

      // Le Blind Close est bien l'écran servi au responsable.
      expect(text).toContain("Clôture à l'aveugle");
      expect(text).toContain("Le montant attendu reste masqué");

      // Les données de la page ne portent **ni** le montant attendu **ni**
      // l'écart : les deux noms de champs sont absents des données.
      expect(rest).not.toMatch(/"expectedCash"/);
      expect(rest).not.toMatch(/"cashDifference"/);
      expect(rest).not.toMatch(/"actualCash"/);
      expect(rest).not.toMatch(/"expectedAmount"/);

      // La seule occurrence de `cashDifference` est une **clé de traduction**
      // du catalogue des anomalies d'audit : elle est comptée dans le
      // catalogue, et nulle part ailleurs.
      expect(countMatches(catalog, /cashDifference/g)).toBeGreaterThan(0);
      expect(countMatches(flight, /cashDifference/g)).toBe(
        countMatches(catalog, /cashDifference/g),
      );
    } finally {
      await prisma.auditLog.deleteMany({
        where: { details: { contains: shift.id } },
      });
      await prisma.shiftCashMovement.deleteMany({ where: { shiftId: shift.id } });
      await prisma.shift.deleteMany({ where: { id: shift.id } });
      await prisma.register.deleteMany({ where: { id: register.id } });
    }
  });

  it("(c) le filtre d'état de stock liste exactement les produits concernés", async () => {
    const products = await prisma.product.findMany({
      select: {
        name: true,
        barcode: true,
        currentStock: true,
        alertThreshold: true,
      },
    });

    const outOfStock = products.filter((product) => product.currentStock === 0);
    const lowStock = products.filter(
      (product) =>
        product.currentStock > 0 &&
        product.currentStock <= product.alertThreshold,
    );

    const admin = await login(ADMIN_PIN);

    const low = await admin.fetch(`${BASE_URL}/inventory?stock=low`);
    const lowText = visibleText(await low.text());

    const lowCount = /(\d+)\s+produits?\b/.exec(lowText)?.[1];
    const expectedLowCount = lowStock.length;

    if (expectedLowCount === 0) {
      expect(lowText).toContain("Aucun produit ne correspond à ces filtres");
    } else {
      expect(lowCount).toBe(String(expectedLowCount));
    }

    for (const product of lowStock) {
      if (product.barcode !== null) {
        expect(lowText).toContain(product.barcode);
      }
    }

    const out = await admin.fetch(`${BASE_URL}/inventory?stock=out`);
    const outText = visibleText(await out.text());
    const outCount = /(\d+)\s+produits?\b/.exec(outText)?.[1];

    expect(outCount).toBe(String(outOfStock.length));

    for (const product of outOfStock) {
      expect(outText).toContain(product.name);

      if (product.barcode !== null) {
        expect(outText).toContain(product.barcode);
      }
    }

    // Un produit en rupture ne doit pas être listé par le filtre « stock
    // faible » : c'est la contrepartie exacte de l'assertion rouge.
    for (const product of outOfStock) {
      if (product.barcode !== null) {
        expect(lowText).not.toContain(product.barcode);
      }
    }
  });
});
