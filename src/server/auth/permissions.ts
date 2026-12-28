import { ALL_ROLES, APP_ROLES, isAppRole, type AppRole } from "./roles";
import type { Capability } from "./capabilities";

/**
 * Carte des permissions par route — `FCT-104`, `FCT-105`, `FCT-114`,
 * `FCT-116`, `SEC-05`.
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
 *    la carte « route → permission requise » est donc couverte par des tests
 *    déterministes (`src/lib/__tests__/auth-permissions.test.ts`).
 *
 * ## La permission est le SEUL critère d'accès — `FCT-116`
 *
 * Le CDC (`FCT-116`) est explicite : les permissions sont « appliquées par le
 * **middleware** (route → permission requise) ». L'accès à une route
 * protégée est donc décidé par la **seule permission requise** par cette
 * route (§16.11) : la session est acceptée si et **seulement si** cette
 * permission figure dans les permissions portées par le jeton.
 *
 * Aucune liste de rôles n'intervient dans la décision : la seule chose que
 * l'`ADMIN` configure (`FCT-115`), c'est **quelles permissions chaque rôle
 * possède** — et c'est cette matrice qui décide de tout l'accès. C'est
 * précisément ce qui rend la fonctionnalité utile : **accorder** une
 * permission à un rôle **ouvre** la route correspondante, **la retirer** la
 * ferme.
 *
 * | Route | Permission requise | Exigence d'origine |
 * | :--- | :--- | :--- |
 * | `/pos` | `checkout` | `FCT-105` (tous les rôles) |
 * | `/debts` | `debts` | `FCT-105` (tous les rôles) |
 * | `/admin/*` | `management` | `FCT-105` (Admin/Manager) |
 * | `/analytics` | `reports` | `FCT-105` (Admin/Manager) |
 * | `/inventory` | `stock` | `FCT-105` (Admin/Manager) |
 * | `/suppliers` | `purchases` | `FCT-105` (Admin/Manager) |
 * | `/pos/shift` | `cashClose` | `FCT-201`…`FCT-203`, `RG-020`, `RG-021` (CDC v2.8) |
 * | `/reports/shifts` | `reports` | `FCT-204`, `FCT-205`, `§13.3` (CDC v2.8) |
 * | `/reports/sales` | `reports` | `FCT-312` (journal des ventes, CDC v2.38) |
 * | `/pos/refunds` | `checkout` | `FCT-408` (CDC v2.19) |
 * | `/customers` | `debts` | `FCT-701`, `FCT-703` (CDC v2.20) |
 * | `/admin/settings` | `settings` | `FCT-702` (CDC v2.20) |
 * | `/admin/registers` | `cashRegisters` | `FCT-206`, `FCT-210` (CDC v2.33) |
 *
 * Ce tableau est le **miroir exact** du §16.11 du CDC (v2.20) : route →
 * permission → exigence d'origine. Il est reproduit ici, dans l'ordre du
 * CDC, pour que la carte exécutable (`ROUTE_PERMISSIONS`, ci-dessous) puisse
 * être confrontée à sa source sans quitter ce fichier.
 *
 * La troisième colonne n'est **pas** une contrainte : elle documente la
 * provenance du rattachement. Les rôles qui portent chaque permission par
 * défaut sont ceux de la **matrice de référence** du CDC (§14.4) — `ADMIN`,
 * `MANAGER` et `CASHIER` pour `checkout` et `debts` ; `ADMIN` et `MANAGER`
 * pour `stock`, `purchases`, `cashClose`, `reports` et `management` ; `ADMIN`
 * seul pour `users` et `settings`. Dès que l'`ADMIN` modifie la matrice, c'est
 * elle qui fait foi.
 *
 * `/admin/roles` n'est pas la seule route `/admin/*` dont la permission requise
 * n'est pas `management` : `/admin/settings` exige `settings` et
 * `/admin/registers` exige `cashRegisters`. Chacune d'elles est donc rafraîchie
 * par une règle plus spécifique dans `ROUTE_PERMISSIONS`, évaluée **en
 * premier** (elle précède `/admin` dans la liste ci-dessous). La permission
 * `cashRegisters` est **dédiée** : elle ne vaut ni `management` (administrer
 * la boutique) ni `cashClose` (ouvrir **sa** caisse) — `FCT-210`.
 */

/** Rôles applicatifs — `FCT-104`. */
export { ALL_ROLES, APP_ROLES, isAppRole };
export type { AppRole };

/** Règle de protection d'une route. */
export interface RoutePermission {
  /**
   * Préfixe de route protégé (le préfixe couvre la route elle-même et toutes
   * ses sous-routes : `/admin` protège `/admin` et `/admin/utilisateurs`).
   */
  readonly prefix: string;
  /**
   * Permission métier exigée pour accéder à la route — `FCT-114`, `FCT-116`.
   *
   * C'est le **seul** critère d'accès : le rôle n'intervient pas.
   */
  readonly capability: Capability;
}

