import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { isCanonicalCameroonPhone } from "@/lib/customers-phone";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.2b` — `FCT-705`, `§13.2`,
 * `RG-018`, `RG-029`, `I18N-03`, `I18N-04`, `CTX-04`, `SEC-01`, `CDC v2.23`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) le carnet `/customers` propose, sur chaque dette **non soldée** dont
 *   le client a un téléphone valide, une action **qui est le lien**
 *   `https://wa.me/…` : **un clic** suffit à ouvrir WhatsApp avec le message
 *   pré-rempli (`FCT-705`, `§13.2` règle 2, `C1`) ;
 * - (b) le **HTML rendu** contient déjà ce lien, avec le **message encodé** :
 *   il n'y a **ni bouton intermédiaire**, ni second clic, ni Server Action ;
 * - (c) un client dont le téléphone est illisible ne reçoit **aucun** lien :
 *   la dette reste visible, mais rien n'est proposé (`D9`) ;
 * - (d) le message est rédigé dans la **langue du client** — un client
 *   anglophone reçoit le message **anglais** dans une interface **française**
 *   (`D3`, `I18N-03`) ;
 * - (e) la lecture **n'écrit rien** : ni dette, ni client, ni entrée d'audit
 *   (`D12`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P42B_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P42B_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p42b-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P42B_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P42B_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.2b";

/** Téléphone canonique du client francophone. */
const FR_PHONE = "690000094";

/** Téléphone canonique du client anglophone. */
const EN_PHONE = "690000095";

/** Téléphone **illisible** du client de la preuve. */
const INVALID_PHONE = "000000096";

/** Libellé de l'action de relance (langue de session : français). */
const ACTION_LABEL = "Relancer par WhatsApp";

/** Identifiant du client francophone. */
let frCustomerId = "";

/** Identifiant du client anglophone. */
let enCustomerId = "";

/** Identifiant du client au téléphone illisible. */
let invalidCustomerId = "";

/** Identifiant de la dette francophone. */
let frDebtId = "";

/** Identifiant de la dette anglophone. */
let enDebtId = "";

/** Identifiant de la dette du client au téléphone illisible. */
let invalidDebtId = "";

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
    callbackUrl: `${BASE_URL}/customers`,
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
 * Lien de relance rendu dans le HTML.
 */
interface RenderedReminder {
  /** URL du lien (`https://wa.me/…?text=…`). */
  readonly href: string;
  /** Balise ouvrante du lien. */
  readonly tag: string;
  /** Texte porté par le lien. */
  readonly inner: string;
}

/**
 * Extrait les **liens de relance** rendus dans le HTML visible.
 *
 * @param html Page HTML.
 * @returns Les liens de relance.
 */
function extractReminderLinks(html: string): RenderedReminder[] {
  const pattern =
    /<a\b([^>]*href="https:\/\/wa\.me\/[^"]*"[^>]*)>([\s\S]*?)<\/a>/g;
  const links: RenderedReminder[] = [];

  let match = pattern.exec(html);

  while (match !== null) {
    links.push({
      href: /href="([^"]*)"/.exec(match[1] ?? "")?.[1] ?? "",
      tag: match[1] ?? "",
      inner: match[2] ?? "",
    });

    match = pattern.exec(html);
  }

  return links;
}

/**
 * Compte les occurrences d'un motif dans un texte.
 *
 * @param text Texte parcouru.
 * @param needle Motif recherché.
 * @returns Le nombre d'occurrences.
 */
