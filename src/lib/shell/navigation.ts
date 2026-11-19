import type { Capability } from "@/server/auth/capabilities";

/**
 * Navigation du **shell applicatif** — `UI-07`, `UI-08`, `FCT-105`, `FCT-116`.
 *
 * ## Le filtrage est **côté serveur**
 *
 * Une entrée de navigation n'apparaît que si la session détient la permission
 * requise. Le filtrage est effectué ici, sur le **snapshot de permissions**
 * porté par le jeton de session (`FCT-116`) : il ne dépend **jamais** d'un
 * paramètre d'URL, et le client ne reçoit que les entrées qu'il a le droit de
 * voir.
 *
 * Le **middleware** (`src/middleware.ts`) applique la même permission à la
 * route elle-même : la navigation et l'accès sont donc cohérents, et une
 * entrée de navigation n'est jamais un raccourci vers une page interdite.
 *
 * ## Les routes cibles
 *
 * | Entrée | Route | Permission | Livraison de la route |
 * | :--- | :--- | :--- | :--- |
 * | Caisse | `/pos` | `checkout` | `P3.1` (phase 3) |
 * | Stock | `/inventory` | `stock` | `P2` (phase 2) |
 * | Dettes | `/debts` | `debts` | `P4` (phase 4) |
 * | Fournisseurs | `/suppliers` | `purchases` | `P2.4` ✅ |
 * | Utilisateurs / employés | `/admin/users` | `management` | `P1.6` ✅ |
 * | Permissions des rôles | `/admin/roles` | `users` | `P1.7` ✅ |
 *
 * Les routes `/pos`, `/inventory` et `/debts` appartiennent aux phases
 * suivantes : leurs entrées de navigation sont livrées par le shell (contrat du
 * plan), mais les pages elles-mêmes n'existent pas encore.
 *
 * ## Les écrans métier vivent dans le groupe `admin`
 *
 * Le groupe `admin` alimente la section « Administration » de la barre latérale
 * et la feuille « Plus » (mobile) : il accueille les destinations
 * **secondaires** du shell. La barre de navigation basse (mobile) reste
 * limitée aux trois écrans métier du groupe `primary` (Caisse / Stock /
 * Dettes) plus le bouton « Plus » — `UI-07`, `UI-08`.
 *
 * L'écran « Fournisseurs » (`/suppliers`, sous-lot `P2.4`) en fait partie : il
 * est protégé par la permission `purchases`, la même que celle qu'applique le
 * middleware à la route `/suppliers` (`src/server/auth/permissions.ts`). Il est
 * donc visible exactement par les sessions qui peuvent l'atteindre.
 *
 * ## Le libellé n'est pas la route
 *
 * L'entrée se nomme « Stock » (`UI-07`), mais sa cible est **`/inventory`** :
 * c'est la route de l'écran de stock dans le CDC (`FCT-105`, `§16.11`), et
 * c'est elle que le middleware protège par la permission `stock`. La
 * navigation et le contrôle d'accès visent donc **la même route**.
 */

/** Identifiant visuel d'une entrée de navigation (icône Lucide). */
export type ShellNavIcon =
  | "checkout"
  | "stock"
  | "debts"
  | "suppliers"
  | "adminUsers"
  | "adminRoles";

/** Groupe de navigation ( barre principale / administration ). */
export type ShellNavGroup = "primary" | "admin";

/**
 * Clés de traduction des libellés de navigation (namespace `nav`).
 *
 * Le type est **littéral** : les clés sont vérifiées à la compilation par
 * `next-intl`, une clé de traduction inexistante ne peut donc pas passer
 * inaperçue (`I18N-03`).
 */
export type ShellNavLabelKey =
  | "pos"
  | "stock"
  | "debts"
  | "suppliers"
  | "adminUsers"
  | "adminRoles";

/** Entrée de navigation du shell. */
export interface ShellNavEntry {
  /** Identifiant stable de l'entrée. */
  readonly id: string;
  /** Route cible. */
  readonly href: string;
  /** Clé de traduction, dans le namespace `nav`. */
  readonly labelKey: ShellNavLabelKey;
  /** Icône associée. */
  readonly icon: ShellNavIcon;
  /** Permission requise pour voir l'entrée — `FCT-116`. */
  readonly capability: Capability;
  /** Groupe d'appartenance. */
  readonly group: ShellNavGroup;
}

/**
 * Entrées de navigation du shell — `UI-07`, `UI-08`.
 *
 * La barre de navigation basse (mobile) affiche le groupe `primary` ; le
 * groupe `admin` alimente la section « Administration » de la barre latérale
 * (tablette / desktop) et la feuille « Plus » (mobile).
 *
 * Le groupe `primary` est **figé** : Caisse, Stock, Dettes — la barre basse
 * mobile doit rester limitée à ces trois entrées plus le bouton « Plus »
 * (`UI-07`). Tout écran métier supplémentaire (comme « Fournisseurs ») rejoint
 * le groupe `admin`, qui n'affecte pas la barre basse.
 */
export const SHELL_NAV_ENTRIES: readonly ShellNavEntry[] = [
  {
    id: "pos",
    href: "/pos",
    labelKey: "pos",
    icon: "checkout",
    capability: "checkout",
    group: "primary",
  },
  {
    id: "stock",
    href: "/inventory",
    labelKey: "stock",
    icon: "stock",
    capability: "stock",
    group: "primary",
  },
  {
    id: "debts",
    href: "/debts",
    labelKey: "debts",
    icon: "debts",
    capability: "debts",
    group: "primary",
  },
  {
    id: "suppliers",
    href: "/suppliers",
    labelKey: "suppliers",
    icon: "suppliers",
    capability: "purchases",
    group: "admin",
  },
  {
    id: "adminUsers",
    href: "/admin/users",
    labelKey: "adminUsers",
    icon: "adminUsers",
    capability: "management",
    group: "admin",
  },
  {
    id: "adminRoles",
    href: "/admin/roles",
    labelKey: "adminRoles",
    icon: "adminRoles",
    capability: "users",
    group: "admin",
  },
];

/** Navigation résolue pour une session. */
export interface ShellNavigation {
  /** Entrées de la barre de navigation basse (mobile). */
  readonly primary: readonly ShellNavEntry[];
  /** Entrées d'administration (barre latérale, feuille « Plus »). */
  readonly admin: readonly ShellNavEntry[];
}

/**
 * Filtre les entrées de navigation selon les permissions de la session.
 *
 * @param capabilities Permissions portées par la session.
 * @returns Les entrées visibles, réparties par groupe.
 */
export function resolveShellNavigation(
  capabilities: readonly Capability[],
): ShellNavigation {
  const isAllowed = (entry: ShellNavEntry): boolean =>
    capabilities.includes(entry.capability);

  return {
    primary: SHELL_NAV_ENTRIES.filter(
      (entry) => entry.group === "primary" && isAllowed(entry),
    ),
    admin: SHELL_NAV_ENTRIES.filter(
      (entry) => entry.group === "admin" && isAllowed(entry),
    ),
  };
}

/**
 * Indique si une route correspond à l'entrée active.
 *
 * La correspondance respecte la frontière de segment : `/pos` correspond à
 * `/pos` et à `/pos/123`, mais pas à `/possession`.
 *
 * @param pathname Chemin de la requête.
 * @param href Route de l'entrée.
 * @returns `true` si l'entrée est active.
 */
export function isShellEntryActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
