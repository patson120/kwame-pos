import { handlers } from "@/server/auth/config";

/**
 * Points d'entrée Auth.js — connexion, déconnexion, session — `FCT-101`,
 * `FCT-102`, `NFR-04`.
 *
 * Le handler est celui d'`next-auth@5.0.0-beta.32` : il expose les actions
 * `signin`, `callback`, `session`, `signout`, `csrf` et `providers` sous
 * `/api/auth`.
 *
 * La **vérification** des identifiants (bcrypt, limiteur de tentatives) et
 * l'émission du jeton de session sont assurées par le fournisseur
 * `Credentials` configuré dans `src/server/auth/config.ts` ; ce handler se
 * contente de router les requêtes.
 *
 * Runtime **Node** : la configuration importe Prisma et `bcryptjs`.
 */
export const { GET, POST } = handlers;
