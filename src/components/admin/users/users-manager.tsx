"use client";

import { KeyRound, LockKeyhole, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuditLog } from "@/components/admin/users/audit-log";
import { DeactivateDialog } from "@/components/admin/users/deactivate-dialog";
import { PasswordResetDialog } from "@/components/admin/users/password-reset-dialog";
import { PinResetDialog } from "@/components/admin/users/pin-reset-dialog";
import { UserFormDialog } from "@/components/admin/users/user-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  USER_ROLE_LABEL_KEYS,
  type UserActionResult,
} from "@/lib/user-messages";
import type { DisplayedAuditEntry, ManagedUser } from "@/lib/user-types";
import {
  createUserAction,
  deactivateUserAction,
  reactivateUserAction,
  resetUserPasswordAction,
  resetUserPinAction,
  updateUserAction,
} from "@/server/users/actions";
import { roleAcceptsPassword } from "@/server/users/validation";

/**
 * Écran de gestion des utilisateurs / employés — `FCT-107`…`FCT-113`.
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

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editedUser, setEditedUser] = useState<ManagedUser | null>(null);
  const [pinTarget, setPinTarget] = useState<ManagedUser | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<ManagedUser | null>(
    null,
  );
  const [deactivateTarget, setDeactivateTarget] = useState<ManagedUser | null>(
    null,
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  /**
   * Rafraîchit l'affichage après une écriture réussie.
   *
   * @param message Message de confirmation affiché.
   */
  function refresh(message: string): void {
    setFeedback(message);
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

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <CardTitle>{t("listTitle")}</CardTitle>
            <CardDescription>{t("intro")}</CardDescription>
          </div>

          {canManage ? (
            <Button onClick={() => { setIsCreateOpen(true); }}>
              <Plus aria-hidden="true" />
              {t("createUser")}
            </Button>
          ) : (
            <Badge variant="outline">{t("readOnlyNotice")}</Badge>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {feedback !== null ? (
            <p
              role="status"
              className="rounded-2xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary"
            >
              {feedback}
            </p>
          ) : null}

          {users.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("emptyList")}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {users.map((user) => (
                <li
                  key={user.id}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-secondary/40 p-4 shadow-clay-inset"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {user.name}
                    </span>
                    <Badge variant="secondary">
                      {t(USER_ROLE_LABEL_KEYS[user.role])}
                    </Badge>
                    <Badge
                      variant={user.active ? "success" : "destructive"}
                    >
                      {user.active
                        ? t("statuses.active")
                        : t("statuses.inactive")}
                    </Badge>
                  </div>

                  <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                    <div className="flex flex-col">
                      <dt className="text-xs text-muted-foreground">
                        {t("columns.contact")}
                      </dt>
                      <dd className="text-foreground">
                        {user.email ?? t("notProvided")}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs text-muted-foreground">
                        {t("columns.phone")}
                      </dt>
                      <dd className="text-foreground">
                        {user.phone ?? t("notProvided")}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs text-muted-foreground">
                        {t("columns.language")}
                      </dt>
                      <dd className="text-foreground">
                        {user.language === "FR"
                          ? t("languages.FR")
                          : t("languages.EN")}
                      </dd>
                    </div>
                  </dl>

                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setEditedUser(user); }}
                      >
                        <Pencil aria-hidden="true" />
                        {t("actions.edit")}
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setPinTarget(user); }}
                      >
                        <KeyRound aria-hidden="true" />
                        {t("actions.resetPin")}
                      </Button>

                      {roleAcceptsPassword(user.role) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setPasswordTarget(user); }}
                        >
                          <LockKeyhole aria-hidden="true" />
                          {t("actions.resetPassword")}
                        </Button>
                      ) : null}

                      {user.active ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => { setDeactivateTarget(user); }}
                        >
                          <UserX aria-hidden="true" />
                          {t("actions.deactivate")}
                        </Button>
                      ) : (
                        <Button
                          variant="accent"
                          size="sm"
                          onClick={() => { void handleReactivate(user); }}
                        >
                          <UserCheck aria-hidden="true" />
                          {t("actions.reactivate")}
                        </Button>
                      )}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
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
