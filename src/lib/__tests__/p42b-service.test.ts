import "dotenv/config";

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import { listCustomerDebts } from "@/server/customers/service";
import { listDebtReminders } from "@/server/customers/whatsapp-reminder";

/**
 * Le moteur i18n de `next-intl` n'est pas disponible hors requête Next : le
 * test fournit les **vrais catalogues** — les modèles de relance testés sont
 * donc bien ceux de l'application.
 */
vi.mock("next-intl/server", async () => {
  const { messageCatalogs } = await import("@/i18n/messages");

  return {
    getMessages: ({
      locale,
    }: {
      readonly locale: string;
    }): Promise<unknown> => {
      const catalogs = messageCatalogs as unknown as Record<string, unknown>;

      return Promise.resolve(catalogs[locale === "en" ? "en" : "fr"]);
    },
  };
});

/**
 * Tests du **service serveur** de la relance WhatsApp — sous-lot `P4.2b`
 * (`FCT-705`, `§13.2`, `RG-018`, `RG-029`, `I18N-03`, `I18N-04`, `CTX-04`,
 * `SEC-01`, `CDC v2.23`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * `§14` du CDC. Les **fixtures** portent des identifiants dédiés
 * (`690000091`…`690000093`) : nul autre test ne les utilise.
 *
 * ## Ce que le test prouve
 *
 * La relance est composée **au rendu**, côté serveur (`C1`) : le service
 * reçoit les dettes **lues par le serveur** et produit, pour chacune, le
 * message et le lien `wa.me`.
 *
 * - (a) la relance est composée dans la **langue du client**, quelle que soit
 *   la langue de l'interface (`D3`, `I18N-03`) ;
 * - (b) le lien est un lien `wa.me` **E.164 sans `+`**, portant le message ;
 * - (c) le déclencheur « Rappel » / « Urgent » suit `RG-018` ;
 * - (d) la phrase du téléphone est **omise** quand le téléphone de la boutique
 *   est absent ou masqué (`D8`) ;
 * - (e) une dette dont le client n'a pas de téléphone exploitable ne produit
 *   **aucune** relance (`D9`) ;
 * - (f) la composition n'écrit **rien** : ni ligne, ni entrée d'audit (`D12`).
 */

/** Préfixe des noms de fixture : il permet de nettoyer sans ambiguïté. */
const MARKER = "Preuve P4.2b";

/** Téléphone canonique du client francophone. */
const FR_PHONE = "690000091";

/** Téléphone canonique du client anglophone. */
const EN_PHONE = "690000092";

/** Téléphone **illisible** du client sans numéro exploitable. */
const INVALID_PHONE = "000000093";

/** Date de référence de la preuve (jour d'affaires). */
const TODAY = "2026-06-01";

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = " ";

/** Identifiant du client francophone. */
let frCustomerId = "";

/** Identifiant du client anglophone. */
let enCustomerId = "";

/** Identifiant du client dont le téléphone est illisible. */
let invalidCustomerId = "";

/** Identifiant de la dette francophone (rappel). */
let frDebtId = "";

/** Identifiant de la dette anglophone (urgente). */
let enDebtId = "";

/** Identifiant de la dette du client au téléphone illisible. */
let invalidDebtId = "";

/** Téléphone de la boutique **avant** la preuve (restitué à la fin). */
let shopPhoneBefore = "";

/** Téléphone de la boutique **masqué** — l'état vérifié par le cas (d). */
const MASKED_SHOP_PHONE = "6XX XXX XXX";

/**
 * Crée une dette de fixture.
 *
 * @param customerId Client débiteur.
 * @param total Montant total de la dette.
 * @param dueDate Échéance.
 * @param status Statut persistant de la dette.
 * @returns L'identifiant de la dette créée.
 */
async function createDebt(
  customerId: string,
  total: string,
  dueDate: string,
  status: "PENDING" | "PARTIAL" | "PAID",
): Promise<string> {
  const debt = await prisma.debt.create({
    data: {
      customerId,
      totalAmount: new Prisma.Decimal(total),
      paidAmount: new Prisma.Decimal(status === "PARTIAL" ? "1500.00" : "0.00"),
      dueDate: new Date(`${dueDate}T12:00:00.000Z`),
      status,
    },
    select: { id: true },
  });

  return debt.id;
}

