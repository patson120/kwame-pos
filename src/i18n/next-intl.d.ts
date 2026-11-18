/**
 * Augmentation de types `next-intl` — typage des clés de traduction.
 *
 * `Messages` est typé par la structure du catalogue français : les clés
 * utilisées dans `useTranslations("…")` / `getTranslations("…")` sont
 * vérifiées **à la compilation** (une clé inexistante est une erreur de
 * build), et les valeurs restent typées `string` — le catalogue anglais peut
 * donc porter des libellés différents sans que le type mente sur le contenu
 * affiché.
 *
 * La parité stricte des clés entre `fr.json` et `en.json` est vérifiée, elle,
 * par le test unitaire `src/lib/__tests__/i18n.test.ts`.
 */

import type {MessageCatalog} from "./messages";

declare module "next-intl" {
  interface AppConfig {
    Messages: MessageCatalog;
  }
}

export {};
