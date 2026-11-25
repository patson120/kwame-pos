/**
 * Domaine **pur** de la **relance WhatsApp** — `FCT-705`, `§13.2`,
 * `RG-018`, `RG-029`, `I18N-03`, `I18N-04`, `CTX-04`, et les décisions `D2`
 * à `D15` de l'architecte (sous-lot `P4.2b`, CDC v2.23).
 *
 * ## Ce que ce module contient
 *
 * - le **déclencheur** de la relance : « Rappel » ou « Urgent » (`RG-018`) ;
 * - les **valeurs substituées** du CDC : prénom, montant, date d'échéance,
 *   boutique, téléphone ;
 * - la **composition** du message : substitution **stricte** des jetons
 *   du CDC et **omission** de la phrase qui porte le téléphone de la boutique ;
 * - la **construction du lien** `wa.me` (E.164 sans `+`, message encodé).
 *
 * ## Le lien **est** l'action (`FCT-705`, `§13.2` règle 2)
 *
 * La relance tient en **un clic** : le lien `wa.me` pré-rempli est l'action
 * elle-même. Ce module ne produit donc **aucun** résultat d'action, **aucun**
 * code de refus et **aucune** entrée de journal : la composition est une
 * **lecture**, faite **au rendu** de l'écran (`C1` de l'architecte).
 *
 * ## Les modèles sont **normatifs** (`CDC v2.23`)
 *
 * Les quatre modèles de `§13.2` sont la **source unique** du texte : le
 * message produit doit leur être **identique octet pour octet**, aux seules
 * valeurs substituées près. Ce module ne contient **aucun** texte de relance :
 * il ne fait que **remplir** le modèle. Le texte lui-même vit dans le
 * catalogue `customers` (`locales/fr.json`, `locales/en.json`), et le test du
 * sous-lot le compare **octet pour octet** au modèle extrait du CDC.
 *
 * ## La substitution est **stricte** (`D14`)
 *
 * Seuls les jetons du CDC sont substitués, et la substitution se fait en
 * **une seule passe** : une valeur qui contiendrait `{` n'est jamais
 * réinterprétée comme un jeton.
 *
 * Module **pur** : aucune dépendance à Prisma, à `next/*` ou à `next-intl`.
 */

import { formatDebtRefundCents } from "@/lib/customers-debt-refund";
import { isUrgentDebt } from "@/lib/customers-debts";
import {
  CAMEROUN_COUNTRY_CODE,
  isCanonicalCameroonPhone,
} from "@/lib/customers-phone";
import type { CustomerPreferredLang } from "@/lib/customers-types";
import { formatFCFA } from "@/lib/format";

/**
 * Nature de la relance — `§13.2`, `RG-018`.
 *
 * | Valeur | Modèle | Déclencheur |
 * | :--- | :--- | :--- |
 * | `reminder` | « Rappel » | dette non échue, ou échue depuis **moins de 30 jours** |
 * | `urgent` | « Urgent » | dette échue depuis **plus de 30 jours** |
 */
export type WhatsAppReminderKind = "reminder" | "urgent";

/**
 * Correspondance nature de relance → **clé de traduction** (namespace
 * `customers`).
 */
export const WHATSAPP_REMINDER_KIND_LABEL_KEYS = {
  reminder: "reminder.kindReminder",
  urgent: "reminder.kindUrgent",
} as const satisfies Record<WhatsAppReminderKind, string>;

/**
 * Valeurs substituées dans le modèle de relance — `§13.2` (table des
 * substitutions, CDC v2.23).
 *
 * | Valeur | Règle |
 * | :--- | :--- |
 * | `firstName` | **premier mot** du nom du client (`I18N-04`) |
 * | `amount` | solde restant dû **sans la devise** (`RG-029`) |
 * | `dueDate` | `JJ/MM/AAAA` en FR, `AAAA-MM-JJ` en EN |
 * | `shop` | `ShopSettings.shopName`, **tel que stocké** |
 * | `phone` | `ShopSettings.shopPhone`, **tel que stocké** — `null` : la phrase est omise |
 */
export interface WhatsAppReminderValues {
  /** Premier mot du nom du client. */
  readonly firstName: string;
  /** Solde restant dû, sans devise. */
  readonly amount: string;
  /** Date d'échéance, au format de la langue du client. */
  readonly dueDate: string;
  /** Nom de la boutique, tel que stocké. */
  readonly shop: string;
  /**
   * Téléphone de la boutique, tel que stocké — `null` si le téléphone est
   * absent ou masqué : la phrase qui le contient est alors **omise**.
   */
  readonly phone: string | null;
}

/**
 * Modèle de relance **composé** — lien et message.
 */