describe("service — composition serveur de la relance WhatsApp (P4.2b)", () => {
  beforeAll(async () => {
    const settings = await prisma.shopSettings.findFirst({
      select: { shopPhone: true },
    });

    shopPhoneBefore = settings?.shopPhone ?? "";

    /*
     * Le téléphone de la boutique est **masqué** pendant la preuve : c'est
     * l'état que le cas (d) vérifie — la phrase de contact doit être omise
     * quand le téléphone est masqué (`D8`).
     *
     * La fixture **impose** cet état au lieu de le lire dans le seed : le
     * test reste ainsi valable quel que soit le téléphone amorcé en base.
     */
    await prisma.shopSettings.updateMany({
      data: { shopPhone: MASKED_SHOP_PHONE },
    });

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
     * l'interface de saisie l'aurait refusé (`FCT-701`) — la relance doit
     * pourtant se comporter correctement face à une donnée héritée.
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

    /* Dette francophone : échéance future → « Rappel ». */
    frDebtId = await createDebt(frCustomerId, "8500.00", "2026-06-20", "PENDING");

    /* Dette anglophone : échue depuis 40 jours → « Urgent ». */
    enDebtId = await createDebt(enCustomerId, "5500.00", "2026-04-22", "PARTIAL");

    /* Dette du client au téléphone illisible. */
    invalidDebtId = await createDebt(
      invalidCustomerId,
      "2000.00",
      "2026-06-20",
      "PENDING",
    );
  });

  afterAll(async () => {
    await prisma.debt.deleteMany({
      where: { customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] } },
    });
    await prisma.customer.deleteMany({
      where: { name: { contains: MARKER } },
    });

    /* Le téléphone de la boutique est **restitué** tel qu'il était. */
    await prisma.shopSettings.updateMany({
      data: { shopPhone: shopPhoneBefore },
    });

    await prisma.$disconnect();
  });

  it("(a) compose la relance dans la langue du client, pas dans celle de l'interface", async () => {
    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const reminders = await listDebtReminders(carnet.debts);

    const fr = reminders[frDebtId];
    const en = reminders[enDebtId];

    expect(fr).toBeDefined();
    expect(en).toBeDefined();

    if (fr === undefined || en === undefined) {
      throw new Error("relance non composée");
    }

    expect(fr.lang).toBe("FR");
    expect(en.lang).toBe("EN");

    // Le message francophone est en français…
    expect(fr.message).toContain("Bonjour Awa,");
    expect(fr.message).toContain("Nous vous rappelons que votre solde de");
    expect(fr.message).not.toContain("Dear");

    // …et le message anglophone est en anglais, dans la même application.
    expect(en.message).toContain("Dear Jean,");
    expect(en.message).toContain(
      "Unless we are mistaken, your balance of",
    );
    expect(en.message).not.toContain("Bonjour");

    // Les deux liens diffèrent : la langue du client est bien prise en compte.
    expect(fr.link).not.toBe(en.link);
  });

  it("(b) renvoie un lien wa.me E.164 sans « + », portant le message", async () => {
    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const reminders = await listDebtReminders(carnet.debts);
    const reminder = reminders[frDebtId];

    expect(reminder).toBeDefined();

    if (reminder === undefined) {
      throw new Error("relance non composée");
    }

    expect(
      reminder.link.startsWith(`https://wa.me/237${FR_PHONE}?text=`),
    ).toBe(true);
    expect(reminder.link).not.toContain("+237");
    expect(reminder.link).not.toContain(" ");

    const encoded = reminder.link.split("?text=")[1] ?? "";

    expect(decodeURIComponent(encoded)).toBe(reminder.message);

    // Le montant est celui de la dette, **sans devise** dans la substitution.
    expect(reminder.message).toContain(`8${NBSP}500 FCFA`);
  });

  it("(c) déclenche « Rappel » sous 30 jours et « Urgent » au-delà (RG-018)", async () => {
    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const reminders = await listDebtReminders(carnet.debts);

    const reminder = reminders[frDebtId];
    const urgent = reminders[enDebtId];

    expect(reminder?.kind).toBe("reminder");
    expect(urgent?.kind).toBe("urgent");

    // La date d'échéance est celle de la dette, au format de la langue.
    expect(reminder?.message).toContain("20/06/2026");
    expect(urgent?.message).toContain("2026-04-22");
  });

  it("(d) omet la phrase du téléphone quand celui de la boutique est masqué (D8)", async () => {
    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const reminders = await listDebtReminders(carnet.debts);
    const reminder = reminders[enDebtId];

    expect(reminder).toBeDefined();

    if (reminder === undefined) {
      throw new Error("relance non composée");
    }

    // Le seed porte le repère masqué `6XX XXX XXX` : la phrase est omise.
    expect(reminder.message).not.toContain("Please contact us on");
    expect(reminder.message).not.toContain("6XX XXX XXX");

    // Le lien reste valide : c'est le **message** qui s'allège.
    expect(reminder.link).toContain(`https://wa.me/237${EN_PHONE}`);
  });

  it("(e) ne compose aucune relance pour un client au téléphone illisible (D9)", async () => {
    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });
    const reminders = await listDebtReminders(carnet.debts);

    // La dette est **visible** dans le carnet…
    expect(
      carnet.debts.some((debt) => debt.id === invalidDebtId),
    ).toBe(true);

    // …mais elle ne produit **aucune** relance : ce qui n'est pas applicable
    // n'est pas rendu (`AD-08`).
    expect(reminders[invalidDebtId]).toBeUndefined();
  });

  it("(f) n'écrit rien : ni ligne, ni entrée d'audit (D12, SEC-01)", async () => {
    const before = {
      debts: await prisma.debt.count({
        where: { customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] } },
      }),
      customers: await prisma.customer.count({
        where: { name: { contains: MARKER } },
      }),
      audits: await prisma.auditLog.count(),
    };

    const carnet = await listCustomerDebts({ sort: "dueDate", today: TODAY });

    await listDebtReminders(carnet.debts);
    await listDebtReminders(carnet.debts);

    const after = {
      debts: await prisma.debt.count({
        where: { customerId: { in: [frCustomerId, enCustomerId, invalidCustomerId] } },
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
});
