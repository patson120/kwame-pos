"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ManagedUser } from "@/lib/user-types";
import {
  USER_ERROR_MESSAGE_KEYS,
  USER_LANGUAGE_LABEL_KEYS,
  type UserActionResult,
  type UserErrorCode,
} from "@/lib/user-messages";
import type { AppRole } from "@/server/auth/permissions";
import {
  roleAcceptsPassword,
  USER_INPUT_BOUNDS,
  USER_LANGUAGES,
  type UserLanguage,
} from "@/server/users/validation";

/**
 * Formulaire de création / de modification d'un compte — `FCT-107`,
 * `FCT-108`, `FCT-109`.
 *
 * ## Ce que le formulaire ne fait **pas**
 *
 * Il ne valide **rien** de définitif : la validation du nom, de l'adresse
 * e-mail, du téléphone, du rôle, de la langue, du PIN et du mot de passe est
 * faite **côté serveur** (`src/server/users/validation.ts`). Le formulaire se
 * contente de refléter le code d'erreur renvoyé par la Server Action.
 *
 * ## Mots de passe et PIN
 *
 * Le PIN et le mot de passe saisis ne sont **jamais** pré-remplis (le serveur
 * ne les relit jamais) et ne sont **jamais** renvoyés : ils ne quittent le
 * formulaire que dans le `FormData` de la Server Action, qui les hache
 * immédiatement.
 */

/** Mode du formulaire. */
export type UserFormMode = "create" | "edit";

/** Propriétés du formulaire de compte. */
export interface UserFormDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Mode d'édition. */
  readonly mode: UserFormMode;
  /** Compte édité (`null` en mode création). */
  readonly user: ManagedUser | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<UserActionResult>;
}

/**
 * Formulaire de compte.
 *
 * @param props Propriétés du formulaire.
 * @returns La boîte de dialogue.
 */
export function UserFormDialog({
  open,
  onOpenChange,
  mode,
  user,
  onSubmit,
}: UserFormDialogProps) {
  const t = useTranslations("users");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<AppRole>("CASHIER");
  const [language, setLanguage] = useState<UserLanguage>("FR");
  const [pin, setPin] = useState("");
  const [password, setPassword] = useState("");
  const [errorCode, setErrorCode] = useState<UserErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCreate = mode === "create";
  /**
   * Le champ mot de passe est :
   *
   * - en **création** : requis dès que le rôle accepte un mot de passe
   *   (`FCT-109`) ;
   * - en **modification** : présent uniquement lorsque le rôle cible accepte
   *   un mot de passe **et** que le compte n'en possède pas encore — c'est
   *   alors la promotion qui doit définir le mot de passe, dans la même
   *   action. Un compte qui possède déjà un mot de passe n'affiche **pas** le
   *   champ : son mot de passe ne se modifie que via l'action dédiée
   *   « Réinitialiser le mot de passe ».
   */
  const accountHasPassword = user?.hasPassword ?? true;
  const needsPassword =
    roleAcceptsPassword(role) && (isCreate || !accountHasPassword);

  // Le formulaire est réinitialisé à chaque ouverture : aucune donnée saisie
  // (ni PIN, ni mot de passe) ne subsiste d'un compte à l'autre.
  useEffect(() => {
    if (!open) {
      return;
    }

    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
    setPhone(user?.phone ?? "");
    setRole(user?.role ?? "CASHIER");
    setLanguage(user?.language ?? "FR");
    setPin("");
    setPassword("");
    setErrorCode(null);
  }, [open, user]);

  /**
   * Soumet le formulaire.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    formData.set("role", role);
    formData.set("language", language);

    if (isCreate) {
      formData.set("pin", pin);
    }

    if (needsPassword) {
      formData.set("password", password);
    }

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isCreate ? t("dialogs.createTitle") : t("dialogs.editTitle")}
          </DialogTitle>
          <DialogDescription>
            {isCreate
              ? t("dialogs.createDescription")
              : t("dialogs.editDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="user-name">{t("fields.name")}</Label>
            <Input
              id="user-name"
              name="name"
              autoComplete="off"
              required
              value={name}
              onChange={(event) => { setName(event.target.value); }}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-email">{t("fields.email")}</Label>
            <Input
              id="user-email"
              name="email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => { setEmail(event.target.value); }}
            />
            <p className="type-caption text-muted-foreground">
              {t("fields.emailHint")}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-phone">{t("fields.phone")}</Label>
            <Input
              id="user-phone"
              name="phone"
              type="tel"
              autoComplete="off"
              value={phone}
              onChange={(event) => { setPhone(event.target.value); }}
            />
            <p className="type-caption text-muted-foreground">
              {t("fields.phoneHint")}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="user-role">{t("fields.role")}</Label>
              <Select
                value={role}
                onValueChange={(value) => { setRole(value as AppRole); }}
              >
                <SelectTrigger id="user-role" aria-label={t("fields.role")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">{t("roles.ADMIN")}</SelectItem>
                  <SelectItem value="MANAGER">{t("roles.MANAGER")}</SelectItem>
                  <SelectItem value="CASHIER">{t("roles.CASHIER")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="user-language">{t("fields.language")}</Label>
              <Select
                value={language}
                onValueChange={(value) => { setLanguage(value as UserLanguage); }}
              >
                <SelectTrigger
                  id="user-language"
                  aria-label={t("fields.language")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {USER_LANGUAGES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(USER_LANGUAGE_LABEL_KEYS[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isCreate ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="user-pin">{t("fields.pin")}</Label>
              <Input
                id="user-pin"
                name="pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                minLength={USER_INPUT_BOUNDS.pinMinLength}
                maxLength={USER_INPUT_BOUNDS.pinMaxLength}
                pattern="[0-9]*"
                required
                value={pin}
                onChange={(event) => { setPin(event.target.value); }}
              />
              <p className="type-caption text-muted-foreground">
                {t("fields.pinHint")}
              </p>
            </div>
          ) : null}

          {needsPassword ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="user-password">{t("fields.password")}</Label>
              <Input
                id="user-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={USER_INPUT_BOUNDS.passwordMinLength}
                required
                value={password}
                onChange={(event) => { setPassword(event.target.value); }}
              />
              <p className="type-caption text-muted-foreground">
                {isCreate
                  ? t("fields.passwordHint")
                  : t("fields.passwordRequiredHint")}
              </p>
            </div>
          ) : roleAcceptsPassword(role) ? (
            <p className="type-caption text-muted-foreground">
              {t("fields.passwordExistingHint")}
            </p>
          ) : (
            <p className="type-caption text-muted-foreground">
              {t("fields.passwordRoleHint")}
            </p>
          )}

          {errorCode !== null ? (
            <p
              role="alert"
              className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
            >
              {t(USER_ERROR_MESSAGE_KEYS[errorCode])}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { onOpenChange(false); }}
              disabled={isSubmitting}
            >
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isCreate ? t("actions.create") : t("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
