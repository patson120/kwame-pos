import "dotenv/config";

import { Prisma } from "@prisma/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import { EXPENSE_AUDIT_ACTIONS } from "@/lib/expenses-types";
import { formatFCFA } from "@/lib/format";

/**
 * Preuve d'exécution **HTTP** du sous-lot `P4.3 bis` — **contre-passation
 * d'une dépense** (`FCT-801` CDC v2.25, `SEC-01`, `RG-027`, `RG-028`,
 * `I18N-03`, `I18N-04`, `NFR-03`, `NFR-06`).
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) la dépense contre-passée **disparaît** des charges du mois et du
 *   seuil de rentabilité, et le bénéfice net **augmente** de son montant
 *   (`D4`) ;
 * - (b) le registre affiche le **badge** « contre-passée », le **motif** et
 *   l'**auteur** de l'écriture d'annulation (`D11`) ;
 * - (c) une **seconde** contre-passation de la même dépense est **refusée**
 *   (`D3`) ;
 * - (d) la **lecture** du registre n'écrit **rien** (`D4`) ;
 * - (e) la contre-passation est **403** pour un profil sans `management`, et
 *   **0** écriture (`D9`) ;
 * - (f) l'écriture originale est **toujours** en base (**aucune suppression**)
 *   et la contre-passation **existe** (`D1`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P43BIS_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P43BIS_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p43bis-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P43BIS_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P43BIS_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.3 bis";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Titre de la dépense saisie par le formulaire (cas (a)). */
const EXPENSE_TITLE = `Loyer de preuve ${MARKER}`;

/** Montant de la dépense saisie par le formulaire (cas (a)). */
const EXPENSE_AMOUNT = 25_000;

/** Motif de la contre-passation (cas (a)). */
const REASON = "Montant mal saisi : 25 000 au lieu de 2 500";

/** Numéro de reçu de la vente témoin. */
const PAID_INVOICE = "REC-P43BIS-HTTP-PAID-0001";

/**
 * Marge nette de la **vente témoin** du §14.8 du CDC : 11 500 encaissés
 * moins 10 250 de coût de revient (`AC-12`).
 */
const WITNESS_NET_MARGIN = 1250;

/** Identifiant de la caisse créée par la preuve. */
let registerId = "";

/** Identifiant du shift créé par la preuve. */
let shiftId = "";

/**
 * Convertit un `Decimal` en centimes entiers, **indépendamment** du module
 * `analytics-money` : la preuve ne doit pas utiliser la même fonction que le
 * code qu'elle vérifie.
 *
 * @param value Montant.
 * @returns Le montant en centimes.
 */