export interface WhatsAppReminderBundle {
  /** Nature de la relance (« Rappel » ou « Urgent »). */
  readonly kind: WhatsAppReminderKind;
  /** Langue du client (`FR` ou `EN`) — jamais celle de l'interface. */
  readonly lang: CustomerPreferredLang;
  /** Message composé, prêt à être lu par le client. */
  readonly message: string;
  /** Lien `wa.me` pré-rempli. */
  readonly link: string;
}

/**
 * Relances composées, **indexées par identifiant de dette**.
 *
 * La clé est l'identifiant de la dette (`Debt.id`) : une dette **absente**
 * de la table est une dette **non relançable** — son client n'a pas de
 * téléphone exploitable (`D9`).
 */
export type WhatsAppReminderMap = Readonly<
  Record<string, WhatsAppReminderBundle>
>;

/**
 * Jetons du CDC, par langue — `§13.2` (table des substitutions).
 *
 * Le modèle français porte `{prenom}`, `{montant}`, `{dateEcheance}`,
 * `{boutique}` et `{telephone}` ; le modèle anglais porte `{firstName}`,
 * `{amount}`, `{dueDate}`, `{shop}` et `{phone}`. Les deux écritures nomment
 * la **même** valeur.
 */
const SUBSTITUTION_TOKENS_BY_LANG: Record<
  CustomerPreferredLang,
  Record<string, keyof WhatsAppReminderValues>
> = {
  FR: {
    prenom: "firstName",
    montant: "amount",
    dateEcheance: "dueDate",
    boutique: "shop",
    telephone: "phone",
  },
  EN: {
    firstName: "firstName",
    amount: "amount",
    dueDate: "dueDate",
    shop: "shop",
    phone: "phone",
  },
};

/**
 * Jeton du **téléphone de la boutique**, par langue — c'est lui qui
 * porte la phrase omissible (`D8`).
 */
const PHONE_TOKEN: Record<CustomerPreferredLang, string> = {
  FR: "{telephone}",
  EN: "{phone}",
};

/**
 * Motif de reconnaissance de **tous** les jetons du CDC.
 *
 * La substitution se fait en **une seule passe** : les valeurs substituées ne
 * sont jamais réanalysées (`D14`).
 */
const SUBSTITUTION_TOKEN_PATTERN =
  /\{(prenom|firstName|montant|amount|dateEcheance|dueDate|boutique|shop|telephone|phone)\}/g;

/**
 * Détermine la **nature** de la relance — `RG-018`, `D4`.
 *
 * La règle est celle de `P4.1` : une dette échue depuis **plus de 30 jours**
 * est urgente ; toute autre dette est un simple rappel. La logique n'est pas
 * réécrite ici : elle est **réutilisée** (`isUrgentDebt`).
 *
 * @param daysLate Nombre de jours de retard (négatif avant l'échéance).
 * @returns La nature de la relance.
 */
export function resolveReminderKind(daysLate: number): WhatsAppReminderKind {
  return isUrgentDebt(daysLate) ? "urgent" : "reminder";
}

/**
 * Formate le **solde restant dû** pour la relance — `RG-029`.
 *
 * Le montant est rendu **sans devise** (la devise `FCFA` est déjà dans le
 * modèle), sans décimales, avec un **séparateur de milliers insécable**.
 *
 * @param cents Solde restant dû, en centimes entiers.
 * @returns Le montant formaté (`5 500`).
 */
export function formatReminderAmount(cents: number): string {
  return formatFCFA(formatDebtRefundCents(cents), { withCurrency: false });
}

/**
 * Formate la **date d'échéance** — `D6`.
 *
 * | Langue | Format |
 * | :--- | :--- |
 * | `FR` | `JJ/MM/AAAA` |
 * | `EN` | `AAAA-MM-JJ` (ISO — forme non ambiguë) |
 *
 * @param dueDate Date d'échéance civile (`AAAA-MM-JJ`).
 * @param lang Langue du client.
 * @returns La date formatée.
 */
export function formatReminderDueDate(
  dueDate: string,
  lang: CustomerPreferredLang,
): string {
  if (lang === "EN") {
    return dueDate;
  }

  const year = dueDate.slice(0, 4);
  const month = dueDate.slice(5, 7);
  const day = dueDate.slice(8, 10);

  return `${day}/${month}/${year}`;
}

/**
 * Extrait le **prénom** du client — `D7`.
 *
 * Le modèle `Customer` ne porte **qu'un nom** : le prénom est donc le
 * **premier mot** de ce nom, **tel que stocké** (`I18N-04`).
 *
 * @param customerName Nom du client, tel que stocké.
 * @returns Le premier mot du nom.
 */
