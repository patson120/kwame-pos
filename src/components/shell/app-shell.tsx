import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { EneoModeToggle } from "@/components/offline/eneo-mode-toggle";
import { NetworkIndicator } from "@/components/offline/network-indicator";
import { BottomNav } from "@/components/shell/bottom-nav";
import { CurrentRegisterBadge } from "@/components/shell/current-register-badge";
import { DualPanel } from "@/components/shell/dual-panel";
import { SessionPanel } from "@/components/shell/session-panel";
import { SidebarNav } from "@/components/shell/sidebar-nav";
import { SwitchCashierButton } from "@/components/shell/switch-cashier-button";
import type { ShellUser } from "@/components/shell/types";
import { ToastProvider } from "@/components/ui/toast";
import { resolveShellNavigation } from "@/lib/shell/navigation";

/** Propriétés du {@link AppShell}. */
export interface AppShellProps {
  /** Utilisateur connecté (issu de la session serveur). */
  readonly user: ShellUser;
  /** Contenu de l'écran courant. */
  readonly children: ReactNode;
}

/**
 * **Shell applicatif** — `UI-07`, `UI-08`, `UI-09`, `CTX-07`, `FCT-103`.
 *
 * ## Charpente
 *
 * | Zone | Mobile (< 768 px) | Tablette / Desktop (≥ 768 px) |
 * | :--- | :--- | :--- |
 * | En-tête | marque, sélecteur de langue, « Changer de caissier » | idem, libellé visible |
 * | Navigation | barre basse (Caisse / Stock / Dettes / Plus) | barre latérale repliable |
 * | Contenu | colonne unique | dual-panel (contenu + panneau latéral) |
 *
 * ## Plans de surfaces (`CDC v2.32` § 4.3)
 *
 * L'application est bâtie sur trois plans : le **fond** (`surface-bg`), les
 * **éléments** (`surface-1` — barre basse, barre latérale, cartes) et les
 * **surfaces surélevées** (`surface-raised` — dialogues, feuilles). Les
 * surfaces se distinguent par leur **plan** et par une bordure de 1 px, pas
 * par une ombre double à liseré blanc interne.
 *
 * ## Sélecteur de langue toujours visible — `CTX-07`, `I18N-02`
 *
 * Le sélecteur de langue est présent dans l'en-tête, sur **tous** les
 * formats : la bascule FR/EN est donc accessible en permanence, quel que soit
 * l'écran.
 *
 * ## « Changer de caissier » en une action — `FCT-103`
 *
 * Le bouton est ancré dans l'en-tête : il est atteignable depuis n'importe
 * quel écran du shell, sans passer par un menu.
 *
 * ## Filtrage par les permissions — `FCT-105`, `FCT-116`
 *
 * La navigation affichée est calculée **côté serveur** à partir des
 * permissions de la session : une entrée n'apparaît que si la session détient
 * la permission requise. Le client ne reçoit que ce qu'il a le droit de voir,
 * et le middleware applique la même règle à la route elle-même.
 *
 * ## Mode sombre — `UI-09`
 *
 * Le shell ne dépend d'aucune media query : il n'utilise que les **jetons
 * sémantiques** du design system (`bg-background`, `text-foreground`,
 * `border-border`…). Il est donc automatiquement lisible dans le thème OLED
 * `#09090B`.
 *
 * ## Indicateur réseau et Mode ENEO Outage — `FCT-904`, `FCT-905`
 *
 * L'en-tête porte l'**indicateur réseau permanent** (🌐 « En ligne » /
 * ⚠️ « Hors-ligne — N ventes en attente ») et le **bouton du Mode ENEO
 * Outage** (bascule OLED en **1 clic**). Les deux sont donc présents en
 * permanence, sur **tous** les écrans (`D1`, `D5`, `D7`).
 *
 * ## La **caisse courante** du caissier (`FCT-201`, `AD-16`)
 *
 * L'en-tête porte en outre la caisse sur laquelle le caissier encaisse :
 * le poste de travail est **mobile**, et le caissier doit savoir en
 * permanence **où** il encaisse. Rien n'est affiché s'il n'a aucun shift
 * ouvert.
 *
 * ## Le **toast** est monté **une seule fois** — `CDC v2.32` § 4.3
 *
 * Le shell est la seule charpente commune à tous les écrans : c'est donc
 * lui qui porte le {@link ToastProvider} (pattern **toast**). La pile de
 * notifications est ainsi **unique** dans l'application — un seul coin
 * bas-droit, une seule instance — et le provider est disponible sur
 * **tous** les écrans, sans duplication.
 */
export async function AppShell({ user, children }: AppShellProps) {
  const t = await getTranslations("common");
  const navigation = resolveShellNavigation(user.capabilities);

  return (
    <ToastProvider>
      <div
        data-density="comfortable"
        className="flex min-h-dvh flex-col bg-background text-foreground"
      >
        <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface-1/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
            <Link
              href="/"
              className="font-display type-title text-foreground"
            >
              {t("appName")}
            </Link>

            {/*
              L'en-tête porte l'**indicateur réseau permanent** (`FCT-904`) et
              le **bouton du Mode ENEO Outage** (`FCT-905`) : les deux sont donc
              atteignables sur **tous** les écrans, sans passer par un menu
              (`D1`, `D5`, `D7`).
            */}
            <div className="flex flex-wrap items-center gap-2">
              {/*
                La **caisse courante** du caissier (`FCT-201`, `AD-16`) : le
                poste de travail est mobile, et le caissier doit savoir en
                permanence **où** il encaisse. Rien n'est affiché s'il n'a
                aucun shift ouvert — le silence est le bon état.
              */}
              <CurrentRegisterBadge cashierId={user.id} />
              <NetworkIndicator />
              <EneoModeToggle />
              <LanguageSwitcher compact />
              <SwitchCashierButton />
            </div>
          </div>
        </header>

        <div className="flex flex-1 flex-col md:flex-row">
          <SidebarNav
            primary={navigation.primary}
            admin={navigation.admin}
          />

          <main className="flex-1 px-4 pb-28 pt-4 sm:px-6 md:pb-8">
            <DualPanel
              main={children}
              side={<SessionPanel user={user} />}
            />
          </main>
        </div>

        <BottomNav
          primary={navigation.primary}
          admin={navigation.admin}
          user={user}
        />
      </div>
    </ToastProvider>
  );
}