function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe.skipIf(!enabled)(
  "relance WhatsApp — preuve HTTP (P4.2b)",
  () => {
    beforeAll(async () => {
      const fr = await prisma.customer.create({
        data: {
          name: `Awa ${MARKER} FR`,
          phone: FR_PHONE,
          address: "Bamboushe",
          preferredLang: "FR",
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      frCustomerId = fr.id;

      const en = await prisma.customer.create({
        data: {
          name: `Jean ${MARKER} EN`,
          phone: EN_PHONE,
          address: "Bonapriso",
          preferredLang: "EN",
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      enCustomerId = en.id;

      /*
       * Le client au téléphone **illisible** est écrit directement en base :
       * la saisie l'aurait refusé (`FCT-701`) — l'interface doit malgré tout
       * savoir qu'aucune relance n'est possible (`D9`).
       */
      const invalid = await prisma.customer.create({
        data: {
          name: `Ibrahim ${MARKER} sans téléphone`,
          phone: INVALID_PHONE,
          address: "Makepe",
          preferredLang: "FR",
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      invalidCustomerId = invalid.id;

      const frDebt = await prisma.debt.create({
        data: {
          customerId: frCustomerId,
          totalAmount: new Prisma.Decimal("8500.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-12-20T12:00:00.000Z"),
          status: "PENDING",
        },
        select: { id: true },
      });

      frDebtId = frDebt.id;

      const enDebt = await prisma.debt.create({
        data: {
          customerId: enCustomerId,
          totalAmount: new Prisma.Decimal("5500.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-12-20T12:00:00.000Z"),
          status: "PENDING",
        },
        select: { id: true },
      });

      enDebtId = enDebt.id;

      const invalidDebt = await prisma.debt.create({
        data: {
          customerId: invalidCustomerId,
          totalAmount: new Prisma.Decimal("2000.00"),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-12-20T12:00:00.000Z"),
          status: "PENDING",
        },
        select: { id: true },
      });

      invalidDebtId = invalidDebt.id;
    });

    afterAll(async () => {
      await prisma.debt.deleteMany({
        where: {
          customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] },
        },
      });
      await prisma.customer.deleteMany({
        where: { name: { contains: MARKER } },
      });

      await prisma.$disconnect();
    });

    it("(a) rend l'action **comme le lien** wa.me : un clic suffit (FCT-705)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const text = visibleText(html);
      const links = extractReminderLinks(text);

      // Les trois dettes sont **visibles** dans le carnet.
      expect(text).toContain(`Awa ${MARKER} FR`);
      expect(text).toContain(`Jean ${MARKER} EN`);
      expect(text).toContain(`Ibrahim ${MARKER} sans téléphone`);

      /*
       * Le nombre de liens rendus est celui des dettes **non soldées** dont
       * le client porte un téléphone exploitable : la dette du client au
       * téléphone illisible est visible, mais **n'est pas relançable** (`D9`).
       */
      const debts = await prisma.debt.findMany({
        where: { status: { not: "PAID" } },
        select: {
          totalAmount: true,
          paidAmount: true,
          customer: { select: { phone: true } },
        },
      });

      const visibleDebts = debts.filter(
        (debt) =>
          Number(debt.totalAmount.toFixed(2)) -
            Number(debt.paidAmount.toFixed(2)) >
          0,
      );
      const relaunchable = visibleDebts.filter((debt) =>
        isCanonicalCameroonPhone(debt.customer.phone),
      );

      // La fixture invalide est bien présente : elle est la seule à l'être.
      expect(visibleDebts.length - relaunchable.length).toBe(1);
      expect(links.length).toBe(relaunchable.length);

      /*
       * L'action **est** le lien : le libellé est **dans** l'ancre, et
       * l'ancre porte l'URL `wa.me` avec `target` et `rel` (`D11`).
       */
      const frLink = links.find((link) =>
        link.href.startsWith(`https://wa.me/237${FR_PHONE}?text=`),
      );

      expect(frLink).toBeDefined();
      expect(frLink?.inner).toContain(ACTION_LABEL);
      expect(frLink?.tag).toContain('target="_blank"');
      expect(frLink?.tag).toContain('rel="noopener noreferrer"');

      /*
       * Le libellé n'apparaît que dans les liens : il n'y a **aucun bouton**
       * qui imposerait un second clic (`C1`).
       */
      expect(countOccurrences(text, ACTION_LABEL)).toBe(links.length);
    });

    it("(b) rend le lien **déjà rempli** : le message est encodé dans l'URL", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      const html = await response.text();
      const links = extractReminderLinks(visibleText(html));

      const frLink = links.find((link) =>
        link.href.startsWith(`https://wa.me/237${FR_PHONE}?text=`),
      );

      expect(frLink).toBeDefined();

      const encoded = frLink?.href.split("?text=")[1] ?? "";
      const message = decodeURIComponent(encoded);

      // Le message est celui du modèle **normatif** de `§13.2`.
      expect(message).toContain("Bonjour Awa,");
      expect(message).toContain(
        "Nous vous rappelons que votre solde de 8 500 FCFA est à régler avant le",
      );
      expect(message).toContain("Passez à la boutique");

      // Les accents sont encodés en UTF-8 et l'espace insécable aussi.
      expect(encoded).toContain("%C3%A0");
      expect(encoded).toContain("%C2%A0");

      // Le message est **visible en lecture seule** dans la page (`D13`).
      expect(visibleText(html)).toContain("Bonjour Awa,");
    });

    it("(c) ne rend aucun lien pour un client dont le téléphone est illisible (D9)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      const html = await response.text();
      const text = visibleText(html);
      const links = extractReminderLinks(text);

      // La dette du client au téléphone illisible est **visible**…
      expect(text).toContain(`Ibrahim ${MARKER} sans téléphone`);

      // …mais aucun lien ne porte son numéro.
      for (const link of links) {
        expect(link.href).not.toContain(INVALID_PHONE);
      }
    });

    it("(d) rédige le message dans la langue du client (D3, I18N-03)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      const html = await response.text();
      const text = visibleText(html);
      const links = extractReminderLinks(text);

      const frLink = links.find((link) =>
        link.href.startsWith(`https://wa.me/237${FR_PHONE}?text=`),
      );
      const enLink = links.find((link) =>
        link.href.startsWith(`https://wa.me/237${EN_PHONE}?text=`),
      );

      expect(frLink).toBeDefined();
      expect(enLink).toBeDefined();

      // Les deux liens diffèrent : la langue du client est bien prise en compte.
      expect(frLink?.href).not.toBe(enLink?.href);

      const frMessage = decodeURIComponent(frLink?.href.split("?text=")[1] ?? "");
      const enMessage = decodeURIComponent(enLink?.href.split("?text=")[1] ?? "");

      expect(frMessage).toContain("Bonjour Awa,");
      expect(enMessage).toContain("Dear Jean,");

      /*
       * L'interface est **française** (aucun cookie de langue, profil du
       * seed en français) : le message du client anglophone est malgré tout
       * **anglais** (`D3`, `I18N-03`).
       */
      expect(text).toContain("Carnet clients");
      expect(text).toContain(ACTION_LABEL);
    });

    it("(e) n'écrit rien : ni dette, ni client, ni entrée d'audit (D12)", async () => {
      const before = {
        debts: await prisma.debt.count({
          where: {
            customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] },
          },
        }),
        customers: await prisma.customer.count({
          where: { name: { contains: MARKER } },
        }),
        audits: await prisma.auditLog.count(),
      };

      const admin = await login(ADMIN_PIN);

      await admin.fetch(`${BASE_URL}/customers`);
      await admin.fetch(`${BASE_URL}/customers`);

      const after = {
        debts: await prisma.debt.count({
          where: {
            customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] },
          },
        }),
        customers: await prisma.customer.count({
          where: { name: { contains: MARKER } },
        }),
        audits: await prisma.auditLog.count(),
      };

      expect(after).toEqual(before);

      // Le numéro du client n'entre **jamais** dans le journal d'audit.
      const entries = await prisma.auditLog.findMany({
        select: { details: true },
      });

      for (const entry of entries) {
        expect(entry.details).not.toContain(FR_PHONE);
        expect(entry.details).not.toContain(EN_PHONE);
        expect(entry.details).not.toContain(INVALID_PHONE);
      }
    });

    it("(f) rend la dette de la preuve et son lien (non-régression du carnet)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      const html = await response.text();

      expect(html).toContain(frDebtId);
      expect(html).toContain(enDebtId);
      expect(html).toContain(invalidDebtId);
    });
  },
);
