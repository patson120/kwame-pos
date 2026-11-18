"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { signOutAction } from "@/server/auth/actions";

/**
 * Bouton de déconnexion — `NFR-04`.
 *
 * Invalide le cookie de session et ramène à l'écran de connexion.
 */
export function SignOutButton() {
  const t = useTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      disabled={isSubmitting}
      onClick={() => {
        setIsSubmitting(true);
        void signOutAction();
      }}
    >
      <LogOut aria-hidden="true" />
      {t("auth.signOut")}
    </Button>
  );
}
