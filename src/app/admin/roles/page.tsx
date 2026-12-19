import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { RoleMatrix } from "@/components/admin/roles/role-matrix";
import type { RolePermissionErrorCode } from "@/lib/role-messages";
import { ROLE_PERMISSION_ERROR_MESSAGE_KEYS } from "@/lib/role-messages";
import { auth } from "@/server/auth/config";
import type { Capability } from "@/server/auth/capabilities";
import { ROUTE_PERMISSIONS } from "@/server/auth/permissions";
import { canEditRoleMatrix } from "@/server/auth/role-permission-guards";
import {
  listRoleCapabilityMatrix,
  listRolePermissionAuditEntries,
} from "@/server/auth/role-permissions";

/**
 * Écran des permissions par rôle — `FCT-114` → `FCT-119`.
 *
 * ## Accès
 *
 * L'écran est réservé à l'`ADMIN` porteur de la permission `users`
 * (`FCT-119`). Le **middleware** applique déjà cette règle : un `MANAGER`
 * sans la permission `users` reçoit une **403** (`/unauthorized`). La
 * vérification faite ici est une **défense en profondeur** : elle protège
 * l'écran même si la règle du middleware était contournée.
 *
 * ## Contenu
 *
 * - la **matrice** rôle × permissions, lue en base (`FCT-115`) ;
 * - le **rattachement structurel** route → permission (§16.11), affiché en
 *   lecture seule ;
 * - le **journal d'audit** des modifications (`FCT-118`), en lecture seule
 *   (`SEC-01`).
 *
 * ## Rendu dynamique
 *
 * La page dépend de la session (qui administre ?) et de l'état de la base
 * (quelles permissions sont accordées ?) : le rendu est donc **dynamique**.
 */
export const dynamic = "force-dynamic";

/**
 * codes d'erreur lisibles dans l'URL après un refus.
 */
const REPORTED_ERROR_CODES: readonly RolePermissionErrorCode[] = [
  "forbidden",
  "invalid-input",
  "last-admin-permission",
  "unknown",
];

/**
 * Vérifie qu'une valeur est un code d'erreur signalable par l'URL.
 *
 * @param value Valeur à vérifier.
 * @returns `true` si la valeur est un code d'erreur connu.
 */
function isReportableError(value: string): value is RolePermissionErrorCode {
  return (REPORTED_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Extrait le code d'erreur éventuellement signalé par l'URL.
 *
 * @param value Valeur brute du paramètre de requête.
 * @returns Le code d'erreur, ou `null` si la valeur n'en est pas un.
 */
function readReportedError(
  value: string | string[] | undefined,
): RolePermissionErrorCode | null {
  const candidate = Array.isArray(value) ? value[0] : value;

  if (candidate === undefined) {
    return null;
  }

  return isReportableError(candidate) ? candidate : null;
}

/**
 * Construit le rattachement permission → routes (§16.11).
 *
 * @returns Les routes concernées par chaque permission.
 */
function buildCapabilityRoutes(): Readonly<
  Record<Capability, readonly string[]>
> {
  const routes: Record<Capability, string[]> = {
    checkout: [],
    debts: [],
    stock: [],
    purchases: [],
    discounts: [],
    cashClose: [],
    reports: [],
    management: [],
    users: [],
    settings: [],
  };

  for (const permission of ROUTE_PERMISSIONS) {
    routes[permission.capability].push(permission.prefix);
  }

  return routes;
}

/**
 * Écran des permissions par rôle.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function AdminRolesPage({
  searchParams,
}: {
  /**
   * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30`
   * § 4.2, Règle 1) : la compatibilité synchrone de `next@15` est retirée.
   */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/roles");
  }

  // Défense en profondeur : le middleware a déjà servi une 403 à un
  // utilisateur sans la permission `users` (`FCT-119`).
  if (!user.capabilities.includes("users")) {
    redirect("/unauthorized");
  }

  const canEdit = canEditRoleMatrix(user.role, user.capabilities);

  const [matrix, entries] = await Promise.all([
    listRoleCapabilityMatrix(),
    listRolePermissionAuditEntries(),
  ]);

  // L'horodatage est formaté **côté serveur**, dans la locale de la requête :
  // le formatage côté client provoquerait une divergence d'hydratation.
  const formatter = await getFormatter();

  const auditEntries = entries.map((entry) => ({
    id: entry.id,
    action: entry.action,
    actorName: entry.actorName,
    role: entry.role,
    capability: entry.capability,
    granted: entry.granted,
    createdAtLabel: formatter.dateTime(new Date(entry.createdAt), {
      dateStyle: "short",
      timeStyle: "medium",
    }),
  }));

  const t = await getTranslations("roles");
  const params = await searchParams;
  const reportedError = readReportedError(params["error"]);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>

      {reportedError !== null ? (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {t(ROLE_PERMISSION_ERROR_MESSAGE_KEYS[reportedError])}
        </p>
      ) : null}

      {!canEdit ? (
        <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-clay-sm">
          {t("readOnlyNotice")}
        </p>
      ) : null}

      <RoleMatrix
        matrix={matrix}
        canEdit={canEdit}
        routes={buildCapabilityRoutes()}
        auditEntries={auditEntries}
      />
    </section>
  );
}