/**
 * Routes protégées par le middleware — `FCT-105`, `FCT-114`, `FCT-116`.
 *
 * L'ordre est significatif : la première règle satisfaite l'emporte. La
 * règle `/admin/roles` (permission `users`) précède donc la règle `/admin`
 * (permission `management`), et il en va de même de `/admin/settings`
 * (`settings`) et de `/admin/registers` (`cashRegisters`).
 */
export const ROUTE_PERMISSIONS: readonly RoutePermission[] = [
  // La règle `/pos/shift` (permission `cashClose`) précède la règle `/pos`
  // (permission `checkout`) : la première règle satisfaite l'emporte, et la
  // caisse (ouverture, Pay-In/Out, clôture à l'aveugle) doit exiger
  // `cashClose` — jamais `checkout` (`§16.11`, CDC v2.8).
  { prefix: "/pos/shift", capability: "cashClose" },
  { prefix: "/pos", capability: "checkout" },
  { prefix: "/debts", capability: "debts" },
  // Le carnet clients exige `debts` : il porte les dettes et la fidélité du
  // client, et l'ADMIN peut retirer `debts` au rôle pour le fermer
  // (§16.11, CDC v2.20, `FCT-701`, `FCT-703`).
  { prefix: "/customers", capability: "debts" },
  { prefix: "/admin/roles", capability: "users" },
  // La règle `/admin/settings` (permission `settings`) précède la règle
  // `/admin` (permission `management`) : la première règle satisfaite
  // l'emporte, et les paramètres de boutique (nom, quartier, téléphone,
  // valeur du point de fidélité) exigent `settings` — jamais `management`
  // (§16.11, CDC v2.20, `FCT-702`).
  { prefix: "/admin/settings", capability: "settings" },
  // La règle `/admin/registers` (permission `cashRegisters`) précède la règle
  // `/admin` (permission `management`) : la première règle satisfaite l'emporte,
  // et la console des caisses exige `cashRegisters` — jamais `management`
  // (`FCT-206`, `FCT-210`, §16.11, CDC v2.33).
  { prefix: "/admin/registers", capability: "cashRegisters" },
  { prefix: "/admin", capability: "management" },
  { prefix: "/analytics", capability: "reports" },
  // Toute la famille `/reports` exige `reports` : l'historique des shifts,
  // le **journal des ventes** (`/reports/sales`, `FCT-312`) et leurs vues
  // d'impression. La règle `/reports/shifts` devient **redondante** — elle est
  // conservée telle quelle, la première règle satisfaite l'emportant et les
  // deux exigeant la même permission (`FCT-105`, `FCT-116`, §16.11).
  { prefix: "/reports/shifts", capability: "reports" },
  { prefix: "/reports", capability: "reports" },
  { prefix: "/inventory", capability: "stock" },
  { prefix: "/suppliers", capability: "purchases" },
];

/**
 * Routes accessibles sans session authentifiée.
 *
 * `/login` porte l'écran de connexion, `/unauthorized` la page 403 (elle doit
 * rester atteignable par un utilisateur authentifié dont les permissions sont
 * insuffisantes, sinon le middleware bouclerait) et `/` la page d'accueil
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
 * - `allowed` : la session est requise et porte la permission requise ;
 * - `forbidden` : la session est valide mais ne porte pas la permission
 *   requise.
 */
export type AccessDecision =
  | "public"
  | "unauthenticated"
  | "allowed"
  | "forbidden";

/**
 * Décide l'accès d'une session à une route — `FCT-116`.
 *
 * L'accès est accordé si et **seulement si** la session porte la
 * **permission requise** par la route. Le rôle n'intervient pas : c'est la
 * matrice rôle → permission, modifiable par l'`ADMIN` (`FCT-115`), qui
 * détermine l'accès.
 *
 * Les permissions de la session sont le **snapshot** de la matrice au moment
 * de la connexion : un changement de matrice ne prend effet qu'à la
 * **prochaine connexion** (`FCT-116`, cohérent avec `FCT-113`).
 *
 * @param pathname Chemin de la requête.
 * @param capabilities Permissions portées par la session (`null` si aucune
 *                     session valide n'est présente).
 * @returns La décision d'accès.
 */
export function resolveAccess(
  pathname: string,
  capabilities: readonly Capability[] | null,
): AccessDecision {
  if (isPublicPath(pathname)) {
    return "public";
  }

  if (capabilities === null) {
    return "unauthenticated";
  }

  const permission = findRoutePermission(pathname);

  if (permission === null) {
    return "allowed";
  }

  return capabilities.includes(permission.capability) ? "allowed" : "forbidden";
}
