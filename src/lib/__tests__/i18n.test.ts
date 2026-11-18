import { describe, expect, it, vi } from "vitest";
import * as nextIntl from "next-intl";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  defaultLocale,
  isLocale,
  locales,
} from "@/i18n/config";
import { selectLocale } from "@/i18n/locale-action";
import { messageCatalogs, type MessageCatalog } from "@/i18n/messages";
import { normalizeLocale, resolveLocale } from "@/i18n/resolve";
import { readSessionLocale, setSessionLocaleProvider } from "@/i18n/session-locale";
import { categoryLabel, productDisplayName } from "@/lib/category";

/**
 * Valeur du cookie de langue observée par `resolveActiveLocale()` — le mock
 * de `next/headers` ci-dessous lit cette référence.
 */
const { cookieValueRef } = vi.hoisted(() => ({
  cookieValueRef: { current: null as string | null },
}));

vi.mock("next/headers", () => ({
  cookies: () => ({
    get: (name: string) =>
      name === LOCALE_COOKIE_NAME && cookieValueRef.current !== null
        ? { value: cookieValueRef.current }
        : undefined,
  }),
}));

const { resolveActiveLocale } = await import("@/i18n/active-locale");

/**
 * Tests unitaires du socle i18n — sous-lot P1.3 (`I18N-01`, `I18N-02`,
 * `I18N-03`, `I18N-04`).
 *
 * `useTranslations` (client) et `getTranslations` (serveur) partagent le même
 * moteur : `createTranslator` de `next-intl`, alimenté par les catalogues
 * `locales/fr.json` et `locales/en.json`. Les assertions ci-dessous
 * s'appuient donc sur ce moteur et sur ces catalogues — le rendu de bout en
 * bout (`getTranslations` dans un Server Component) est vérifié par le build
 * et par la preuve d'exécution (`next start` + requête HTTP).
 */

/** Extrait les chemins de clés (notation pointée) d'un catalogue de messages. */
function collectMessageKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }

  return Object.entries(value)
    .flatMap(([key, child]) =>
      collectMessageKeys(child, prefix === "" ? key : `${prefix}.${key}`),
    )
    .sort();
}

/** Extrait les noms de variables d'un message ICU (`{name}`). */
function collectMessageVariables(message: string): string[] {
  return [...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "");
}

/** Extrait les noms de balises d'un message ICU riche (`<name>`). */
function collectTags(message: string): string[] {
  return [...message.matchAll(/<(\w+)>/g)].map((match) => match[1] ?? "");
}

/** Traducteur non typé, utilisé pour parcourir dynamiquement les catalogues. */
type LooseTranslator = (
  key: string,
  values?: Record<string, string | ((chunks: unknown) => unknown)>,
) => string;

/**
 * Crée un traducteur pour une locale donnée, sur le modèle exact de
 * `useTranslations(namespace)` / `getTranslations(namespace)`.
 */
function translatorFor(
  locale: (typeof locales)[number],
  namespace?: keyof MessageCatalog,
): LooseTranslator {
  const { createTranslator } = nextIntl;

  const translator = createTranslator({
    locale,
    messages: messageCatalogs[locale],
    ...(namespace === undefined ? {} : { namespace }),
  });

  return translator as unknown as LooseTranslator;
}

describe("i18n — catalogues de messages (I18N-01)", () => {
  it("expose exactement les deux locales attendues, le français par défaut", () => {
    expect([...locales]).toEqual(["fr", "en"]);
    expect(defaultLocale).toBe("fr");
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });

  it("déclare des clés strictement identiques en français et en anglais", () => {
    expect(collectMessageKeys(enCatalog)).toEqual(collectMessageKeys(frCatalog));
  });

  it("ne contient aucune valeur vide", () => {
    const emptyPaths: string[] = [];

    const walk = (value: unknown, prefix: string): void => {
      if (typeof value === "string") {
        if (value.trim().length === 0) {
          emptyPaths.push(prefix);
        }
        return;
      }
      if (typeof value === "object" && value !== null) {
        for (const [key, child] of Object.entries(value)) {
          walk(child, prefix === "" ? key : `${prefix}.${key}`);
        }
      }
    };

    walk(frCatalog, "");
    walk(enCatalog, "");

    expect(emptyPaths).toEqual([]);
  });

  it("compile l'ensemble des messages des deux catalogues", () => {
    for (const locale of locales) {
      const catalog = messageCatalogs[locale];
      const translate = translatorFor(locale);

      for (const key of collectMessageKeys(catalog)) {
        const rawMessage = key
          .split(".")
          .reduce<unknown>(
            (node, part) =>
              typeof node === "object" && node !== null
                ? (node as Record<string, unknown>)[part]
                : undefined,
            catalog,
          );

        expect(typeof rawMessage).toBe("string");

        const values: Record<string, string | ((chunks: unknown) => unknown)> = {};
        for (const variable of collectMessageVariables(rawMessage as string)) {
          values[variable] = "valeur";
        }
        for (const tag of collectTags(rawMessage as string)) {
          values[tag] = (chunks: unknown) => chunks;
        }

        const rendered = translate(key, values);
        expect(rendered.length).toBeGreaterThan(0);
        expect(rendered).not.toContain("{");
      }
    }
  });
});

