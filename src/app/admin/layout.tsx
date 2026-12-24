import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/**
 * Charpente des écrans d'administration — `/admin/**`.
 *
 * La mise en page est minimale : le nom de l'application, la navigation entre
 * les écrans d'administration, le sélecteur de langue (`I18N-02`, visible en
 * permanence) et la zone de contenu.
 *
 * ## Protection
 *
 * La protection des routes `/admin/*` est assurée par le middleware
 * (`src/middleware.ts`, `FCT-105`, `FCT-116`, `SEC-05`) : le segment
 * `/admin` exige la permission « management », `/admin/roles` la permission
 * « Gestion des utilisateurs » (`FCT-119`) et `/admin/registers` la
 * permission « Gestion des caisses » (`cashRegisters`, `FCT-210`). Le
 * `MANAGER` n'obtient de surcroît **aucune** action de modification des
 * comptes (`FCT-112`).
 *
 * ## La restructuration (`P10.3`)
 *
 * - la charpente est un **`div`**, et non un `<main>` : le shell
 *   (`AppShell`) porte déjà le `<main>` de l'application — l'imbrication
 *   d'un `<main>` dans un `<main>` produisait deux régions principales dans
 *   le même document ;
 * - la hauteur n'est plus imposée (`min-h-dvh`) : le shell gère la hauteur
 *   minimale de l'écran ;
 * - la navigation utilise les **rayons par rôle** (`r-control`), les **plans
 *   de surfaces** (`surface-1` → `surface-2` au survol) et les **rôles
 *   typographiques** (`type-label`) : plus de rayon 24 px ni d'ombre
 *   « clay » (`CDC v2.32` § 4.3).
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const t = await getTranslations("common");
  const tNav = await getTranslations("nav");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex w-full max-w-5xl items-center justify-between gap-4">
        <h1 className="type-title text-foreground">{t("appName")}</h1>
        <LanguageSwitcher />
      </header>

      <nav
        aria-label={tNav("admin")}
        className="flex w-full max-w-5xl flex-wrap gap-2"
      >
        <Link
          href="/admin/users"
          className="inline-flex min-h-touch items-center rounded-control border border-border-subtle bg-surface-1 px-4 py-2 type-label text-foreground transition-colors duration-fast ease-clay hover:bg-surface-2"
        >
          {tNav("adminUsers")}
        </Link>
        <Link
          href="/admin/roles"
          className="inline-flex min-h-touch items-center rounded-control border border-border-subtle bg-surface-1 px-4 py-2 type-label text-foreground transition-colors duration-fast ease-clay hover:bg-surface-2"
        >
          {tNav("adminRoles")}
        </Link>
        <Link
          href="/admin/registers"
          className="inline-flex min-h-touch items-center rounded-control border border-border-subtle bg-surface-1 px-4 py-2 type-label text-foreground transition-colors duration-fast ease-clay hover:bg-surface-2"
        >
          {tNav("adminRegisters")}
        </Link>
      </nav>

      <div className="w-full max-w-5xl">{children}</div>
    </div>
  );
}
