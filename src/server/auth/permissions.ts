/**
 * Carte des permissions par route et par rôle — `FCT-104`, `FCT-105`, `SEC-05`.
 *
 * ## Pourquoi un module **pur**
 *
 * Ce module ne dépend **ni** de Prisma, **ni** de `bcryptjs`, **ni** de
 * `next-auth` : il ne contient que des données et des fonctions sans effet de
 * bord. Conséquences :
 *
 *  - il est importable depuis le **middleware** (`src/middleware.ts`), qui
 *    s'exécute en **Edge Runtime** (aucun accès à Node.js, aucune connexion à
 *    PostgreSQL) ;
 *  - il est **testable unitairement**, sans base de données ni serveur HTTP —
 *    la carte « route → rôles autorisés » est donc couverte par des tests
 *    déterministes (`src/lib/__tests__/auth-permissions.test.ts`).
 *
 * ## Les rôles — `FCT-104`
 *
 * | Rôle | Périmètre |
 * | :--- | :--- |
 * | `ADMIN` | Tout : administration, validations, rapports, caisse, dettes |
 * | `MANAGER` | Validations et rapports (+ caisse et dettes) |
 * | `CASHIER` | Caisse et dettes |
 *
 * Le périmètre est formalisé par les **capacités** (`Capability`) : chaque
 * rôle détient un ensemble de capacités, et chaque route protégée exige une
 * capacité. Le même modèle sert donc `FCT-104` (qui énumère les périmètres
 * par rôle) et `FCT-105` (qui énumère les routes protégées).
 */

/** Rôles applicatifs — `FCT-104`. */
export const APP_ROLES = ["ADMIN", "MANAGER", "CASHIER"] as const;

/** Rôle applicatif. */
export type AppRole = (typeof APP_ROLES)[number];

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

/**
 * Tous les rôles applicatifs — un utilisateur authentifié, quel que soit son
 * rôle, est autorisé sur les routes « caisse » et « dettes » (`FCT-105`).
 */
export const ALL_ROLES: readonly AppRole[] = APP_ROLES;

/**
 * Capacités fonctionnelles — périmètre de chaque rôle (`FCT-104`).
 *
 * - `checkout` : la caisse (`/pos`) ;
 * - `debts` : le carnet de dettes (`/debts`) ;
 * - `management` : administration, validations et rapports.
 */
export type Capability = "checkout" | "debts" | "management";

/**
 * Capacités détenues par chaque rôle — `FCT-104`.
 *
 * `ADMIN` détient toutes les capacités ; `MANAGER` détient les validations et
 * les rapports (`management`) ainsi que la caisse et les dettes ; `CASHIER`
 * ne détient que la caisse et les dettes.
 */
export const ROLE_CAPABILITIES: Readonly<
  Record<AppRole, readonly Capability[]>
> = {
  ADMIN: ["checkout", "debts", "management"],
  MANAGER: ["checkout", "debts", "management"],
  CASHIER: ["checkout", "debts"],
};

/**
 * Indique si un rôle détient une capacité.
 *
 * @param role Rôle contrôlé.
 * @param capability Capacité recherchée.
 * @returns `true` si le rôle détient la capacité.
 */
export function can(role: AppRole, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}

/** Règle de protection d'une route. */
export interface RoutePermission {
  /**
   * Préfixe de route protégé (le préfixe couvre la route elle-même et toutes
   * ses sous-routes : `/admin` protège `/admin` et `/admin/utilisateurs`).
   */
  readonly prefix: string;
  /** Capacité exigée pour accéder à la route. */
  readonly capability: Capability;
}

/**
 * Routes protégées par le middleware — `FCT-105`.
 *
 * - `/pos` et `/debts` : **tous** les rôles authentifiés ;
 * - `/admin/*`, `/analytics`, `/inventory`, `/suppliers` : `ADMIN` et
 *   `MANAGER` uniquement.
 */
export const ROUTE_PERMISSIONS: readonly RoutePermission[] = [
  { prefix: "/pos", capability: "checkout" },
  { prefix: "/debts", capability: "debts" },
  { prefix: "/admin", capability: "management" },
  { prefix: "/analytics", capability: "management" },
  { prefix: "/inventory", capability: "management" },
  { prefix: "/suppliers", capability: "management" },
];

/**
 * Routes accessibles sans session authentifiée.
 *
 * `/login` porte l'écran de connexion, `/unauthorized` la page 403 (elle doit
 * rester atteignable par un utilisateur authentifié dont le rôle est
 * insuffisant, sinon le middleware bouclerait) et `/` la page d'accueil
 * publique.
 */
export const PUBLIC_PATHS: readonly string[] = [
  "/",
  "/login",
  "/unauthorized",
];

/**
 * Indique si une route est accessible sans session.
 *
 * @param pathname Chemin de la requête (sans query string).
 * @returns `true` si la route est publique.
 */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => {
    if (path === "/") {
      return pathname === "/";
    }
    return pathname === path || pathname.startsWith(`${path}/`);
  });
}

/**
 * Retrouve la règle de protection d'une route.
 *
 * La correspondance respecte la frontière de segment : `/admin` protège
 * `/admin` et `/admin/utilisateurs`, mais **pas** `/administration`.
 *
 * @param pathname Chemin de la requête.
 * @returns La règle applicable, ou `null` si la route n'est pas listée.
 */
export function findRoutePermission(
  pathname: string,
): RoutePermission | null {
  const match = ROUTE_PERMISSIONS.find(
    (permission) =>
      pathname === permission.prefix ||
      pathname.startsWith(`${permission.prefix}/`),
  );

  return match ?? null;
}

/**
 * Décision d'accès du middleware.
 *
 * - `public` : la route est accessible sans session ;
 * - `unauthenticated` : une session est requise ;
 * - `allowed` : la session est requise et le rôle suffit ;
 * - `forbidden` : la session est valide mais le rôle est insuffisant.
 */
export type AccessDecision =
  | "public"
  | "unauthenticated"
  | "allowed"
  | "forbidden";

/**
 * Décide de l'accès d'un rôle à une route.
 *
 * @param pathname Chemin de la requête.
 * @param role Rôle de l'utilisateur authentifié, `null` si absent.
 * @returns La décision d'accès.
 */
export function resolveAccess(
  pathname: string,
  role: AppRole | null,
): AccessDecision {
  if (isPublicPath(pathname)) {
    return "public";
  }

  if (role === null) {
    return "unauthenticated";
  }

  const permission = findRoutePermission(pathname);

  if (permission === null) {
    return "allowed";
  }

  return can(role, permission.capability) ? "allowed" : "forbidden";
}