describe("i18n — couverture des domaines du CDC (I18N-03)", () => {
  const requiredNamespaces = [
    "common",
    "nav",
    "auth",
    "errors",
    "validations",
    "tables",
    "dashboards",
    "receipt",
    "whatsapp",
    "designSystem",
    "meta",
    "languageSwitcher",
  ] as const;

  it("déclare tous les namespaces exigés par le CDC", () => {
    for (const namespace of requiredNamespaces) {
      expect(Object.keys(frCatalog)).toContain(namespace);
      expect(Object.keys(enCatalog)).toContain(namespace);
    }
  });

  it("décline les tableaux de bord, les tables et les validations attendus", () => {
    for (const locale of locales) {
      const catalog = messageCatalogs[locale];

      for (const table of ["products", "sales", "stock", "customers", "debts", "shifts"]) {
        const tableKeys = collectMessageKeys(catalog).filter((key) =>
          key.startsWith(`tables.${table}.`),
        );
        expect(tableKeys.length).toBeGreaterThanOrEqual(5);
      }

      for (const dashboard of [
        "revenue",
        "netMargin",
        "lossesByCause",
        "breakEven",
        "debts",
      ]) {
        const dashboardKeys = collectMessageKeys(catalog).filter((key) =>
          key.startsWith(`dashboards.${dashboard}.`),
        );
        expect(dashboardKeys.length).toBeGreaterThanOrEqual(2);
      }

      const validationKeys = collectMessageKeys(catalog).filter((key) =>
        key.startsWith("validations."),
      );
      expect(validationKeys.length).toBeGreaterThanOrEqual(15);
    }
  });

  it("fournit les libellés de lignes du reçu imposés par le §13.1", () => {
    const receiptFr = translatorFor("fr", "receipt");
    const receiptEn = translatorFor("en", "receipt");

    expect(receiptFr("ticket")).toBe("Ticket");
    expect(receiptFr("date")).toBe("Date");
    expect(receiptFr("cashier")).toBe("Caissier");
    expect(receiptFr("subtotal")).toBe("Sous-total");
    expect(receiptFr("discount")).toBe("Remise");
    expect(receiptFr("total")).toBe("TOTAL");
    expect(receiptFr("payment")).toBe("Paiement");
    expect(receiptFr("change")).toBe("Rendu");
    expect(receiptFr("loyalty")).toBe("Points fidélité");

    expect(receiptEn("ticket")).toBe("Ticket");
    expect(receiptEn("date")).toBe("Date");
    expect(receiptEn("cashier")).toBe("Cashier");
    expect(receiptEn("subtotal")).toBe("Subtotal");
    expect(receiptEn("discount")).toBe("Discount");
    expect(receiptEn("total")).toBe("TOTAL");
    expect(receiptEn("payment")).toBe("Payment");
    expect(receiptEn("change")).toBe("Change");
    expect(receiptEn("loyalty")).toBe("Loyalty points");
  });

  it("garde l'en-tête et le pied de page du reçu identiques en FR et en EN", () => {
    // Les catalogues sont lus directement : l'en-tête du reçu est un gabarit
    // ICU (`{area}`, `{phone}`) qui n'est rendu qu'au moment de l'impression.
    expect(frCatalog.receipt.appName).toBe(enCatalog.receipt.appName);
    expect(frCatalog.receipt.shopLine).toBe(enCatalog.receipt.shopLine);
    expect(frCatalog.receipt.footer).toBe(enCatalog.receipt.footer);
    expect(frCatalog.receipt.thanks).toBe(enCatalog.receipt.thanks);
    expect(frCatalog.receipt.thanksEn).toBe(enCatalog.receipt.thanksEn);

    // Le pied de page reste bilingue, conformément au gabarit `TEMPLATE_RECU.md`.
    expect(frCatalog.receipt.footer).toBe("Merci de votre visite ! / Thank you!");
  });

  it("reproduit à l'identique les modèles de relance WhatsApp du §13.2", () => {
    expect(frCatalog.whatsapp.reminder.body).toBe(
      "Bonjour {firstName},\nNous vous rappelons que votre solde de {amount} FCFA est à régler avant le {dueDate}.\nPassez à la boutique {shop} quand vous le pouvez. Merci beaucoup.",
    );
    expect(frCatalog.whatsapp.urgent.body).toBe(
      "Bonjour {firstName},\nSauf erreur de notre part, votre dette de {amount} FCFA reste impayée depuis le {dueDate}.\nNous vous recontactons pour convenir ensemble d'un remboursement.\nMerci de nous joindre au {phone}. Bonne journée.",
    );
    expect(enCatalog.whatsapp.reminder.body).toBe(
      "Dear {firstName},\nA friendly reminder that your balance of {amount} FCFA is due on {dueDate}.\nPlease drop by {shop} when convenient. Thank you.",
    );
    expect(enCatalog.whatsapp.urgent.body).toBe(
      "Dear {firstName},\nUnless we are mistaken, your balance of {amount} FCFA has been outstanding since {dueDate}.\nWe are reaching out to agree on a repayment plan.\nPlease contact us on {phone}. Thank you.",
    );

    // Les substitutions du §13.2 (client, montant, échéance, boutique, téléphone)
    // sont présentes dans chaque modèle.
    for (const body of [
      frCatalog.whatsapp.reminder.body,
      frCatalog.whatsapp.urgent.body,
      enCatalog.whatsapp.reminder.body,
      enCatalog.whatsapp.urgent.body,
    ]) {
      expect(body).toContain("{firstName}");
      expect(body).toContain("{amount}");
      expect(body).toContain("{dueDate}");
    }

    expect(frCatalog.whatsapp.reminder.body).toContain("{shop}");
    expect(enCatalog.whatsapp.reminder.body).toContain("{shop}");
    expect(frCatalog.whatsapp.urgent.body).toContain("{phone}");
    expect(enCatalog.whatsapp.urgent.body).toContain("{phone}");

    // Le lien de paiement est une substitution à part entière (§13.2).
    expect(frCatalog.whatsapp.paymentLink).toContain("{link}");
    expect(enCatalog.whatsapp.paymentLink).toContain("{link}");

    // Les modèles rendus avec leurs substitutions restent cohérents.
    const whatsappFr = translatorFor("fr", "whatsapp");
    const whatsappEn = translatorFor("en", "whatsapp");

    const values = {
      firstName: "Marie",
      amount: "5 000",
      dueDate: "01/06/2025",
      shop: "Boutique du quartier",
      phone: "6 99 88 77 66",
    };

    expect(whatsappFr("reminder.body", values)).toContain(
      "Bonjour Marie,\nNous vous rappelons que votre solde de 5 000 FCFA",
    );
    expect(whatsappEn("reminder.body", values)).toContain(
      "Dear Marie,\nA friendly reminder that your balance of 5 000 FCFA",
    );
    expect(whatsappEn("urgent.body", values)).toContain("repayment plan");
    expect(whatsappFr("urgent.body", values)).toContain("remboursement");
  });
});

