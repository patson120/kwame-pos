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
import {
  USER_ERROR_MESSAGE_KEYS,
  type UserActionResult,
  type UserErrorCode,
} from "@/lib/user-messages";
import type { ManagedUser } from "@/lib/user-types";

/**
 * Confirmation de la désactivation d'un compte — `FCT-110`, `FCT-112`.
 *
 * La désactivation est **irréversible** dans ce module : elle coupe l'accès
 * (connexion par PIN et par e-mail) et invalide la session en cours. Le
 * garde-fou d'auto-protection (un `ADMIN` ne peut pas se désactiver lui-même)
 * est appliqué **côté serveur** : le bouton est ici affiché pour tout
 * `ADMIN`, et le refus est décidé par la Server Action.
 */

/** Propriétés de la boîte de dialogue de désactivation. */
export interface DeactivateDialogProps {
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
 * Boîte de dialogue de désactivation d'un compte.
 *
 * @param props Propriétés de la boîte de dialogue.
 * @returns La boîte de dialogue.
 */
export function DeactivateDialog({
  open,
  onOpenChange,
  user,
  onSubmit,
}: DeactivateDialogProps) {
  const t = useTranslations("users");

  const [errorCode, setErrorCode] = useState<UserErrorCode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setErrorCode(null);
  }, [open, user]);

  /**
   * Soumet la désactivation.
   *
   * @param event Événement de soumission.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData();
    formData.set("targetId", user?.id ?? "");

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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.deactivateTitle")}</DialogTitle>
          <DialogDescription>
            {t("dialogs.deactivateDescription")}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <p className="type-body text-foreground">
            <span className="font-semibold">{user?.name ?? ""}</span>
          </p>
          <p className="type-caption text-muted-foreground">
            {t("dialogs.deactivateWarning")}
          </p>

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
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {t("actions.deactivate")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
