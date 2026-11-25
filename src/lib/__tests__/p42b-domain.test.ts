import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  buildWhatsAppReminderLink,
  composeReminderMessage,
  extractReminderFirstName,
  formatReminderAmount,
  formatReminderDueDate,
  removePhoneSentence,
  resolveReminderKind,
  substituteReminderValues,
  toWhatsAppE164,
  type WhatsAppReminderValues,
} from "@/lib/customers-whatsapp";

/**
 * Tests du **domaine** de la relance WhatsApp — sous-lot `P4.2b` (`FCT-705`,
 * `§13.2`, `RG-018`, `RG-029`, `I18N-03`, `I18N-04`, `CTX-04`, `CDC v2.23`).
 *
 * ## La source unique du texte est le **CDC** (`C2`, CDC v2.23)
 *
 * Les quatre modèles de `§13.2` sont **normatifs** : le message produit doit
 * leur être **identique octet pour octet**, aux seules valeurs substituées
 * près. Les modèles sont donc **extraits à l'exécution** de
 * `CAHIER_DES_CHARGES.md` — jamais recopiés dans le code — et comparés :
 *
 * 1. le **catalogue** (`locales/fr.json`, `locales/en.json`) doit porter
 *    **exactement** le modèle du CDC ;
 * 2. le **message composé** doit être **exactement** le modèle du CDC, ses
 *    jetons remplacés par les mêmes valeurs — la substitution du test
 *    est écrite **indépendamment** de celle du code (une simple
 *    remplacement de chaîne), afin que le test ne valide pas son propre
 *    algorithme.
 *
 * Une reformulation, un paragraphe ajouté, une ligne omise ou un jeton
 * mal nommé deviennent donc un **échec de test**.
 */

/** Séparateur de milliers : **espace insécable** (`RG-029`). */
const NBSP = " ";

/**
 * Extrait les **quatre modèles normatifs** de `§13.2` — `CDC v2.23`.
 *
 * Les modèles sont les blocs de code qui suivent les intitulés « Modèle FR —
 * Rappel », « Modèle EN — Reminder », « Modèle FR — Urgent » et « Modèle EN —
 * Urgent ». Le retour à la ligne final du bloc est un artefact de mise en
 * forme : il n'appartient pas au message.
 *
 * @returns Les quatre modèles, dans l'ordre du CDC.
 */
function readCdcModels(): {
  readonly frReminder: string;
  readonly enReminder: string;
  readonly frUrgent: string;
  readonly enUrgent: string;
} {
  const cdc = readFileSync(
    resolve(process.cwd(), "CAHIER_DES_CHARGES.md"),
    "utf8",
  );

  const start = cdc.indexOf("### 13.2. Message de relance WhatsApp");

  if (start < 0) {
    throw new Error("section §13.2 introuvable dans le CDC");
  }

  const section = cdc.slice(start);
  const next = section.indexOf("\n### ", 1);
  const scoped = next === -1 ? section : section.slice(0, next);

  /**
   * Extrait le bloc de code qui suit un intitulé.
   *
   * @param anchor Intitulé du modèle.
   * @returns Le modèle, sans le retour à la ligne final.
   */
  function modelAfter(anchor: string): string {
    const marker = scoped.indexOf(anchor);

    if (marker < 0) {
      throw new Error(`modèle introuvable : ${anchor}`);
    }

    const fenced = scoped.slice(scoped.indexOf("```", marker));

    if (!fenced.startsWith("```")) {
      throw new Error(`bloc de code introuvable : ${anchor}`);
    }

    const block = fenced.slice(3, fenced.indexOf("```", 3));

    return block.replace(/^\n/, "").replace(/\n$/, "");
  }

  return {
    frReminder: modelAfter("**Modèle FR — Rappel"),
    enReminder: modelAfter("**Modèle EN — Reminder**"),
    frUrgent: modelAfter("**Modèle FR — Urgent"),
    enUrgent: modelAfter("**Modèle EN — Urgent**"),
  };
}

/**
 * Substitue les jetons d'un modèle du CDC — **indépendamment** du code
 * livré (une simple remplacement de chaîne).
 *
 * @param model Modèle du CDC.
 * @param values Valeurs substituées.
 * @param lang Langue du modèle (`FR` ou `EN`).
 * @returns Le modèle substitué.
 */
function substituteCdcModel(
  model: string,
  values: WhatsAppReminderValues,
  lang: "FR" | "EN",
): string {
  const tokens: Record<string, string> =
    lang === "FR"
      ? {
          prenom: values.firstName,
          montant: values.amount,
          dateEcheance: values.dueDate,
          boutique: values.shop,
          telephone: values.phone ?? "",
        }
      : {
          firstName: values.firstName,
          amount: values.amount,
          dueDate: values.dueDate,
          shop: values.shop,
          phone: values.phone ?? "",
        };

  let composed = model;

  for (const [token, value] of Object.entries(tokens)) {
    composed = composed.replaceAll(`{${token}}`, value);
  }

  return composed;
}

