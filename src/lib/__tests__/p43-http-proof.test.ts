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
 * Preuve d'exécution **HTTP** du sous-lot `P4.3` — `FCT-801`, `FCT-802`,
 * `RG-026`, `RG-027`, `RG-028`, `RG-030`, `RG-029`, `I18N-03`, `I18N-04`,
 * `SEC-01`, `NFR-03`, `NFR-06`.
 *
 * Le test interroge l'**application réellement servie** (build de production,
 * `npm run start`) et prouve donc :
 *
 * - (a) le tableau de bord affiche la **marge brute 1 650** et la **marge
 *   nette 1 250** de la vente témoin du §14.8 (`AC-12`) ;
 * - (b) une **perte** est déduite du **bénéfice net** (`RG-028`) ;
 * - (c) le **seuil de rentabilité** est affiché (`RG-027`) ;
 * - (d) les dettes **clients** et **fournisseurs** sont deux chiffres
 *   **distincts** (`RG-030`) ;
 * - (e) une dépense **saisie par le formulaire** apparaît dans les charges du
 *   mois **et** dans le seuil de rentabilité (`FCT-801`, `RG-027`) ;
 * - (f) le tableau de bord est **403** pour un profil sans `reports`, la
 *   saisie de dépense **403** pour un profil sans `management` (`FCT-116`) ;
 * - (g) la consultation du tableau de bord n'écrit **rien** : ni ligne, ni
 *   entrée d'audit (`D4`).
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P43_HTTP_PROOF=1` est positionnée.
 *
 * @example
 * P43_HTTP_PROOF=1 npx vitest run src/lib/__tests__/p43-http-proof.test.ts
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P43_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P43_HTTP_PROOF"] === "1";

/** Code PIN de l'ADMIN du seed. */
const ADMIN_PIN = "1234";

/** Code PIN du CASHIER du seed. */
const CASHIER_PIN = "2222";

/** Préfixe des noms de fixture. */
const MARKER = "Preuve HTTP P4.3";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = "\u00A0";

/** Titre de la dépense saisie par le formulaire (cas (e)). */
const EXPENSE_TITLE = `Loyer de preuve ${MARKER}`;

/** Montant de la dépense saisie par le formulaire (cas (e)). */
const EXPENSE_AMOUNT = 25_000;

/** Numéro de reçu de la vente témoin. */
const PAID_INVOICE = "REC-P43-HTTP-PAID-0001";

/** Motif du mouvement de perte de la preuve (cas (b)). */
const LOSS_REASON = `Péremption ${MARKER}`;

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
    callbackUrl: `${BASE_URL}/analytics`,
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
  const boundary = "----kwameproof0043";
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
 * Appelle la Server Action de saisie d'une dépense.
 *
 * @param session Session authentifiée.
 * @param fields Champs du formulaire.
 * @returns Le statut et le corps brut de la réponse.
 */
async function callExpenseAction(
  session: Session,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/admin/expenses`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": readActionId(
        "recordExpenseAction",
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

/** Total des dettes **clients** attendu (en centimes), calculé en base. */
let expectedCustomerCents = 0;

/** Total des dettes **fournisseurs** attendu (en centimes), calculé en base. */
let expectedSupplierCents = 0;

/** Charges **fixes** du mois attendues (en centimes), calculées en base. */
let expectedFixedCents = 0;

/** Total des charges du mois attendu (en centimes), calculé en base. */
let expectedExpensesCents = 0;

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

