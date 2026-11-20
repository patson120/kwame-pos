import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P3.6` — `FCT-402`, `FCT-403`,
 * `RG-011`, `RG-012`, `RG-025`, `CTX-05`, et les arbitrages `A1` à `A7`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) `/pos` sert le panneau d'encaissement avec les **cinq coupures**
 *   camerounaises (`500 / 1 000 / 2 000 / 5 000 / 10 000 FCFA`), les onglets
 *   **MTN MoMo** et **Orange Money**, et la **monnaie à rendre** ;
 * - (b) la monnaie est **calculée et affichée avant** validation (`RG-012`) ;
 * - (c) un paiement **incomplet** est **refusé**, et **aucune** écriture
 *   n'est produite (`RG-011`) ;
 * - (d) une vente **sans article** est **refusée** (`RG-011`) ;
 * - (e) un paiement **MoMo sans référence** est **refusé** (`FCT-403`) ;
 * - (f) la **référence MoMo** est enregistrée dans le plan validé ;
 * - (g) les flottants **MoMo** et **Orange Money** sont **distincts** du
 *   solde espèces (`RG-025`) ;
 * - (h) **aucune** vente, **aucun** paiement, **aucun** mouvement de stock et
 *   **aucune** dette ne sont écrits (`A7`) : la transaction unique appartient à
 *   `P3.8` ;
 * - (i) le **bouton géant « PAYER »** est servi avec le total du ticket, et
 *   la modale est **superposée** — le panier reste servi dans la page
 *   (`FCT-401`) ;
 * - (j) la **modale d'encaissement** s'ouvre et contient les **cinq coupures**
 *   (`FCT-401`, `FCT-402`) ;
 * - (k) un **surpaiement mobile** est **refusé** avec son code applicatif, et
 *   **aucune** écriture n'est produite (`G1`) ;
 * - (l) un **excès d'espèces** est accepté et la **monnaie** est calculée
 *   (`G1`, `RG-012`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P36_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P36_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p36-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P36_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P36_HTTP_PROOF"] === "1";

/** Code PIN du CASHIER du seed (porteur de `checkout`). */
const CASHIER_PIN = "2222";

/** Code-barres du riz Dinor du seed (3 800 FCFA, sans prix de gros). */
const RIZ_BARCODE = "6134001234501";

/** Prix de vente du riz Dinor, en centimes. */
const RIZ_PRICE_CENTS = 380_000;

/** Nom de la caisse créée par la preuve. */
const PROOF_REGISTER_NAME = "Caisse de preuve HTTP P3.6";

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
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string): string {
  const bundle = readFileSync(
    resolve(process.cwd(), ".next/server/app/(pos)/pos/page.js"),
    "utf8",
  );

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
 * Appelle une Server Action du terminal et renvoie son payload brut.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param args Arguments transmis à l'action.
 * @returns Le corps brut de la réponse.
 */
async function callAction(
  session: Session,
  actionName: string,
  ...args: readonly unknown[]
): Promise<string> {
  const actionId = readActionId(actionName);

  const response = await session.fetch(`${BASE_URL}/pos`, {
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
 * Extrait le **résultat JSON** d'une réponse de Server Action.
 *
 * @param payload Corps brut de la réponse.
 * @returns Le résultat de l'action.
 */
function parseActionResult(payload: string): Record<string, unknown> {
  const match = /\d+:(\{.*\})/.exec(payload);

  if (match === null || match[1] === undefined) {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  return JSON.parse(match[1]) as Record<string, unknown>;
}

/**
 * Lit l'identifiant du riz Dinor du seed.
 *
 * @returns L'identifiant du produit.
 */
async function rizId(): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { barcode: RIZ_BARCODE },
    select: { id: true },
  });

  if (product === null) {
    throw new Error(`produit ${RIZ_BARCODE} introuvable`);
  }

  return product.id;
}

/**
 * Ligne de panier transmise à l'action — une boîte de riz.
 *
 * @param productId Produit de la ligne.
 * @returns La ligne.
 */
function rizLine(productId: string): {
  readonly productId: string;
  readonly quantityMilli: number;
  readonly discountCents: number;
} {
  return { productId, quantityMilli: 1_000, discountCents: 0 };
}

describe.skipIf(!enabled)(
  "Encaissement Cash et Mobile Money — preuve HTTP (P3.6)",
  () => {
    beforeAll(async () => {
      const cashier = await prisma.user.findFirst({
        where: { role: "CASHIER" },
        select: { id: true },
      });

      if (cashier === null) {
        throw new Error("CASHIER du seed introuvable");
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
          startingCash: new Prisma.Decimal("10000.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({ where: { details: { contains: shiftId } } });
      await prisma.sale.deleteMany({ where: { shiftId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });
      await prisma.$disconnect();
    });

    it("(a) sert le panneau d'encaissement avec les cinq coupures", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // Les **cinq coupures** camerounaises (`FCT-402`). Le séparateur de
      // milliers est une espace insécable (`RG-029`).
      const separator = "\u00A0";

      expect(html).toContain(">500<");
      expect(html).toContain(`>1${separator}000<`);
      expect(html).toContain(`>2${separator}000<`);
      expect(html).toContain(`>5${separator}000<`);
      expect(html).toContain(`>10${separator}000<`);

      // Les deux modes **mobiles** (`FCT-403`) : le champ de **référence** est
      // se trouve derrière l'onglet du mode, il est donc prouvé par le refus
      // du serveur (test (e)) et non par le HTML rendu.
      expect(html).toContain("MTN MoMo");
      expect(html).toContain("Orange Money");

      // Le panneau d'encaissement et la **monnaie à rendre** (`RG-012`).
      expect(html).toContain("Encaissement");
      expect(html).toContain("Monnaie à rendre");

      // Le panneau est rendu **dans** la modale d'encaissement (`FCT-401`).
      const dialogIndex = html.indexOf('role="dialog"');

      expect(dialogIndex).toBeGreaterThan(-1);
      expect(html.slice(dialogIndex)).toContain(">500<");
    });

    it("(b) calcule et affiche la monnaie avant validation", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CASH", amountCents: 500_000 }],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly totalCents: number;
          readonly changeCents: number;
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // Le total est recalculé côté serveur : 3 800 FCFA.
      expect(result.data.totalCents).toBe(RIZ_PRICE_CENTS);
      // La monnaie : 5 000 − 3 800 = 1 200 FCFA, **avant** validation.
      expect(result.data.changeCents).toBe(120_000);
    });

    it("(c) refuse un paiement incomplet et n'écrit rien", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const salesBefore = await prisma.sale.count({ where: { shiftId } });
      const paymentsBefore = await prisma.paymentDetail.count({
        where: { sale: { shiftId } },
      });
      const movementsBefore = await prisma.stockMovement.count({
        where: { sale: { shiftId } },
      });
      const debtsBefore = await prisma.debt.count({
        where: { sale: { shiftId } },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CASH", amountCents: 100_000 }],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("payment-incomplete");

      expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
      expect(
        await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
      ).toBe(paymentsBefore);
      expect(
        await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
      ).toBe(movementsBefore);
      expect(
        await prisma.debt.count({ where: { sale: { shiftId } } }),
      ).toBe(debtsBefore);
    });

    it("(d) refuse une vente sans article", async () => {
      const cashier = await login(CASHIER_PIN);

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [],
          entries: [{ method: "CASH", amountCents: 500_000 }],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("empty-cart");
    });

    it("(e) refuse un paiement MoMo sans référence", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "MOMO", amountCents: RIZ_PRICE_CENTS }],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("reference-required");
    });

    it("(f) enregistre la référence MoMo dans le plan validé", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();
      const reference = "MP231104.1234.ABCDE";

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [
            { method: "MOMO", amountCents: RIZ_PRICE_CENTS, reference },
          ],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly entries: readonly {
            readonly method: string;
            readonly amountCents: number;
            readonly reference: string | null;
          }[];
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.entries[0]?.method).toBe("MOMO");
      expect(result.data.entries[0]?.amountCents).toBe(RIZ_PRICE_CENTS);
      expect(result.data.entries[0]?.reference).toBe(reference);
    });

    it("(g) garde les flottants MoMo et OM distincts du solde espèces", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [
            { method: "CASH", amountCents: 180_000 },
            { method: "MOMO", amountCents: 100_000, reference: "MP-0001" },
            {
              method: "ORANGE_MONEY",
              amountCents: 100_000,
              reference: "OM-0001",
            },
          ],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: {
          readonly floatIncrements: {
            readonly cashCents: number;
            readonly momoCents: number;
            readonly orangeCents: number;
          };
        } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      expect(result.data.floatIncrements.cashCents).toBe(180_000);
      expect(result.data.floatIncrements.momoCents).toBe(100_000);
      expect(result.data.floatIncrements.orangeCents).toBe(100_000);

      /*
       * Les flottants du **shift** ne sont **pas** touchés : la transaction
       * unique appartient à `P3.8` (`A7`).
       */
      const shift = await prisma.shift.findUnique({
        where: { id: shiftId },
        select: { momoFloat: true, orangeFloat: true },
      });

      expect(shift?.momoFloat.toString()).toBe("0");
      expect(shift?.orangeFloat.toString()).toBe("0");
    });

    it("(h) n'a créé aucune vente, aucun paiement, aucun mouvement ni dette", async () => {
      expect(await prisma.sale.count({ where: { shiftId } })).toBe(0);
      expect(
        await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
      ).toBe(0);
      expect(
        await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
      ).toBe(0);
      expect(await prisma.debt.count({ where: { sale: { shiftId } } })).toBe(0);
      expect(
        await prisma.auditLog.count({ where: { details: { contains: shiftId } } }),
      ).toBe(0);
    });

    it("(i) sert le bouton géant « PAYER » avec le total du ticket", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos`);

      expect(response.status).toBe(200);

      const html = await response.text();

      /*
       * Le libellé du bouton est `PAYER — X XXX FCFA` (`FCT-401`) : le total
       * est celui du ticket servi. Le panier étant vide sur une session
       * neuve, le total vaut 0 FCFA ; le formatage des milliers (espace
       * insécable, `RG-029`) est prouvé par le test du domaine et par les
       * coupures ci-dessous.
       */
      expect(html).toContain("PAYER — 0 FCFA");

      // Le bouton **actionnable** : il n'est jamais désactivé (`AD-08`).
      expect(html).toContain('aria-haspopup="dialog"');
      expect(html).toContain('aria-controls="pos-payment-modal"');

      // La modale est **superposée** : le panier reste servi dans la page.
      expect(html).toContain('role="dialog"');
      expect(html).toContain('aria-modal="true"');
      expect(html).toContain('aria-label="Panier"');
    });

    it("(j) ouvre la modale d'encaissement et y sert les cinq coupures", async () => {
      const cashier = await login(CASHIER_PIN);
      const response = await cashier.fetch(`${BASE_URL}/pos?pay=1`);

      expect(response.status).toBe(200);

      const html = await response.text();

      // La modale est **ouverte** (`FCT-401`).
      expect(html).toContain('role="dialog"');
      expect(html).toContain('data-state="open"');

      // Les **cinq coupures** sont dans la modale (`FCT-402`).
      const dialogIndex = html.indexOf('role="dialog"');

      expect(dialogIndex).toBeGreaterThan(-1);

      const dialog = html.slice(dialogIndex);
      const separator = "\u00A0";

      expect(dialog).toContain(">500<");
      expect(dialog).toContain(`>1${separator}000<`);
      expect(dialog).toContain(`>2${separator}000<`);
      expect(dialog).toContain(`>5${separator}000<`);
      expect(dialog).toContain(`>10${separator}000<`);

      // La modale est superposée : le panier reste servi dans la même page.
      expect(html).toContain('aria-label="Panier"');
    });

    it("(k) refuse un surpaiement mobile et n'écrit rien (G1)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const salesBefore = await prisma.sale.count({ where: { shiftId } });
      const paymentsBefore = await prisma.paymentDetail.count({
        where: { sale: { shiftId } },
      });
      const movementsBefore = await prisma.stockMovement.count({
        where: { sale: { shiftId } },
      });
      const debtsBefore = await prisma.debt.count({
        where: { sale: { shiftId } },
      });

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [
            { method: "MOMO", amountCents: 500_000, reference: "MP-SURPAYE" },
          ],
        }),
      ) as { readonly ok: boolean; readonly code: string | null };

      expect(result.ok).toBe(false);
      expect(result.code).toBe("mobile-overpayment");

      expect(await prisma.sale.count({ where: { shiftId } })).toBe(salesBefore);
      expect(
        await prisma.paymentDetail.count({ where: { sale: { shiftId } } }),
      ).toBe(paymentsBefore);
      expect(
        await prisma.stockMovement.count({ where: { sale: { shiftId } } }),
      ).toBe(movementsBefore);
      expect(
        await prisma.debt.count({ where: { sale: { shiftId } } }),
      ).toBe(debtsBefore);
    });

    it("(l) accepte un excès d'espèces et affiche la monnaie (G1, RG-012)", async () => {
      const cashier = await login(CASHIER_PIN);
      const productId = await rizId();

      const result = parseActionResult(
        await callAction(cashier, "validatePosPaymentPlanAction", {
          lines: [rizLine(productId)],
          entries: [{ method: "CASH", amountCents: 500_000 }],
        }),
      ) as {
        readonly ok: boolean;
        readonly data: { readonly changeCents: number } | null;
      };

      expect(result.ok).toBe(true);

      if (!result.ok || result.data === null) {
        return;
      }

      // L'excédent d'espèces est la **monnaie** : 5 000 − 3 800 = 1 200 FCFA.
      expect(result.data.changeCents).toBe(120_000);
    });
  },
);
