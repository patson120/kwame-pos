"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { AdminEmptyState } from "@/components/admin/illustrated-empty-state";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CsvExportButton } from "@/components/ui/csv-export-button";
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
import {
  exportRolePermissionMatrixCsvAction,
  updateRolePermissionAction,
} from "@/server/auth/role-permissions-actions";

/**
 * Matrice des permissions par rôle — `FCT-119`, et `CDC v2.32` § 4.3
 * (phase `P10.3`).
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
 * ## Le garde-fou d'auto-protection est **explicite** (`FCT-117`)
 *
 * La matrice **ne peut pas** être modifiée de telle sorte qu'aucun `ADMIN`
 * actif ne conserve **à la fois** les permissions `management` **et**
 * `users`. Ce refus est **tracé** (`FCT-118`) et son message est
 * **annoncé** en tête d'écran : l'`ADMIN` sait *avant* de décocher qu'il
 * s apprête à rendre l'application ingérable. **Aucun comportement** de la
 * matrice n'est modifié : seule sa lisibilité l'est.
 *
 * ## Accessibilité — `NFR-07`
 *
 * Chaque case est une cible tactile d'au moins 48 × 48 px (la étiquette qui
 * l'entoure), porte un `aria-label` explicite (permission + rôle) et le
 * tableau expose des en-têtes de portée (`scope`).
 *
 * ## La restructuration (`P10.3`)
 *
 * - **en-tête collant** : la ligne d'en-tête reste lisible pendant le
 *   défilement des dix permissions ;
 * - **matrice lisible** : ligne = permission, colonne = rôle ; la première
 *   colonne porte le libellé **et** la description métier de la permission ;
 * - **densité confortable** : les lignes portent des cases à cocher — des
 *   cibles tactiles — la densité compacte est donc exclue (`§ 4.3` n° 8) ;
 * - **journal d'audit** : tableau à en-tête collant, densité compacte (liste
 *   non interactive) et **état vide illustré**.
 *
 * ## Les **sorties de données** (`FCT-120`)
 *
 * L'écran propose l'**export CSV** de la matrice et sa **vue d'impression**
 * (PDF par la voie du navigateur). Les deux sont des **lectures** (`D5`) :
 * la matrice n'est pas modifiée par ces gestes, et aucune trace d'audit n'est
 * produite (`SEC-01`). L'export est produit **côté serveur** (`D6`) et la
 * permission `users` y est revérifiée (`FCT-116`, `SEC-05`).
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
          "flex min-h-touch min-w-touch items-center justify-center rounded-control transition-colors",
          disabled ? "opacity-55" : "cursor-pointer hover:bg-surface-2",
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
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <CardTitle>{t("matrixTitle")}</CardTitle>
            <CardDescription>{t("nextLoginNotice")}</CardDescription>
          </div>

          {/*
           * Les **sorties de données** (`FCT-120`) : l'export CSV de la
           * matrice et sa vue d'impression (PDF par la voie du navigateur).
           * Les deux sont des **lectures** (`D5`) : la matrice n'est pas
           * modifiée — elle reste configurable par l'`ADMIN` (`FCT-115`) — et
           * aucune trace d'audit n'est produite (`SEC-01`).
           */}
          <div className="flex flex-wrap items-center gap-2">
            <CsvExportButton
              label={t("exports.csv")}
              pendingLabel={t("exports.exporting")}
              errorLabel={t("exports.failed")}
              onExport={() => {
                return exportRolePermissionMatrixCsvAction(new FormData());
              }}
            />

            <Button variant="outline" asChild>
              <Link href="/admin/roles/print">
                <Printer aria-hidden="true" />
                {t("exports.print")}
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {/*
           * La zone de défilement est **bornée** : l'en-tête collant n'a de
           * sens que si la table défile sous son propre en-tête. La densité
           * est **confortable** : les lignes portent des cases à cocher, donc
           * des cibles tactiles — la densité compacte est exclue de toute cible
           * tactile (`§ 4.3` n° 8).
           */}
          <div className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle">
            <table className="w-full min-w-[46rem] border-collapse">
              <caption className="sr-only">{t("matrixTitle")}</caption>

              <thead className="sticky top-0 z-10 bg-surface-1">
                <tr className="border-b border-border-subtle text-left">
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.permission")}
                  </th>
                  <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                    {t("columns.routes")}
                  </th>
                  {APP_ROLES.map((role) => (
                    <th
                      key={role}
                      scope="col"
                      className="px-3 py-2 text-center type-label text-muted-foreground"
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
                    <tr
                      key={capability}
                      className="min-h-row border-b border-border-subtle last:border-b-0"
                    >
                      <th scope="row" className="px-3 py-2 text-left font-normal">
                        <span className="block type-body font-semibold text-foreground">
                          {t(ROLE_CAPABILITY_LABEL_KEYS[capability])}
                        </span>
                        <span className="block type-caption text-muted-foreground">
                          {t(ROLE_CAPABILITY_DESCRIPTION_KEYS[capability])}
                        </span>
                      </th>
                      <td className="px-3 py-2 type-caption text-muted-foreground">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("audit.title")}</CardTitle>
          <CardDescription>{t("audit.description")}</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {auditEntries.length === 0 ? (
            <AdminEmptyState
              variant="permissions"
              title={t("audit.title")}
              description={t("audit.empty")}
            />
          ) : (
            <div
              data-density="compact"
              className="max-h-[28rem] overflow-auto rounded-card border border-border-subtle"
            >
              <table className="w-full border-collapse">
                <caption className="sr-only">{t("audit.title")}</caption>

                <thead className="sticky top-0 z-10 bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("audit.date")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("audit.actor")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("audit.role")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("audit.capability")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("audit.state")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {auditEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="min-h-row border-b border-border-subtle last:border-b-0"
                    >
                      <td className="px-3 py-2 whitespace-nowrap type-caption text-muted-foreground">
                        {entry.createdAtLabel}
                      </td>
                      <td className="px-3 py-2 type-body font-medium text-foreground">
                        {entry.actorName}
                      </td>
                      <td className="px-3 py-2 type-body text-muted-foreground">
                        {entry.role === null
                          ? t("audit.role")
                          : t(ROLE_LABEL_KEYS[entry.role])}
                      </td>
                      <td className="px-3 py-2 type-body text-muted-foreground">
                        {entry.capability === null
                          ? t("audit.capability")
                          : t(ROLE_CAPABILITY_LABEL_KEYS[entry.capability])}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={auditBadgeVariant(entry)}>
                          {t(rolePermissionAuditStateKey(entry.action, entry.granted))}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
