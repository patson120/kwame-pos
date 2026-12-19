"use client";

import { useTranslations } from "next-intl";
import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PinPad } from "@/components/ui/pin-pad";
import {
  AUTH_ERROR_MESSAGE_KEYS,
  type AuthErrorCode,
} from "@/lib/auth-messages";
import {
  signInWithEmailAction,
  signInWithPinAction,
} from "@/server/auth/actions";
import { MIN_PASSWORD_LENGTH, PIN_MIN_LENGTH } from "@/server/auth/credentials";

/**
 * Écran de connexion — `FCT-101`, `FCT-102`, `NFR-07`, `I18N-01`.
 *
 * ## Deux modes, un seul écran
 *
 * - **Code PIN** (mode par défaut) : pavé tactile géant, lisible d'un coup
 *   d'œil, utilisable à une main ;
 * - **Adresse e-mail et mot de passe** : connexion de l'administrateur.
 *
 * Les deux modes passent par la même famille de Server Actions
 * (`signInWith*Action`), qui délègue la vérification au fournisseur
 * `Credentials` d'Auth.js.
 *
 * ## Traduction
 *
 * Tous les textes proviennent des catalogues (`useTranslations`) : aucun
 * littéral utilisateur n'est écrit en dur (`I18N-03`). Le traducteur est
 * pris **à la racine** des catalogues, afin que les messages d'erreur
 * puissent viser les namespaces `auth` et `errors` avec une seule clé.
 */

/** Propriétés du formulaire de connexion. */
export interface LoginFormProps {
  /** URL de retour après connexion (chemin interne assaini). */
  readonly callbackUrl: string;
}

/** Modes de connexion. */
type LoginMode = "pin" | "email";

/**
 * Formulaire de connexion.
 *
 * @param props Propriétés du formulaire.
 * @returns Le formulaire.
 */
export function LoginForm({ callbackUrl }: LoginFormProps) {
  const t = useTranslations();

  const [mode, setMode] = useState<LoginMode>("pin");
  const [pin, setPin] = useState("");
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isPinMode = mode === "pin";
  const canSubmit = isPinMode
    ? pin.length >= PIN_MIN_LENGTH && !isSubmitting
    : !isSubmitting;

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
   * Soumet les identifiants saisis.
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
      const result = isPinMode
        ? await signInWithPinAction(formData)
        : await signInWithEmailAction(formData);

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
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label={t("auth.chooseLanguage")}
        className="grid grid-cols-2 gap-2 rounded-3xl border border-border bg-card p-1 shadow-clay-inset"
      >
        <Button
          type="button"
          variant={isPinMode ? "default" : "ghost"}
          aria-pressed={isPinMode}
          onClick={() => {
            setMode("pin");
            setErrorCode(null);
          }}
        >
          {t("auth.title")}
        </Button>
        <Button
          type="button"
          variant={isPinMode ? "ghost" : "default"}
          aria-pressed={!isPinMode}
          onClick={() => {
            setMode("email");
            setErrorCode(null);
          }}
        >
          {t("auth.adminTitle")}
        </Button>
      </div>

      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        method="post"
        noValidate
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="callbackUrl" value={callbackUrl} />

        {isPinMode ? (
          <>
            <input type="hidden" name="pin" value={pin} />
            <p className="text-sm text-muted-foreground">
              {t("auth.pinHintRange")}
            </p>
            <PinPad
              value={pin}
              onChange={(next) => {
                setPin(next);
                setErrorCode(null);
              }}
              disabled={isSubmitting}
            />
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="kwame-login-email">{t("auth.email")}</Label>
              <Input
                id="kwame-login-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                disabled={isSubmitting}
                required
              />
              <p className="text-xs text-muted-foreground">
                {t("auth.emailHint")}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="kwame-login-password">{t("auth.password")}</Label>
              <Input
                id="kwame-login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                disabled={isSubmitting}
                required
              />
              <p className="text-xs text-muted-foreground">
                {t("auth.passwordHint", { count: MIN_PASSWORD_LENGTH })}
              </p>
            </div>
          </>
        )}

        {errorMessage() !== null ? (
          <p
            role="alert"
            className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {errorMessage()}
          </p>
        ) : null}

        <Button type="submit" disabled={!canSubmit}>
          {isPinMode ? t("auth.signInWithPin") : t("auth.signInWithEmail")}
        </Button>
      </form>
    </div>
  );
}
