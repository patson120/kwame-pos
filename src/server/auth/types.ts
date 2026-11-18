import type { Locale } from "@/i18n/config";

import type { Capability } from "./capabilities";
import type { AppRole } from "./permissions";

/**
 * Augmentation des types `next-auth` — `NFR-04`, `FCT-116`.
 *
 * ## Ce que la session expose
 *
 * `NFR-04` impose : « aucune donnée sensible en clair côté client ». Les
 * claims de session sont donc **restreints** à cinq informations :
 *
 * | Claim | Rôle |
 * | :--- | :--- |
 * | `id` | identifiant interne de l'utilisateur |
 * | `name` | nom affiché |
 * | `role` | rôle applicatif (`ADMIN`, `MANAGER`, `CASHIER`) |
 * | `language` | langue de profil (`fr` ou `en`) |
 * | `capabilities` | permissions du rôle, **snapshot** de la matrice au moment de la connexion (`FCT-116`) |
 *
 * Ni le PIN, ni son hachage, ni le hachage du mot de passe, ni l'adresse
 * e-mail ne figurent dans la session : l'interface n'en a pas besoin, et le
 * jeton de session est de surcroît chiffré (JWE) par Auth.js.
 *
 * L'augmentation ci-dessous rend ces cinq champs **obligatoires** dans le
 * type `User` : toute construction d'un utilisateur de session doit donc
 * fournir exactement ce jeu de claims.
 *
 * ## Pourquoi les permissions voyagent dans la session
 *
 * Le middleware s'exécute en **Edge Runtime** : il ne peut pas interroger
 * PostgreSQL. Les permissions lui parviennent donc par le jeton, où elles ont
 * été inscrites **au moment de la connexion** (`FCT-116`). Un changement de
 * la matrice prend effet à la **prochaine connexion** — cohérent avec
 * `FCT-113`.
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
    /**
     * Permissions du rôle au moment de la connexion — `FCT-116`.
     *
     * Instinctivement, la logique serveur vérifie les permissions **du rôle
     * de l'utilisateur** : c'est ce rôle que l'interface affiche, et c'est
     * lui qui est modifié par la matrice.
     */
    capabilities: readonly Capability[];
  }
}

export {};
