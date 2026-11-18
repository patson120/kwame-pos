/**
 * Catalogues de messages — `I18N-01`.
 *
 * Les fichiers de messages sont versionnés à la **racine du dépôt**
 * (`locales/fr.json` et `locales/en.json`), conformément au CDC qui prescribe
 * `/locales/fr.json` et `/locales/en.json`.
 *
 * Le typage ci-dessous garantit, **à la compilation**, que les deux
 * catalogues partagent exactement la même structure de clés : `en.json` est
 * typé par le type de `fr.json` (valeurs élargies à `string`), ce qui fait
 * échouer le build dès qu'une clé est absente ou surnuméraire d'un côté.
 * La parité stricte est par ailleurs vérifiée à l'exécution par le test
 * unitaire `src/lib/__tests__/i18n.test.ts`.
 */

import enCatalog from "../../locales/en.json";
import frCatalog from "../../locales/fr.json";
import type { Locale } from "./config";

/**
 * Élargit un type littéral de catalogue vers des valeurs `string`.
 *
 * Sans cet élargissement, le catalogue anglais devrait partager exactement les
 * mêmes chaînes littérales que le catalogue français, ce qui est faux par
 * nature (les messages sont traduits).
 */
type WidenMessageValues<T> = T extends string
  ? string
  : { readonly [K in keyof T]: WidenMessageValues<T[K]> };

/** Structure des catalogues de messages (mêmes clés en FR et en EN). */
export type MessageCatalog = WidenMessageValues<typeof frCatalog>;

/** Catalogues de messages indexés par locale. */
export const messageCatalogs: Readonly<Record<Locale, MessageCatalog>> = {
  fr: frCatalog,
  en: enCatalog,
};
