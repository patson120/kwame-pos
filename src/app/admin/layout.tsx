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
 * `/admin` exige la permission « management » et `/admin/roles` la permission
 * « Gestion des utilisateurs » (`FCT-119`). Le `MANAGER` n'obtient de surcroît
 * **aucune** action de modification des comptes (`FCT-112`).
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const t = await getTranslations("common");
  const tNav = await getTranslations("nav");

  return (
    <main className="flex min-h-dvh flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex w-full max-w-5xl items-center justify-between gap-4">
        <h1 className="font-display text-xl font-semibold tracking-tight">
          {t("appName")}
        </h1>
        <LanguageSwitcher />
      </header>

      <nav
        aria-label={tNav("admin")}
        className="flex w-full max-w-5xl flex-wrap gap-2"
      >
        <Link
          href="/admin/users"
          className="inline-flex min-h-touch items-center rounded-2xl border border-border bg-card px-4 py-2 text-sm font-medium shadow-clay-sm transition-colors hover:bg-secondary"
        >
          {tNav("adminUsers")}
        </Link>
        <Link
          href="/admin/roles"
          className="inline-flex min-h-touch items-center rounded-2xl border border-border bg-card px-4 py-2 text-sm font-medium shadow-clay-sm transition-colors hover:bg-secondary"
        >
          {tNav("adminRoles")}
        </Link>
      </nav>

      <div className="w-full max-w-5xl">{children}</div>
    </main>
  );
}
