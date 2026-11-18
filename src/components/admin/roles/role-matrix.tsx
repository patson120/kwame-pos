"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import {
  ROLE_CAPABILITY_DESCRIPTION_KEYS,
  ROLE_CAPABILITY_LABEL_KEYS,
  ROLE_LABEL_KEYS,
  rolePermissionAuditStateKey,
  type CapabilityRoutesView,
  type RoleAuditEntryView,
  type RoleCapabilityMatrixView,
} from "@/lib/role-messages";
import { cn } from "@/lib/utils";
import { CAPABILITIES, type Capability } from "@/server/auth/capabilities";
import { APP_ROLES, type AppRole } from "@/server/auth/permissions";
import { updateRolePermissionAction } from "@/server/auth/role-permissions-actions";

/**
 * Matrice des permissions par rôle — `FCT-119`.
 *
 * ## Ce que fait l'écran
 *
 * L'`ADMIN` y **ajoute ou retire** une permission à un rôle : chaque case à
 * cocher porte la permission métier d'une colonne et le rôle d'une ligne. La
 * modification est **écrite par une Server Action** (`NFR-03`) : le composant
 * n'accède jamais à la base.
 *
 * ## Rattachement route → permission
 *
 * La colonne « routes concernées » affiche, en lecture seule, le rattachement
 * **structurel** du CDC (§16.11) : l'`ADMIN` voit ainsi l'effet de chaque
 * case — la permission `debts` conditionne `/debts`, la permission
 * `management` conditionne `/admin/*`…
 *
 * ## Effet différé
 *
 * Une modification ne s'applique qu'à la **prochaine connexion** des
 * utilisateurs concernés : leurs sessions en cours conservent les permissions
 * de leur connexion (`FCT-116`, cohérent avec `FCT-113`). L'écran le
 * rappelle explicitement.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Chaque case est une cible tactile d'au moins 48 × 48 px (la étiquette qui
 * l'entoure), porte un `aria-label` explicite (permission + rôle) et le
 * tableau expose des en-têtes de portée (`scope`).
 */

/** Propriétés de l'écran de la matrice des permissions. */
export interface RoleMatrixProps {
  /** Permissions accordées, par rôle. */
  readonly matrix: RoleCapabilityMatrixView;
  /** `true` si l'utilisateur courant peut modifier la matrice. */
  readonly canEdit: boolean;
  /** Routes concernées par chaque permission (§16.11). */
  readonly routes: CapabilityRoutesView;
  /** Entrées du journal d'audit de la matrice. */
  readonly auditEntries: readonly RoleAuditEntryView[];
}

/**
 * Propriétés d'une case à cocher de la matrice.
 */
interface PermissionCellProps {
  /** Rôle concerné. */
  readonly role: AppRole;
  /** Permission concernée. */
  readonly capability: Capability;
  /** `true` si la permission est actuellement accordée au rôle. */
  readonly granted: boolean;
  /** `true` si la case est verrouillée (lecture seule). */
  readonly disabled: boolean;
}

/**
 * Case à cocher d'une permission pour un rôle.
 *
 * @param props Propriétés de la case.
 * @returns La case.
 */
function PermissionCell({
  role,
  capability,
  granted,
  disabled,
}: PermissionCellProps) {
  const t = useTranslations("roles");

  return (
    <form action={updateRolePermissionAction} className="flex justify-center">
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="capability" value={capability} />
      <label
        className={cn(
          "flex min-h-touch min-w-touch items-center justify-center rounded-2xl transition-colors",
          disabled ? "opacity-55" : "cursor-pointer hover:bg-secondary",
        )}
      >
        <input
          type="checkbox"
          name="granted"
          value="1"
          defaultChecked={granted}
          disabled={disabled}
          className="size-6 accent-primary"
          aria-label={t("cellLabel", {
            capability: t(ROLE_CAPABILITY_LABEL_KEYS[capability]),
            role: t(ROLE_LABEL_KEYS[role]),
          })}
          onChange={(event) => {
            // La case cochée est transmise avec la valeur « 1 », la case
            // décochée n'est pas transmise du tout : l'absence de la case
            // vaut « permission retirée ». Le formulaire est donc soumis
            // dès le changement d'état.
            event.currentTarget.form?.requestSubmit();
          }}
        />
      </label>
    </form>
  );
}

/**
 * Détermine la couleur du badge d'état d'une entrée du journal.
 *
 * Un **refus** (`ROLE_PERMISSION_UPDATE_REJECTED`) est toujours mis en
 * évidence : il ne doit jamais se confondre avec un octroi (`FCT-117`).
 *
 * @param entry Entrée du journal.
 * @returns La variante du badge.
 */
function auditBadgeVariant(entry: RoleAuditEntryView): "success" | "secondary" | "destructive" {
  const state = rolePermissionAuditStateKey(entry.action, entry.granted);

  if (state === "audit.rejected") {
    return "destructive";
  }

  return state === "audit.granted" ? "success" : "secondary";
}

/**
 * Matrice des permissions par rôle — `FCT-119`.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran.
 */
export function RoleMatrix({
  matrix,
  canEdit,
  routes,
  auditEntries,
}: RoleMatrixProps) {
  const t = useTranslations("roles");

  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-x-auto rounded-3xl border border-border bg-card shadow-clay">
        <table className="w-full min-w-[46rem] border-collapse text-left">
          <caption className="px-6 pt-6 text-left text-sm text-muted-foreground">
            {t("nextLoginNotice")}
          </caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="px-6 py-4 text-sm font-semibold">
                {t("columns.permission")}
              </th>
              <th scope="col" className="px-6 py-4 text-sm font-semibold">
                {t("columns.routes")}
              </th>
              {APP_ROLES.map((role) => (
                <th
                  key={role}
                  scope="col"
                  className="px-4 py-4 text-center text-sm font-semibold"
                >
                  {t(ROLE_LABEL_KEYS[role])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CAPABILITIES.map((capability) => {
              const capabilityRoutes = routes[capability];

              return (
                <tr key={capability} className="border-b border-border last:border-0">
                  <th scope="row" className="px-6 py-4 font-normal">
                    <span className="block text-sm font-semibold">
                      {t(ROLE_CAPABILITY_LABEL_KEYS[capability])}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(ROLE_CAPABILITY_DESCRIPTION_KEYS[capability])}
                    </span>
                  </th>
                  <td className="px-6 py-4 text-xs text-muted-foreground">
                    {capabilityRoutes.length > 0
                      ? capabilityRoutes.join(" · ")
                      : t("noRoute")}
                  </td>
                  {APP_ROLES.map((role) => (
                    <td key={role} className="px-2 py-2 text-center">
                      <PermissionCell
                        role={role}
                        capability={capability}
                        granted={matrix[role].includes(capability)}
                        disabled={!canEdit}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-semibold tracking-tight">
          {t("audit.title")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("audit.description")}</p>

        {auditEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("audit.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {auditEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm shadow-clay-sm"
              >
                <span className="font-medium">{entry.actorName}</span>
                <span className="text-muted-foreground">
                  {entry.role === null
                    ? t("audit.role")
                    : t(ROLE_LABEL_KEYS[entry.role])}
                </span>
                <span className="text-muted-foreground">
                  {entry.capability === null
                    ? t("audit.capability")
                    : t(ROLE_CAPABILITY_LABEL_KEYS[entry.capability])}
                </span>
                <Badge variant={auditBadgeVariant(entry)}>
                  {t(rolePermissionAuditStateKey(entry.action, entry.granted))}
                </Badge>
                <span className="ml-auto text-xs text-muted-foreground">
                  {entry.createdAtLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
