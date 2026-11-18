import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/**
 * Charpente des écrans d'administration — `/admin/**`.
 *
 * La mise en page est minimale : le nom de l'application, le sélecteur de
 * langue (`I18N-02`, visible en permanence) et la zone de contenu.
 *
 * ## Protection
 *
 * La protection des routes `/admin/*` est assurée par le middleware
 * (`src/middleware.ts`, `FCT-105`, `SEC-05`) : le segment `/admin` exige la
 * capacité « management », détenue par les rôles `ADMIN` et `MANAGER`. Le
 * `MANAGER` n'obtient de surcroît **aucune** action de modification
 * (`FCT-112`).
 */
export default async function AdminLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const t = await getTranslations("common");

  return (
    <main className="flex min-h-dvh flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex w-full max-w-5xl items-center justify-between gap-4">
        <h1 className="font-display text-xl font-semibold tracking-tight">
          {t("appName")}
        </h1>
        <LanguageSwitcher />
      </header>

      <div className="w-full max-w-5xl">{children}</div>
    </main>
  );
}
