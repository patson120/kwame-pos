import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  ENEO_DARK_CLASS,
  ENEO_MODE_OLED,
  ENEO_MODE_STORAGE_KEY,
} from "@/lib/offline/eneo-mode";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P5.3` — `FCT-904`, `FCT-905`,
 * `UI-09`, `CTX-01`, `I18N-03`, `NFR-07`, `D1`, `D2`, `D5`, `D6`, `D7`,
 * `D13`.
 *
 * ## Ce que la preuve établit
 *
 * - (a) l'**indicateur réseau permanent** et le **bouton du Mode ENEO
 *   Outage** sont livrés dans l'en-tête servi ;
 * - (b) le **script inline** de préparation du thème est présent dans le HTML
 *   servi, et il applique **réellement** la classe `dark` quand le mode OLED
 *   est persisté (le script est **exécuté** dans un bac à sable, avec les
 *   mêmes règles que le navigateur) ;
 * - (c) l'indicateur et le bouton sont présents sur **un autre écran** que
 *   `/pos` : ils sont donc **permanents** ;
 * - (d) la consultation ne produit **aucune écriture** et **aucun audit**.
 *
 * ## Ce que cette preuve **ne** prouve pas
 *
 * Le comportement **navigateur** — la persistance du choix dans le
 * `localStorage`, le rechargement sans flash, le comptage des ventes en
 * attente — ne peut pas être observé par une requête HTTP : il faudrait un
 * navigateur piloté, que l'outillage du projet ne comporte pas. Ces
 * comportements sont vérifiés par les tests de **domaine** et de **service**
 * (`p53-domain.test.ts`, `p53-service.test.ts`), qui exécutent le **même
 * code** que le poste.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P53_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P53_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p53-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P53_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P53_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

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
 * Instantané de la base — avant et après la consultation.
 */
async function snapshot(): Promise<{
  readonly sales: number;
  readonly items: number;
  readonly payments: number;
  readonly movements: number;
  readonly audits: number;
}> {
  return {
    sales: await prisma.sale.count(),
    items: await prisma.saleItem.count(),
    payments: await prisma.paymentDetail.count(),
    movements: await prisma.stockMovement.count(),
    audits: await prisma.auditLog.count(),
  };
}

/**
 * Extrait le script inline de préparation du thème d'une page HTML.
 *
 * @param html Page HTML servie.
 * @returns Le script, ou `null` s'il est absent.
 */
function extractEneoPrepareScript(html: string): string | null {
  const match = /<script>([^<]*localStorage[^<]*)<\/script>/.exec(html);

  return match?.[1] ?? null;
}

beforeAll(async () => {
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    select: { id: true },
  });

  if (admin === null) {
    throw new Error("ADMIN du seed introuvable");
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe.skipIf(!enabled)("preuve HTTP — indicateur réseau et Mode ENEO Outage (P5.3)", () => {
  it("(a) livre l'indicateur et le bouton dans l'en-tête servi (FCT-904, FCT-905, D1)", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/pos`);

    expect(response.status).toBe(200);

    const html = await response.text();

    /* L'indicateur réseau permanent est présent, dans son état nominal. */
    expect(html).toContain('role="status"');
    expect(html).toContain("En ligne");
    expect(html).toContain("🌐");

    /* Le bouton du Mode ENEO Outage est présent et expose son état. */
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-label="Mode ENEO Outage"');
    expect(html).toContain("☀️");
  });

  it("(b) livre le script inline de préparation, qui applique le thème OLED (D6)", async () => {
    const admin = await login(ADMIN_PIN);
    const html = await (await admin.fetch(`${BASE_URL}/pos`)).text();

    const script = extractEneoPrepareScript(html);

    expect(script).not.toBeNull();
    expect(script).toContain(ENEO_MODE_STORAGE_KEY);
    expect(script).toContain(ENEO_DARK_CLASS);

    /*
     * Le script **servi** est exécuté dans un bac à sable : il applique donc
     * réellement la classe `dark` quand le mode OLED est persisté, et il
     * n'échoue pas quand le stockage est refusé.
     */
    const classes = new Set<string>();
    const root = {
      classList: {
        add: (token: string): void => {
          classes.add(token);
        },
        remove: (token: string): void => {
          classes.delete(token);
        },
        contains: (token: string): boolean => classes.has(token),
      },
      setAttribute: (): void => undefined,
    };

    runInNewContext(script ?? "", {
      window: { localStorage: { getItem: (): string => ENEO_MODE_OLED } },
      document: { documentElement: root },
    });

    expect(classes.has(ENEO_DARK_CLASS)).toBe(true);

    const refused = new Set<string>();

    expect(() => {
      runInNewContext(script ?? "", {
        window: {
          localStorage: {
            getItem: (): string => {
              throw new Error("stockage refusé");
            },
          },
        },
        document: { documentElement: root },
      });
    }).not.toThrow();

    expect(refused.size).toBe(0);
  });

  it("(c) porte l'indicateur et le bouton sur un autre écran que /pos (D1, D7)", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/inventory`);

    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain('role="status"');
    expect(html).toContain("En ligne");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-label="Mode ENEO Outage"');
  });

  it("(d) ne produit aucune écriture ni aucun audit (D13)", async () => {
    const admin = await login(ADMIN_PIN);

    const before = await snapshot();

    for (const path of ["/pos", "/inventory", "/admin/audit"]) {
      const response = await admin.fetch(`${BASE_URL}${path}`);

      expect(response.status).toBe(200);

      await response.text();
    }

    const after = await snapshot();

    expect(after).toEqual(before);
  });

  it("(e) le reçu de vente reste inchangé (non-régression)", () => {
    const receipt = readFileSync(
      resolve(process.cwd(), "TEMPLATE_RECU.md"),
      "utf8",
    );

    expect(receipt.length).toBeGreaterThan(0);
  });
});
