import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { CUSTOMER_AUDIT_ACTIONS } from "@/lib/customers-messages";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.2a` — `FCT-704`, `RG-017`,
 * `RG-022`, `RG-025`, `CTX-04`, `SEC-01`, `RG-018`, `RG-029`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la dette ouverte est **visible** dans le carnet `/customers`, et
 *   l'action de remboursement y est **proposée** ;
 * - (b) le remboursement **s'applique** : en base, le `DebtPayment` porte son
 *   solde restant dû **figé**, la dette est à jour, le mouvement de caisse
 *   (espèces) est écrit et la trace d'audit existe ;
 * - (c) le **reçu serveur** renvoie les lignes attendues (`§13.4`) ;
 * - (d) un **second** remboursement porte un solde restant dû **décroissant**
 *   et **figé** ;
 * - (e) un **surpaiement** est **refusé** **sans écriture**.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P42A_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P42A_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p42a-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P42A_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P42A_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.2a";

/** Téléphone canonique du client de la preuve. */
const PROOF_PHONE = "690000081";

/** Montant du premier remboursement (3 000 FCFA). */
const FIRST_AMOUNT = "3000.00";

/** Montant du second remboursement (1 000 FCFA). */
const SECOND_AMOUNT = "1000.00";

/** Total de la dette de fixture (8 500 FCFA). */
const DEBT_TOTAL = "8500.00";

/** Identifiant du client de la preuve. */
let proofCustomerId = "";

/** Identifiant de la dette de la preuve. */
let proofDebtId = "";

/** Identifiant de la caisse de fixture. */
let registerId = "";

/** Identifiant du shift de fixture. */
let shiftId = "";

/** Identifiant de l'ADMIN du seed — l'auteur des remboursements. */
let adminId = "";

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
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Chemin du bundle qui porte l'action.
 * @returns L'identifiant de l'action.
 */
function readActionId(actionName: string, bundlePath: string): string {
  const bundle = readFileSync(resolve(process.cwd(), bundlePath), "utf8");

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
  const boundary = "----kwameproof0042a";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="1_${name}"\r\n\r\n${value}\r\n`,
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
 * Appelle la Server Action de remboursement.
 *
 * @param session Session authentifiée.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callRefund(
  session: Session,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/customers`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(
        "recordDebtPaymentAction",
        ".next/server/app/(admin)/customers/page.js",
      ),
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

describe.skipIf(!enabled)(
  "remboursement de dette — preuve HTTP (P4.2a)",
  () => {
    beforeAll(async () => {
      const admin = await prisma.user.findFirst({
        where: { role: "ADMIN" },
        select: { id: true },
      });

      if (admin === null) {
        throw new Error("ADMIN du seed introuvable");
      }

      adminId = admin.id;

      const register = await prisma.register.create({
        data: { name: `${MARKER} — caisse`, isOpen: true },
        select: { id: true },
      });

      registerId = register.id;

      const shift = await prisma.shift.create({
        data: {
          registerId,
          cashierId: admin.id,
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
      await prisma.auditLog.deleteMany({
        where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
      });
      await prisma.debtPayment.deleteMany({ where: { debtId: proofDebtId } });
      await prisma.shiftCashMovement.deleteMany({ where: { shiftId } });
      await prisma.debt.deleteMany({ where: { id: proofDebtId } });
      await prisma.customer.deleteMany({ where: { id: proofCustomerId } });
      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });

      await prisma.$disconnect();
    });

    it("(a) rend la dette ouverte et propose l'action de remboursement", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/customers`);

      expect(response.status).toBe(200);

      const html = await response.text();
      const text = visibleText(html);

      expect(text).toContain(`${MARKER} — endetté`);
      expect(text).toContain("Encaisser un remboursement");
      expect(html).toContain("8\u00A0500 FCFA");
    });

    it("(b) applique le remboursement et l'écrit en base", async () => {
      const admin = await login(ADMIN_PIN);

      const action = await callRefund(admin, {
        debtId: proofDebtId,
        amount: FIRST_AMOUNT,
        method: "CASH",
        reference: "",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      const payment = await prisma.debtPayment.findFirst({
        where: { debtId: proofDebtId },
        select: { amount: true, method: true, remainingAfter: true, userId: true },
      });

      expect(payment?.amount.toFixed(2)).toBe(FIRST_AMOUNT);
      expect(payment?.method).toBe("CASH");
      // Le solde restant dû est **figé** à l'écriture (`CDC v2.22`).
      expect(payment?.remainingAfter.toFixed(2)).toBe("5500.00");
      /*
       * Le **caissier** est **figé** sur la pièce comptable : c'est l'auteur
       * de l'opération, résolu depuis la session (`CDC v2.22`, `C1`).
       */
      expect(payment?.userId).toBe(adminId);

      const debt = await prisma.debt.findUnique({
        where: { id: proofDebtId },
        select: { paidAmount: true, status: true },
      });

      expect(debt?.paidAmount.toFixed(2)).toBe(FIRST_AMOUNT);
      expect(debt?.status).toBe("PARTIAL");

      const movement = await prisma.shiftCashMovement.findFirst({
        where: { shiftId },
        select: { type: true, amount: true, reason: true },
      });

      expect(movement?.type).toBe("PAY_IN");
      expect(movement?.amount.toFixed(2)).toBe(FIRST_AMOUNT);
      expect(movement?.reason).toContain(`${MARKER} — endetté`);

      const entry = await prisma.auditLog.findFirst({
        where: { action: CUSTOMER_AUDIT_ACTIONS.debtPayment },
        select: { action: true, details: true },
      });

      expect(entry?.action).toBe("DEBT_PAYMENT_RECORDED");
      expect(entry?.details).toContain(proofDebtId);
      expect(entry?.details).not.toContain(PROOF_PHONE);
    });

    it("(c) renvoie le reçu serveur avec les lignes attendues", async () => {
      const admin = await login(ADMIN_PIN);

      const action = await callRefund(admin, {
        debtId: proofDebtId,
        amount: "500.00",
        method: "MOMO",
        reference: "MP260625.12345.A1B2",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');
      // Le reçu est une **donnée serveur** : il est renvoyé par l'action.
      expect(action.body).toContain("Reçu de remboursement");
      expect(action.body).toContain("Montant remboursé");
      expect(action.body).toContain("Solde restant");
      expect(action.body).toContain("MTN MoMo");
      expect(action.body).toContain("MP260625.12345.A1B2");
      // Le solde restant dû **figé** est celui du remboursement relu.
      expect(action.body).toContain("5\u00A0000 FCFA");
      // Le reçu porte le **caissier figé** — jamais le journal d'audit.
      expect(action.body).toContain("Caissier :");
    });

    it("(d) fait décroître le solde restant dû, figé à chaque remboursement", async () => {
      const payments = await prisma.debtPayment.findMany({
        where: { debtId: proofDebtId },
        orderBy: { createdAt: "asc" },
        select: { remainingAfter: true },
      });

      expect(payments.map((payment) => payment.remainingAfter.toFixed(2))).toEqual([
        "5500.00",
        "5000.00",
      ]);

      const admin = await login(ADMIN_PIN);

      const action = await callRefund(admin, {
        debtId: proofDebtId,
        amount: SECOND_AMOUNT,
        method: "CASH",
        reference: "",
      });

      expect(action.body).toContain('"ok":true');

      const after = await prisma.debtPayment.findMany({
        where: { debtId: proofDebtId },
        orderBy: { createdAt: "asc" },
        select: { remainingAfter: true },
      });

      expect(after.map((payment) => payment.remainingAfter.toFixed(2))).toEqual([
        "5500.00",
        "5000.00",
        "4000.00",
      ]);
    });

    it("(e) refuse un surpaiement sans rien écrire", async () => {
      const admin = await login(ADMIN_PIN);
      const before = await prisma.debtPayment.count({
        where: { debtId: proofDebtId },
      });

      const action = await callRefund(admin, {
        debtId: proofDebtId,
        amount: "99000.00",
        method: "CASH",
        reference: "",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":false');
      expect(action.body).toContain("amount-exceeds-balance");

      expect(
        await prisma.debtPayment.count({ where: { debtId: proofDebtId } }),
      ).toBe(before);
    });
  },
);
