/**
 * Rôles applicatifs — `FCT-104`.
 *
 * Module **pur** : aucune base de données, aucun effet de bord, aucune
 * dépendance à `next-auth` ou à Prisma. Il est donc importable depuis le
 * **middleware** (Edge Runtime) comme depuis les Server Components.
 *
 * ## Pourquoi un module distinct
 *
 * Le catalogue des permissions (`src/server/auth/capabilities.ts`) dépend des
 * rôles, et la carte des routes protégées (`src/server/auth/permissions.ts`)
 * dépend **des deux**. Isoler les rôles dans leur propre module évite tout
 * cycle d'import entre ces trois fichiers : le graphe d'imports reste
 * acyclique, donc importable depuis l'Edge Runtime.
 *
 * | Rôle | Périmètre de référence (`FCT-104`) |
 * | :--- | :--- |
 * | `ADMIN` | administration, validations, rapports, caisse, dettes |
 * | `MANAGER` | validations et rapports (+ caisse et dettes) |
 * | `CASHIER` | caisse et dettes |
 *
 * Le périmètre effectif d'un rôle n'est **plus figé** : il est porté par la
 * matrice rôle → permission stockée en base (`FCT-115`, `FCT-116`) et
 * snapshoté dans la session JWT à la connexion.
 */

/** Rôles applicatifs — `FCT-104`. */
export const APP_ROLES = ["ADMIN", "MANAGER", "CASHIER"] as const;

/** Rôle applicatif. */
export type AppRole = (typeof APP_ROLES)[number];

/**
 * Tous les rôles applicatifs — un utilisateur authentifié, quel que soit son
 * rôle, peut disposer de la caisse et des dettes : c'est la **matrice
 * modifiable** (`FCT-115`) qui décide, pas cette constante.
 */
export const ALL_ROLES: readonly AppRole[] = APP_ROLES;

/**
 * Vérifie qu'une valeur est un rôle applicatif connu.
 *
 * Utilisé au moment de la lecture des claims de session : une claim
 * forgée ou absente ne doit jamais être interprétée comme un rôle valide.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est l'un des trois rôles de `FCT-104`.
 */
export function isAppRole(value: unknown): value is AppRole {
  return (
    typeof value === "string" &&
    (APP_ROLES as readonly string[]).includes(value)
  );
}
