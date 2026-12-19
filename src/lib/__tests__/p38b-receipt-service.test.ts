import "dotenv/config";

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tests du **service** du reçu de vente — sous-lot `P3.8b` (`FCT-407`,
 * `I18N-03`, `RG-029`, `§13.1`, `§13.2`, `B8`, `B10`, `B12`, `B13`).
 *
 * ## Le test s'exécute dans un **schéma PostgreSQL isolé**
 *
 * Les fichiers de test s'exécutent sur la même base de développement, et
 * plusieurs d'entre eux comparent des **comptages globaux** : la preuve
 * écrit ici une vente, une dette et des points de fidélité. Le schéma
 * isolé (`p38b_isolated`) reçoit donc **uniquement** les données de ce
 * test, et la base de développement reste dans l'état du seed du §14.
 *
 * ## Le reçu est **relu en base** (`B10`)
 *
 * La vente est réellement encaissée (transaction unique de `P3.8a`), puis le
 * reçu est relu par le service. Le texte produit est comparé **octet pour
 * octet** au modèle `TEMPLATE_RECU.md`, dont seuls le **numéro de reçu** et
 * la **date de vente** sont remplacés par les valeurs réelles.
 *
 * ### La comparaison est **sans aucune tolérance**
 *
 * L'amendement `CDC v2.17` a aligné le format de référence sur `RG-029` : les
 * 9 séparateurs de milliers du modèle sont des **espaces insécables**
 * (`U+00A0`), comme ceux du reçu produit. La comparaison est donc
 * **directe** — aucun repli, aucune exception.
 */

/**
 * Client Prisma du schéma isolé et URL de connexion correspondante.
 */
const { testDatabaseUrl } = vi.hoisted(() => {
  const base = new URL(
    process.env["DATABASE_URL"] ??
      "postgresql://kwame:kwame_dev_2026@127.0.0.1:5432/kwame?schema=public",
  );

  base.searchParams.set("schema", "p38b_isolated");

  return { testDatabaseUrl: base.toString() };
});

/**
 * Le client du schéma isolé **remplace** le client partagé pour ce fichier.
 */
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");

  return {
    prisma: new PrismaClient({ datasourceUrl: testDatabaseUrl }),
  };
});

/**
 * Le moteur i18n de `next-intl` n'est pas disponible hors requête Next :
 * le test fournit un traducteur **buildé sur les vrais catalogues** — les
 * libellés testés sont donc bien ceux de l'application.
 */
vi.mock("next-intl/server", async () => {
  const { messageCatalogs } = await import("@/i18n/messages");

  return {
    getTranslations: ({
      locale,
      namespace,
    }: {
      readonly locale: string;
      readonly namespace: string;
    }) => {
      const catalog = messageCatalogs[
        locale === "en" ? "en" : "fr"
      ] as unknown as Record<string, unknown>;

      return (key: string, values?: Record<string, string>): string => {
        let node: unknown = catalog;
        let message = "";

        for (const part of [namespace, ...key.split(".")]) {
          node = (node as Record<string, unknown>)[part];
        }

        message = String(node);

        for (const [name, replacement] of Object.entries(values ?? {})) {
          message = message.replaceAll(`{${name}}`, replacement);
        }

        return message;
      };
    },
  };
});

/**
 * La lecture des cookies n'a pas lieu ici : la locale est toujours
 * imposée par le test.
 *
 * `cookies()` est **asynchrone** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : le mock renvoie une **Promesse**, comme l'API réelle.
 */
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

const { prisma: testClient } = await import("@/lib/db");
const { validatePosSale } = await import("@/server/sales/sale-service");
const { readPosReceipt } = await import("@/server/sales/receipt");
const { formatReceiptDateTime } = await import("@/lib/pos-receipt");

/** Type de la vente transmise au service. */
type ValidateSaleInput = Parameters<typeof validatePosSale>[1];

/** Modèle de référence du reçu — `TEMPLATE_RECU.md`. */
const TEMPLATE_PATH = resolve(process.cwd(), "TEMPLATE_RECU.md");

/** Séparateur de milliers du reçu (espace insécable) — `RG-029`. */
const NBSP = "\u00A0";

/** Taille **attendue** du reçu relu en base, en octets UTF-8. */
const RECEIPT_BYTES = 783;

/** Nom de la boutique du test — identique à celui du modèle. */
const SHOP_NAME = "KWAMÉ POS SUPER-APP";

