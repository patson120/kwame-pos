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
 * | Clients | `/customers` | `debts` | `P4.1` ✅ |
 * | Paramètres de boutique | `/admin/settings` | `settings` | `P4.1` ✅ |
 * | Fournisseurs | `/suppliers` | `purchases` | `P2.4` ✅ |
 * | Session de caisse | `/pos/shift` | `cashClose` | `P3.5` ✅ |
 * | Rapports de caisse | `/reports/shifts` | `reports` | `P3.5` ✅ |
 * | Journal des ventes | `/reports/sales` | `reports` | `FCT-312` ✅ |
 * | Utilisateurs / employés | `/admin/users` | `management` | `P1.6` ✅ |
 * | Permissions des rôles | `/admin/roles` | `users` | `P1.7` ✅ |
 * | Caisses (console d'administration) | `/admin/registers` | `cashRegisters` | `P13.3` ✅ |
 * | Tableau de bord | `/analytics` | `reports` | `P4.3` ✅ |
 * | Dépenses | `/admin/expenses` | `management` | `P4.3` ✅ |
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
 * Les deux écrans de **caisse** livrés par le sous-lot `P3.5` en font
 * également partie :
 *
 * | Entrée | Route | Permission du middleware |
 * | :--- | :--- | :--- |
 * | Session de caisse | `/pos/shift` | `cashClose` |
 * | Rapports de caisse | `/reports/shifts` | `reports` |
 *
 * Ils sont placés dans le groupe `admin` : la barre de navigation basse
 * (mobile) reste limitée à « Caisse / Stock / Dettes / Plus » (`UI-07`,
 * `UI-08`), et ces deux destinations rejoignent la section « Administration »
 * de la barre latérale et la feuille « Plus ».
 *
 * Le **journal des ventes** (`/reports/sales`, `FCT-312`) les rejoint : il est
 * protégé par la permission `reports` — le même rattachement que la route
 * `/reports` (§16.11, amendement CDC v2.38). Il est déclaré **juste avant**
 * « Rapports de caisse », le journal des ventes étant le rapport le plus
 * consulté des deux.
 *
 * Le `CASHIER` de la matrice de référence (§14.4) ne porte **ni** `cashClose`
 * **ni** `reports` : les entrées concernées ne lui sont donc **pas**
 * visibles — et il ne peut pas les atteindre, le middleware refusant ces
 * routes. L'`ADMIN` peut en revanche les **accorder** au `CASHIER` depuis
 * `/admin/roles` (`FCT-115`) : les entrées apparaissent alors, et les routes
 * s'ouvrent — la navigation et le contrôle d'accès visant toujours **la
 * même** route avec **la même** permission.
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
  | "customers"
  | "suppliers"
  | "cashSession"
  | "salesJournal"
  | "cashReports"
  | "refunds"
  | "adminUsers"
  | "adminRoles"
  | "dashboard"
  | "expenses"
  | "auditLog"
  | "settings";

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
  | "clients"
  | "suppliers"
  | "cashSession"
  | "salesJournal"
  | "cashReports"
  | "refunds"
  | "adminUsers"
  | "adminRoles"
  | "adminRegisters"
  | "dashboard"
  | "expenses"
  | "auditLog"
  | "settings";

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
    /*
     * L'écran **clients** (`FCT-701`, `FCT-703`, sous-lot `P4.1`) : il est
     * protégé par la permission `debts` — le même rattachement que la route
     * `/debts` (§16.11, CDC v2.20). Il rejoint le groupe `admin` : la barre
     * de navigation basse (mobile) reste limitée à « Caisse / Stock / Dettes
     * / Plus » (`UI-07`, `UI-08`).
     */
    id: "customers",
    href: "/customers",
    labelKey: "clients",
    icon: "customers",
    capability: "debts",
    group: "admin",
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
    id: "cashSession",
    href: "/pos/shift",
    labelKey: "cashSession",
    icon: "cashSession",
    capability: "cashClose",
    group: "admin",
  },
  {
    /*
     * Le **journal des ventes** (`FCT-312`) : consultation de l'historique
     * des ventes de la boutique. L'écran est livré et fonctionne, mais il
     * n'était atteignable que **par URL** — la navigation du shell ne
     * déclarait aucun lien vers lui. Il est protégé par la permission
     * `reports` — le même rattachement que la route `/reports` (§16.11,
     * amendement CDC v2.38). Il rejoint le groupe `admin` : la barre de
     * navigation basse (mobile) reste limitée à « Caisse / Stock / Dettes /
     * Plus » (`UI-07`, `UI-08`), et l'entrée apparaît dans la section
     * « Administration » de la barre latérale et dans la feuille « Plus ».
     *
     * Elle est déclarée **juste avant** « Rapports de caisse » : le journal
     * des ventes est le rapport le plus consulté des deux.
     */
    id: "salesJournal",
    href: "/reports/sales",
    labelKey: "salesJournal",
    icon: "salesJournal",
    capability: "reports",
    group: "admin",
  },
  {
    id: "cashReports",
    href: "/reports/shifts",
    labelKey: "cashReports",
    icon: "cashReports",
    capability: "reports",
    group: "admin",
  },
  {
    /*
     * L'écran de **remboursement** (`FCT-408`, `P3.8c`) : il est protégé
     * par la permission `checkout` — le même rattachement que la route
     * `/pos` (§16.11). Il rejoint le groupe `admin` : la barre de navigation
     * basse (mobile) reste limitée à « Caisse / Stock / Dettes / Plus »
     * (`UI-07`, `UI-08`).
     */
    id: "refunds",
    href: "/pos/refunds",
    labelKey: "refunds",
    icon: "refunds",
    capability: "checkout",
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
  {
    /*
     * La **console des caisses** (`FCT-206`, `FCT-207`, sous-lot `P13.3`) :
     * elle permet de créer, renommer, désactiver et réactiver les postes de
     * travail de la boutique. Elle est protégée par la permission
     * `cashRegisters` — le même rattachement que la route `/admin/registers`
     * (§16.11). Elle rejoint le groupe `admin` : la barre de navigation basse
     * (mobile) reste limitée à « Caisse / Stock / Dettes / Plus » (`UI-07`,
     * `UI-08`).
     *
     * L'icône reprise est celle de la **session de caisse** (`cashSession`) :
     * la table des icônes du shell (`src/components/shell/nav-icons.tsx`) est
     * hors du dépôt de ce sous-lot, l'entrée ne peut donc pas réclamer une
     * icône dédiée sans arbitrage de l'architecte.
     */
    id: "adminRegisters",
    href: "/admin/registers",
    labelKey: "adminRegisters",
    icon: "cashSession",
    capability: "cashRegisters",
    group: "admin",
  },
  {
    /*
     * Le **tableau de bord Admin** (`FCT-802`, sous-lot `P4.3`) : chiffre
     * d'affaires jour/semaine/mois, marge nette réelle, pertes par cause,
     * seuil de rentabilité, dettes, écarts de caisse. Il est protégé par la
     * permission `reports` — le même rattachement que la route `/analytics`
     * (§16.11). Il rejoint le groupe `admin` : la barre de navigation basse
     * (mobile) reste limitée à « Caisse / Stock / Dettes / Plus » (`UI-07`,
     * `UI-08`).
     */
    id: "dashboard",
    href: "/analytics",
    labelKey: "dashboard",
    icon: "dashboard",
    capability: "reports",
    group: "admin",
  },
  {
    /*
     * L'écran des **dépenses** (`FCT-801`, sous-lot `P4.3`) : saisie des
     * charges de la boutique (loyer, ENEO, Camwater, transport, ration,
     * salaires, divers). Il est protégé par la permission `management` — le
     * même rattachement que la route `/admin/*` (§16.11). Il rejoint le
     * groupe `admin` : la barre de navigation basse (mobile) reste limitée à
     * « Caisse / Stock / Dettes / Plus » (`UI-07`, `UI-08`).
     */
    id: "expenses",
    href: "/admin/expenses",
    labelKey: "expenses",
    icon: "expenses",
    capability: "management",
    group: "admin",
  },
  {
    /*
     * L'écran du **journal d'audit** (`FCT-805`, sous-lot `P4.4`) : consultation
     * du journal **append-only** (`SEC-01`), filtrable par utilisateur, action
     * et date, avec le rapport hebdomadaire des anomalies (`SEC-04`). Il est
     * protégé par la permission `management` — le même rattachement que la
     * route `/admin/*` (§16.11). Il rejoint le groupe `admin` : la barre de
     * navigation basse (mobile) reste limitée à « Caisse / Stock / Dettes /
     * Plus » (`UI-07`, `UI-08`).
     */
    id: "auditLog",
    href: "/admin/audit",
    labelKey: "auditLog",
    icon: "auditLog",
    capability: "management",
    group: "admin",
  },
  {
    /*
     * L'écran de **paramètres de la boutique** (`FCT-702`, sous-lot `P4.1`) :
     * nom de la boutique, quartier, téléphone et valeur du point de fidélité.
     * Il est protégé par la permission `settings` — le même rattachement que
     * la route `/admin/settings` (§16.11, CDC v2.20). Il rejoint le groupe
     * `admin` : la barre de navigation basse (mobile) reste limitée à
     * « Caisse / Stock / Dettes / Plus » (`UI-07`, `UI-08`).
     */
    id: "settings",
    href: "/admin/settings",
    labelKey: "settings",
    icon: "settings",
    capability: "settings",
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
 * Découpe un chemin en **segments** (les segments vides sont ignorés).
 *
 * @param path Chemin de la requête ou route d'une entrée.
 * @returns Les segments du chemin.
 */
function shellSegments(path: string): string[] {
  return path.split("/").filter((segment) => segment.length > 0);
}

/**
 * Indique si un chemin correspond à une route, **par segment**.
 *
 * La correspondance respecte la frontière de segment : `/pos` correspond à
 * `/pos` et à `/pos/123`, mais pas à `/possession` ; `/pos/shift` correspond à
 * `/pos/shift` et à ses descendants, mais pas à `/pos/shiftfoo` (le segment
 * `shiftfoo` n'est pas le segment `shift`).
 *
 * @param pathname Chemin de la requête.
 * @param href Route de l'entrée.
 * @returns `true` si le chemin est la route ou l'une de ses descendantes.
 */
function matchesShellRoute(pathname: string, href: string): boolean {
  const target = shellSegments(pathname);
  const entry = shellSegments(href);

  if (entry.length > target.length) {
    return false;
  }

  return entry.every((segment, index) => segment === target[index]);
}

/**
 * Indique si un chemin n'est qu'une **approximation** d'une route plus
 * précise connue — `/pos/shiftfoo` pour la route `/pos/shift`.
 *
 * Une telle URL ne correspond à **aucune** page réelle de l'application :
 * aucune entrée ne doit donc être surlignée, y compris l'entrée parente
 * (`/pos`), qui mesurerait un lien vers une page qui n'existe pas.
 *
 * @param pathname Chemin de la requête.
 * @param href Route de l'entrée candidate.
 * @returns `true` si le chemin est une approximation d'une route plus précise.
 */
function isNearMissRoute(pathname: string, href: string): boolean {
  const target = shellSegments(pathname);
  const entry = shellSegments(href);

  if (entry.length >= target.length) {
    return false;
  }

  const extra = target[entry.length] ?? "";

  return SHELL_NAV_ENTRIES.some((other) => {
    const deeper = shellSegments(other.href);

    if (deeper.length <= entry.length) {
      return false;
    }

    if (!entry.every((segment, index) => segment === deeper[index])) {
      return false;
    }

    const next = deeper[entry.length] ?? "";

    return extra !== next && extra.startsWith(next);
  });
}

/**
 * Indique si une route correspond à l'entrée active.
 *
 * ## L'entrée **la plus spécifique** l'emporte
 *
 * Une entrée n'est active que si elle est la plus précise des entrées dont
 * la route correspond au chemin demandé. Sur `/pos/shift`, l'entrée
 * « Session de caisse » (`/pos/shift`) est donc active, et **pas** l'entrée
 * « Caisse » (`/pos`) : une seule entrée est surlignée à la fois, et une
 * page n'est jamais annoncée deux fois (`NFR-07`).
 *
 * ## La correspondance reste **par segment**
 *
 * `/pos` correspond à `/pos` et à `/pos/123`, mais pas à `/possession` ;
 * `/pos/shift` correspond à `/pos/shift` et à ses descendants, mais pas à
 * `/pos/shiftfoo`.
 *
 * ## Une URL qui n'existe pas ne surligne **rien**
 *
 * `/pos/shiftfoo` n'est qu'une approximation de `/pos/shift` : elle ne
 * correspond à aucune page, et ne doit donc activer **aucune** entrée — pas
 * même l'entrée parente `/pos`.
 *
 * @param pathname Chemin de la requête.
 * @param href Route de l'entrée.
 * @returns `true` si l'entrée est active.
 */
export function isShellEntryActive(pathname: string, href: string): boolean {
  const candidates = SHELL_NAV_ENTRIES.filter((entry) =>
    matchesShellRoute(pathname, entry.href),
  );

  if (candidates.length === 0) {
    return false;
  }

  const best = candidates.reduce((longest, entry) =>
    shellSegments(entry.href).length > shellSegments(longest.href).length
      ? entry
      : longest,
  );

  if (isNearMissRoute(pathname, best.href)) {
    return false;
  }

  return best.href === href;
}
