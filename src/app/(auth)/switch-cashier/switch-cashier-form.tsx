"use client";

import { useTranslations } from "next-intl";
import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { PinPad } from "@/components/ui/pin-pad";
import {
  AUTH_ERROR_MESSAGE_KEYS,
  type AuthErrorCode,
} from "@/lib/auth-messages";
import { switchCashierAction } from "@/server/auth/actions";
import { PIN_MIN_LENGTH } from "@/server/auth/credentials";

/**
 * Pavé de bascule de caissier — `FCT-103`.
 *
 * ## Aucun shift n'est touché
 *
 * La bascule ré-authentifie le caissier et **ré-émet la session** pour le
 * nouvel utilisateur. Elle ne lit, ne modifie et ne clôture **aucun** shift :
 * la session de caisse (enregistrement `Shift`) reste ouverte et la caisse
 * continue de tourner.
 *
 * Le PIN saisi transite du pavé vers la Server Action ; il n'est jamais
 * journalisé, stocké ni renvoyé en réponse.
 *
 * ## Design system (`CDC v2.32` § 4.3)
 *
 * Le message d'erreur est un **bloc de texte** : rayon `rounded-field`
 * (10 px), fond `destructive-subtle`, texte `destructive`, rôle `type-body`.
 * Il reste **annoncé** (`role="alert"`).
 */

/** Propriétés du formulaire de bascule. */
export interface SwitchCashierFormProps {
  /** URL de retour après bascule (chemin interne assaini). */
  readonly callbackUrl: string;
}

/**
 * Formulaire de bascule de caissier.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function SwitchCashierForm({ callbackUrl }: SwitchCashierFormProps) {
  const t = useTranslations();

  const [pin, setPin] = useState("");
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Rend le message d'erreur correspondant au dernier échec.
   *
   * @returns Le message traduit, ou `null` si aucun échec n'est en cours.
   */
  function errorMessage(): string | null {
    if (errorCode === null) {
      return null;
    }

    if (errorCode === "rate-limited") {
      return t("auth.tooManyAttempts", { seconds: retryAfterSeconds ?? 60 });
    }

    return t(AUTH_ERROR_MESSAGE_KEYS[errorCode]);
  }

  /**
   * Bascule vers le caissier identifié par le PIN saisi.
   *
   * @param event Événement de soumission du formulaire.
   */
  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    setIsSubmitting(true);
    setErrorCode(null);
    setRetryAfterSeconds(null);

    try {
      const result = await switchCashierAction(formData);

      if (!result.ok) {
        setErrorCode(result.code);
        setRetryAfterSeconds(result.retryAfterSeconds);
        setPin("");
      }
    } catch {
      setErrorCode("unknown");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      method="post"
      noValidate
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <input type="hidden" name="pin" value={pin} />

      <PinPad
        value={pin}
        onChange={(next) => {
          setPin(next);
          setErrorCode(null);
        }}
        disabled={isSubmitting}
      />

      {errorMessage() !== null ? (
        <p
          role="alert"
          className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
        >
          {errorMessage()}
        </p>
      ) : null}

      <Button type="submit" disabled={pin.length < PIN_MIN_LENGTH || isSubmitting}>
        {t("auth.switchCashierSubmit")}
      </Button>
    </form>
  );
}
