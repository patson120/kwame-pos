import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.2c` — `FCT-706`, `RG-018`,
 * `RG-019`, `RG-029`, `I18N-03`, `I18N-04`, `SEC-01`, `CTX-04`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la fiche `/customers/<id>` répond **200** pour un profil portant la
 *   permission `debts` — et **403** pour un profil qui ne la porte pas
 *   (`FCT-116`, `D11`) ;
 * - (b) un client **inexistant** donne une **page 404** « client introuvable »
 *   — ni page vide, ni erreur brute (`D11`) ;
 * - (c) le carnet `/customers` propose un lien « Historique » **vers la
 *   fiche** du client (`D1`) ;
 * - (d) le **ticket suspendu** n'apparaît **pas** dans la fiche (`D3`) ;
 * - (e) les agrégats affichés correspondent au **calcul manuel** énoncé par
 *   la preuve (`D4`) ;
 * - (f) la lecture **n'écrit rien** : ni ligne, ni entrée d'audit (`D10`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P42C_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P42C_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p42c-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P42C_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P42C_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.2c";

/** Téléphone canonique du client de la preuve. */
const PHONE = "690000112";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Numéro de reçu de la vente payée. */
const PAID_INVOICE = "REC-P42C-HTTP-PAID-0001";

/** Numéro de reçu de la vente remboursée. */
const REFUNDED_INVOICE = "REC-P42C-HTTP-REFUNDED-0001";

/** Numéro de ticket du ticket **suspendu**. */
const OPEN_INVOICE = "SUSP-P42C-HTTP-OPEN-0001";

/** Identifiant du client de la preuve. */
let customerId = "";

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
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
 * Décode les **entités HTML** usuelles.
 *
 * Le rendu React échappe l'apostrophe (`&#x27;`) : une recherche portant sur
 * un libellé français doit donc porter sur le texte **décodé**.
 *
 * @param html Texte HTML.
 * @returns Le texte décodé.
 */
