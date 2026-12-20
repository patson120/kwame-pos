"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { SHELL_NAV_ICONS } from "@/components/shell/nav-icons";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { isShellEntryActive, type ShellNavEntry } from "@/lib/shell/navigation";
import { cn } from "@/lib/utils";

/** Identifiant de la région pilotée par le bouton de repli. */
const SIDEBAR_NAVIGATION_ID = "kwame-sidebar-navigation";

/** Propriétés du {@link SidebarNav}. */
export interface SidebarNavProps {
  /** Entrées de navigation principale (permission filtrée côté serveur). */
  readonly primary: readonly ShellNavEntry[];
  /** Entrées d'administration (permission filtrée côté serveur). */
  readonly admin: readonly ShellNavEntry[];
}

/**
 * Barre latérale **repliable** — `UI-08`.
 *
 * ## Tablette et desktop
 *
 * La barre latérale remplace la navigation basse à partir de 768 px (tablette)
 * : sur un écran large, la navigation est permanente et le contenu gagne la
 * place. Elle peut être **repliée** (icônes seules) pour libérer l'espace,
 * notamment sur les postes de caisse de faible largeur.
 *
 * ## Accessibilité tactile
 *
 * Toutes les cibles mesurent au moins 48 × 48 px (`min-h-touch` /
 * `min-w-touch`) ; les icônes seules portent un `aria-label` et un `title`
 * redondants, pour que l'entrée reste identifiable une fois le menu replié.
 */
export function SidebarNav({ primary, admin }: SidebarNavProps) {
  const t = useTranslations("nav");
  const tShell = useTranslations("shell");
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "hidden shrink-0 border-r border-border-subtle bg-surface-1 md:sticky md:top-16 md:flex md:h-[calc(100dvh-4rem)] md:flex-col md:gap-4 md:overflow-y-auto md:p-3",
        "md:transition-[width] md:duration-base md:ease-clay",
        isCollapsed ? "md:w-16" : "md:w-64",
      )}
    >
      <button
        type="button"
        onClick={() => {
          setIsCollapsed((value) => !value);
        }}
        aria-expanded={!isCollapsed}
        aria-controls={SIDEBAR_NAVIGATION_ID}
        aria-label={
          isCollapsed ? tShell("expandSidebar") : tShell("collapseSidebar")
        }
        className="flex min-h-touch min-w-touch items-center justify-center rounded-control border border-border-subtle bg-surface-1 text-muted-foreground shadow-elev-1 transition-colors duration-fast ease-clay enabled:hover:text-foreground"
      >
        {isCollapsed ? (
          <PanelLeftOpen className="size-5" aria-hidden="true" />
        ) : (
          <PanelLeftClose className="size-5" aria-hidden="true" />
        )}
      </button>

      <div
        id={SIDEBAR_NAVIGATION_ID}
        className="flex flex-col gap-4"
      >
        <nav
          aria-label={tShell("navigation")}
          className="flex flex-col gap-1"
        >
          {primary.map((entry) => (
            <SidebarLink key={entry.id} entry={entry} isCollapsed={isCollapsed} />
          ))}
        </nav>

        {admin.length > 0 ? (
          <nav
            aria-label={tShell("adminNavigation")}
            className="flex flex-col gap-1"
          >
            {isCollapsed ? null : (
              <p className="px-3 pb-1 type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                {t("admin")}
              </p>
            )}
            {admin.map((entry) => (
              <SidebarLink
                key={entry.id}
                entry={entry}
                isCollapsed={isCollapsed}
              />
            ))}
          </nav>
        ) : null}
      </div>

      <div className="mt-auto pt-2">
        <SignOutButton compact={isCollapsed} />
      </div>
    </aside>
  );
}

/** Propriétés d'un lien de la barre latérale. */
interface SidebarLinkProps {
  /** Entrée de navigation affichée. */
  readonly entry: ShellNavEntry;
  /** `true` si la barre latérale est repliée. */
  readonly isCollapsed: boolean;
}

/**
 * Lien de navigation de la barre latérale.
 *
 * @param props Entrée et état de repli.
 * @returns Le lien.
 */
function SidebarLink({ entry, isCollapsed }: SidebarLinkProps) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const Icon = SHELL_NAV_ICONS[entry.icon];
  const isActive = isShellEntryActive(pathname, entry.href);

  return (
    <Link
      href={entry.href}
      aria-current={isActive ? "page" : undefined}
      aria-label={isCollapsed ? t(entry.labelKey) : undefined}
      title={isCollapsed ? t(entry.labelKey) : undefined}
      className={cn(
        "flex min-h-touch items-center gap-3 rounded-control px-3 py-2 type-body font-medium transition-colors duration-fast ease-clay",
        isCollapsed && "justify-center px-0",
        isActive
          ? "bg-primary text-primary-foreground"
          : "text-foreground enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {isCollapsed ? null : <span className="truncate">{t(entry.labelKey)}</span>}
    </Link>
  );
}