/**
 * Valeurs de substitution de la preuve.
 */
const VALUES: WhatsAppReminderValues = {
  firstName: "Awa",
  amount: `5${NBSP}500`,
  dueDate: "01/06/2026",
  shop: "KWAMÉ POS SUPER-APP",
  phone: "699887766",
};

describe("relance WhatsApp — domaine (P4.2b)", () => {
  it("(a) porte, dans le catalogue, les quatre modèles du CDC, octet pour octet", () => {
    const models = readCdcModels();

    expect(frCatalog.customers.reminder.body).toBe(models.frReminder);
    expect(frCatalog.customers.reminder.urgentBody).toBe(models.frUrgent);
    expect(enCatalog.customers.reminder.body).toBe(models.enReminder);
    expect(enCatalog.customers.reminder.urgentBody).toBe(models.enUrgent);

    // La comparaison est **octet pour octet**, pas seulement visuelle.
    for (const [produced, expected] of [
      [frCatalog.customers.reminder.body, models.frReminder],
      [frCatalog.customers.reminder.urgentBody, models.frUrgent],
      [enCatalog.customers.reminder.body, models.enReminder],
      [enCatalog.customers.reminder.urgentBody, models.enUrgent],
    ] as const) {
      expect(Buffer.from(produced, "utf8").equals(Buffer.from(expected, "utf8"))).toBe(
        true,
      );
    }
  });

  it("(b) compose les quatre messages, octet pour octet, à partir des modèles du CDC", () => {
    const models = readCdcModels();

    const frReminder = composeReminderMessage(
      frCatalog.customers.reminder.body,
      "FR",
      VALUES,
    );
    const frUrgent = composeReminderMessage(
      frCatalog.customers.reminder.urgentBody,
      "FR",
      VALUES,
    );
    const enReminder = composeReminderMessage(
      enCatalog.customers.reminder.body,
      "EN",
      VALUES,
    );
    const enUrgent = composeReminderMessage(
      enCatalog.customers.reminder.urgentBody,
      "EN",
      VALUES,
    );

    expect(frReminder).toBe(substituteCdcModel(models.frReminder, VALUES, "FR"));
    expect(frUrgent).toBe(substituteCdcModel(models.frUrgent, VALUES, "FR"));
    expect(enReminder).toBe(substituteCdcModel(models.enReminder, VALUES, "EN"));
    expect(enUrgent).toBe(substituteCdcModel(models.enUrgent, VALUES, "EN"));

    expect(frReminder).toBe(
      "Bonjour Awa,\nNous vous rappelons que votre solde de 5 500 FCFA est à régler avant le 01/06/2026.\nPassez à la boutique KWAMÉ POS SUPER-APP quand vous le pouvez. Merci beaucoup.",
    );
    expect(enReminder).toBe(
      "Dear Awa,\nA friendly reminder that your balance of 5 500 FCFA is due on 01/06/2026.\nPlease drop by KWAMÉ POS SUPER-APP when convenient. Thank you.",
    );
  });

  it("(c) construit le lien wa.me : E.164 sans « + », message encodé en UTF-8", () => {
    const message = "Solved : 5 500 FCFA — règlement espéré";
    const link = buildWhatsAppReminderLink("237699887766", message);

    expect(link.startsWith("https://wa.me/237699887766?text=")).toBe(true);
    expect(link).not.toContain("+");
    expect(link).not.toContain("237 699");

    // Les accents sont émis en UTF-8 (%C3%A9), les espaces en %20.
    const accented = buildWhatsAppReminderLink(
      "237699887766",
      "Bonjour Awa,merci de régler",
    );

    expect(accented).toContain("%C3%A9");
    expect(accented).toContain("%20");
    expect(decodeURIComponent(accented.split("?text=")[1] ?? "")).toBe(
      "Bonjour Awa,merci de régler",
    );

    // Le lien est **décodable** : il porte le message, pas une autre chose.
    expect(
      decodeURIComponent(link.slice(link.indexOf("?text=") + "?text=".length)),
    ).toBe(message);
  });

  it("(d) déclenche « Rappel » jusqu'à 29 jours et « Urgent » au-delà de 30 (RG-018)", () => {
    expect(resolveReminderKind(0)).toBe("reminder");
    expect(resolveReminderKind(7)).toBe("reminder");
    expect(resolveReminderKind(29)).toBe("reminder");
    expect(resolveReminderKind(30)).toBe("reminder");
    expect(resolveReminderKind(31)).toBe("urgent");
    expect(resolveReminderKind(120)).toBe("urgent");
    // Une dette non échue est un rappel, même « en retard » de moins de 0 jour.
    expect(resolveReminderKind(-5)).toBe("reminder");
  });

  it("(e) forme le montant : solde restant dû, sans devise, séparateur insécable", () => {
    expect(formatReminderAmount(550_000)).toBe(`5${NBSP}500`);
    expect(formatReminderAmount(0)).toBe("0");
    expect(formatReminderAmount(125_000)).toBe(`1${NBSP}250`);
    expect(formatReminderAmount(12_345_678)).toBe(`123${NBSP}457`);

    // La devise est **dans le modèle** : le montant substitué n'en porte pas.
    const message = composeReminderMessage(
      frCatalog.customers.reminder.body,
      "FR",
      VALUES,
    );

    expect(message).toContain(`5${NBSP}500 FCFA`);
    expect(message).not.toContain(`5${NBSP}500 FCFA FCFA`);
  });

  it("(f) date l'échéance : JJ/MM/AAAA en FR, AAAA-MM-JJ en EN", () => {
    expect(formatReminderDueDate("2026-06-01", "FR")).toBe("01/06/2026");
    expect(formatReminderDueDate("2026-12-31", "FR")).toBe("31/12/2026");
    expect(formatReminderDueDate("2026-06-01", "EN")).toBe("2026-06-01");
  });

  it("(g) prend le premier mot du nom du client comme prénom (D7)", () => {
    expect(extractReminderFirstName("Awa Fotso")).toBe("Awa");
    expect(extractReminderFirstName("  Marthe Ngo Bassong ")).toBe("Marthe");
    expect(extractReminderFirstName("Jean-Pierre Tchoumi")).toBe("Jean-Pierre");
    expect(extractReminderFirstName("")).toBe("");
  });

  it("(h) omette la phrase du téléphone quand il est absent ou masqué (D8)", () => {
    const models = readCdcModels();

    const absent = composeReminderMessage(
      frCatalog.customers.reminder.urgentBody,
      "FR",
      { ...VALUES, phone: null },
    );

    expect(absent).toBe(
      substituteCdcModel(
        models.frUrgent.replace("Merci de nous joindre au {telephone}. ", ""),
        { ...VALUES, phone: null },
        "FR",
      ),
    );
    expect(absent).not.toContain("{telephone}");
    expect(absent).not.toContain("Merci de nous joindre");

    const absentEn = composeReminderMessage(
      enCatalog.customers.reminder.urgentBody,
      "EN",
      { ...VALUES, phone: null },
    );

    expect(absentEn).toBe(
      substituteCdcModel(
        models.enUrgent.replace("Please contact us on {phone}. ", ""),
        { ...VALUES, phone: null },
        "EN",
      ),
    );
    expect(absentEn).not.toContain("Please contact us on");

    // Le téléphone **présent** : la phrase est là, telle quelle.
    const present = composeReminderMessage(
      frCatalog.customers.reminder.urgentBody,
      "FR",
      VALUES,
    );

    expect(present).toBe(substituteCdcModel(models.frUrgent, VALUES, "FR"));
    expect(present).toContain("Merci de nous joindre au 699887766. Bonne journée.");

    /*
     * La phrase retirée est **celle du téléphone**, et elle seule : le reste
     * du message est inchangé.
     */
    expect(removePhoneSentence(models.frUrgent, "{telephone}")).toBe(
      models.frUrgent.replace("Merci de nous joindre au {telephone}. ", ""),
    );
  });

  it("(i) ne produit aucun lien pour un téléphone illisible (D9)", () => {
    expect(toWhatsAppE164("677112233")).toBe("237677112233");
    expect(toWhatsAppE164("233420123")).toBe("237233420123");

    expect(toWhatsAppE164("")).toBeNull();
    expect(toWhatsAppE164("000000000")).toBeNull();
    expect(toWhatsAppE164("67711223")).toBeNull();
    expect(toWhatsAppE164("6771122334")).toBeNull();
    expect(toWhatsAppE164("6XX XXX XXX")).toBeNull();
  });

  it("(j) substitue en une seule passe : une valeur contenant « { » n'est pas réinterprétée", () => {
    const composed = substituteReminderValues(
      "Bonjour {prenom}, solde {montant} FCFA.",
      "FR",
      { ...VALUES, firstName: "{montant}" },
    );

    expect(composed).toBe("Bonjour {montant}, solde 5 500 FCFA.");
  });
});
