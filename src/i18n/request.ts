/**
 * Configuration de requête i18n — point d'entrée `next-intl`.
 *
 * Ce module est le « request config » de `next-intl` : il est référencé par
 * le plugin `createNextIntlPlugin` déclaré dans `next.config.mjs`, qui l'ajoute
 * au bundle sous l'alias `next-intl/config`.
 *
 * Il expose deux choses :
 *
 *  1. la **locale** de la requête — résolue par `resolveActiveLocale()`
 *     (cookie → locale de session → français), sauf locale explicitement
 *     demandée par l'appelant ;
 *  2. les **messages** de cette locale.
 *
 * Les helpers serveur `getTranslations`, `getLocale`, `getMessages` et
 * `getFormatter` de `next-intl/server` s'appuient sur ce module : ils sont
 * donc prêts à l'emploi pour les phases suivantes (reçu imprimé `P3.8`,
 * relance WhatsApp `P4.2`, dashboards).
 *
 * @example
 * // Libellés de l'interface, dans la langue active.
 * const t = await getTranslations("common");
 *
 * @example
 * // Libellés d'un document dans la langue de son destinataire
 * // (`Customer.preferredLang`) — jamais la langue de l'interface (§13.2).
 * const t = await getTranslations({locale: customer.preferredLang, namespace: "receipt"});
 */

import { getRequestConfig } from "next-intl/server";

import { resolveActiveLocale } from "./active-locale";
import { messageCatalogs } from "./messages";
import { normalizeLocale } from "./resolve";

export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const requestedLocale = normalizeLocale(explicitLocale);
  const locale = requestedLocale ?? (await resolveActiveLocale());

  return {
    locale,
    messages: messageCatalogs[locale],
  };
});