export function extractReminderFirstName(customerName: string): string {
  const [firstWord = ""] = customerName.trim().split(/\s+/);

  return firstWord;
}

/**
 * Retire la **phrase** qui contient le jeton du téléphone — `D8`.
 *
 * ## Ce que la règle retire
 *
 * La phrase — et elle seule — qui contient `{telephone}` (FR) ou `{phone}`
 * (EN) est retirée du message : le **reste** du message est inchangé. La
 * phrase est délimitée par le début de ligne (ou la fin de la phrase
 * précédente) et par le point qui la clôt.
 *
 * @param text Texte du modèle.
 * @param token Jeton du téléphone de la langue du modèle.
 * @returns Le texte sans la phrase du téléphone.
 */
export function removePhoneSentence(text: string, token: string): string {
  const index = text.indexOf(token);

  if (index === -1) {
    return text;
  }

  /*
   * Début de la phrase : le texte qui suit le dernier saut de ligne (ou le
   * dernier point) précédant le jeton.
   */
  let start = 0;

  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const character = text.charAt(cursor);

    if (character === "\n") {
      start = cursor + 1;
      break;
    }

    if (character === ".") {
      start = cursor + 1;

      while (start < index && text.charAt(start) === " ") {
        start += 1;
      }

      break;
    }
  }

  /* Fin de la phrase : le point qui clôt la phrase du téléphone. */
  const closing = text.indexOf(".", index + token.length);
  let end = closing === -1 ? text.length : closing + 1;

  /* L'espace qui suit la phrase retirée est retiré avec elle. */
  while (end < text.length && text.charAt(end) === " ") {
    end += 1;
  }

  return `${text.slice(0, start)}${text.slice(end)}`.trimEnd();
}

/**
 * Substitue les jetons du CDC — `D14`.
 *
 * La substitution se fait en **une seule passe** : une valeur contenant `{`
 * n'est jamais réinterprétée.
 *
 * @param template Modèle de relance.
 * @param lang Langue du client.
 * @param values Valeurs substituées.
 * @returns Le message composé.
 */
export function substituteReminderValues(
  template: string,
  lang: CustomerPreferredLang,
  values: WhatsAppReminderValues,
): string {
  const tokens = SUBSTITUTION_TOKENS_BY_LANG[lang];

  return template.replace(SUBSTITUTION_TOKEN_PATTERN, (match, token: string) => {
    const key = tokens[token];

    if (key === undefined) {
      return match;
    }

    return values[key] ?? "";
  });
}

/**
 * Compose le **message** de relance — `§13.2`, `D5` à `D8`, `D14`.
 *
 * ## Les deux étapes
 *
 * 1. si le téléphone de la boutique est **absent ou masqué**, la phrase qui
 *    le contient est **omise** (`D8`) ;
 * 2. les jetons du CDC sont substitués en une seule passe (`D14`).
 *
 * @param template Modèle de relance (texte du catalogue `customers`).
 * @param lang Langue du client.
 * @param values Valeurs substituées.
 * @returns Le message composé.
 */
export function composeReminderMessage(
  template: string,
  lang: CustomerPreferredLang,
  values: WhatsAppReminderValues,
): string {
  const text =
    values.phone === null
      ? removePhoneSentence(template, PHONE_TOKEN[lang])
      : template;

  return substituteReminderValues(text, lang, values);
}

/**
 * Convertit un téléphone canonique en **E.164 sans `+`** — `D10`.
 *
 * @param canonicalPhone Téléphone canonique (9 chiffres, `6` ou `2`).
 * @returns Le numéro international (`237699887766`), ou `null` si le
 *   téléphone est illisible.
 */
export function toWhatsAppE164(canonicalPhone: string): string | null {
  if (!isCanonicalCameroonPhone(canonicalPhone)) {
    return null;
  }

  return `${CAMEROUN_COUNTRY_CODE}${canonicalPhone}`;
}

/**
 * Construit le **lien** de relance — `FCT-705`, `D10`.
 *
 * Le lien est exactement :
 *
 * ```
 * https://wa.me/<numéro_E164_sans_plus>?text=<message_encodé>
 * ```
 *
 * Le message est encodé en **UTF-8** (`encodeURIComponent`) : les accents
 * sont émis en `%C3%A9`.
 *
 * @param e164Phone Numéro international, sans `+` ni espaces.
 * @param message Message composé.
 * @returns Le lien `wa.me`.
 */
export function buildWhatsAppReminderLink(
  e164Phone: string,
  message: string,
): string {
  return `https://wa.me/${e164Phone}?text=${encodeURIComponent(message)}`;
}
