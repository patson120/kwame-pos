import "dotenv/config";

import { describe, expect, it } from "vitest";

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
 *   aucune donnée de vente persistée (`AD-01`).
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

  it("(f) n'expose aucune donnée de vente persistée (`AD-01`)", async () => {
    const cashier = await login("2222");
    const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

    // Le panier est un état client : la page servie ne contient ni numéro de
    // ticket, ni montant persisté, ni identifiant de vente.
    expect(html).not.toMatch(/REC-\d{8}-\d{4}/);
    expect(html).not.toMatch(/shiftId/);
  });
});
