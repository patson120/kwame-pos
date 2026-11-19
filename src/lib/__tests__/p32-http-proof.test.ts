import "dotenv/config";

import { describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.2` — `FCT-301`, `FCT-304`,
 * `FCT-305`, `FCT-306`, `RG-014`, `I18N-01`, `RG-029`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la route `/pos` authentifiée rend la **région du panier** annoncée
 *   aux technologies d'assistance (`FCT-301`) ;
 * - (b) la **feuille basse** du panier mobile est présente, avec son
 *   **badge de total** (`FCT-301`, `UI-07`) ;
 * - (c) le panier vide est **explicite** (« aucun article sélectionné ») ;
 * - (d) les **totaux** (sous-total, remises, total) sont affichés en FCFA
 *   (`RG-029`) ;
 * - (e) l'écran est rendu **en français et en anglais** (`I18N-01`) ;
 * - (f) le **panier ne vit que dans le client** : la page servie ne contient
 *   aucune donnée de vente persistée (`AD-01`) ; le **bandeau d'état du
 *   shift** livré par `P3.5` y est bien reflété (`AD-16`, `RG-020`) et
 *   n'expose **aucun montant** de caisse (`RG-021`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P32_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P32_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p32-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P32_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P32_HTTP_PROOF"] === "1";

/** Nom de la caisse de preuve — distinctive, pour l'identifier dans la page. */
const PROOF_REGISTER_NAME = "Caisse de preuve P3.2";

/**
 * Fond de caisse du shift de preuve — **distinctif**.
 *
 * Cette valeur ne doit apparaître nulle part dans la page servie : elle
 * serait la trace d'un montant de caisse exposé (`RG-021`). Elle vaut
 * volontairement 1 234 567 pour n'être confondable avec aucun prix du
 * catalogue.
 */
const PROOF_FUND = "1234567.00";

/** Client HTTP avec bocal à cookies. */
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
   * Écrit un cookie dans le bocal (choix de langue, par exemple).
   *
   * @param name Nom du cookie.
   * @param value Valeur du cookie.
   */
  setCookie(name: string, value: string): void {
    this.cookies.set(name, value);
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
 * Extrait le **texte visible** d'une page HTML.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

/**
 * Extrait le **payload RSC** (flight) d'une page, **dés échappé**.
 *
 * Le HTML servi contient le payload React sous la forme de chaînes JSON
 * échappées (`self.__next_f.push([1,"…"])`) : le catalogue i18n et les
 * propriétés des composants clients y sont donc illisibles tels quels. Cette
 * fonction reconstitue le payload réel, ce qui permet d'y chercher des
 * **valeurs** (`"PAID"`, `"REC-…"`) plutôt que des noms de clés — les noms de
 * clés du catalogue (`invoiceNo`, `paymentMethod`…) sont, eux, présents sur
 * toutes les pages et ne prouveraient rien.
 *
 * @param html Page HTML.
 * @returns Le payload RSC reconstitué.
 */
function flightPayload(html: string): string {
  return html.replace(
    /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g,
    (_match, chunk: string) => JSON.parse(`"${chunk}"`) as string,
  );
}

/**
 * Extrait le **bandeau d'état du shift** rendu sur `/pos` (`AD-16`).
 *
 * Le bandeau est identifié par la classe de sa racine — un changement de
 * style le signale **explicitement** (la preuve échoue) au lieu de laisser
 * passer une assertion creuse.
 *
 * @param html Page HTML.
 * @returns Le HTML du bandeau.
 */
function shiftBanner(html: string): string {
  const start = html.indexOf("border-emerald-500/40");

  if (start < 0) {
    throw new Error("bandeau d'état du shift introuvable sur /pos");
  }

  const end = html.indexOf("<header", start);

  return html.slice(start, end < 0 ? html.length : end);
}

describe.skipIf(!enabled)("panier du terminal — preuve HTTP (P3.2)", () => {
  it("(a) rend la région annoncée du panier sur tablette et desktop", async () => {
    const cashier = await login("2222");
    const page = await cashier.fetch(`${BASE_URL}/pos`);
    const html = await page.text();

    expect(page.status).toBe(200);
    // La colonne du panier (35 % de l'écran) est annoncée (`FCT-301`).
    expect(html).toContain('aria-label="Panier"');
    expect(html).toContain("Panier");
  });

  it("(b) rend la feuille basse mobile avec son badge de total", async () => {
    const cashier = await login("2222");
    const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

    // La feuille basse du panier mobile (`FCT-301`, `UI-07`).
    expect(html).toContain('id="pos-cart-sheet"');
    expect(html).toContain("Aucune ligne");
    // Le badge porte le total du panier (`RG-029`).
    expect(html).toContain("0 FCFA");
  });

  it("(c) affiche explicitement l'état vide du panier", async () => {
    const cashier = await login("2222");
    const text = visibleText(await (await cashier.fetch(`${BASE_URL}/pos`)).text());

    expect(text).toContain("Aucun article sélectionné.");
  });

  it("(d) affiche les totaux du panier en FCFA", async () => {
    const cashier = await login("2222");
    const text = visibleText(await (await cashier.fetch(`${BASE_URL}/pos`)).text());

    expect(text).toContain("Sous-total");
    expect(text).toContain("Remises");
    expect(text).toContain("Total");
    // Séparateur de milliers insécable, aucune décimale (`RG-029`).
    expect(text).toContain("0 FCFA");
    expect(/\d,\d\d\s?FCFA/.test(text)).toBe(false);
  });

  it("(e) rend le panier en français et en anglais", async () => {
    const cashier = await login("2222");

    const french = visibleText(await (await cashier.fetch(`${BASE_URL}/pos`)).text());
    expect(french).toContain("Panier");
    expect(french).toContain("Sous-total");
    expect(french).toContain("Remises");

    cashier.setCookie("KWAME_LOCALE", "en");

    const english = visibleText(
      await (await cashier.fetch(`${BASE_URL}/pos`)).text(),
    );
    expect(english).toContain("Cart");
    expect(english).toContain("Subtotal");
    expect(english).toContain("Discounts");
    expect(english).toContain("No item selected yet.");

    cashier.setCookie("KWAME_LOCALE", "fr");
  });

  it("(f) n'expose ni vente persistée ni montant de caisse (`AD-01`, `AD-16`, `RG-021`)", async () => {
    // Fixture : une caisse de preuve portant un shift **ouvert**, avec un
    // fond **distinctif**. C'est ce que le bandeau d'état doit refléter
    // (`AD-16`) — et ce montant ne doit apparaître **nulle part** dans la
    // page (`RG-021`).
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
      const cashier = await login("2222");
      const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();
      const flight = flightPayload(html);
      const text = visibleText(html);

      // --- Le panier ne persiste aucune vente (`AD-01`) ---
      // Un numéro de ticket (`REC-YYYYMMDD-XXXX`) ne peut venir que d'une
      // vente persistée.
      expect(html).not.toMatch(/REC-\d{8}-\d{4}/);

      // Aucune propriété de vente dans le payload RSC : ces noms de champs
      // n'existent pas dans le catalogue i18n, leur présence traduirait la
      // sérialisation d'une vente.
      expect(flight).not.toMatch(/"saleId"/);
      expect(flight).not.toMatch(/"totalAmount"/);
      expect(flight).not.toMatch(/"subTotal"/);
      expect(flight).not.toMatch(/"amountTendered"/);
      expect(flight).not.toMatch(/"changeGiven"/);

      // Aucune **valeur** de statut ou de modalité d'une vente persistée
      // (`TicketStatus`, `PaymentMethod`).
      expect(flight).not.toMatch(/"PAID"|"CANCELLED"|"REFUNDED"/);
      expect(flight).not.toMatch(/"CASH"|"MOMO"|"ORANGE_MONEY"|"CREDIT"|"SPLIT"/);

      // --- Le shift ouvert est bien reflété par le bandeau (`AD-16`) ---
      expect(text).toContain("Caisse ouverte");
      expect(text).toContain(PROOF_REGISTER_NAME);
      expect(text).toMatch(/Ouverte le \d{2}\/\d{2}\/\d{4}/);

      // --- Aucun montant de caisse n'est exposé (`RG-021`) ---
      // Le fond du shift de preuve ne doit apparaître ni en clair (valeur
      // décimale) ni formaté (séparateur de milliers insécable).
      expect(html).not.toContain(PROOF_FUND.toString());
      expect(html).not.toContain("1\u00A0234\u00A0567");

      // Les colonnes de clôture ne sont pas transportées non plus.
      expect(flight).not.toMatch(/"expectedCash"/);
      expect(flight).not.toMatch(/"cashDifference"/);
      expect(flight).not.toMatch(/"actualCash"/);

      // Le bandeau rendu n'affiche **aucun montant**.
      const banner = shiftBanner(html);

      expect(banner).not.toContain("FCFA");
      expect(banner).not.toMatch(/\d\u00A0\d{3}/);
    } finally {
      await prisma.shift.deleteMany({ where: { id: shift.id } });
      await prisma.register.deleteMany({ where: { id: register.id } });
    }
  });
});