/** Quartier de la boutique du test — identique à celui du modèle. */
const SHOP_AREA = "[Quartier]";

/** Téléphone de la boutique du test — identique à celui du modèle. */
const SHOP_PHONE = "[6XX XXX XXX]";

/** Nom du caissier du test — identique à celui du modèle. */
const CASHIER_NAME = "Marie";

/** Seuil de bascule du prix de gros, en milli-unités. */
const LAIT_WHOLESALE_MIN_QTY_MILLI = 10_000;

/** Remise globale du ticket, en centimes (400 FCFA). */
const TICKET_DISCOUNT_CENTS = 40_000;

/** Espèces reçues, en centimes (15 000 FCFA). */
const CASH_TENDERED_CENTS = 1_500_000;

/** Points de fidélité du client **avant** la vente. */
const LOYALTY_BEFORE = 36;

/** Identifiant de la caisse créée par le test. */
let registerId = "";

/** Identifiant du shift ouvert créé par le test. */
let shiftId = "";

/** Identifiant du produit « Riz Dinor 5kg ». */
let rizId = "";

/** Identifiant du produit « Huile 1L ». */
let huileId = "";

/** Identifiant du produit « Lait Nido ». */
let laitId = "";

/** Identifiant du client anglophone de la vente. */
let customerId = "";

/** Identifiant de la vente du modèle (`TEMPLATE_RECU.md`). */
let modelSaleId = "";

/**
 * Garantit que le schéma isolé porte **exactement** les migrations du
 * projet.
 */
