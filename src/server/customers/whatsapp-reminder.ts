import { getMessages } from "next-intl/server";

import { prisma } from "@/lib/db";
import { parseDebtRefundCents } from "@/lib/customers-debt-refund";
import { normalizeCameroonPhoneOrNull } from "@/lib/customers-phone";
import type {
  CustomerDebtView,
  CustomerPreferredLang,
} from "@/lib/customers-types";
import {
  buildWhatsAppReminderLink,
  composeReminderMessage,
  extractReminderFirstName,
  formatReminderAmount,
  formatReminderDueDate,
  resolveReminderKind,
  toWhatsAppE164,
  type WhatsAppReminderBundle,
  type WhatsAppReminderMap,
} from "@/lib/customers-whatsapp";
import { isMaskedShopPhone } from "@/lib/settings-phone";

/**
 * Service de la **relance WhatsApp** — `FCT-705`, `§13.2`, `RG-018`,
 * `RG-029`, `I18N-03`, `I18N-04`, `CTX-04`, et les décisions `D2` à `D14` de
 * l'architecte (sous-lot `P4.2b`, CDC v2.23).
 *
 * ## La relance est composée **au rendu** (`C1`)
 *
 * `FCT-705` et `§13.2` (règle 2) fixent **un clic** : le lien `wa.me`
 * pré-rempli est **l'action** elle-même. La composition se fait donc **au
 * rendu** de l'écran `/customers`, **côté serveur**, sur des données
 * **relues en base** — aucun aller-retour supplémentaire, aucune Server
 * Action, aucun code mort (`NFR-05`).
 *
 * ## La fraîcheur est celle de **l'écran** (`C1`)
 *
 * Les jours de retard sont ceux **calculés au rendu** : l'état affiché est
 * celui connu au moment de l'affichage. Si une dette devient urgente entre
 * le rendu et le clic, le message part avec l'état connu — c'est le
 * comportement normal d'un écran, et le prochain rafraîchissement de la page
 * le corrige.
 *
 * ## La langue est celle du **client** (`D3`, `I18N-03`)
 *
 * Le message est rédigé dans la **langue préférée du client**
 * (`Customer.preferredLang`) — jamais dans celle de l'interface. Les
 * **libellés** de l'interface restent dans la langue de session : les deux
 * langues coexistent donc sur le même écran.
 *
 * ## L'opération est une **lecture** (`D12`)
 *
 * Composer une relance n'écrit **rien** : aucune ligne, aucune entrée de
 * journal d'audit, aucun log du lien. Le numéro du client n'entre donc
 * **jamais** dans le journal d'audit (`SEC-01`).
 *
 * ## Le modèle est **normatif** (`CDC v2.23`)
 *
 * Le texte du message est lu dans le catalogue `customers`, dans la langue du
 * client : il est donc **identique octet pour octet** au modèle de `§13.2`,
 * aux seules valeurs substituées près. Le test du sous-lot compare le
 * catalogue au CDC **extrait à l'exécution**.
 */

/**
 * Modèles de relance d'une langue — les deux messages de `§13.2`.
 */
interface ReminderTemplates {
  /** Modèle « Rappel ». */
  readonly reminder: string;
  /** Modèle « Urgent ». */
  readonly urgent: string;
}

/**
 * Locale du catalogue correspondant à la **langue du client** — `D3`.
 *
 * @param lang Langue préférée du client (`FR` ou `EN`).
 * @returns La locale du catalogue (`fr` ou `en`).
 */
function reminderLocale(lang: CustomerPreferredLang): "fr" | "en" {
  return lang === "EN" ? "en" : "fr";
}

/**
 * Lit les **modèles de relance** d'une langue — `§13.2`, `CDC v2.23`.
 *
 * @param lang Langue du client.
 * @returns Les deux modèles de la langue.
 */
