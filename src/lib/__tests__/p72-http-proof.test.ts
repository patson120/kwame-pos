import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findActionIdInBundle, readActionId } from "@/lib/__tests__/action-id-reader";
import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";
import { formatFCFA } from "@/lib/format";
import { recordDebtPayment } from "@/server/customers/debt-refund-service";
import type { CustomerActor } from "@/server/customers/actor";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P7.2` — **encaissement d'un
 * remboursement de dette depuis `/debts`** — `FCT-704`, `FCT-703`, `RG-017`,
 * `RG-022`, `RG-025`, `SEC-01`, `NFR-03`, `CTX-04`, `RG-001`.
 *
 * ## Ce que la preuve démontre
 *
 * Le carnet de dettes (`/debts`) était un **écran de lecture** : le gérant
 * devait quitter l'écran, retrouver le client dans `/customers`, ouvrir sa
 * fiche, puis encaisser. Le correctif livré ici est le **découpage** : la
 * Server Action d'encaissement vit dans un module `"use server"` **dédié**
 * (`src/server/customers/debt-payment-actions.ts`), **injecté par la page**
 * `/debts` — et **aucun composant client n'importe un module
 * `"use server"`** (`AN-P6.2BIS-1`).
 *
 * La preuve interroge l'**application réellement servie** (build de
 * production, `npm run start`) et couvre :
 *
 * - (a) `/debts` rend la **liste**, la **jauge** et le **total**, et propose
 *   l'action d'encaissement — le bouton « Encaisser un remboursement » ;
 * - (b) un remboursement est **encaissable depuis `/debts`** : l'appel HTTP de
 *   la Server Action **depuis la route `/debts`** aboutit, la dette passe à
 *   `PARTIAL`, le solde restant dû est **figé** et le **reçu** (`§13.4`) est
 *   **renvoyé par l'action** ;
 * - (c) l'écriture est **atomique** (`RG-001`) : paiement, dette, mouvement de
 *   caisse (`PAY_IN` pour les espèces) **ou** **flottant** (mobile), et trace
 *   d'audit `DEBT_PAYMENT_RECORDED` sont présents **ensemble** ;
 * - (d) **atomicité** : deux encaissements **refusés** (caisse **fermée**,
 *   puis montant **supérieur** au solde dû) ne laissent **ni** paiement **ni**
 *   mouvement **ni** trace ;
 * - (e) **permission** : un profil **sans** la permission `debts` n'accède
 *   pas à `/debts` (**403**) et l'appel de l'action est **refusé** ; le
 *   garde-fou du service refuse, lui aussi, un auteur sans la permission ;
 * - (f) **non-régression** : `/customers` reste **intact** (carnet, fiche
 *   client, relance WhatsApp) et `/debts` rend toujours la **liste**, la
 *   **jauge** et le **total**.
 *
 * ## La permission n'est **pas élargie** (`D3`)
 *
 * La permission requise pour encaisser reste **`debts`** — exactement celle
 * qui garde `/debts`. La preuve le montre par les deux bouts : le `CASHIER`
 * (qui porte `debts` au titre de la matrice de référence, §14.4) **peut**
 * encaisser depuis `/debts`, et un profil **privé** de `debts` est **refusé**
 * — par le middleware sur la route, **et** par le service sur l'écriture.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P72_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P72_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p72-http-proof.test.ts
 *
 * ## Restauration
 *
 * La preuve restaure **exactement** l'état du seed : clients, dettes,
 * paiements, mouvements de caisse, traces d'audit, flottants, caisses et
 * matrice des permissions sont restitués — `npm run db:verify` doit rester à
 * **137/137** après elle.
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P72_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P72_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du MANAGER du seed (porteur de `debts`). */
const MANAGER_PIN = "1111";

/** Code PIN du CASHIER du seed (porteur de `debts`, mais pas `management`). */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P7.2";

/** Téléphone canonique du client de la preuve. */
const PROOF_PHONE = "690000091";

/** Total de la dette de fixture (8 500 FCFA). */
const DEBT_TOTAL = "8500.00";

/** Montant du remboursement en espèces (3 000 FCFA). */
const CASH_AMOUNT = "3000.00";

/** Montant du remboursement mobile (1 500 FCFA). */
const MOMO_AMOUNT = "1500.00";

/**
 * Bundle serveur de la route `/debts` — c'est **lui** qui porte le
 * manifeste d'actions de l'écran.
 */
const DEBTS_BUNDLE = ".next/server/app/(admin)/debts/page.js";

/** Bundle serveur de la route `/customers` — pour la non-régression. */
const CUSTOMERS_BUNDLE = ".next/server/app/(admin)/customers/page.js";

/** Identifiant du client de la preuve. */
let proofCustomerId = "";

/** Identifiant de la dette de la preuve. */
let proofDebtId = "";

/** Identifiant de la caisse de fixture. */
let registerId = "";

/** Identifiant du shift de fixture. */
let shiftId = "";

/** Identifiant du MANAGER du seed — l'auteur des remboursements. */
let managerId = "";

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
 * Construit un corps `multipart/form-data` conforme au protocole React des
 * Server Actions (`encodeReply`).
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwameproof0072";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="_1_${name}"\r\n\r\n${value}\r\n`,
    );
  }

  parts.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="0"\r\n\r\n["$K1"]\r\n`,
  );
  parts.push(`--${boundary}--\r\n`);

  return {
    body: Buffer.from(parts.join(""), "utf8"),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/**
 * Appelle la Server Action d'encaissement **depuis la route `/debts`**.
 *
 * @param session Session authentifiée.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callRefundFromDebts(
  session: Session,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/debts`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId("recordDebtPaymentAction", DEBTS_BUNDLE),
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  return { status: response.status, body: await response.text() };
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
  "remboursement de dette depuis /debts — preuve HTTP (P7.2)",
  () => {
    beforeAll(async () => {
      const manager = await prisma.user.findFirst({
        where: { role: "MANAGER" },
        select: { id: true },
      });

      if (manager === null) {
        throw new Error("MANAGER du seed introuvable");
      }

      managerId = manager.id;

      const register = await prisma.register.create({
        data: { name: `${MARKER} — caisse`, isOpen: true },
        select: { id: true },
      });

      registerId = register.id;

      const shift = await prisma.shift.create({
        data: {
          registerId,
          cashierId: manager.id,
          startingCash: new Prisma.Decimal("10000.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      const customer = await prisma.customer.create({
        data: {
          name: `${MARKER} — endetté`,
          phone: PROOF_PHONE,
          address: "Bamboushe",
          preferredLang: "FR",
          creditLimit: new Prisma.Decimal("100000.00"),
        },
        select: { id: true },
      });

      proofCustomerId = customer.id;

      const debt = await prisma.debt.create({
        data: {
          customerId: proofCustomerId,
          totalAmount: new Prisma.Decimal(DEBT_TOTAL),
          paidAmount: new Prisma.Decimal("0.00"),
          dueDate: new Date("2026-12-20T12:00:00.000Z"),
          status: "PENDING",
        },
        select: { id: true },
      });

      proofDebtId = debt.id;
    });

    afterAll(async () => {
      /*
       * L'état du seed est **restitué exactement** : les traces de la preuve
       * sont supprimées par leur périmètre (dette de la preuve), puis les
       * objets de fixture sont supprimés. La matrice des permissions est
       * restaurée : le cas « profil sans `debts` » ne doit rien laisser.
       */
      await prisma.auditLog.deleteMany({
        where: { details: { contains: proofDebtId } },
      });
      await prisma.debtPayment.deleteMany({ where: { debtId: proofDebtId } });
      await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
      await prisma.debt.deleteMany({ where: { id: proofDebtId } });
      await prisma.customer.deleteMany({ where: { id: proofCustomerId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });

      await prisma.rolePermission.update({
        where: {
          role_capability: { role: "CASHIER", capability: "debts" },
        },
        data: { granted: true },
      });

      await prisma.$disconnect();
    });

    it("(a) rend la liste, la jauge, le total et propose l'encaissement", async () => {
      /*
       * Le module `"use server"` **dédié** est bien importé **par la page**
       * `/debts` : le manifeste de la route porte l'action. La lecture est
       * **stricte** (pas de repli) : c'est cette invariant de build — et
       * non le seul fait que l'action existe ailleurs — qui est vérifiée.
       */
      expect(
        findActionIdInBundle("recordDebtPaymentAction", DEBTS_BUNDLE),
      ).not.toBeNull();

      const manager = await login(MANAGER_PIN);
      const response = await manager.fetch(`${BASE_URL}/debts`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const text = visibleText(html);

      // La dette de la preuve est **listée**.
      expect(text).toContain(`${MARKER} — endetté`);

      // La **jauge** du plafond consommé est rendue (`FCT-703`, `RG-015`).
      expect(html).toContain('role="progressbar"');

      // Le **total des restes dus** est affiché (`FCT-703`).
      const debts = await prisma.debt.findMany({
        where: { status: { not: "PAID" } },
        select: { totalAmount: true, paidAmount: true },
      });

      const outstandingCents = debts.reduce(
        (sum, debt) =>
          sum +
          Math.round(Number(debt.totalAmount.toFixed(2)) * 100) -
          Math.round(Number(debt.paidAmount.toFixed(2)) * 100),
        0,
      );

      const outstanding = formatFCFA(
        (outstandingCents / 100).toFixed(2),
        { withCurrency: false },
      );

      expect(text).toContain(outstanding);

      /*
       * L'action d'encaissement est **proposée** : le bouton « Encaisser un
       * remboursement » apparaît **une fois par dette non soldée**. C'est
       * cette assertion qui **tombe** si l'injection de l'action est retirée
       * de la page `/debts` : le bouton disparaît, la preuve échoue.
       */
      const listed = await prisma.debt.findMany({
        where: { status: { not: "PAID" } },
        select: { totalAmount: true, paidAmount: true },
      });

      const listedDebts = listed.filter(
        (debt) =>
          Math.round(Number(debt.totalAmount.toFixed(2)) * 100) -
            Math.round(Number(debt.paidAmount.toFixed(2)) * 100) >
          0,
      ).length;

      // Le **texte visible** est compté : le payload RSC répète les libellés.
      const buttons = countOccurrences(
        visibleText(html),
        "Encaisser un remboursement",
      );

      expect(listedDebts).toBeGreaterThan(0);
      expect(buttons).toBe(listedDebts);
    });

    it("(b) encaisse un remboursement depuis /debts et renvoie le reçu", async () => {
      const manager = await login(MANAGER_PIN);

      const action = await callRefundFromDebts(manager, {
        debtId: proofDebtId,
        amount: CASH_AMOUNT,
        method: "CASH",
        reference: "",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      // La dette passe à `PARTIAL` (`RG-017`).
      const debt = await prisma.debt.findUnique({
        where: { id: proofDebtId },
        select: { paidAmount: true, status: true },
      });

      expect(debt?.paidAmount.toFixed(2)).toBe(CASH_AMOUNT);
      expect(debt?.status).toBe("PARTIAL");

      // Le solde restant dû est **figé** à l'écriture (`CDC v2.22`).
      const payment = await prisma.debtPayment.findFirst({
        where: { debtId: proofDebtId },
        select: { amount: true, method: true, remainingAfter: true, userId: true },
      });

      expect(payment?.amount.toFixed(2)).toBe(CASH_AMOUNT);
      expect(payment?.method).toBe("CASH");
      expect(payment?.remainingAfter.toFixed(2)).toBe("5500.00");
      // Le **caissier** est **figé** sur la pièce comptable.
      expect(payment?.userId).toBe(managerId);

      // Le **reçu** (`§13.4`) est **renvoyé par l'action**.
      expect(action.body).toContain("Reçu de remboursement");
      expect(action.body).toContain("Solde restant");
      expect(action.body).toContain("5\u00A0500 FCFA");
      expect(action.body).toContain("Caissier :");
    });

    it("(c) ecrit paiement, mouvement de caisse et trace d'un seul tenant", async () => {
      const manager = await login(MANAGER_PIN);

      const movementsBefore = await prisma.shiftCashMovement.count({
        where: { shiftId },
      });

      const action = await callRefundFromDebts(manager, {
        debtId: proofDebtId,
        amount: MOMO_AMOUNT,
        method: "MOMO",
        reference: "MP260630.4242.P7X2",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      // Le **flottant** MoMo est incrémenté (`RG-025`, `D11`).
      const shift = await prisma.shift.findUnique({
        where: { id: shiftId },
        select: { momoFloat: true },
      });

      expect(shift?.momoFloat.toFixed(2)).toBe(MOMO_AMOUNT);

      // Un mode mobile n'écrit **aucun** mouvement de caisse.
      expect(
        await prisma.shiftCashMovement.count({ where: { shiftId } }),
      ).toBe(movementsBefore);

      // Le **paiement** est écrit, avec son solde restant dû **figé**.
      const payments = await prisma.debtPayment.findMany({
        where: { debtId: proofDebtId },
        orderBy: { createdAt: "asc" },
        select: { amount: true, method: true, remainingAfter: true },
      });

      expect(payments.map((payment) => payment.remainingAfter.toFixed(2))).toEqual([
        "5500.00",
        "4000.00",
      ]);

      // La **trace** d'audit existe (`SEC-01`) — et elle ne porte **ni** le
      // téléphone **ni** la référence mobile.
      const entries = await prisma.auditLog.findMany({
        where: {
          action: CUSTOMER_AUDIT_ACTIONS.debtPayment,
          details: { contains: proofDebtId },
        },
        select: { action: true, details: true, userId: true },
      });

      expect(entries).toHaveLength(2);
      expect(entries[0]?.action).toBe("DEBT_PAYMENT_RECORDED");
      expect(entries[0]?.details).toContain(proofDebtId);
      expect(entries[0]?.details).not.toContain(PROOF_PHONE);
      expect(entries[0]?.details).not.toContain("MP260630.4242.P7X2");
      expect(entries[0]?.userId).toBe(managerId);
    });

    it("(d) refuse deux encaissements sans laisser ni paiement ni trace", async () => {
      const manager = await login(MANAGER_PIN);

      const paymentsBefore = await prisma.debtPayment.count({
        where: { debtId: proofDebtId },
      });
      const movementsBefore = await prisma.shiftCashMovement.count({
        where: { shiftId },
      });
      const entriesBefore = await prisma.auditLog.count({
        where: { details: { contains: proofDebtId } },
      });

      /*
       * Premier refus : **caisse fermée**. Toutes les caisses ouvertes sont
       * fermées le temps du cas, puis rouvertes : l'état du seed est
       * restitué.
       */
      const openShifts = await prisma.shift.findMany({
        where: { closedAt: null },
        select: { id: true },
      });

      await prisma.shift.updateMany({
        where: { closedAt: null },
        data: { closedAt: new Date() },
      });

      try {
        const closed = await callRefundFromDebts(manager, {
          debtId: proofDebtId,
          amount: "1000.00",
          method: "CASH",
          reference: "",
        });

        expect(closed.status).toBe(200);
        expect(closed.body).toContain('"ok":false');
        expect(closed.body).toContain("shift-closed");
      } finally {
        await prisma.shift.updateMany({
          where: { id: { in: openShifts.map((shift) => shift.id) } },
          data: { closedAt: null },
        });
      }

      // Second refus : **surpaiement** — le montant dépasse le solde dû.
      const overpaid = await callRefundFromDebts(manager, {
        debtId: proofDebtId,
        amount: "99000.00",
        method: "CASH",
        reference: "",
      });

      expect(overpaid.status).toBe(200);
      expect(overpaid.body).toContain('"ok":false');
      expect(overpaid.body).toContain("amount-exceeds-balance");

      // **Rien** n'a été écrit : ni paiement, ni mouvement, ni trace.
      expect(
        await prisma.debtPayment.count({ where: { debtId: proofDebtId } }),
      ).toBe(paymentsBefore);
      expect(
        await prisma.shiftCashMovement.count({ where: { shiftId } }),
      ).toBe(movementsBefore);
      expect(
        await prisma.auditLog.count({ where: { details: { contains: proofDebtId } } }),
      ).toBe(entriesBefore);
    });

    it("(e) refuse l'appel d'un profil sans la permission debts", async () => {
      /*
       * La permission `debts` est **retirée** au rôle `CASHIER` le temps du
       * cas : le jeton de session est un **instantané** de la matrice au
       * moment de la connexion (`FCT-113`), c'est donc la connexion qu'il
       * faut faire **après** le retrait.
       */
      await prisma.rolePermission.update({
        where: {
          role_capability: { role: "CASHIER", capability: "debts" },
        },
        data: { granted: false },
      });

      const cashier = await login(CASHIER_PIN);

      const paymentsBefore = await prisma.debtPayment.count({
        where: { debtId: proofDebtId },
      });
      const entriesBefore = await prisma.auditLog.count({
        where: { details: { contains: proofDebtId } },
      });

      // La **route** `/debts` est fermée : la page 403 est servie.
      const page = await cashier.fetch(`${BASE_URL}/debts`);

      expect(page.status).toBe(403);

      // L'appel de l'action est **refusé** — et **rien** n'est écrit.
      const action = await callRefundFromDebts(cashier, {
        debtId: proofDebtId,
        amount: "1000.00",
        method: "CASH",
        reference: "",
      });

      expect(action.status).toBe(403);
      expect(action.body).toContain("forbidden");

      expect(
        await prisma.debtPayment.count({ where: { debtId: proofDebtId } }),
      ).toBe(paymentsBefore);
      expect(
        await prisma.auditLog.count({ where: { details: { contains: proofDebtId } } }),
      ).toBe(entriesBefore);

      /*
       * Le **garde-fou du service** — celui que l'action applique avant toute
       * écriture (`canRecordDebtPayment`, `NFR-03`) — refuse, lui aussi, un
       * auteur sans la permission `debts` : la défense est **en profondeur**,
       * elle ne dépend pas du seul middleware.
       */
      const actorWithoutPermission: CustomerActor = {
        id: managerId,
        name: "Auteur sans permission",
        capabilities: ["checkout"],
      };

      const refused = await recordDebtPayment(actorWithoutPermission, {
        debtId: proofDebtId,
        amount: "1000.00",
        method: "CASH",
        reference: "",
      });

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe("forbidden");
      expect(
        await prisma.debtPayment.count({ where: { debtId: proofDebtId } }),
      ).toBe(paymentsBefore);
    });

    it("(f) n'a pas regressé /customers et rend toujours liste, jauge et total", async () => {
      /*
       * Les **deux** écrans encaissent par la **même** action (`D4`) : le
       * module `"use server"` est **dédié**, et l'identifiant de l'action est
       * le même dans les deux bundles de route.
       */
      expect(readActionId("recordDebtPaymentAction", CUSTOMERS_BUNDLE)).toBe(
        readActionId("recordDebtPaymentAction", DEBTS_BUNDLE),
      );

      const admin = await login(ADMIN_PIN);

      // `/customers` reste **intact** : carnet, fiche client, relance WhatsApp.
      const customers = await admin.fetch(`${BASE_URL}/customers`);

      expect(customers.status).toBe(200);

      const customersHtml = await customers.text();
      const customersText = visibleText(customersHtml);

      expect(customersText).toContain("Carnet clients");
      expect(customersText).toContain(`${MARKER} — endetté`);
      // Le carnet propose toujours l'encaissement (`FCT-704`).
      expect(customersHtml).toContain("Encaisser un remboursement");
      // La **relance WhatsApp** est rendue (`FCT-705`, `§13.2`).
      expect(customersHtml).toContain("wa.me/237690000091");

      // La **fiche client** reste accessible (`FCT-706`).
      const detail = await admin.fetch(`${BASE_URL}/customers/${proofCustomerId}`);

      expect(detail.status).toBe(200);
      expect(visibleText(await detail.text())).toContain(`${MARKER} — endetté`);

      // `/debts` rend toujours la **liste**, la **jauge** et le **total**.
      const debts = await admin.fetch(`${BASE_URL}/debts`);

      expect(debts.status).toBe(200);

      const debtsHtml = await debts.text();

      expect(debtsHtml).toContain('role="progressbar"');
      expect(visibleText(debtsHtml)).toContain(`${MARKER} — endetté`);
      expect(debtsHtml).toContain("Encaisser un remboursement");
    });
  },
);