describe.skipIf(!enabled)(
  "dépenses et tableau de bord — preuve HTTP (P4.3)",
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
       *
       * La vente est datée du **jour** : elle entre dans les trois périodes
       * (jour, semaine, mois) affichées simultanément (`D15`).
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
       * Une **perte** valorisée au prix d'achat : 2 × 1 000 = **2 000 FCFA**
       * (`D8`). Elle est déduite du bénéfice net (`RG-028`).
       */
      await prisma.stockMovement.create({
        data: {
          productId: riz.id,
          type: "LOSS_EXPIRED",
          quantity: 2,
          unitCost: new Prisma.Decimal("1000.00"),
          reason: LOSS_REASON,
        },
      });

      /*
       * Les totaux attendus sont calculés **en base**, indépendamment du
       * module `analytics-money` : la preuve ne doit pas réutiliser la
       * fonction qu'elle vérifie.
       */
      const customerRows = await prisma.debt.findMany({
        select: { totalAmount: true, paidAmount: true, status: true },
      });

      expectedCustomerCents = customerRows.reduce(
        (total, row) =>
          row.status === "PAID"
            ? total
            : total + Math.max(0, cents(row.totalAmount) - cents(row.paidAmount)),
        0,
      );

      const supplierRows = await prisma.supplierDebt.findMany({
        select: { totalAmount: true, paidAmount: true },
      });

      expectedSupplierCents = supplierRows.reduce(
        (total, row) =>
          total + Math.max(0, cents(row.totalAmount) - cents(row.paidAmount)),
        0,
      );

      const fixedRows = await prisma.expense.findMany({
        select: { category: true, amount: true, date: true },
      });

      /*
       * Les charges du **mois civil** courant (bornes camerounaises) : c'est
       * la période sur laquelle le tableau de bord calcule le seuil et le
       * bénéfice net.
       */
      const today = cameroonBusinessDate();
      const monthStart = civilToInstant(`${today.slice(0, 7)}-01`);
      const monthEnd = civilToInstant(firstDayOfNextMonth(today));

      const monthRows = fixedRows.filter(
        (row) => row.date >= monthStart && row.date < monthEnd,
      );

      expectedFixedCents = monthRows.reduce(
        (total, row) =>
          row.category === "Loyer" ||
          row.category === "ENEO" ||
          row.category === "Camwater"
            ? total + cents(row.amount)
            : total,
        0,
      );

      expectedExpensesCents = monthRows.reduce(
        (total, row) => total + cents(row.amount),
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
      await prisma.stockMovement.deleteMany({
        where: { reason: LOSS_REASON },
      });
      await prisma.expense.deleteMany({
        where: { title: { contains: MARKER } },
      });

      /*
       * Le journal d'audit est **append-only** (`SEC-01`) : l'application ne
       * le modifie ni ne le supprime jamais. Un **test**, en revanche, doit
       * restituer la base à l'état qu'il a trouvé : l'entrée
       * `EXPENSE_RECORDED` produite par la preuve est donc retirée (convention
       * de nettoyage déjà suivie par les preuves des sous-lots antérieurs).
       */
      await prisma.auditLog.deleteMany({
        where: {
          action: EXPENSE_AUDIT_ACTIONS.record,
          details: { contains: MARKER },
        },
      });

      await prisma.shift.deleteMany({ where: { id: shiftId } });
      await prisma.register.deleteMany({ where: { id: registerId } });

      await prisma.$disconnect();
    });

    it("(a) affiche la marge brute 1 650 et la marge nette 1 250 (AC-12)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      // Chiffre d'affaires, marge brute et marge nette de la vente témoin.
      expect(text).toContain(`11${NBSP}500 FCFA`);
      expect(text).toContain(`1${NBSP}650 FCFA`);
      expect(text).toContain(`1${NBSP}250 FCFA`);

      // Les **termes** du calcul sont affichés : le gérant peut refaire
      // l'addition sur le ticket (`RG-026`).
      expect(text).toContain(`10${NBSP}250 FCFA`);
      expect(text).toContain(`400 FCFA`);
      expect(text).toContain("Marge brute");
      expect(text).toContain("Marge nette");

      /*
       * La marge nette est dite en « **chiffre d'affaires** » — et non en
       * « total encaissé » : une vente à crédit est un chiffre d'affaires
       * sans être encaissée (`D7`). La note le rappelle explicitement.
       */
      expect(text).toContain("Marge nette = chiffre d'affaires − coût de revient.");
      expect(text).toContain(
        "Le chiffre d'affaires inclut les ventes à crédit ; l'encaissement est suivi par la caisse et le Rapport Z.",
      );
    });

    it("(b) déduit les pertes du bénéfice net (RG-028)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      // La perte est valorisée au **prix d'achat** : 2 × 1 000 = 2 000.
      expect(text).toContain(`2${NBSP}000 FCFA`);
      expect(text).toContain("Pertes par cause");

      /*
       * Bénéfice net = marge nette − pertes − dépenses du mois
       *              = 1 250 − 2 000 − 40 500
       *              = **−41 250 FCFA**.
       */
      const netProfit = 1_250 - 2_000 - expectedExpensesCents / 100;

      expect(text).toContain(formatFCFA(netProfit.toFixed(2)));
    });

    it("(c) affiche le seuil de rentabilité (RG-027)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      expect(text).toContain("Seuil de rentabilité");

      /*
       * Seuil = charges fixes ÷ taux de marge brute
       *        = 40 500 ÷ (1 650 ÷ 11 500)
       *        = **282 272,73** → 282 273 FCFA (arrondi à l'unité, `RG-029`).
       */
      expect(text).toContain(expectedThreshold(expectedFixedCents));
      expect(text).toContain("Charges fixes");

      /*
       * La carte du seuil porte **aussi** le **total** des charges du mois :
       * le seuil ne retient que les charges fixes, mais le gérant doit voir
       * l'**ensemble** des charges supportées (`D9`, `RG-027`).
       */
      expect(text).toContain("Total des charges du mois");
      expect(text).toContain(
        formatFCFA((expectedExpensesCents / 100).toFixed(2)),
      );
      expect(text).toContain(
        "Ce seuil couvre les charges fixes ; les charges variables sont déduites du bénéfice net.",
      );
    });

    it("(d) affiche des dettes clients et fournisseurs distinctes (RG-030)", async () => {
      const admin = await login(ADMIN_PIN);
      const response = await admin.fetch(`${BASE_URL}/analytics`);

      expect(response.status).toBe(200);

      const text = decodeEntities(visibleText(await response.text()));

      const customerText = formatFCFA(
        (expectedCustomerCents / 100).toFixed(2),
      );
      const supplierText = formatFCFA(
        (expectedSupplierCents / 100).toFixed(2),
      );

      expect(text).toContain("Dettes clients");
      expect(text).toContain("Dettes fournisseurs");
      expect(text).toContain(customerText);
      expect(text).toContain(supplierText);

      // Les deux chiffres **ne sont pas** le même : les confondre fausserait
      // le total affiché au gérant.
      expect(expectedCustomerCents).not.toBe(expectedSupplierCents);
    });

    it("(e) fait apparaître une dépense saisie dans les charges et le seuil (FCT-801)", async () => {
      const admin = await login(ADMIN_PIN);

      const action = await callExpenseAction(admin, {
        title: EXPENSE_TITLE,
        category: "Loyer",
        amount: String(EXPENSE_AMOUNT),
        date: cameroonBusinessDate(),
        description: "Loyer saisi par la preuve HTTP",
      });

      expect(action.status).toBe(200);
      expect(action.body).toContain('"ok":true');

      // La dépense est **écrite** et **tracée** (`D5`).
      const written = await prisma.expense.findFirst({
        where: { title: EXPENSE_TITLE },
        select: { amount: true, category: true },
      });

      expect(written?.category).toBe("Loyer");
      expect(written?.amount.toFixed(2)).toBe(
        `${String(EXPENSE_AMOUNT)}.00`,
      );

      const audited = await prisma.auditLog.findFirst({
        where: {
          action: EXPENSE_AUDIT_ACTIONS.record,
          details: { contains: MARKER },
        },
        orderBy: { id: "desc" },
        select: { action: true },
      });

      expect(audited?.action).toBe(EXPENSE_AUDIT_ACTIONS.record);

      // La dépense est affichée dans le registre des charges.
      const ledger = await admin.fetch(`${BASE_URL}/admin/expenses`);

      expect(ledger.status).toBe(200);
      expect(decodeEntities(visibleText(await ledger.text()))).toContain(
        EXPENSE_TITLE,
      );

      // … et elle **entre dans le seuil** : les charges fixes du mois passent
      // de 40 500 à 65 500 FCFA.
      const dashboard = await admin.fetch(`${BASE_URL}/analytics`);

      expect(dashboard.status).toBe(200);

      const text = decodeEntities(visibleText(await dashboard.text()));

      expect(text).toContain(`65${NBSP}500 FCFA`);

      // Seuil = 65 500 ÷ (1 650 ÷ 11 500) = 456 515,15 → 456 515 FCFA.
      expect(text).toContain(
        expectedThreshold(expectedFixedCents + EXPENSE_AMOUNT * 100),
      );
    });

    it("(f) refuse le tableau de bord et la saisie aux profils non autorisés (FCT-116)", async () => {
      const cashier = await login(CASHIER_PIN);

      // Le `CASHIER` ne porte ni `reports` ni `management` (§14.4).
      const dashboard = await cashier.fetch(`${BASE_URL}/analytics`);

      expect(dashboard.status).toBe(403);

      /*
       * Le texte **visible** de la page de refus ne contient aucun agrégat :
       * le catalogue de messages (inliné dans la charge utile RSC) est écarté
       * par `visibleText`, sinon il masquerait le refus.
       */
      expect(visibleText(await dashboard.text())).not.toContain("Marge nette");

      const ledger = await cashier.fetch(`${BASE_URL}/admin/expenses`);

      expect(ledger.status).toBe(403);

      // La **Server Action** est refusée elle aussi : la permission est
      // revérifiée côté serveur, pas seulement dans l'interface (`D4`).
      const expensesBefore = await prisma.expense.count();

      const action = await callExpenseAction(cashier, {
        title: `Refus ${MARKER}`,
        category: "Loyer",
        amount: "1000",
        date: cameroonBusinessDate(),
        description: "",
      });

      expect(action.status).toBe(403);
      expect(await prisma.expense.count()).toBe(expensesBefore);
    });

    it("(g) n'écrit rien à la consultation du tableau de bord (D4)", async () => {
      const before = {
        sales: await prisma.sale.count(),
        saleItems: await prisma.saleItem.count(),
        expenses: await prisma.expense.count(),
        debts: await prisma.debt.count(),
        supplierDebts: await prisma.supplierDebt.count(),
        movements: await prisma.stockMovement.count(),
        audits: await prisma.auditLog.count(),
      };

      const admin = await login(ADMIN_PIN);

      await admin.fetch(`${BASE_URL}/analytics`);
      await admin.fetch(`${BASE_URL}/analytics`);

      const after = {
        sales: await prisma.sale.count(),
        saleItems: await prisma.saleItem.count(),
        expenses: await prisma.expense.count(),
        debts: await prisma.debt.count(),
        supplierDebts: await prisma.supplierDebt.count(),
        movements: await prisma.stockMovement.count(),
        audits: await prisma.auditLog.count(),
      };

      expect(after).toEqual(before);
    });
  },
);
