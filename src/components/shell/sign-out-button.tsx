"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { purgeServiceWorkerNavigationCache } from "@/lib/pwa/client";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/server/auth/actions";

/** Propriétés du {@link SignOutButton}. */
export interface SignOutButtonProps {
  /**
   * Affiche **uniquement l'icône** (barre latérale repliée).
   *
   * Le libellé reste accessible via `aria-label` : l'information n'est jamais
   * perdue (`NFR-07`).
   */
  readonly compact?: boolean;
  /**
   * Rappelé quand la déconnexion est **déclenchée**.
   *
   * La feuille « Plus » s'en sert pour **refermer** la feuille avant que la
   * session ne prenne fin : le caissier ne reste pas face à une feuille
   * ouverte au-dessus de l'écran de connexion (`NFR-07`).
   */
  readonly onSelect?: () => void;
}

/**
 * Bouton de **déconnexion** — `NFR-04`.
 *
 * ## Purge du cache de navigation
 *
 * Le poste de caisse est **partagé** entre plusieurs caissiers. Le Service
 * Worker conserve en cache le HTML des navigations (§4.1 n° 2) : à la
 * déconnexion, ce cache est donc purgé, pour qu'aucun poste ne restitue le
 * cadre de la session précédente.
 *
 * La purge est **best effort** : l'absence de Service Worker (navigateur non
 * pris en charge, mode privé) n'empêche jamais la déconnexion.
 *
 * @param props Options du bouton.
 * @returns Le bouton.
 */
export function SignOutButton({ compact = false, onSelect }: SignOutButtonProps) {
  const t = useTranslations("nav");
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      aria-label={compact ? t("logout") : undefined}
      className={cn("w-full justify-start", compact && "w-auto px-0")}
      disabled={isSubmitting}
      onClick={() => {
        setIsSubmitting(true);
        onSelect?.();
        void purgeServiceWorkerNavigationCache();
        void signOutAction();
      }}
    >
      <LogOut aria-hidden="true" />
      {compact ? null : t("logout")}
    </Button>
  );
}