function decodeEntities(html: string): string {
  return html
    .replaceAll("&#x27;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

describe.skipIf(!enabled)("historique client — preuve HTTP (P4.2c)", () => {
  beforeAll(async () => {
    const cashierUser = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (cashierUser === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    const cashierId = cashierUser.id;

    const seededProduct = await prisma.product.findFirst({
      select: { id: true },
    });

    if (seededProduct === null) {
      throw new Error("produit du seed introuvable");
    }

    const productId = seededProduct.id;

    const customer = await prisma.customer.create({
      data: {
        name: `Awa ${MARKER}`,
        phone: PHONE,
        address: "Bamboushe",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: 4,
      },
      select: { id: true },
    });

    customerId = customer.id;

    const register = await prisma.register.create({
      data: { name: `Caisse ${MARKER}`, isOpen: false },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await prisma.shift.create({
      data: {
        registerId,
        cashierId,
        openedAt: new Date("2026-05-01T08:00:00.000Z"),
        startingCash: new Prisma.Decimal("0.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    /**
     * Crée une vente de la preuve.
     *
     * @param invoiceNo Numéro de reçu.
     * @param status Statut de la vente.
     * @param total Montant total.
     * @param soldAt Date de vente (`null` pour un ticket suspendu).
     */
    async function createSale(
      invoiceNo: string,
      status: "PAID" | "REFUNDED" | "OPEN",
      total: string,
      soldAt: Date | null,
    ): Promise<void> {
      const sale = await prisma.sale.create({
        data: {
          invoiceNo,
          registerId,
          shiftId,
          cashierId,
          customerId,
          status,
          soldAt,
          subTotal: new Prisma.Decimal(total),
          discountAmount: new Prisma.Decimal("0.00"),
          totalAmount: new Prisma.Decimal(total),
          paymentMethod: status === "OPEN" ? null : "CASH",
          amountTendered: new Prisma.Decimal(total),
          changeGiven: new Prisma.Decimal("0.00"),
          loyaltyPointsEarned: status === "PAID" ? 6 : 0,
          loyaltyPointsRedeemed: status === "PAID" ? 2 : 0,
          loyaltyPointsBalanceAfter: status === "PAID" ? 4 : null,
        },
        select: { id: true },
      });

      if (status === "OPEN") {
        return;
      }

      await prisma.saleItem.create({
        data: {
          saleId: sale.id,
          productId,
          quantity: 2,
          unitCost: new Prisma.Decimal("2900.00"),
          unitPrice: new Prisma.Decimal("3500.00"),
          discount: new Prisma.Decimal("0.00"),
          totalPrice: new Prisma.Decimal(total),
          isWholesale: false,
          detailPriceAuthorized: false,
        },
      });
    }

    await createSale(
      PAID_INVOICE,
      "PAID",
      "15000.00",
      new Date("2026-05-20T10:00:00.000Z"),
    );
    await createSale(
      REFUNDED_INVOICE,
      "REFUNDED",
      "5000.00",
      new Date("2026-05-25T10:00:00.000Z"),
    );
    await createSale(OPEN_INVOICE, "OPEN", "9000.00", null);

    /* Une dette en attente de 12 000 FCFA, échue le 20/06/2026. */
    await prisma.debt.create({
      data: {
        customerId,
        totalAmount: new Prisma.Decimal("12000.00"),
        paidAmount: new Prisma.Decimal("0.00"),
        dueDate: new Date("2026-06-20T12:00:00.000Z"),
        status: "PENDING",
      },
    });
  });

  afterAll(async () => {
    await prisma.saleItem.deleteMany({ where: { sale: { customerId } } });
    await prisma.sale.deleteMany({ where: { customerId } });
    await prisma.debtPayment.deleteMany({ where: { debt: { customerId } } });
    await prisma.debt.deleteMany({ where: { customerId } });
    await prisma.customer.deleteMany({ where: { name: { contains: MARKER } } });
    await prisma.shift.deleteMany({ where: { id: shiftId } });
    await prisma.register.deleteMany({ where: { id: registerId } });

    await prisma.$disconnect();
  });

  it("(a) rend la fiche en 200 pour un profil portant « debts », en 403 sinon", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/customers/${customerId}`);

    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain(`Awa ${MARKER}`);
    expect(html).toContain(PAID_INVOICE);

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
      const refused = await cashier.fetch(
        `${BASE_URL}/customers/${customerId}`,
      );

      // La page 403 est servie à la place de la route demandée.
      expect(refused.status).toBe(403);
      expect(await refused.text()).not.toContain(PAID_INVOICE);
    } finally {
      await prisma.rolePermission.update({
        where: { role_capability: { role: "CASHIER", capability: "debts" } },
        data: { granted: true },
      });
    }
  });

  it("(b) rend une page 404 « client introuvable » pour un client inexistant", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(
      `${BASE_URL}/customers/client-inexistant-p42c`,
    );

    expect(response.status).toBe(404);

    /*
     * Le `not-found.tsx` du segment est **rendu par le serveur** : son
     * contenu figure donc dans la réponse (protocole RSC de l'App Router).
     * La page n'est **ni vide**, **ni** une erreur brute.
     */
    const html = decodeEntities(await response.text());

    expect(html).toContain("Client introuvable");
    expect(html).toContain("Ce client n'existe pas");
    expect(html).toContain("Retour au carnet clients");
  });

  it("(c) propose un lien « Historique » vers la fiche, dans le carnet", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/customers`);

    expect(response.status).toBe(200);

    const text = visibleText(await response.text());

    expect(text).toContain("Historique");
    expect(text).toContain(`/customers/${customerId}`);
  });

  it("(d) n'affiche pas le ticket suspendu et annonce son exclusion (D3)", async () => {
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/customers/${customerId}`);

    expect(response.status).toBe(200);

    const text = decodeEntities(visibleText(await response.text()));

    // Le ticket suspendu **n'apparaît pas** dans la liste des ventes.
    expect(text).not.toContain(OPEN_INVOICE);

    // Mais son **exclusion** est visible : jamais de silence trompeur.
    expect(text).toContain("ticket suspendu n'est pas compté dans l'historique");
  });

  it("(e) affiche les agrégats conformes au calcul manuel (D4)", async () => {
    /*
     * **Calcul manuel attendu** :
     *
     * - total des achats = 15 000 (vente `PAID` seule) ;
     * - total remboursé = 5 000 (vente `REFUNDED`, **exclue** des achats) ;
     * - encours = 12 000 (dette non soldée) ;
     * - points gagnés = 6, convertis = 2, solde = 4.
     */
    const admin = await login(ADMIN_PIN);
    const response = await admin.fetch(`${BASE_URL}/customers/${customerId}`);

    expect(response.status).toBe(200);

    const text = visibleText(await response.text());

    expect(text).toContain(`15${NBSP}000 FCFA`);
    expect(text).toContain(`5${NBSP}000 FCFA`);
    expect(text).toContain(`12${NBSP}000 FCFA`);

    // Les points **figés** de la vente sont affichés tels quels.
    expect(text).toContain("Points gagnés : 6");
    expect(text).toContain("Points convertis : 2");
    expect(text).toContain("Solde de fidélité après la vente : 4");
  });

  it("(f) n'écrit rien : ni ligne, ni entrée d'audit (D10)", async () => {
    const before = {
      sales: await prisma.sale.count({ where: { customerId } }),
      debts: await prisma.debt.count({ where: { customerId } }),
      customers: await prisma.customer.count({
        where: { name: { contains: MARKER } },
      }),
      audits: await prisma.auditLog.count(),
    };

    const admin = await login(ADMIN_PIN);

    await admin.fetch(`${BASE_URL}/customers/${customerId}`);
    await admin.fetch(`${BASE_URL}/customers/${customerId}`);

    const after = {
      sales: await prisma.sale.count({ where: { customerId } }),
      debts: await prisma.debt.count({ where: { customerId } }),
      customers: await prisma.customer.count({
        where: { name: { contains: MARKER } },
      }),
      audits: await prisma.auditLog.count(),
    };

    expect(after).toEqual(before);
  });
});
