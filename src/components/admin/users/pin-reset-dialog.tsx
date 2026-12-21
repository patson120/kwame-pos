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
 * Réinitialisation du code PIN d'un compte — `FCT-108`.
 *
 * Le PIN saisi est transmis **une seule fois**, dans le `FormData` de la
 * Server Action, qui le hache (bcrypt) avant écriture. Il n'est **jamais**
 * relu, **jamais** renvoyé et **jamais** journalisé : le champ est donc
 * toujours vide à l'ouverture et après enregistrement.
 */

/** Propriétés de la boîte de dialogue de réinitialisation du PIN. */
export interface PinResetDialogProps {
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
 * Boîte de dialogue de réinitialisation du code PIN.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function PinResetDialog({
  open,
  onOpenChange,
  user,
  onSubmit,
}: PinResetDialogProps) {
  const t = useTranslations("users");

  const [pin, setPin] = useState("");
  const [errorCode, setErrorCode] = useState<UserErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setPin("");
    setErrorCode(null);
  }, [open, user]);

  /**
   * Soumet le nouveau code PIN.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData();
    formData.set("targetId", user?.id ?? "");
    formData.set("pin", pin);

    setIsSubmitting(true);
    setErrorCode(null);

    try {
      const result = await onSubmit(formData);

      if (!result.ok && result.code !== null) {
        setErrorCode(result.code);
        return;
      }

      setPin("");
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.pinTitle")}</DialogTitle>
          <DialogDescription>
            {t("dialogs.pinDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="reset-pin">{t("fields.pin")}</Label>
            <Input
              id="reset-pin"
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
              {t("actions.resetPin")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
