import type { AppRole } from "./roles";

/**
 * Catalogue des permissions — `FCT-114`.
 *
 * ## Des droits **métier**, jamais des routes
 *
 * Une permission décrit **ce que l'utilisateur peut faire** (`encaisser`,
 * `gérer les dettes`, `accéder à l'administration`), et non **où il peut
 * aller**. Le rattachement route → permission requise est **structurel**
 * (`§16.11`) : il vit dans `src/server/auth/permissions.ts` et n'est **pas**
 * modifiable par l'`ADMIN` — ce que l'`ADMIN` modifie, c'est **quelles
 * permissions chaque rôle possède** (`FCT-115`).
 *
 * ## Catalogue dans le code, octrois en base
 *
 * Le catalogue ci-dessous est une **constante typée** : il fait autorité, et
 * la valeur `capability` stockée en base (`RolePermission.capability`) est
 * **validée contre lui**. La base ne porte que les **octrois** (modèle
 * `RolePermission`, §12 v2.4), jamais la définition des droits.
 *
 * ## Module **pur**
 *
 * Aucune dépendance à Prisma, `next-auth` ou `next/headers` : le module est
 * importable depuis le middleware (Edge Runtime), depuis les Server
 * Components et depuis les composants clients.
 */

/** Permissions métier du catalogue — `FCT-114`. */
export const CAPABILITIES = [
  "checkout",
  "debts",
  "stock",
  "purchases",
  "discounts",
  "cashClose",
  "reports",
  "management",
  "users",
  "settings",
  "cashRegisters",
] as const;

/** Permission métier — union de types littéraux, jamais `string`. */
export type Capability = (typeof CAPABILITIES)[number];

/**
 * Vérifie qu'une valeur est une permission du catalogue.
 *
 * Toute valeur lue en base ou dans un jeton de session est filtrée par cette
 * fonction : le catalogue ne peut donc pas **diverger** de la base
 * (`FCT-114`).
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est une permission connue.
 */
export function isCapability(value: unknown): value is Capability {
  return (
    typeof value === "string" &&
    (CAPABILITIES as readonly string[]).includes(value)
  );
}

/**
 * Matrice de permissions **de référence** (rôle → permission) — CDC §14.4.
 *
 * Cette matrice est :
 *
 * - l'**état initial** de la base (amorcé par le seed, §14) ;
 * - le **repli défensif** de {@link import("./role-permissions").getRoleCapabilities}
 *   lorsqu'un rôle ne porte **aucune** ligne en base (base non amorcée) ;
 * - la **matrice par défaut** de `FCT-104`/`FCT-105`, désormais **modifiable**
 *   par l'`ADMIN` (`FCT-115`).
 *
 * | Permission | `ADMIN` | `MANAGER` | `CASHIER` |
 * | :--- | :---: | :---: | :---: |
 * | `checkout` | ✔ | ✔ | ✔ |
 * | `debts` | ✔ | ✔ | ✔ |
 * | `stock` | ✔ | ✔ | — |
 * | `purchases` | ✔ | ✔ | — |
 * | `discounts` | ✔ | ✔ | — |
 * | `cashClose` | ✔ | ✔ | — |
 * | `reports` | ✔ | ✔ | — |
 * | `management` | ✔ | ✔ | — |
 * | `users` | ✔ | — | — |
 * | `settings` | ✔ | — | — |
 * | `cashRegisters` | ✔ | — | — |
 *
 * La permission `cashRegisters` est **dédiée** — Gestion des caisses
 * (création, renommage, désactivation, réactivation) : elle est distincte de
 * `cashClose` (ouvrir **sa** caisse) et de `management` (administrer la
 * boutique), et la matrice de référence l'accorde à l'`ADMIN` **seul** par
 * défaut (`FCT-210`, `FCT-115`).
 */
export const DEFAULT_ROLE_CAPABILITIES: Readonly<
  Record<AppRole, readonly Capability[]>
> = {
  ADMIN: [
    "checkout",
    "debts",
    "stock",
    "purchases",
    "discounts",
    "cashClose",
    "reports",
    "management",
    "users",
    "settings",
    "cashRegisters",
  ],
  MANAGER: [
    "checkout",
    "debts",
    "stock",
    "purchases",
    "discounts",
    "cashClose",
    "reports",
    "management",
  ],
  CASHIER: ["checkout", "debts"],
};

/**
 * Permissions de référence d'un rôle.
 *
 * @param role Rôle considéré.
 * @returns Les permissions de référence du rôle (§14.4).
 */
export function defaultCapabilitiesFor(
  role: AppRole,
): readonly Capability[] {
  return DEFAULT_ROLE_CAPABILITIES[role];
}

/**
 * Lit la claim `capabilities` d'un jeton de session — `FCT-116`.
 *
 * Les valeurs inconnues du catalogue sont **ignorées** : une claim forgée
 * (ou produite par une version antérieure de l'application) ne peut pas
 * accorder un droit qui n'existe pas.
 *
 * @param value Valeur brute de la claim.
 * @returns Les permissions de la claim, ou `null` si la claim est absente
 *          (session émise avant l'introduction des permissions).
 */
export function parseCapabilityClaim(
  value: unknown,
): readonly Capability[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const entries: unknown[] = value;

  return entries.filter((entry): entry is Capability => isCapability(entry));
}

