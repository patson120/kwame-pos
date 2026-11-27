import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { buildCustomersHref, DEBTS_BASE_PATH } from "@/lib/customers-query";
import { formatFCFA } from "@/lib/format";
import { centsToDecimalString, parseCents } from "@/lib/pos-cart";
import { listCustomerDebts } from "@/server/customers/service";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P6.2 bis` — écran `/debts` —
 * `FCT-105`, `FCT-703`, `RG-018`, `RG-029`, `RG-014`, `UI-07`, `NFR-03`,
 * `NFR-07`, `SEC-05`, `I18N-03`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/debts` est **servi** aux profils qui portent la permission `debts`
 *   (`ADMIN`, `CASHIER` — §16.11), et **n'est plus un 404** : la route
 *   contractuelle (`FCT-105`) a désormais une page ;
 * - (b) le **texte visible** de `/debts` porte la **vue dettes** : la liste des
 *   dettes, le **niveau de jauge** du plafond consommé et le **total des
 *   restes dus** — la relance WhatsApp y est également présente ;
 * - (c) `GET /debts` **sans session** est renvoyé vers `/login` ;
 * - (d) `GET /debts` avec une session **sans** la permission `debts` reçoit la
 *   page **403** (`/unauthorized`) ;
 * - (e) le **tri** agit : `?sort=amount` renvoie un ordre **différent** de
 *   `?sort=default`, et l'ordre rendu est **confronté à la base** (ordre
 *   relu par le service), jamais supposé.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P62BIS_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P62BIS_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p62bis-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P62BIS_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P62BIS_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du CASHIER du seed (porteur de `debts`). */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "P62bis";

/** Nom du premier client de la preuve (dette la plus ancienne, plus petite). */
const ALPHA_NAME = `${MARKER}-Alpha Detteur`;

/** Nom du second client de la preuve (dette la plus récente, plus grande). */
const BETA_NAME = `${MARKER}-Beta Detteur`;

/** Nom du troisième client de la preuve (relance rédigée en anglais). */
const GAMMA_NAME = `${MARKER}-Gamma Detteur`;

/** Téléphone canonique du premier client de la preuve. */
const ALPHA_PHONE = "690000063";

/** Téléphone canonique du second client de la preuve. */
const BETA_PHONE = "690000064";

/** Téléphone canonique du troisième client de la preuve. */
const GAMMA_PHONE = "690000065";

/** Plafond de crédit du premier client (large : jauge 🟢). */
const ALPHA_LIMIT = "100000.00";

/** Plafond de crédit du second client (atteint : jauge 🔴). */
const BETA_LIMIT = "70000.00";

/** Montant de la dette du premier client. */
const ALPHA_DEBT = "30000.00";

/** Montant de la dette du second client. */
const BETA_DEBT = "70000.00";

/** Montant de la dette du troisième client (la plus petite). */
const GAMMA_DEBT = "1000.00";

/** Nombre de jours d'ici l'échéance de la première dette. */
const ALPHA_DUE_OFFSET_DAYS = 400;

/** Nombre de jours d'ici l'échéance de la seconde dette. */
const BETA_DUE_OFFSET_DAYS = 500;

/** Nombre de jours d'ici l'échéance de la troisième dette. */
const GAMMA_DUE_OFFSET_DAYS = 600;

/** Identifiants des clients de la preuve. */
const customerIds: string[] = [];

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
    callbackUrl: `${BASE_URL}/debts`,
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
 * Normalise les espaces **insécables** (U+00A0) du formatage FCFA.
 *
 * @param value Texte à normaliser.
 * @returns Le texte, espaces ordinaires.
 */
function normalizeSpaces(value: string): string {
  return value.replace(/\u00A0/g, " ");
}

/**
 * Extrait le **texte visible** d'une page HTML.
 *
 * @param html Page HTML.
 * @returns Le texte visible, espaces insécables normalisés.
 */
function visibleText(html: string): string {
  return normalizeSpaces(html.replace(/<script[\s\S]*?<\/script>/g, " "));
}

/**
 * Calcule une échéance, en nombre de jours à partir de maintenant.
 *
 * @param days Nombre de jours.
 * @returns L'instant d'échéance.
 */