describe("i18n — résolution de la locale (I18N-01, I18N-02)", () => {
  it("retombe sur le français en l'absence de préférence", () => {
    expect(resolveLocale({})).toBe("fr");
    expect(resolveLocale({ cookieLocale: null })).toBe("fr");
    expect(resolveLocale({ cookieLocale: "" })).toBe("fr");
    expect(resolveLocale({ cookieLocale: "de" })).toBe("fr");
  });

  it("normalise les variantes de région et les majuscules de l'énumération Prisma", () => {
    expect(normalizeLocale("fr")).toBe("fr");
    expect(normalizeLocale("EN")).toBe("en");
    expect(normalizeLocale("fr-FR")).toBe("fr");
    expect(normalizeLocale("en-GB")).toBe("en");
    expect(normalizeLocale("de")).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(normalizeLocale(undefined)).toBeNull();
  });

  it("donne la priorité au cookie (choix explicite), puis à la locale de session (défaut de profil)", () => {
    expect(resolveLocale({ sessionLocale: "en", cookieLocale: "fr" })).toBe("fr");
    expect(resolveLocale({ cookieLocale: "en" })).toBe("en");
    expect(resolveLocale({ sessionLocale: "en" })).toBe("en");
  });

  it("garde la bascule du sélecteur de langue effective même quand la session porte une langue différente", () => {
    // Non-régression `I18N-02` : le cookie porte le choix **explicite** de
    // l'utilisateur, `User.language` n'est qu'un défaut de profil. Sans cette
    // garantie, la bascule FR↔EN serait inopérante pour tout utilisateur
    // dont `User.language` est renseigné.
    expect(resolveLocale({ sessionLocale: "fr", cookieLocale: "en" })).toBe("en");
    expect(resolveLocale({ sessionLocale: "en", cookieLocale: "fr" })).toBe("fr");
  });

  it("donne la priorité à la locale explicite de l'appelant", () => {
    expect(
      resolveLocale({
        explicitLocale: "en",
        sessionLocale: "fr",
        cookieLocale: "fr",
      }),
    ).toBe("en");
    expect(
      resolveLocale({
        explicitLocale: "fr",
        sessionLocale: "en",
        cookieLocale: "en",
      }),
    ).toBe("fr");
  });

  it("lit la langue de session auprès du fournisseur enregistré (point d'injection P1.4)", async () => {
    expect(await readSessionLocale()).toBeNull();

    setSessionLocaleProvider(() => "en");
    expect(await readSessionLocale()).toBe("en");

    setSessionLocaleProvider(null);
    expect(await readSessionLocale()).toBeNull();
  });
});

