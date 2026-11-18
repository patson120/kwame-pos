import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/**
 * Charpente des écrans d'authentification — `/login`, `/switch-cashier`,
 * `/unauthorized`.
 *
 * Le groupe de routes `(auth)` ne contribute **aucun segment** à l'URL : les
 * écrans restent adressables par `/login`, `/switch-cashier` et
 * `/unauthorized`.
 *
 * La mise en page est volontairement minimale : une colonne centrée, le nom de
 * l'application et le sélecteur de langue (`I18N-02`) — la langue de
 * l'écran de connexion doit être choosable **avant** toute authentification.
 */
export default async function AuthLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const t = await getTranslations("common");

  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 px-4 py-8 sm:px-6">
      <header className="flex w-full max-w-md items-center justify-between gap-4">
        <h1 className="font-display text-xl font-semibold tracking-tight">
          {t("appName")}
        </h1>
        <LanguageSwitcher />
      </header>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
