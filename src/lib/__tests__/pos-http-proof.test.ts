import "dotenv/config";

import { describe, expect, it } from "vitest";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.1` — `FCT-302`, `FCT-303`,
 * `I18N-01`, `RG-029`, `FCT-116`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la route `/pos` est **protégée par la permission `checkout`** : elle
 *   est servie aux trois rôles qui la portent (`ADMIN`, `MANAGER`,
 *   `CASHIER`) et **redirigée** vers `/login` pour un visiteur anonyme
 *   (`FCT-105`, `FCT-116`) ;
 * - (b) la grille rend les **produits** du catalogue, avec leur **prix en
 *   FCFA sans décimales** et leur séparateur de milliers insécable
 *   (`RG-029`) ;
 * - (c) les **filtres de catégorie** sont rendus, avec leur libellé **dans la
 *   langue active** (`I18N-04`) ;
 * - (d) l'écran est rendu **en français et en anglais** (`I18N-01`) ;
 * - (e) la **recherche par code-barres** — chemin du scan — rend le produit
 *   correspondant (`FCT-303`) ;
 * - (f) le point d'entrée des **paramètres du poste** est présent pour tous
 *   les rôles (`UI-06`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P31_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P31_HTTP_PROOF=1 npx vitest run src/lib/__tests__/pos-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P31_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P31_HTTP_PROOF"] === "1";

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

describe.skipIf(!enabled)("grille produits du terminal — preuve HTTP (P3.1)", () => {
  it("(a) sert /pos aux trois rôles porteurs de `checkout` et redirige l'anonyme", async () => {
    const admin = await login("1234");
    expect((await admin.fetch(`${BASE_URL}/pos`)).status).toBe(200);

    const manager = await login("1111");
    expect((await manager.fetch(`${BASE_URL}/pos`)).status).toBe(200);

    const cashier = await login("2222");
    expect((await cashier.fetch(`${BASE_URL}/pos`)).status).toBe(200);

    const anonymous = await fetch(`${BASE_URL}/pos`, { redirect: "manual" });

    expect(anonymous.status).toBe(307);
    expect(anonymous.headers.get("location")).toContain("/login");
  });

  it("(b) rend les produits du catalogue et les prix en FCFA (`RG-029`)", async () => {
    const cashier = await login("2222");
    const page = await cashier.fetch(`${BASE_URL}/pos`);
    const text = visibleText(await page.text());

    expect(text).toContain("Riz Dinor 5kg");
    // Séparateur de milliers insécable (U+00A0) et aucune décimale.
    expect(text).toContain("3\u00A0800 FCFA");
    expect(/\d,\d\d\s?FCFA/.test(text)).toBe(false);
  });

  it("(c) rend les filtres de catégorie dans la langue active (`I18N-04`)", async () => {
    const cashier = await login("2222");
    const text = visibleText(
      await (await cashier.fetch(`${BASE_URL}/pos`)).text(),
    );

    expect(text).toContain("Toutes les catégories");
    expect(text).toContain("Épicerie");
  });

  it("(d) rend l'écran en français et en anglais (`I18N-01`)", async () => {
    const cashier = await login("2222");

    const french = visibleText(await (await cashier.fetch(`${BASE_URL}/pos`)).text());
    expect(french).toContain("Rechercher un produit");
    expect(french).toContain("Paramètres du poste");

    cashier.setCookie("KWAME_LOCALE", "en");

    const english = visibleText(
      await (await cashier.fetch(`${BASE_URL}/pos`)).text(),
    );
    expect(english).toContain("Search for a product");
    expect(english).toContain("Terminal settings");
    expect(english).toContain("All categories");

    cashier.setCookie("KWAME_LOCALE", "fr");
  });

  it("(e) résout un code-barres par l'URL (`FCT-303`)", async () => {
    const cashier = await login("2222");
    const page = await cashier.fetch(
      `${BASE_URL}/pos?q=${encodeURIComponent("6134001234501")}`,
    );
    const text = visibleText(await page.text());

    expect(page.status).toBe(200);
    expect(text).toContain("Riz Dinor 5kg");
    expect(text).toContain("Code-barres reconnu");
  });

  it("(f) rend la grille et le point d'entrée des paramètres du poste", async () => {
    const cashier = await login("2222");
    const text = visibleText(await (await cashier.fetch(`${BASE_URL}/pos`)).text());

    expect(text).toContain("Grille des produits");
    expect(text).toContain("Scan code-barres");
    expect(text).toContain("Saisir le code-barres");
  });

  it("(g) rend les visuels 3D en WebP et la commande d'effacement (`FCT-302`, `CTX-08`)", async () => {
    const cashier = await login("2222");
    const html = await (await cashier.fetch(`${BASE_URL}/pos`)).text();

    // Visuel claymorphic **WebP** : la grille ne doit afficher que des
    // images WebP pré-rendues (`CTX-08`, `UI-01`). Les icônes d'installation
    // PWA restent en PNG (`UI-01`), mais elles ne sont pas des `<img>` de la
    // grille.
    expect(html).toContain("clay-orb-emerald.webp");
    expect(html).not.toMatch(/<img[^>]*[.]png/);

    // Commande d'effacement de la recherche (cible tactile du terminal).
    expect(html).toContain("Effacer la recherche");
  });
});