describe("i18n — résolution active côté serveur (I18N-02)", () => {
  it("donne la priorité au cookie de langue sur la locale de session", async () => {
    cookieValueRef.current = "en";
    setSessionLocaleProvider(() => "fr");

    expect(await resolveActiveLocale()).toBe("en");
  });

  it("replie sur la locale de session quand aucun cookie n'est présent", async () => {
    cookieValueRef.current = null;
    setSessionLocaleProvider(() => "en");

    expect(await resolveActiveLocale()).toBe("en");
  });

  it("replie sur le français en l'absence de cookie et de session", async () => {
    cookieValueRef.current = null;
    setSessionLocaleProvider(null);

    expect(await resolveActiveLocale()).toBe("fr");
  });
});

describe("i18n — sélection de la langue (I18N-02)", () => {
  it("accepte les locales supportées et leurs variantes", () => {
    expect(selectLocale("fr")).toEqual({
      ok: true,
      locale: "fr",
      error: null,
    });
    expect(selectLocale("en")).toEqual({
      ok: true,
      locale: "en",
      error: null,
    });
    expect(selectLocale("fr-FR")).toEqual({
      ok: true,
      locale: "fr",
      error: null,
    });
    expect(selectLocale("EN")).toEqual({
      ok: true,
      locale: "en",
      error: null,
    });
  });

  it("refuse toute locale non supportée", () => {
    for (const rejected of ["de", "es", "", "  ", "français", "fr;en"]) {
      const selection = selectLocale(rejected);

      expect(selection.ok).toBe(false);
      expect(selection.locale).toBeNull();
      expect(selection.error).toBe("unsupported-locale");
    }
  });
});

describe("i18n — catégories et produits (I18N-04)", () => {
  const category = { nameFr: "Boulangerie", nameEn: "Bakery" } as const;

  it("affiche le libellé de catégorie correspondant à la locale active", () => {
    expect(categoryLabel(category, "fr")).toBe("Boulangerie");
    expect(categoryLabel(category, "en")).toBe("Bakery");
  });

  it("ne traduit jamais le nom du produit", () => {
    expect(productDisplayName({ name: "Riz Dinor 5kg" })).toBe("Riz Dinor 5kg");
    expect(productDisplayName({ name: "Huile 1L" })).toBe("Huile 1L");
  });
});

describe("i18n — valeurs traduites par namespace (I18N-01)", () => {
  it("expose les valeurs du namespace « common » dans les deux langues", () => {
    expect(translatorFor("fr", "common")("cancel")).toBe("Annuler");
    expect(translatorFor("en", "common")("cancel")).toBe("Cancel");
    expect(translatorFor("fr", "common")("total")).toBe("Total");
    expect(translatorFor("en", "common")("total")).toBe("Total");
  });

  it("expose les valeurs de la vitrine du socle dans les deux langues", () => {
    expect(translatorFor("fr", "designSystem")("sections.palette")).toBe("Palette");
    expect(translatorFor("fr", "designSystem")("components.buttons.checkout")).toBe(
      "Encaisser",
    );
    expect(translatorFor("en", "designSystem")("components.buttons.checkout")).toBe(
      "Check out",
    );
  });

  it("expose le sélecteur de langue dans les deux langues", () => {
    expect(translatorFor("fr", "languageSwitcher")("fr")).toBe("Français");
    expect(translatorFor("fr", "languageSwitcher")("en")).toBe("English");
    expect(translatorFor("en", "languageSwitcher")("fr")).toBe("Français");
    expect(translatorFor("en", "languageSwitcher")("en")).toBe("English");
  });
});

describe("i18n — persistance du cookie de langue (I18N-02)", () => {
  it("déclare un cookie durable, lisible par le serveur", () => {
    expect(LOCALE_COOKIE_NAME).toBe("KWAME_LOCALE");
    expect(LOCALE_COOKIE_MAX_AGE_SECONDS).toBeGreaterThan(60 * 60 * 24 * 30);
  });
});