async function ensureIsolatedSchema(): Promise<void> {
  const migrationsDirectory = resolve(process.cwd(), "prisma/migrations");
  const expected = readdirSync(migrationsDirectory, {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory()).length;

  let applied = 0;

  try {
    const rows = await testClient.$queryRaw<readonly { readonly count: bigint }[]>(
      Prisma.sql`SELECT count(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
    );

    applied = Number(rows[0]?.count ?? 0);
  } catch {
    applied = 0;
  }

  if (applied > 0 && applied >= expected) {
    return;
  }

  execFileSync(
    resolve(process.cwd(), "node_modules/.bin/prisma"),
    ["migrate", "deploy"],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testDatabaseUrl },
      stdio: "ignore",
    },
  );
}

/**
 * Construit la vente du modèle — le ticket de `TEMPLATE_RECU.md`.
 *
 * @param customerId_ Client associé à la vente.
 * @returns La vente transmise au service.
 */
function modelSale(customerId_: string): ValidateSaleInput {
  return {
    shiftId,
    sourceTicketId: null,
    customerId: customerId_,
    lines: [
      {
        productId: rizId,
        quantityMilli: 2_000,
        discountCents: 0,
        note: "",
        detailPriceAuthorization: null,
      },
      {
        productId: huileId,
        quantityMilli: 1_000,
        discountCents: 0,
        note: "",
        detailPriceAuthorization: null,
      },
      {
        productId: laitId,
        quantityMilli: LAIT_WHOLESALE_MIN_QTY_MILLI,
        discountCents: 0,
        note: "",
        detailPriceAuthorization: null,
      },
    ],
    ticketDiscountCents: TICKET_DISCOUNT_CENTS,
    entries: [{ method: "CASH", amountCents: CASH_TENDERED_CENTS }],
    credit: null,
    managerAuthorizations: [],
  };
}

describe("reçu de vente — service (P3.8b)", () => {
  beforeAll(async () => {
    await ensureIsolatedSchema();

    await testClient.auditLog.deleteMany({});
    await testClient.stockMovement.deleteMany({});
    await testClient.paymentDetail.deleteMany({});
    await testClient.debt.deleteMany({});
    await testClient.saleItem.deleteMany({});
    await testClient.sale.deleteMany({});
    await testClient.shift.deleteMany({});
    await testClient.register.deleteMany({});
    await testClient.customer.deleteMany({});
    await testClient.product.deleteMany({});
    await testClient.category.deleteMany({});
    await testClient.shopSettings.deleteMany({});
    await testClient.user.deleteMany({});

    const category = await testClient.category.create({
      data: { nameFr: "Preuve P3.8b", nameEn: "Proof P3.8b" },
      select: { id: true },
    });

    const cashier = await testClient.user.create({
      data: {
        name: CASHIER_NAME,
        email: "p38b-cashier@example.test",
        pinCode: bcrypt.hashSync("2222", 10),
        role: "CASHIER",
      },
      select: { id: true },
    });

    await testClient.shopSettings.create({
      data: {
        id: "shop-default",
        shopName: SHOP_NAME,
        shopArea: SHOP_AREA,
        shopPhone: SHOP_PHONE,
        loyaltyPointValue: 1000,
      },
      select: { id: true },
    });

    const register = await testClient.register.create({
      data: { name: "Caisse de test P3.8b", isOpen: true },
      select: { id: true },
    });

    registerId = register.id;

    const shift = await testClient.shift.create({
      data: {
        registerId,
        cashierId: cashier.id,
        startingCash: new Prisma.Decimal("10000.00"),
      },
      select: { id: true },
    });

    shiftId = shift.id;

    const riz = await testClient.product.create({
      data: {
        name: "Riz Dinor 5kg",
        barcode: "6999900001001",
        categoryId: category.id,
        unit: "sac",
        costPrice: new Prisma.Decimal("3200.00"),
        sellPrice: new Prisma.Decimal("3800.00"),
        currentStock: 20,
      },
      select: { id: true },
    });

    rizId = riz.id;

    const huile = await testClient.product.create({
      data: {
        name: "Huile 1L",
        barcode: "6999900001002",
        categoryId: category.id,
        unit: "L",
        costPrice: new Prisma.Decimal("950.00"),
        sellPrice: new Prisma.Decimal("1100.00"),
        currentStock: 20,
      },
      select: { id: true },
    });

    huileId = huile.id;

    const lait = await testClient.product.create({
      data: {
        name: "Lait Nido",
        barcode: "6999900001003",
        categoryId: category.id,
        unit: "boîte",
        costPrice: new Prisma.Decimal("290.00"),
        sellPrice: new Prisma.Decimal("350.00"),
        wholesalePrice: new Prisma.Decimal("320.00"),
        wholesaleMinQty: 10,
        currentStock: 40,
      },
      select: { id: true },
    });

    laitId = lait.id;

    const customer = await testClient.customer.create({
      data: {
        name: "Client de test P3.8b",
        phone: "690000038",
        preferredLang: "FR",
        creditLimit: new Prisma.Decimal("100000.00"),
        loyaltyPoints: LOYALTY_BEFORE,
      },
      select: { id: true },
    });

    customerId = customer.id;
  });

  afterAll(async () => {
    await testClient.$disconnect();
  });

  it("(a) relit la vente en base et rend le reçu du modèle (B10)", async () => {
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    const validation = await validatePosSale(actor, modelSale(customerId));

    expect(validation.ok).toBe(true);

    if (!validation.ok) {
      return;
    }

    modelSaleId = validation.data.saleId;

    const receipt = await readPosReceipt(validation.data.saleId, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    /*
     * Le modèle est la **source unique** du format : le reçu produit lui est
     * identique, sauf le **numéro de reçu** et la **date de vente** — qui ne
     * peuvent pas être ceux du modèle.
     */
    const template = readFileSync(TEMPLATE_PATH, "utf8").replace(/\n$/, "");
    const expected = template
      .replace("REC-20250601-0042", validation.data.invoiceNo)
      .replace(
        "01/06/2025 18:34",
        formatReceiptDateTime(new Date(validation.data.soldAt)),
      );

    expect(receipt.text).toBe(expected);

    // La taille **attendue** du reçu est figée : toute dérive est visible.
    expect(Buffer.byteLength(receipt.text, "utf8")).toBe(RECEIPT_BYTES);

    // La vente est bien celle du modèle : 11 900 − 400 = 11 500.
    expect(validation.data.subTotal).toBe("11900.00");
    expect(validation.data.discountAmount).toBe("400.00");
    expect(validation.data.totalAmount).toBe("11500.00");
    expect(validation.data.loyaltyPointsEarned).toBe(11);
  });

  it("(b) rend un reçu **identique** à la réimpression (B10)", async () => {
    const sale = await testClient.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true },
    });

    const first = await readPosReceipt(sale.id, "fr");
    const second = await readPosReceipt(sale.id, "fr");

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();

    if (first === null || second === null) {
      return;
    }

    expect(second.text).toBe(first.text);
    expect(second.escPosBase64).toBe(first.escPosBase64);
    expect(second.whatsappUrl).toBe(first.whatsappUrl);
  });

  it("(c) sert le flux ESC/POS et le lien WhatsApp du client (B11, B12)", async () => {
    const sale = await testClient.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true, invoiceNo: true },
    });

    const receipt = await readPosReceipt(sale.id, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    // Le flux ESC/POS est bien dérivé du texte du reçu.
    const bytes = Buffer.from(receipt.escPosBase64, "base64");

    expect(receipt.escPosByteLength).toBe(bytes.byteLength);
    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    expect(bytes[bytes.byteLength - 3]).toBe(0x1d);
    expect(bytes[bytes.byteLength - 2]).toBe(0x56);
    expect(bytes[bytes.byteLength - 1]).toBe(0x42);
    // Chaque ligne du reçu est présente dans le flux, entre les commandes.
    const decoded = bytes.toString("utf8");

    for (const line of receipt.text.split("\n")) {
      expect(decoded).toContain(line);
    }

    // Le lien WhatsApp porte le numéro du **client**, en format international.
    expect(receipt.whatsappUrl).not.toBeNull();
    expect(receipt.whatsappUrl?.startsWith("https://wa.me/237690000038?text=")).toBe(
      true,
    );
    expect(receipt.whatsappMessage).toBe(receipt.text);
  });

  it("(d) écrit le message WhatsApp dans la langue du client (B12)", async () => {
    const customer = await testClient.customer.update({
      where: { id: customerId },
      data: { preferredLang: "EN" },
      select: { id: true },
    });

    const sale = await testClient.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true },
    });

    const receipt = await readPosReceipt(sale.id, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    // Le **reçu imprimé** reste dans la langue de la session…
    expect(receipt.text).toContain("Sous-total");
    expect(receipt.text).toContain("Caissier");

    // …et le **message WhatsApp** dans celle du client.
    expect(receipt.whatsappMessage).toContain("Subtotal");
    expect(receipt.whatsappMessage).toContain("Cashier");
    expect(receipt.whatsappMessage).not.toBe(receipt.text);

    await testClient.customer.update({
      where: { id: customer.id },
      data: { preferredLang: "FR" },
      select: { id: true },
    });
  });

  it("(e) n'ouvre aucun lien WhatsApp sans numéro exploitable (B12)", async () => {
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    // Une vente **sans client** : le numéro de la boutique fait alors foi.
    const validation = await validatePosSale(
      actor,
      modelSale(customerId).customerId === null
        ? modelSale(customerId)
        : { ...modelSale(customerId), customerId: null },
    );

    expect(validation.ok).toBe(true);

    if (!validation.ok) {
      return;
    }

    const settings = await testClient.shopSettings.update({
      where: { id: "shop-default" },
      data: { shopPhone: null },
      select: { id: true },
    });

    const receipt = await readPosReceipt(validation.data.saleId, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    // Sans client **et** sans téléphone de boutique : aucun lien.
    expect(receipt.whatsappUrl).toBeNull();
    expect(receipt.whatsappMessage).not.toBeNull();

    await testClient.shopSettings.update({
      where: { id: settings.id },
      data: { shopPhone: SHOP_PHONE },
      select: { id: true },
    });
  });

  it("(f) ne renvoie aucun reçu pour une vente inexistante ou suspendue (B10)", async () => {
    const missing = await readPosReceipt("sale-inexistante-p38b", "fr");

    expect(missing).toBeNull();

    const suspended = await testClient.sale.create({
      data: {
        invoiceNo: "SUSP-20250101-0001",
        registerId,
        shiftId,
        cashierId: (await testClient.user.findFirstOrThrow()).id,
        status: "OPEN",
        subTotal: new Prisma.Decimal("1000.00"),
        totalAmount: new Prisma.Decimal("1000.00"),
      },
      select: { id: true },
    });

    expect(await readPosReceipt(suspended.id, "fr")).toBeNull();
  });

  it("(g) sert le reçu en 48 colonnes (80 mm), structure inchangée (B9)", async () => {
    const sale = await testClient.sale.findFirstOrThrow({
      where: { shiftId },
      select: { id: true },
    });

    const receipt = await readPosReceipt(sale.id, "fr", 48);

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    expect(receipt.width).toBe(48);

    const lines = receipt.text.split("\n");

    // La structure est **inchangée** : seules les largeurs changent.
    expect(lines).toHaveLength(19);
    expect(lines[0]).toBe("=".repeat(48));
    expect(lines[6]).toBe("-".repeat(48));
    expect(lines[18]).toBe("=".repeat(48));

    // Les lignes de points de conduite occupent **toute** la largeur.
    expect(lines[7]?.length).toBe(48);
    expect(lines[11]?.length).toBe(48);
    expect(lines[13]?.length).toBe(48);

    // Les montants sont **identiques** : seule la mise en page change.
    expect(receipt.text).toContain(`11${NBSP}900 FCFA`);
    expect(receipt.text).toContain(`11${NBSP}500 FCFA`);
  });

  it("(h) marque les lignes créditées sur la part RÉELLE de chaque ligne (B5)", async () => {
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    /*
     * La première ligne porte une remise de ligne de **10 %** (760 FCFA,
     * seuil inclusif de `RG-009`) : son montant **brut** est de 7 600, mais
     * sa part **réelle** dans le total n'est que de 6 840.
     *
     * Le crédit de 7 000 ne peut donc pas être absorbé par la seule première
     * ligne : il déborde sur la seconde, qui porte elle aussi le marqueur
     * « crédit ». Une répartition fondée sur le montant **brut** aurait
     * marqué la seule première ligne.
     */
    const validation = await validatePosSale(actor, {
      shiftId,
      sourceTicketId: null,
      customerId,
      lines: [
        {
          productId: rizId,
          quantityMilli: 2_000,
          discountCents: 76_000,
          note: "",
          detailPriceAuthorization: null,
        },
        {
          productId: huileId,
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
          detailPriceAuthorization: null,
        },
      ],
      ticketDiscountCents: 0,
      entries: [
        { method: "CREDIT", amountCents: 700_000 },
        { method: "CASH", amountCents: 94_000 },
      ],
      credit: { customerId, dueDate: "2099-12-31" },
      managerAuthorizations: [],
    });

    expect(validation.ok).toBe(true);

    if (!validation.ok) {
      return;
    }

    expect(validation.data.subTotal).toBe("8700.00");
    expect(validation.data.discountAmount).toBe("760.00");
    expect(validation.data.totalAmount).toBe("7940.00");

    const receipt = await readPosReceipt(validation.data.saleId, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    const lines = receipt.text.split("\n");

    // Les **deux** lignes sont créditées : le crédit déborde de la première.
    expect(lines[7]).toContain("(Crédit)");
    expect(lines[8]).toContain("(Crédit)");

    // Le plan de paiement énumère les modes dans l'ordre du plan.
    expect(lines[13]).toBe(
      `Paiement : Crédit 7${NBSP}000 | Cash 940`,
    );
  });

  it("(i) FIGE le solde de fidélité sur la vente : la réimpression est identique (CDC v2.18)", async () => {
    /*
     * ## L'invariant
     *
     * Le solde de fidélité affiché sur le reçu est un **fait constaté au
     * moment de la vente** : il est **figé** sur la vente (`CDC v2.18`). Une
     * réimpression, après une autre vente du même client, doit donc produire
     * **exactement** le même reçu — texte, flux ESC/POS et lien WhatsApp.
     *
     * Avant l'amendement, le solde était relu **en direct** chez le client :
     * la réimpression affichait alors un solde **différent** de celui du jour
     * de la vente.
     */
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    const first = await readPosReceipt(modelSaleId, "fr");

    expect(first).not.toBeNull();

    if (first === null) {
      return;
    }

    // Le solde figé est bien celui du **jour** de la vente.
    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: modelSaleId },
      select: {
        loyaltyPointsEarned: true,
        loyaltyPointsBalanceAfter: true,
      },
    });

    expect(sale.loyaltyPointsEarned).toBe(11);
    expect(sale.loyaltyPointsBalanceAfter).toBe(LOYALTY_BEFORE + 11);
    expect(first.text).toContain("Points fidélité : +11 (Total : 47)");

    /*
     * Une **seconde** vente du même client : le solde **courant** change,
     * le solde **figé** de la première vente, non.
     */
    const second = await validatePosSale(actor, {
      shiftId,
      sourceTicketId: null,
      customerId,
      lines: [
        {
          productId: huileId,
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
          detailPriceAuthorization: null,
        },
      ],
      ticketDiscountCents: 0,
      entries: [{ method: "CASH", amountCents: 110_000 }],
      credit: null,
      managerAuthorizations: [],
    });

    expect(second.ok).toBe(true);

    if (!second.ok) {
      return;
    }

    expect(second.data.loyaltyPointsEarned).toBe(1);
    expect(second.data.loyaltyPointsBalanceAfter).toBe(LOYALTY_BEFORE + 12);

    // Le solde **courant** du client a bien bougé.
    const customer = await testClient.customer.findUniqueOrThrow({
      where: { id: customerId },
      select: { loyaltyPoints: true },
    });

    expect(customer.loyaltyPoints).toBe(LOYALTY_BEFORE + 12);

    /*
     * La **réimpression** du reçu de la première vente est **strictement**
     * identique : texte, flux ESC/POS et lien WhatsApp.
     */
    const reprint = await readPosReceipt(modelSaleId, "fr");

    expect(reprint).not.toBeNull();

    if (reprint === null) {
      return;
    }

    expect(reprint.text).toBe(first.text);
    expect(reprint.escPosBase64).toBe(first.escPosBase64);
    expect(reprint.escPosByteLength).toBe(first.escPosByteLength);
    expect(reprint.whatsappUrl).toBe(first.whatsappUrl);
    expect(reprint.whatsappMessage).toBe(first.whatsappMessage);

    // Le solde du jour de la vente est **inchangé** sur la réimpression.
    expect(reprint.text).toContain("(Total : 47)");
    expect(reprint.text).not.toContain("(Total : 48)");
  });

  it("(j) ne fige AUCUN solde sur une vente sans client (CDC v2.18)", async () => {
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    const validation = await validatePosSale(actor, {
      ...modelSale(customerId),
      customerId: null,
    });

    expect(validation.ok).toBe(true);

    if (!validation.ok) {
      return;
    }

    // Sans client, la vente ne produit **aucun** point.
    expect(validation.data.loyaltyPointsEarned).toBe(0);
    expect(validation.data.loyaltyPointsBalanceAfter).toBeNull();

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: validation.data.saleId },
      select: { customerId: true, loyaltyPointsBalanceAfter: true },
    });

    expect(sale.customerId).toBeNull();
    expect(sale.loyaltyPointsBalanceAfter).toBeNull();

    const receipt = await readPosReceipt(validation.data.saleId, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    // Aucune ligne de fidélité : la vente n'a produit aucun point.
    expect(receipt.text).not.toContain("Points fidélité");
    expect(receipt.text.split("\n")).toHaveLength(18);
  });

  it("(k) ne fige AUCUN solde sur une vente 100 % créditée (CDC v2.18, FCT-702)", async () => {
    /*
     * Le crédit n'est pas un paiement : il ne produit **aucun** point de
     * fidélité (`FCT-702`, `RG-019`). La ligne de fidélité n'est donc pas
     * imprimée, et le solde figé reste **nul**.
     */
    const actor = await testClient.user.findFirstOrThrow({
      where: { name: CASHIER_NAME },
      select: { id: true, name: true },
    });

    const validation = await validatePosSale(actor, {
      shiftId,
      sourceTicketId: null,
      customerId,
      lines: [
        {
          productId: huileId,
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
          detailPriceAuthorization: null,
        },
      ],
      ticketDiscountCents: 0,
      entries: [{ method: "CREDIT", amountCents: 110_000 }],
      credit: { customerId, dueDate: "2099-12-31" },
      managerAuthorizations: [],
    });

    expect(validation.ok).toBe(true);

    if (!validation.ok) {
      return;
    }

    expect(validation.data.loyaltyPointsEarned).toBe(0);
    expect(validation.data.loyaltyPointsBalanceAfter).toBeNull();

    const sale = await testClient.sale.findUniqueOrThrow({
      where: { id: validation.data.saleId },
      select: { loyaltyPointsBalanceAfter: true },
    });

    expect(sale.loyaltyPointsBalanceAfter).toBeNull();

    const receipt = await readPosReceipt(validation.data.saleId, "fr");

    expect(receipt).not.toBeNull();

    if (receipt === null) {
      return;
    }

    // Aucune ligne de fidélité sur le reçu.
    expect(receipt.text).not.toContain("Points fidélité");
    /*
     * Le reçu porte **une seule** ligne d'article (contre trois dans le
     * modèle) et **aucune** ligne de fidélité : 16 lignes.
     */
    expect(receipt.text.split("\n")).toHaveLength(16);
  });
});
