"use client";

import { KeyRound, LockKeyhole, Pencil, Plus, Printer, UserCheck, UserX } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AdminEmptyState } from "@/components/admin/illustrated-empty-state";
import { AuditLog } from "@/components/admin/users/audit-log";
import { DeactivateDialog } from "@/components/admin/users/deactivate-dialog";
import { PasswordResetDialog } from "@/components/admin/users/password-reset-dialog";
import { PinResetDialog } from "@/components/admin/users/pin-reset-dialog";
import { UserFormDialog } from "@/components/admin/users/user-form-dialog";
import { KpiTile } from "@/components/analytics/pattern-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CsvExportButton } from "@/components/ui/csv-export-button";
import { useToast } from "@/components/ui/toast";
import {
  USER_ROLE_LABEL_KEYS,
  type UserActionResult,
} from "@/lib/user-messages";
import type { DisplayedAuditEntry, ManagedUser } from "@/lib/user-types";
import {
  createUserAction,
  deactivateUserAction,
  exportManagedUsersCsvAction,
  reactivateUserAction,
  resetUserPasswordAction,
  resetUserPinAction,
  updateUserAction,
} from "@/server/users/actions";
import { APP_ROLES, type AppRole } from "@/server/auth/permissions";
import { roleAcceptsPassword } from "@/server/users/validation";

/**
 * Écran de gestion des utilisateurs / employés — `FCT-107`…`FCT-113`, et
 * `CDC v2.32` § 4.3 (phase `P10.3`).
 *
 * ## Rôles
 *
 * - l'`ADMIN` dispose du CRUD complet (création, modification, désactivation)
 *   et des réinitialisations de PIN et de mot de passe ;
 * - le `MANAGER` dispose d'un accès **en lecture seule** : la liste est
 *   affichée, mais **aucun** bouton de modification n'est rendu. Le refus est
 *   de surcroît appliqué **côté serveur** (`FCT-112`) : l'interface n'est pas
 *   la garde-fou.
 *
 * ## Écritures
 *
 * Toutes les écritures passent par des **Server Actions** (`NFR-03`) : aucun
 * composant client n'accède à la base. Le rendu de la page est ensuite
 * rafraîchi par `router.refresh()` afin de refléter l'état réel en base.
 *
 * ## La restructuration (`P10.3`)
 *
 * | Règle | Application |
 * | :--- | :--- |
 * | **action primaire unique** | « Créer un compte » est le bouton de marque ; « Modifier » est en `outline`, les actions de ligne sont en `ghost` |
 * | **tuiles KPI** | nombre de comptes, puis **un** tuile par rôle (`ADMIN` · `MANAGER` · `CASHIER`) |
 * | **tableau lisible** | en-tête **collant**, lignes à 48 px, actions alignées à droite |
 * | **état vide illustré** | la liste des employés vide est **illustrée** (SVG inline) et propose l'action de création |
 * | **toast** | chaque écriture réussie est confirmée par un **toast** (`CDC v2.32` § 4.3) — le message reste dans le bandeau `role="status"` du toast |
 *
 * ## Les **sorties de données** (`FCT-120`)
 *
 * L'écran propose deux sorties : l'**export CSV** de la liste complète et la
 * **vue d'impression** (PDF par la voie du navigateur). Les deux sont des
 * **lectures** (`D5`) : ni l'une ni l'autre n'écrit, et ne produit donc
 * **aucune** trace d'audit (`SEC-01`).
 *
 * Ces deux gestes exigent la permission `users` : ils ne sont donc proposés
 * qu'à l'`ADMIN` (le `MANAGER` garde son accès **en lecture seule**), et
 * l'export la revérifie **côté serveur** (`FCT-116`, `SEC-05`).
 */

/** Propriétés de l'écran de gestion des utilisateurs. */
export interface UsersManagerProps {
  /** Comptes à afficher. */
  readonly users: readonly ManagedUser[];
  /** Entrées du journal d'audit de la gestion des comptes. */
  readonly auditEntries: readonly DisplayedAuditEntry[];
  /** `true` si l'utilisateur courant peut modifier les comptes. */
  readonly canManage: boolean;
}

/**
 * Écran de gestion des utilisateurs.
 *
 * @param props Propriétés de l'écran.
 * @returns L'écran.
 */
