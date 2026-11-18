import type { Locale } from "@/i18n/config";

import type { AppRole } from "./permissions";

/**
 * Augmentation des types `next-auth` — `NFR-04`.
 *
 * ## Ce que la session expose
 *
 * `NFR-04` impose : « aucune donnée sensible en clair côté client ». Les
 * claims de session sont donc **restreints** à quatre informations :
 *
 * | Claim | Rôle |
 * | :--- | :--- |
 * | `id` | identifiant interne de l'utilisateur |
 * | `name` | nom affiché |
 * | `role` | rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`) |
 * | `language` | langue de profil (`fr` ou `en`) |
 *
 * Ni le PIN, ni son hachage, ni le hachage du mot de passe, ni l'adresse
 * e-mail ne figurent dans la session : l'interface n'en a pas besoin, et le
 * jeton de session est de surcroît chiffré (JWE) par Auth.js.
 *
 * L'augmentation ci-dessous rend ces quatre champs **obligatoires** dans le
 * type `User` : toute construction d'un utilisateur de session doit donc
 * fournir exactement ce jeu de claims.
 */

declare module "next-auth" {
  interface User {
    /** Identifiant interne de l'utilisateur. */
    id: string;
    /** Nom affiché de l'utilisateur. */
    name: string;
    /** Rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`). */
    role: AppRole;
    /** Langue de profil (`fr` ou `en`). */
    language: Locale;
  }
}

export {};