function dueDate(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

/**
 * Relit en base le **total des restes dus** — somme des restes dus de toutes
 * les dettes **non soldées**.
 *
 * La somme est faite en **centimes entiers** : aucun montant ne traverse un
 * `Float` (`RG-014`).
 *
 * @returns Le total, en centimes.
 */
async function readTotalOutstandingCents(): Promise<number> {
  const rows = await prisma.debt.findMany({
    where: { status: { not: "PAID" } },
    select: { totalAmount: true, paidAmount: true },
  });

  let total = 0;

  for (const row of rows) {
    const remaining = parseCents(
      row.totalAmount.minus(row.paidAmount).toFixed(2),
    );

    if (remaining !== null && remaining > 0) {
      total += remaining;
    }
  }

  return total;
}

/**
 * Relit l'ordre des dettes **en base**, pour une clé de tri donnée.
 *
 * @param sort Clé de tri.
 * @returns Les noms des clients, dans l'ordre rendu par le serveur.
 */
async function readOrder(sort: "default" | "amount"): Promise<string[]> {
  const result = await listCustomerDebts({ sort });

  return result.debts.map((debt) => debt.customerName);
}

/**
 * Relit l'ordre **rendu** par la page, pour une clé de tri donnée.
 *
 * @param html Page HTML rendue.
 * @returns Les noms des clients de la preuve, dans l'ordre d'affichage.
 */
function readRenderedOrder(html: string): string[] {
  const text = visibleText(html);
  const positions = [ALPHA_NAME, BETA_NAME].map((name) => ({
    name,
    index: text.indexOf(name),
  }));

  for (const position of positions) {
    if (position.index < 0) {
      throw new Error(`client de la preuve absent de la page : ${position.name}`);
    }
  }

  return positions
    .sort((left, right) => left.index - right.index)
    .map((position) => position.name);
}

describe("carnet de dettes — chemin de base paramétré (P6.2 bis)", () => {
  it("construit l'URL de tri sur le chemin de base de l'écran", () => {
    const state = { search: "", sort: "amount" as const, page: 1 };

    // Le chemin de base est **paramétrable** : le composant de tri reste
    // unique, et le tri revient sur l'écran qui l'a déclenché (`D1`).
    expect(buildCustomersHref(state, DEBTS_BASE_PATH)).toBe("/debts?sort=amount");
    expect(buildCustomersHref(state)).toBe("/customers?sort=amount");
  });
});

describe.skipIf(!enabled)("vue dettes — preuve HTTP (P6.2 bis)", () => {
  beforeAll(async () => {
    const alpha = await prisma.customer.create({
      data: {
        name: ALPHA_NAME,
        phone: ALPHA_PHONE,
        address: "Akwa",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal(ALPHA_LIMIT),
      },
      select: { id: true },
    });

    const beta = await prisma.customer.create({
      data: {
        name: BETA_NAME,
        phone: BETA_PHONE,
        address: "Bamboushe",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal(BETA_LIMIT),
      },
      select: { id: true },
    });

    /*
     * Ce client préfère l'**anglais** : sa relance WhatsApp doit être
     * rédigée dans **sa** langue, jamais dans celle de l'interface
     * (`I18N-03`, `FCT-705`).
     */
    const gamma = await prisma.customer.create({
      data: {
        name: GAMMA_NAME,
        phone: GAMMA_PHONE,
        address: "Akwa",
        preferredLang: "EN",
        creditLimit: new Prisma.Decimal(ALPHA_LIMIT),
      },
      select: { id: true },
    });

    customerIds.push(alpha.id, beta.id, gamma.id);

    await prisma.debt.createMany({
      data: [
        {
          customerId: alpha.id,
          totalAmount: new Prisma.Decimal(ALPHA_DEBT),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: dueDate(ALPHA_DUE_OFFSET_DAYS),
          status: "PENDING",
        },
        {
          customerId: beta.id,
          totalAmount: new Prisma.Decimal(BETA_DEBT),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: dueDate(BETA_DUE_OFFSET_DAYS),
          status: "PENDING",
        },
        {
          customerId: gamma.id,
          totalAmount: new Prisma.Decimal(GAMMA_DEBT),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: dueDate(GAMMA_DUE_OFFSET_DAYS),
          status: "PENDING",
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.debt.deleteMany({ where: { customerId: { in: customerIds } } });
    await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    await prisma.$disconnect();
  });

  it("(a) sert l'écran /debts aux profils porteurs de `debts`", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/debts`);

    // La route **existe** : elle ne répond plus 404 (`AN-P6.2-3`).
    expect(response.status).toBe(200);

    const text = visibleText(await response.text());

    expect(text).toContain("Carnet de dettes");

    // Le `CASHIER` porte la permission `debts` (§14.4) : il accède à la
    // vue dettes.
    const cashier = await login(CASHIER_PIN);

    expect((await cashier.fetch(`${BASE_URL}/debts`)).status).toBe(200);
  });

  it("(b) rend la liste des dettes, la jauge du plafond et le total des restes dus", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/debts`);
    const html = await response.text();
    const text = visibleText(html);

    // La **liste des dettes** est rendue.
    expect(text).toContain(ALPHA_NAME);
    expect(text).toContain(BETA_NAME);

    // La **jauge du plafond consommé** est présente (`FCT-703`) : elle expose
    // sa valeur aux technologies d'assistance.
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("Part du plafond de crédit consommée");

    // Les **niveaux** de jauge sont lisibles : l'information ne dépend pas
    // de la seule couleur (`NFR-07`).
    expect(text).toContain("Plafond peu consommé");
    expect(text).toContain("Plafond atteint ou dépassé");

    // Le **total des restes dus** est affiché, en FCFA (`RG-029`).
    const totalCents = await readTotalOutstandingCents();
    const expectedTotal = normalizeSpaces(
      formatFCFA(centsToDecimalString(totalCents), { withCurrency: false }),
    );

    expect(text).toContain(`${expectedTotal} FCFA`);

    // La **relance WhatsApp** est composée par le serveur et rendue (`FCT-705`).
    expect(html).toContain("https://wa.me/237");

    /*
     * La relance est rédigée dans la **langue du client** (`I18N-03`) : le
     * client anglophone reçoit un message **anglais**, le client francophone
     * un message **français** — jamais la langue de l'interface.
     */
    expect(text).toContain("A friendly reminder that your balance of");
    expect(text).toContain("Nous vous rappelons que votre solde de");
  });

  it("(c) renvoie un visiteur anonyme vers /login", async () => {
    const anonymous = await fetch(`${BASE_URL}/debts`, { redirect: "manual" });

    expect([302, 307]).toContain(anonymous.status);
    expect(anonymous.headers.get("location")).toContain("/login");
  });

  it("(d) sert la page 403 à un profil sans la permission `debts`", async () => {
    /*
     * La permission `debts` est **retirée** au CASHIER le temps de la
     * requête : la session est alors émise **sans** `debts`, et le
     * middleware refuse la route (`FCT-116`).
     */
    await prisma.rolePermission.update({
      where: { role_capability: { role: "CASHIER", capability: "debts" } },
      data: { granted: false },
    });

    try {
      const cashier = await login(CASHIER_PIN);
      const refused = await cashier.fetch(`${BASE_URL}/debts`);

      expect(refused.status).toBe(403);
      expect(await refused.text()).not.toContain(ALPHA_NAME);
    } finally {
      await prisma.rolePermission.update({
        where: { role_capability: { role: "CASHIER", capability: "debts" } },
        data: { granted: true },
      });
    }
  });

  it("(e) applique le tri demandé — l'ordre rendu est celui de la base", async () => {
    const admin = await login(ADMIN_PIN);

    const defaultResponse = await admin.fetch(`${BASE_URL}/debts?sort=default`);
    const amountResponse = await admin.fetch(`${BASE_URL}/debts?sort=amount`);

    expect(defaultResponse.status).toBe(200);
    expect(amountResponse.status).toBe(200);

    const defaultRendered = readRenderedOrder(await defaultResponse.text());
    const amountRendered = readRenderedOrder(await amountResponse.text());

    // L'ordre **affiché** est celui **relu en base** par le service.
    const defaultInBase = await readOrder("default");
    const amountInBase = await readOrder("amount");

    expect(defaultRendered).toEqual(
      defaultInBase.filter((name) =>
        [ALPHA_NAME, BETA_NAME].includes(name),
      ),
    );
    expect(amountRendered).toEqual(
      amountInBase.filter((name) => [ALPHA_NAME, BETA_NAME].includes(name)),
    );

    // Les deux tris **diffèrent** : le tri agit réellement.
    expect(defaultRendered).not.toEqual(amountRendered);

    // Tri par défaut : échéance croissante. Tri par montant : reste dû
    // décroissant.
    expect(defaultRendered).toEqual([ALPHA_NAME, BETA_NAME]);
    expect(amountRendered).toEqual([BETA_NAME, ALPHA_NAME]);
  });
});