export function UsersManager({
  users,
  auditEntries,
  canManage,
}: UsersManagerProps) {
  const t = useTranslations("users");
  const router = useRouter();
  const toast = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editedUser, setEditedUser] = useState<ManagedUser | null>(null);
  const [pinTarget, setPinTarget] = useState<ManagedUser | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<ManagedUser | null>(
    null,
  );
  const [deactivateTarget, setDeactivateTarget] = useState<ManagedUser | null>(
    null,
  );

  /**
   * Rafraîchit l'affichage après une écriture réussie.
   *
   * @param message Message de confirmation — **déjà traduit**.
   */
  function refresh(message: string): void {
    toast.success(message);
    router.refresh();
  }

  /**
   * Soumet la création d'un compte.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleCreate(
    formData: FormData,
  ): Promise<UserActionResult> {
    const result = await createUserAction(formData);

    if (result.ok) {
      refresh(t("feedback.created"));
    }

    return result;
  }

  /**
   * Soumet la modification d'un compte.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleUpdate(
    formData: FormData,
  ): Promise<UserActionResult> {
    const result = await updateUserAction(formData);

    if (result.ok) {
      refresh(t("feedback.updated"));
    }

    return result;
  }

  /**
   * Soumet la désactivation d'un compte.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handleDeactivate(
    formData: FormData,
  ): Promise<UserActionResult> {
    const result = await deactivateUserAction(formData);

    if (result.ok) {
      refresh(t("feedback.deactivated"));
    }

    return result;
  }

  /**
   * Soumet la réactivation d'un compte désactivé.
   *
   * @param user Compte à réactiver.
   */
  async function handleReactivate(user: ManagedUser): Promise<void> {
    const formData = new FormData();
    formData.set("targetId", user.id);

    const result = await reactivateUserAction(formData);

    if (result.ok) {
      refresh(t("feedback.reactivated"));
    }
  }

  /**
   * Soumet la réinitialisation du code PIN.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handlePinReset(
    formData: FormData,
  ): Promise<UserActionResult> {
    const result = await resetUserPinAction(formData);

    if (result.ok) {
      refresh(t("feedback.pinReset"));
    }

    return result;
  }

  /**
   * Soumet la réinitialisation du mot de passe.
   *
   * @param formData Données du formulaire.
   * @returns Le résultat de la Server Action.
   */
  async function handlePasswordReset(
    formData: FormData,
  ): Promise<UserActionResult> {
    const result = await resetUserPasswordAction(formData);

    if (result.ok) {
      refresh(t("feedback.passwordReset"));
    }

    return result;
  }

  const activeCount = users.filter((user) => user.active).length;

  /**
   * Compte les comptes d'un rôle donné.
   *
   * @param role Rôle concerné.
   * @returns Le nombre de comptes du rôle.
   */
  function countByRole(role: AppRole): number {
    return users.filter((user) => user.role === role).length;
  }

  /**
   * Compte les comptes **actifs** d'un rôle donné.
   *
   * @param role Rôle concerné.
   * @returns Le nombre de comptes actifs du rôle.
   */
  function countActiveByRole(role: AppRole): number {
    return users.filter((user) => user.role === role && user.active).length;
  }

  return (
    <div className="flex flex-col gap-6">
      {/*
       * Les **tuiles KPI** (`P10.3`) : le nombre de comptes, puis **un** tuile
       * par rôle. La couleur ne porte jamais l'information seule : chaque
       * tuile est chiffrée et libellée (`NFR-07`).
       */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile
          label={t("listTitle")}
          value={<span className="tabular-nums">{String(users.length)}</span>}
          hint={t("kpi.active", { count: activeCount })}
        />

        {APP_ROLES.map((role) => (
          <KpiTile
            key={role}
            label={t(USER_ROLE_LABEL_KEYS[role])}
            value={
              <span className="tabular-nums">{String(countByRole(role))}</span>
            }
            hint={t("kpi.active", { count: countActiveByRole(role) })}
          />
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <CardTitle>{t("listTitle")}</CardTitle>
            <CardDescription>{t("intro")}</CardDescription>
          </div>

          {canManage ? (
            /*
             * L'**action primaire** de l'écran (`P10.3`) : « Créer un
             * compte ». Tant que la liste est vide, l'action est portée par
             * l'**état vide illustré** : l'écran ne porte donc **qu'une**
             * action primaire, jamais deux.
             *
             * L'**export CSV** et l'**impression** sont des sorties de
             * données (`FCT-120`) : elles restent en `outline` — l'action
             * primaire de l'écran reste la seule action **pleine** — et ne
             * sont proposées qu'à l'`ADMIN` : l'export exige la permission
             * `users`, revérifiée côté serveur (`FCT-116`).
             */
            <div className="flex flex-wrap items-center gap-2">
              <CsvExportButton
                label={t("exports.csv")}
                pendingLabel={t("exports.exporting")}
                errorLabel={t("exports.failed")}
                onExport={() => {
                  return exportManagedUsersCsvAction(new FormData());
                }}
              />

              <Button variant="outline" asChild>
                <Link href="/admin/users/print">
                  <Printer aria-hidden="true" />
                  {t("exports.print")}
                </Link>
              </Button>

              {users.length > 0 ? (
                <Button onClick={() => { setIsCreateOpen(true); }}>
                  <Plus aria-hidden="true" />
                  {t("createUser")}
                </Button>
              ) : null}
            </div>
          ) : (
            <Badge variant="outline">{t("readOnlyNotice")}</Badge>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {users.length === 0 ? (
            /*
             * L'**état vide illustré** (`P10.3`) : la liste des employés
             * propose l'action qui la remplit. L'illustration est **décorative**
             * — le titre, la description et l'action portent l'information.
             */
            <AdminEmptyState
              variant="employees"
              title={t("listTitle")}
              description={t("emptyList")}
              action={
                canManage ? (
                  <Button onClick={() => { setIsCreateOpen(true); }}>
                    <Plus aria-hidden="true" />
                    {t("createUser")}
                  </Button>
                ) : null
              }
            />
          ) : (
            /*
             * Le **tableau** : l'en-tête est **collant** dans une zone de
             * défilement bornée, les lignes font 48 px (densité confortable —
             * les lignes portent des cibles tactiles, la densité compacte est
             * exclue de toute cible tactile, `§ 4.3` n° 8) et les actions
             * sont alignées à droite.
             */
            <div className="max-h-[36rem] overflow-auto rounded-card border border-border-subtle">
              <table className="w-full min-w-[46rem] border-collapse">
                <caption className="sr-only">{t("listTitle")}</caption>

                <thead className="sticky top-0 z-10 bg-surface-1">
                  <tr className="border-b border-border-subtle text-left">
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("columns.name")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("columns.role")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("columns.access")}
                    </th>
                    <th scope="col" className="px-3 py-2 type-label text-muted-foreground">
                      {t("columns.status")}
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2 text-right type-label text-muted-foreground"
                    >
                      {t("columns.actions")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {users.map((user) => (
                    <tr
                      key={user.id}
                      className="min-h-row border-b border-border-subtle last:border-b-0"
                    >
                      <th scope="row" className="px-3 py-2 text-left font-normal">
                        <span className="block type-body font-medium text-foreground">
                          {user.name}
                        </span>
                        <span className="block type-caption text-muted-foreground">
                          {user.email ?? user.phone ?? t("notProvided")}
                        </span>
                      </th>

                      <td className="px-3 py-2">
                        <Badge variant="secondary">
                          {t(USER_ROLE_LABEL_KEYS[user.role])}
                        </Badge>
                      </td>

                      {/*
                       * La colonne « Accès » : le **code PIN** est obligatoire
                       * pour tout compte (`FCT-107`) — c'est donc l'**e-mail**
                       * qui distingue les comptes (`FCT-109` : réservé aux
                       * rôles `ADMIN` et `MANAGER`). Le PIN n'est **jamais**
                       * affiché : il est stocké haché (`FCT-108`).
                       */}
                      <td className="px-3 py-2">
                        <span className="flex flex-wrap items-center gap-1">
                          <Badge variant="outline">{t("access.pin")}</Badge>
                          {user.hasPassword ? (
                            <Badge variant="outline">{t("access.email")}</Badge>
                          ) : null}
                        </span>
                      </td>

                      <td className="px-3 py-2">
                        <Badge
                          variant={user.active ? "success" : "destructive"}
                        >
                          {user.active
                            ? t("statuses.active")
                            : t("statuses.inactive")}
                        </Badge>
                      </td>

                      <td className="px-3 py-2">
                        {canManage ? (
                          <span className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => { setEditedUser(user); }}
                            >
                              <Pencil aria-hidden="true" />
                              {t("actions.edit")}
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => { setPinTarget(user); }}
                            >
                              <KeyRound aria-hidden="true" />
                              {t("actions.resetPin")}
                            </Button>

                            {roleAcceptsPassword(user.role) ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { setPasswordTarget(user); }}
                              >
                                <LockKeyhole aria-hidden="true" />
                                {t("actions.resetPassword")}
                              </Button>
                            ) : null}

                            {user.active ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive-text"
                                onClick={() => { setDeactivateTarget(user); }}
                              >
                                <UserX aria-hidden="true" />
                                {t("actions.deactivate")}
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { void handleReactivate(user); }}
                              >
                                <UserCheck aria-hidden="true" />
                                {t("actions.reactivate")}
                              </Button>
                            )}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AuditLog entries={auditEntries} />

      <UserFormDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        mode="create"
        user={null}
        onSubmit={handleCreate}
      />

      <UserFormDialog
        open={editedUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditedUser(null);
          }
        }}
        mode="edit"
        user={editedUser}
        onSubmit={handleUpdate}
      />

      <PinResetDialog
        open={pinTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPinTarget(null);
          }
        }}
        user={pinTarget}
        onSubmit={handlePinReset}
      />

      <PasswordResetDialog
        open={passwordTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPasswordTarget(null);
          }
        }}
        user={passwordTarget}
        onSubmit={handlePasswordReset}
      />

      <DeactivateDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeactivateTarget(null);
          }
        }}
        user={deactivateTarget}
        onSubmit={handleDeactivate}
      />
    </div>
  );
}