function cents(value: Prisma.Decimal): number {
  return Number(value.toFixed(2)) * 100;
}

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
    callbackUrl: `${BASE_URL}/admin/expenses`,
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
 * @param bundlePath Chemin du bundle serveur qui porte l'action.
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
  const boundary = "----kwameproof0043bis";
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
 * Appelle une Server Action du module **dépenses**.
 *
 * @param session Session authentifiée.
 * @param actionName Nom exporté de l'action.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callExpenseAction(
  session: Session,
  actionName: "recordExpenseAction" | "counterpassExpenseAction",
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/admin/expenses`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(
        actionName,
        ".next/server/app/(admin)/admin/expenses/page.js",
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

/**
 * Convertit une date civile (`AAAA-MM-JJ`) en **minuit camerounais**.
 *
 * La conversion est faite **indépendamment** du module `analytics-periods` :
 * la preuve ne doit pas réutiliser la fonction qu'elle vérifie.
 *
 * @param civil Date civile.
 * @returns L'instant correspondant.
 */
function civilToInstant(civil: string): Date {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));
  const day = Number(civil.slice(8, 10));

  return new Date(Date.UTC(year, month - 1, day) - 60 * 60_000);
}

/**
 * Renvoie le **premier jour du mois civil suivant**.
 *
 * @param civil Date civile (`AAAA-MM-JJ`).
 * @returns Le premier jour du mois suivant.
 */
function firstDayOfNextMonth(civil: string): string {
  const year = Number(civil.slice(0, 4));
  const month = Number(civil.slice(5, 7));

  if (month === 12) {
    return `${String(year + 1)}-01-01`;
  }

  return `${String(year)}-${String(month + 1).padStart(2, "0")}-01`;
}

/**
 * Calcule le **seuil de rentabilité** attendu, à partir des charges fixes
 * lues en base et des marges de la vente témoin.
 *
 * ```
 * seuil = charges fixes ÷ taux de marge brute
 * ```
 *
 * @param fixedCents Charges fixes du mois, en centimes.
 * @returns Le seuil, en FCFA.
 */
function expectedThreshold(fixedCents: number): string {
  const threshold = (fixedCents / 100) * (11_500 / 1_650);

  return formatFCFA(threshold.toFixed(2));
}

/** Charges **fixes** du mois attendues (en centimes), calculées en base. */
let expectedFixedCents = 0;

/** Total des charges du mois attendu (en centimes), calculé en base. */
let expectedExpensesCents = 0;

/** Pertes du mois attendues (en centimes), calculées en base. */
let expectedLossesCents = 0;

describe.skipIf(!enabled)(
  "contre-passation d'une dépense — preuve HTTP (P4.3 bis)",
  () => {
    beforeAll(async () => {
      const admin = await prisma.user.findFirst({
        where: { role: "ADMIN" },
        select: { id: true },
      });

      if (admin === null) {
        throw new Error("ADMIN du seed introuvable");
      }

      const cashierId = admin.id;

      const products = await prisma.product.findMany({
        where: {
          name: { in: ["Riz Dinor 5kg", "Huile Palme 1L", "Lait Nido (boîte)"] },
        },
        select: { id: true, name: true },
      });

      const riz = products.find((product) => product.name === "Riz Dinor 5kg");
      const huile = products.find(
        (product) => product.name === "Huile Palme 1L",
      );
      const nido = products.find(
        (product) => product.name === "Lait Nido (boîte)",
      );

      if (riz === undefined || huile === undefined || nido === undefined) {
        throw new Error("produits du seed introuvables");
      }

      const register = await prisma.register.create({
        data: { name: `Caisse ${MARKER}`, isOpen: false },
        select: { id: true },
      });

      registerId = register.id;

      const shift = await prisma.shift.create({
        data: {
          registerId,
          cashierId,
          openedAt: new Date(),
          startingCash: new Prisma.Decimal("0.00"),
        },
        select: { id: true },
      });

      shiftId = shift.id;

      /*
       * La **vente témoin** du §14.8 du CDC : sous-total 11 900, remise 400,
       * total encaissé 11 500, coût de revient 10 250 — donc marge brute
       * **1 650** et marge nette **1 250** (`AC-12`).
       */
      const sale = await prisma.sale.create({
        data: {
          invoiceNo: PAID_INVOICE,
          registerId,
          shiftId,
          cashierId,
          status: "PAID",
          soldAt: new Date(),
          subTotal: new Prisma.Decimal("11900.00"),
          discountAmount: new Prisma.Decimal("400.00"),
          totalAmount: new Prisma.Decimal("11500.00"),
          paymentMethod: "CASH",
          amountTendered: new Prisma.Decimal("15000.00"),
          changeGiven: new Prisma.Decimal("3500.00"),
        },
        select: { id: true },
      });

      await prisma.saleItem.createMany({
        data: [
          {
            saleId: sale.id,
            productId: riz.id,
            quantity: 2,
            unitCost: new Prisma.Decimal("3200.00"),
            unitPrice: new Prisma.Decimal("3800.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("7600.00"),
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            saleId: sale.id,
            productId: huile.id,
            quantity: 1,
            unitCost: new Prisma.Decimal("950.00"),
            unitPrice: new Prisma.Decimal("1100.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("1100.00"),
            isWholesale: false,
            detailPriceAuthorized: false,
          },
          {
            saleId: sale.id,
            productId: nido.id,
            quantity: 10,
            unitCost: new Prisma.Decimal("290.00"),
            unitPrice: new Prisma.Decimal("320.00"),
            discount: new Prisma.Decimal("0.00"),
            totalPrice: new Prisma.Decimal("3200.00"),
            isWholesale: true,
            detailPriceAuthorized: false,
          },
        ],
      });

      await prisma.paymentDetail.create({
        data: {
          saleId: sale.id,
          method: "CASH",
          amount: new Prisma.Decimal("11500.00"),
        },
      });

      /*
       * Les totaux attendus sont calculés **en base**, indépendamment du
       * module `analytics-money` : la preuve ne doit pas réutiliser la
       * fonction qu'elle vérifie.
       */
      const today = cameroonBusinessDate();
      const monthStart = civilToInstant(`${today.slice(0, 7)}-01`);
      const monthEnd = civilToInstant(firstDayOfNextMonth(today));

      const expenseRows = await prisma.expense.findMany({
        where: { date: { gte: monthStart, lt: monthEnd } },
        select: { category: true, amount: true },
      });

      expectedFixedCents = expenseRows.reduce(
        (total, row) =>
          row.category === "Loyer" ||
          row.category === "ENEO" ||
          row.category === "Camwater"
            ? total + cents(row.amount)
            : total,
        0,
      );

      expectedExpensesCents = expenseRows.reduce(
        (total, row) => total + cents(row.amount),
        0,
      );

      const lossRows = await prisma.stockMovement.findMany({
        where: {
          type: { in: ["LOSS_EXPIRED", "LOSS_DAMAGED", "LOSS_STOLEN"] },
          createdAt: { gte: monthStart, lt: monthEnd },
        },
        select: { quantity: true, unitCost: true },
      });

      expectedLossesCents = lossRows.reduce(
        (total, row) => total + cents(row.unitCost) * Number(row.quantity),
        0,
      );
    });

    afterAll(async () => {
      await prisma.paymentDetail.deleteMany({
        where: { sale: { invoiceNo: PAID_INVOICE } },
      });
      await prisma.saleItem.deleteMany({
        where: { sale: { invoiceNo: PAID_INVOICE } },
      });
      await prisma.sale.deleteMany({ where: { invoiceNo: PAID_INVOICE } });

      await prisma.expenseCounterpass.deleteMany({
        where: { expense: { title: { contains: MARKER } } },
      });
      await prisma.expense.deleteMany({
        where: { title: { contains: MARKER } },
      });

      /*
       * Le journal d'audit est **append-only** (`SEC-01`) : l'application ne
       * le modifie ni ne le supprime jamais. Un **test**, en revanche, doit
       * restituer la base à l'état qu'il a trouvé : les entrées produites par
       * la preuve sont donc retirées (convention de nettoyage déjà suivie par
       * les preuves des sous-lots antérieurs).
       */
      await prisma.auditLog.deleteMany({
        where: {
          action: {
            in: [
              EXPENSE_AUDIT_ACTIONS.record,
              EXPENSE_AUDIT_ACTIONS.counterpass,
            ],
          },
          details: { contains: MARKER },
        },
      });

      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });

      await prisma.$disconnect();
    });

    it("(a) exclut la dépense contre-passée des charges, du seuil et du bénéfice net (D4)", async () => {
      const admin = await login(ADMIN_PIN);

      /*
       * La dépense est saisie par le **formulaire** : elle entre dans les
       * charges du mois et dans le seuil (`FCT-801`, `RG-027`).
       */
      const recorded = await callExpenseAction(
        admin,
        "recordExpenseAction",
        {
          title: EXPENSE_TITLE,
          category: "Loyer",
          amount: String(EXPENSE_AMOUNT),
          date: cameroonBusinessDate(),
          description: "Loyer saisi par la preuve HTTP",
        },
      );

      expect(recorded.status).toBe(200);
      expect(recorded.body).toContain('"ok":true');

      const written = await prisma.expense.findFirst({
        where: { title: EXPENSE_TITLE },
        select: { id: true, amount: true, category: true },
      });

      expect(written?.category).toBe("Loyer");
      expect(written?.amount.toFixed(2)).toBe(
        `${String(EXPENSE_AMOUNT)}.00`,
      );

      const withExpense = await admin.fetch(`${BASE_URL}/analytics`);

      expect(withExpense.status).toBe(200);

      const beforeText = decodeEntities(visibleText(await withExpense.text()));

      // Les charges fixes du mois passent de X à X + 25 000.
      expect(beforeText).toContain(
        formatFCFA(
          ((expectedFixedCents + EXPENSE_AMOUNT * 100) / 100).toFixed(2),
        ),
      );
      expect(beforeText).toContain(
        expectedThreshold(expectedFixedCents + EXPENSE_AMOUNT * 100),
      );

      /*
       * La **contre-passation** : elle porte un motif et se fait par la Server
       * Action — jamais par une modification de la dépense (`D1`).
       */
      const counterpassed = await callExpenseAction(
        admin,
        "counterpassExpenseAction",
        {
          expenseId: written?.id ?? "",
          reason: REASON,
        },
      );

      expect(counterpassed.status).toBe(200);
      expect(counterpassed.body).toContain('"ok":true');

      const afterResponse = await admin.fetch(`${BASE_URL}/analytics`);

      expect(afterResponse.status).toBe(200);

      const afterText = decodeEntities(visibleText(await afterResponse.text()));

      /*
       * Les charges du mois **retombent** à leur valeur d'avant la saisie :
       * la dépense contre-passée est **exclue** des charges fixes, variables,
       * autres et du total (`D4`).
       */
      expect(afterText).toContain(
        formatFCFA((expectedFixedCents / 100).toFixed(2)),
      );
      expect(afterText).toContain(
        formatFCFA((expectedExpensesCents / 100).toFixed(2)),
      );
      expect(afterText).toContain(expectedThreshold(expectedFixedCents));

      /*
       * Le bénéfice net **augmente** du montant annulé : il passe de
       * `1 250 − pertes − (charges + 25 000)` à
       * `1 250 − pertes − charges`.
       */
      const netProfitBefore =
        WITNESS_NET_MARGIN -
        expectedLossesCents / 100 -
        (expectedExpensesCents + EXPENSE_AMOUNT * 100) / 100;
      const netProfitAfter =
        WITNESS_NET_MARGIN -
        expectedLossesCents / 100 -
        expectedExpensesCents / 100;

      expect(netProfitAfter - netProfitBefore).toBe(EXPENSE_AMOUNT);

      expect(afterText).toContain(formatFCFA(netProfitAfter.toFixed(2)));
    });

    it("(b) affiche le badge « contre-passée », le motif et l'auteur au registre (D11)", async () => {
      const admin = await login(ADMIN_PIN);
      const ledger = await admin.fetch(`${BASE_URL}/admin/expenses`);

      expect(ledger.status).toBe(200);

      const text = decodeEntities(visibleText(await ledger.text()));

      // La dépense **reste visible** : rien n'est masqué, rien n'est supprimé.
      expect(text).toContain(EXPENSE_TITLE);

      // Le badge porte un **texte** : le sens ne dépend pas de la couleur.
      expect(text).toContain("contre-passée");

      // L'écriture d'annulation est affichée **comme telle**.
      expect(text).toContain(REASON);
      expect(text).toContain("Motif");
      expect(text).toContain("Auteur");
      expect(text).toContain("Montant annulé");
      expect(text).toContain("Écriture d'annulation");

      // Le montant annulé est affiché.
      expect(text).toContain(`25${NBSP}000 FCFA`);

      /*
       * L'action « Contre-passer » n'est proposée que sur les dépenses
       * **non** contre-passées (`D16`) : une dépense déjà contre-passée ne
       * porte plus de bouton — la contre-passation est **unique** (`D3`).
       */
      const displayed = await prisma.expense.findMany({
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 30,
        select: { id: true, counterpass: { select: { id: true } } },
      });

      const expectedActions = displayed.filter(
        (row) => row.counterpass === null,
      ).length;

      expect(expectedActions).toBeGreaterThan(0);
      expect(text.split("Contre-passer").length - 1).toBe(expectedActions);
    });

    it("(c) refuse une seconde contre-passation de la même dépense (D3)", async () => {
      const admin = await login(ADMIN_PIN);

      const written = await prisma.expense.findFirst({
        where: { title: EXPENSE_TITLE },
        select: { id: true },
      });

      const counterpassesBefore = await prisma.expenseCounterpass.count();
      const auditsBefore = await prisma.auditLog.count();

      const second = await callExpenseAction(
        admin,
        "counterpassExpenseAction",
        {
          expenseId: written?.id ?? "",
          reason: "Seconde tentative",
        },
      );

      expect(second.status).toBe(200);
      expect(second.body).toContain("already-counterpassed");

      // **0** écriture : le refus est typé et précède la base.
      expect(await prisma.expenseCounterpass.count()).toBe(
        counterpassesBefore,
      );
      expect(await prisma.auditLog.count()).toBe(auditsBefore);
    });

    it("(d) n'écrit rien à la consultation du registre (D4)", async () => {
      const before = {
        expenses: await prisma.expense.count(),
        counterpasses: await prisma.expenseCounterpass.count(),
        audits: await prisma.auditLog.count(),
        shifts: await prisma.shift.count(),
        movements: await prisma.shiftCashMovement.count(),
      };

      const admin = await login(ADMIN_PIN);

      await admin.fetch(`${BASE_URL}/admin/expenses`);
      await admin.fetch(`${BASE_URL}/admin/expenses`);

      const after = {
        expenses: await prisma.expense.count(),
        counterpasses: await prisma.expenseCounterpass.count(),
        audits: await prisma.auditLog.count(),
        shifts: await prisma.shift.count(),
        movements: await prisma.shiftCashMovement.count(),
      };

      expect(after).toEqual(before);
    });

    it("(e) refuse la contre-passation à un profil sans « management » (D9)", async () => {
      const cashier = await login(CASHIER_PIN);

      const ledger = await cashier.fetch(`${BASE_URL}/admin/expenses`);

      expect(ledger.status).toBe(403);

      const written = await prisma.expense.findFirst({
        where: { title: EXPENSE_TITLE },
        select: { id: true },
      });

      const counterpassesBefore = await prisma.expenseCounterpass.count();
      const auditsBefore = await prisma.auditLog.count();

      const action = await callExpenseAction(
        cashier,
        "counterpassExpenseAction",
        {
          expenseId: written?.id ?? "",
          reason: REASON,
        },
      );

      expect(action.status).toBe(403);
      expect(await prisma.expenseCounterpass.count()).toBe(counterpassesBefore);
      expect(await prisma.auditLog.count()).toBe(auditsBefore);
    });

    it("(f) conserve l'écriture originale et porte la contre-passation (D1)", async () => {
      const written = await prisma.expense.findFirst({
        where: { title: EXPENSE_TITLE },
        select: { id: true, title: true, amount: true, category: true },
      });

      // L'écriture originale est **intacte** : aucune suppression, aucune
      // modification du montant.
      expect(written?.title).toBe(EXPENSE_TITLE);
      expect(written?.amount.toFixed(2)).toBe(
        `${String(EXPENSE_AMOUNT)}.00`,
      );
      expect(written?.category).toBe("Loyer");

      const counterpass = await prisma.expenseCounterpass.findUnique({
        where: { expenseId: written?.id ?? "" },
        select: { reason: true, user: { select: { name: true } } },
      });

      expect(counterpass?.reason).toBe(REASON);
      expect(counterpass?.user.name.length).toBeGreaterThan(0);

      // L'action est **tracée** (`SEC-01`).
      const audited = await prisma.auditLog.findFirst({
        where: {
          action: EXPENSE_AUDIT_ACTIONS.counterpass,
          details: { contains: MARKER },
        },
        orderBy: { id: "desc" },
        select: { action: true },
      });

      expect(audited?.action).toBe(EXPENSE_AUDIT_ACTIONS.counterpass);
    });
  },
);
