"use client";

import { useTranslations } from "next-intl";

import type { ShellUser } from "@/components/shell/types";
import type { AppRole } from "@/server/auth/permissions";

/**
 * Correspondance rôle applicatif → clé de traduction du libellé de rôle
 * (namespace `common`).
 *
 * Le rôle est stocké en majuscules (`ADMIN`), les libellés sont en minuscules
 * (`role.admin`) : la correspondance est explicite, donc vérifiée à la
 * compilation.
 */
const ROLE_LABEL_KEYS: Readonly<Record<AppRole, "admin" | "cashier" | "manager">> =
  {
    ADMIN: "admin",
    MANAGER: "manager",
    CASHIER: "cashier",
  };

/**
 * Panneau **contexteuel** du shell — identité du caissier connecté.
 *
 * Le panneau est rendu dans la colonne latérale du *dual-panel* (tablette /
 * desktop) et dans la feuille « Plus » (mobile) : il donne à tout moment le
 * nom du caissier connecté et son rôle, sans quitter l'écran courant.
 *
 * ## Rappel
 *
 * Le contenu du panneau est rendu **côté serveur** par le layout racine, à
 * partir de la session : aucune information n'est choisie par le client.
 */
export function SessionPanel({ user }: { readonly user: ShellUser }) {
  const t = useTranslations("common");
  const tShell = useTranslations("shell");

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border-subtle bg-surface-1 p-4 shadow-elev-1">
      <p className="type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        {tShell("sessionPanel")}
      </p>
      <p className="type-body font-semibold">{user.name}</p>
      <p className="type-caption text-muted-foreground">
        <span className="sr-only">{tShell("role")} : </span>
        {t(`role.${ROLE_LABEL_KEYS[user.role]}`)}
      </p>
    </div>
  );
}
