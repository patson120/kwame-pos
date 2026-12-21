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
  USER_ERROR_MESSAGE_KEYS,
  type UserActionResult,
  type UserErrorCode,
} from "@/lib/user-messages";
import type { ManagedUser } from "@/lib/user-types";
import { USER_INPUT_BOUNDS } from "@/server/users/validation";

/**
 * Réinitialisation du mot de passe d'un compte — `FCT-109`.
 *
 * Le mot de passe saisi est transmis **une seule fois**, dans le `FormData` de
 * la Server Action, qui le hache (bcrypt) avant écriture. Il n'est **jamais**
 * relu, **jamais** renvoyé et **jamais** journalisé : le champ est donc
 * toujours vide à l'ouverture et après enregistrement.
 */

/** Propriétés de la boîte de dialogue de réinitialisation du mot de passe. */
export interface PasswordResetDialogProps {
  /** `true` si la boîte de dialogue est ouverte. */
  readonly open: boolean;
  /** Ferme la boîte de dialogue. */
  readonly onOpenChange: (open: boolean) => void;
  /** Compte concerné (`null` si la boîte est fermée). */
  readonly user: ManagedUser | null;
  /** Soumet le formulaire et renvoie le résultat de la Server Action. */
  readonly onSubmit: (formData: FormData) => Promise<UserActionResult>;
}

/**
 * Boîte de dialogue de réinitialisation du mot de passe.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function PasswordResetDialog({
  open,
  onOpenChange,
  user,
  onSubmit,
}: PasswordResetDialogProps) {
  const t = useTranslations("users");

  const [password, setPassword] = useState("");
  const [errorCode, setErrorCode] = useState<UserErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setPassword("");
    setErrorCode(null);
  }, [open, user]);

  /**
   * Soumet le nouveau mot de passe.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData();
    formData.set("targetId", user?.id ?? "");
    formData.set("password", password);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      setPassword("");
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.passwordTitle")}</DialogTitle>
          <DialogDescription>
            {t("dialogs.passwordDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-password">{t("fields.password")}</Label>
            <Input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={USER_INPUT_BOUNDS.passwordMinLength}
              required
              value={password}
              onChange={(event) => { setPassword(event.target.value); }}
            />
            <p className="type-caption text-muted-foreground">
              {t("fields.passwordHint")}
            </p>
          </div>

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
              {t("actions.resetPassword")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