async function readReminderTemplates(
  lang: CustomerPreferredLang,
): Promise<ReminderTemplates> {
  const messages = await getMessages({ locale: reminderLocale(lang) });

  return {
    reminder: messages.customers.reminder.body,
    urgent: messages.customers.reminder.urgentBody,
  };
}

/**
 * Compose les **relances WhatsApp** d'un carnet de dettes — `FCT-705`,
 * `§13.2`, `D2`, `D9`.
 *
 * ## Ce que fait le service
 *
 * 1. il relit en base la **langue** des clients et les **paramètres de la
 *    boutique** (deux requêtes, quel que soit le nombre de dettes) ;
 * 2. pour chaque dette **non soldée** dont le client porte un téléphone
 *    **exploitable**, il compose le message — dans la langue du client — et
 *    construit le lien `wa.me` pré-rempli.
 *
 * ## Ce qu'il ne fait pas
 *
 * - une dette dont le téléphone est **absent ou illisible** ne produit
 *   **aucune** relance : elle est **absente** du résultat, et l'interface ne
 *   rend **rien** pour elle (`D9`, `AD-08`) ;
 * - il n'écrit **rien** : ni dette, ni client, ni journal d'audit (`D12`).
 *
 * @param debts Dettes non soldées, lues par le serveur.
 * @returns Les relances composées, indexées par identifiant de dette.
 */
export async function listDebtReminders(
  debts: readonly CustomerDebtView[],
): Promise<WhatsAppReminderMap> {
  if (debts.length === 0) {
    return {};
  }

  const customerIds = [...new Set(debts.map((debt) => debt.customerId))];

  const [customers, settings] = await Promise.all([
    prisma.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, preferredLang: true },
    }),
    prisma.shopSettings.findFirst({
      select: { shopName: true, shopPhone: true },
    }),
  ]);

  const langs = new Map(
    customers.map((customer) => [customer.id, customer.preferredLang]),
  );

  /*
   * Les paramètres de la boutique sont **relus en base** : le nom et le
   * téléphone de la boutique sont ceux **stockés** (`D8`, `I18N-04`).
   */
  const shopName = (settings?.shopName ?? "").trim();
  const storedPhone = (settings?.shopPhone ?? "").trim();

  /*
   * Le téléphone de la boutique **absent** ou **masqué** (repère `6XX XXX
   * XXX` du jeu de démonstration, `§14.4`) vaut « non configuré » : la
   * phrase qui le contient est **omise** du message (`D8`).
   */
  const shopPhone =
    storedPhone.length === 0 || isMaskedShopPhone(storedPhone)
      ? null
      : storedPhone;

  const reminders: Record<string, WhatsAppReminderBundle> = {};

  for (const debt of debts) {
    /*
     * Le téléphone du client est **normalisé** : un numéro illisible ne
     * produit **aucun lien** (`D9`). La dette reste visible dans le carnet :
     * elle est relançable par un autre canal (téléphone direct).
     */
    const canonicalPhone = normalizeCameroonPhoneOrNull(debt.customerPhone);

    if (canonicalPhone === null) {
      continue;
    }

    const e164Phone = toWhatsAppE164(canonicalPhone);

    if (e164Phone === null) {
      continue;
    }

    const remainingCents = parseDebtRefundCents(debt.remainingAmount) ?? 0;

    if (remainingCents <= 0) {
      continue;
    }

    const lang = langs.get(debt.customerId) ?? "FR";
    const kind = resolveReminderKind(debt.daysLate);
    const templates = await readReminderTemplates(lang);

    const message = composeReminderMessage(
      kind === "urgent" ? templates.urgent : templates.reminder,
      lang,
      {
        firstName: extractReminderFirstName(debt.customerName),
        amount: formatReminderAmount(remainingCents),
        dueDate: formatReminderDueDate(debt.dueDate, lang),
        shop: shopName,
        phone: shopPhone,
      },
    );

    reminders[debt.id] = {
      kind,
      lang,
      message,
      link: buildWhatsAppReminderLink(e164Phone, message),
    };
  }

  return reminders;
}
