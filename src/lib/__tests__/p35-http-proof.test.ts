import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.5` — `FCT-201`…`FCT-205`,
 * `RG-020`…`RG-024`, `SEC-03`, `AD-09`, `AD-10`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la route `/pos/shift` est servie **200** à un porteur de `cashClose` ;
 * - (b) la route `/pos/shift` est **refusée** (403) à un profil sans
 *   `cashClose` — le `CASHIER` de référence ne la porte pas (§14.4) ;
 * - (c) la route `/reports/shifts` est servie **200** à un porteur de
 *   `reports`, et **refusée** sinon ;
 * - (d) l'écran de clôture à l'aveugle **n'affiche** ni le **montant
 *   attendu** ni l'**écart** — la preuve porte sur le **texte visible**
 *   (montant attendu et écart, chacun dans ses **deux** formes : brute et
 *   formatée) **et** sur les **valeurs numériques** du payload, jamais sur
 *   des noms de clés (le catalogue i18n est sérialisé dans la réponse et
 *   porte des clés homonymes) : le caissier ne voit pas le montant attendu
 *   (`RG-021`) ;
 * - (e) le **payload de la Server Action de clôture** ne comporte **aucune
 *   valeur** de montant attendu ni d'écart ;
 * - (f) le Rapport Z affiche les **7 blocs** du CDC §13.3.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P35_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P35_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p35-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P35_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P35_HTTP_PROOF"] === "1";

/** Code PIN du MANAGER du seed (porteur de `cashClose` et `reports`). */
const MANAGER_PIN = "1111";

/** Code PIN du CASHIER du seed (ni `cashClose` ni `reports`). */
const CASHIER_PIN = "2222";

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.5";

/**
 * Fond de caisse du shift de preuve — **distinctif**.
 *
 * Cette valeur est **affichée** par l'écran de clôture (le fond déclaré est
 * public : le caissier l'a saisi à l'ouverture). Elle ne peut donc pas servir
 * de discriminant : c'est le **montant attendu** — fond + mouvements — qui
 * ne doit apparaître nulle part (`RG-021`).
 */
const PROOF_STARTING_CASH = "8765432.00";

/**
 * Pay-In du shift de preuve — **distinctif**.
 *
 * Il porte le fond de caisse à un montant attendu qui n'est, lui, **affiché
 * nulle part** : `8 765 432 + 111 = 8 765 543 FCFA`.
 */
const PROOF_PAY_IN = "111.00";

/**
 * Montant attendu du shift de preuve — **distinctif**.
 *
 * ```text
 * attendu = fond + Pay-In − Pay-Out − remboursements = 8 765 543
 * ```
 *
 * C'est la valeur que l'écran de clôture **ne doit pas afficher** et que le
 * payload **ne doit pas transporter** (`RG-021`, `AD-10`). Elle est notée
 * sans décimale : c'est la forme sous laquelle `Prisma.Decimal` la
 * sérialise (`toString()`), donc la forme qui apparaîtrait dans un payload.
 */
const PROOF_EXPECTED_CASH = "8765543";

/**
 * Montant **compté** par le caissier au moment de la clôture.
 *
 * Il détermine l'écart : `compté − attendu = 1 000 − 8 765 543 = −8 764 543`.
 */
const PROOF_COUNTED = "1000";

/**
 * Écart de caisse du shift de preuve — **distinctif**.
 *
 * ```text
 * écart = compté − attendu = −8 764 543
 * ```
 */
const PROOF_DIFFERENCE = "-8764543";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/**
 * Montant attendu **formaté** — tel que l'écran l'afficherait s'il le
 * divulguait (`formatFCFA`, sans décimale, séparateur insécable).
 */
const PROOF_EXPECTED_FORMATTED = `8${NBSP}765${NBSP}543 FCFA`;

/**
 * Écart **formaté** — tel que l'écran l'afficherait s'il le divulguait.
 */
const PROOF_DIFFERENCE_FORMATTED = `-8${NBSP}764${NBSP}543 FCFA`;

/** Fond de caisse **formaté** — valeur affichée (contrôle de l'extraction). */
const PROOF_STARTING_FORMATTED = `8${NBSP}765${NBSP}432 FCFA`;

/** Pay-In **formaté** — valeur affichée (contrôle de l'extraction). */
const PROOF_PAY_IN_FORMATTED = "111 FCFA";

/** Identifiant de la caisse de preuve. */
let registerId = "";

/** Identifiant du shift de preuve. */
let shiftId = "";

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
 * Lit l'identifiant de la Server Action de clôture dans le **build**.
 *
 * Le build de production associe chaque Server Action à un identifiant
 * (`server-reference-manifest.json`) ; l'identifiant de l'action de clôture
 * est lu dans le bundle serveur de la page `/pos/shift`, qui mappe les
 * identifiants aux actions exportées.
 *
 * @returns L'identifiant de `closeShiftBlindAction`.
 */
function readCloseActionId(): string {
  const bundle = readFileSync(
    resolve(process.cwd(), ".next/server/app/(pos)/pos/shift/page.js"),
    "utf8",
  );

  const explicit =
    /["']?([a-f0-9]{40})["']?:\(\)=>[^;]{0,160}?closeShiftBlindAction/.exec(bundle);

  if (explicit !== null && explicit[1] !== undefined) {
    return explicit[1];
  }

  const index = bundle.indexOf("closeShiftBlindAction");

  if (index < 0) {
    throw new Error("action de clôture introuvable dans le build");
  }

  const before = bundle.slice(0, index);
  const candidates = before.match(/"([a-f0-9]{40})"/g) ?? [];
  const last = candidates[candidates.length - 1];

  if (last === undefined) {
    throw new Error("identifiant de l'action de clôture introuvable");
  }

  return last.replace(/"/g, "");
}

/**
 * Extrait le **texte visible** d'une page HTML (hors charge utile RSC).
 *
 * Les balises `<script>` portent le payload RSC (props des composants
 * clients, catalogue i18n) : elles sont retirées pour que les assertions
 * portent sur ce que le caissier **lit** réellement. Les balises de mise en
 * forme sont remplacées par une espace, et les entités HTML usuelles sont
 * décodées.
 *
 * Les espaces **insécables** (`U+00A0`) sont conservés : le format des
 * montants (`RG-029`) fait partie de ce qui est vérifié.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * Extrait le **payload RSC** (flight) d'une page, **dés échappé**.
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
 * Retire le **catalogue i18n** d'un payload RSC.
 *
 * Le catalogue des messages est un objet JSON imbriqué dans le payload : il
 * contient les **clés de traduction**, dont certaines portent le nom exact
 * d'une donnée interdite (`cashDifference`, `expectedCash`…). Le retirer
 * revient à distinguer une *donnée* d'une *chaîne de traduction* : la
 * preuve porte alors sur les **données** transportées, pas sur des noms de
 * clés.
 *
 * @param flight Payload RSC.
 * @returns Le catalogue retiré et le reste du payload (les données).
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
 * Appelle la Server Action de clôture **à l'aveugle** et renvoie son payload.
 *
 * Le corps de la requête est encodé comme le fait le client React : le
 * formulaire est transported dans un corps `multipart/form-data`, la
 * référence de l'action dans le champ `0` (`["$K1"]`).
 *
 * @param session Session authentifiée du manager.
 * @param values Champs du formulaire de clôture.
 * @returns Le corps brut de la réponse de l'action.
 */
async function callCloseAction(
  session: Session,
  values: Readonly<Record<string, string>>,
): Promise<string> {
  const actionId = readCloseActionId();
  const form = new FormData();

  /*
   * L'ordre des champs est **significant** : le corps de la réponse
   * (`0`) doit être lu **après** les entrées du formulaire, faute de quoi le
   * `FormData` transmis à l'action arrive vide. C'est le format produit par
   * le client React (`encodeReply`).
   */
  for (const [key, value] of Object.entries(values)) {
    form.set(`1_${key}`, value);
  }

  form.set("0", '["$K1"]');

  const response = await session.fetch(`${BASE_URL}/pos/shift`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      Accept: "text/x-component",
    },
    body: form,
  });

  return response.text();
}

describe.skipIf(!enabled)("caisse — preuve HTTP (P3.5)", () => {
  beforeAll(async () => {
    const register = await prisma.register.create({
      data: { name: PROOF_REGISTER_NAME, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const manager = await prisma.user.findFirst({
      where: { role: "MANAGER" },
      select: { id: true },
    });

    if (manager === null) {
      throw new Error("MANAGER du seed introuvable");
    }

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId: manager.id,
        startingCash: new Prisma.Decimal(PROOF_STARTING_CASH),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /*
     * Un Pay-In de la preuve : il porte le fond de caisse à un **montant
     * attendu** (`8 765 543.00`) qui, lui, ne doit apparaître **nulle
     * part** — ni dans le texte affiché, ni dans le payload.
     */
    await prisma.shiftCashMovement.create({
      data: {
        shiftId,
        type: "PAY_IN",
        amount: new Prisma.Decimal(PROOF_PAY_IN),
        reason: "Preuve HTTP P3.5 — apport de contrôle",
      },
    });

    await prisma.register.update({
      where: { id: registerId },
      data: { isOpen: true },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
    await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
    await prisma.sale.deleteMany({ where: { shiftId } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });
    await prisma.$disconnect();
  });

  it("(a) sert l'écran de caisse à un porteur de `cashClose`", async () => {
    const manager = await login(MANAGER_PIN);
    const response = await manager.fetch(
      `${BASE_URL}/pos/shift?register=${registerId}`,
    );

    expect(response.status).toBe(200);

    const html = await response.text();

    // Le pavé tactile du fond de caisse et les coupures rapides (`FCT-201`).
    expect(html).toContain("Pavé tactile de saisie du montant");
    expect(html).toContain("Coupures rapides");
    // Le shift de preuve est ouvert : l'écran affiche la clôture (`FCT-203`).
    expect(html).toContain("Clôture à l'aveugle");
  });

  it("(b) refuse l'écran de caisse à un profil sans `cashClose`", async () => {
    const cashier = await login(CASHIER_PIN);
    const response = await cashier.fetch(`${BASE_URL}/pos/shift`);

    expect(response.status).toBe(403);
  });

  it("(c) sert l'historique des shifts à un porteur de `reports` et le refuse sinon", async () => {
    const manager = await login(MANAGER_PIN);
    const allowed = await manager.fetch(`${BASE_URL}/reports/shifts`);

    expect(allowed.status).toBe(200);
    expect(await allowed.text()).toContain("Historique des shifts");

    const cashier = await login(CASHIER_PIN);
    const refused = await cashier.fetch(`${BASE_URL}/reports/shifts`);

    expect(refused.status).toBe(403);
  });

  it("(d) n'affiche ni le montant attendu ni l'écart sur l'écran de clôture", async () => {
    const manager = await login(MANAGER_PIN);
    const html = await (
      await manager.fetch(`${BASE_URL}/pos/shift?register=${registerId}`)
    ).text();

    const text = visibleText(html);
    const { rest } = withoutIntlCatalog(flightPayload(html));

    /*
     * **Contrôle de l'extraction** : les montants publics de l'écran (le fond
     * déclaré, le Pay-In) **sont** affichés. Sans ce contrôle, l'absence
     * d'un montant ci-dessous ne prouverait rien : elle pourrait être due à
     * une extraction fautive plutôt qu'à un masquage.
     */
    expect(text).toContain(PROOF_STARTING_FORMATTED);
    expect(text).toContain(PROOF_PAY_IN_FORMATTED);

    /*
     * Le **montant attendu** n'est affiché **ni en clair ni formaté**
     * (`RG-021`, `AD-10`) — dans les **deux** formes.
     *
     * Ces assertions portent sur le **texte visible** : le panneau de
     * clôture est un **composant serveur** (`ShiftOpenPanel`), dont le
     * rendu HTML **ne transite pas** par le payload RSC. Une fuite
     * exclusivement serveur serait donc invisible pour qui n'interroge
     * que le payload — c'est pourquoi l'absence du montant attendu est
     * vérifiée **ici**, sur ce que le caissier lit.
     */
    expect(text).not.toContain(PROOF_EXPECTED_FORMATTED);
    expect(text).not.toContain(PROOF_EXPECTED_CASH);

    // L'**écart** non plus (celui que produira la clôture du cas (e)).
    expect(text).not.toContain(PROOF_DIFFERENCE_FORMATTED);
    expect(text).not.toContain(PROOF_DIFFERENCE);
    expect(text).not.toContain("8\u00A0764\u00A0543");

    /*
     * Le **payload** ne transporte **aucune valeur** de clôture : la preuve
     * porte sur des *valeurs numériques*, pas sur des noms de clés (le
     * catalogue i18n est retiré : il porte des clés de traduction, pas des
     * données).
     */
    expect(rest).not.toMatch(
      /"(expectedCash|cashDifference|actualCash)"\s*:\s*"?-?\d/,
    );
    expect(rest).not.toContain(PROOF_EXPECTED_CASH);
    expect(rest).not.toContain(PROOF_DIFFERENCE);
  });

  it("(e) ne livre ni montant attendu ni écart dans le payload de l'action", async () => {
    const manager = await login(MANAGER_PIN);
    const payload = await callCloseAction(manager, {
      shiftId,
      counted: PROOF_COUNTED,
      note: "Clôture de preuve HTTP P3.5",
    });

    // Aucune **valeur** de montant attendu ni d'écart dans la réponse.
    expect(payload).not.toContain(PROOF_EXPECTED_CASH);
    expect(payload).not.toContain(PROOF_DIFFERENCE);
    expect(payload).not.toContain(PROOF_EXPECTED_FORMATTED);
    expect(payload).not.toContain(PROOF_DIFFERENCE_FORMATTED);
    expect(payload).not.toMatch(
      /"(expectedCash|cashDifference|actualCash)"\s*:\s*"?-?\d/,
    );

    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { closedAt: true, expectedCash: true, cashDifference: true },
    });

    /*
     * **Contrôle** : le serveur, lui, connaît bien ces deux montants — ils
     * sont calculés et conservés dans la transaction de clôture (`RG-022`,
     * `RG-023`). Leur absence du payload n'est donc pas l'effet d'un calcul
     * absent, mais bien d'un **masquage** (`RG-021`, `AD-10`).
     */
    expect(shift?.closedAt).not.toBeNull();
    expect(shift?.expectedCash?.toString()).toBe(PROOF_EXPECTED_CASH);
    expect(shift?.cashDifference?.toString()).toBe(PROOF_DIFFERENCE);
  });

  it("(f) affiche les 7 blocs du Rapport Z", async () => {
    const manager = await login(MANAGER_PIN);
    const response = await manager.fetch(`${BASE_URL}/reports/shifts/${shiftId}`);

    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain("1. Identité");
    expect(html).toContain("2. Chiffre d&#x27;affaires");
    expect(html).toContain("3. Encaissements par mode");
    expect(html).toContain("4. Caisse");
    expect(html).toContain("5. Mouvements de caisse");
    expect(html).toContain("6. Dettes du shift");
    expect(html).toContain("7. Alertes");
  });
});
