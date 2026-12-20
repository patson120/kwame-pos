"use client";

import { MoreHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { SHELL_NAV_ICONS } from "@/components/shell/nav-icons";
import { SessionPanel } from "@/components/shell/session-panel";
import { SignOutButton } from "@/components/shell/sign-out-button";
import type { ShellUser } from "@/components/shell/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isShellEntryActive, type ShellNavEntry } from "@/lib/shell/navigation";
import { cn } from "@/lib/utils";

/** Propriétés du {@link BottomNav}. */
export interface BottomNavProps {
  /** Entrées de navigation principale (permission filtrée côté serveur). */
  readonly primary: readonly ShellNavEntry[];
  /** Entrées d'administration (permission filtrée côté serveur). */
  readonly admin: readonly ShellNavEntry[];
  /** Utilisateur connecté (identité du poste). */
  readonly user: ShellUser;
}

/**
 * Navigation **basse** du shell — `UI-07`.
 *
 * ## Mobile
 *
 * Sous 768 px, la navigation basse remplace la barre latérale : quatre
 * entrées au maximum, ancrées en bas de l'écran, donc **à portée de pouce**
 * (`NFR-07`, utilisable à une main). Les trois premières correspondent aux
 * écrans métier (Caisse, Stock, Dettes) ; la quatrième, « Plus », ouvre la
 * feuille des destinations secondaires.
 *
 * ## Plans de surfaces (`CDC v2.32` § 4.3)
 *
 * La barre basse **flotte au-dessus du contenu** : elle est une surface
 * `surface-1` (plan 1), délimitée par une bordure `border-subtle` et portée
 * par l'élévation `elev-2`. Elle est la seule zone du shell à porter une
 * ombre — l'ombre dit la **distance**, plus la nature de la surface.
 *
 * ## Ergonomie tactile
 *
 * Chaque entrée mesure au moins **48 px de haut** (`min-h-touch`) ; le mode
 * `compact` (36 px) est **exclu** des cibles tactiles (`UI-07`, `NFR-07`).
 * Les libellés sont **tronqués** (`truncate`) : les libellés anglais sont plus
 * longs que les français et aucune largeur fixe n'est admise (`I18N-03`).
 *
 * ## Permissions
 *
 * Les entrées affichées sont celles que la **session** autorise : le
 * filtrage est effectué côté serveur, avant le rendu (`FCT-116`).
 *
 * ## Ce qui n'est pas livré ici
 *
 * Le **bottom sheet du panier** et les **gestes swipe** relèvent de `FCT-306`
 * (sous-lot `P3.2`) : cette feuille « Plus » est le menu de navigation du
 * shell, et non le panier.
 */
export function BottomNav({ primary, admin, user }: BottomNavProps) {
  const t = useTranslations("nav");
  const tShell = useTranslations("shell");
  const pathname = usePathname();
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  return (
    <>
      <nav
        aria-label={tShell("navigation")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-surface-1/95 shadow-elev-2 backdrop-blur md:hidden"
      >
        <ul className="flex items-stretch justify-around gap-1 px-2 pb-[env(safe-area-inset-bottom)] pt-1">
          {primary.map((entry) => (
            <li key={entry.id} className="flex-1">
              <BottomNavLink entry={entry} pathname={pathname} />
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => {
                setIsSheetOpen(true);
              }}
              aria-haspopup="dialog"
              aria-expanded={isSheetOpen}
              aria-label={tShell("openMenu")}
              className="flex min-h-touch w-full flex-col items-center justify-center gap-1 rounded-control px-2 py-2 type-caption font-medium text-foreground transition-colors duration-fast ease-clay enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken"
            >
              <MoreHorizontal className="size-5" aria-hidden="true" />
              <span>{t("more")}</span>
            </button>
          </li>
        </ul>
      </nav>

      <Dialog open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <DialogContent className="bottom-0 left-0 top-auto w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-b-none rounded-t-dialog p-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle>{t("more")}</DialogTitle>
            <DialogDescription className="sr-only">
              {tShell("moreNavigation")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 px-6 pb-8 pt-2">
            {admin.map((entry) => (
              <SheetLink key={entry.id} entry={entry} />
            ))}

            <SessionPanel user={user} />

            <SignOutButton />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Propriétés d'un lien de la navigation basse. */
interface BottomNavLinkProps {
  /** Entrée affichée. */
  readonly entry: ShellNavEntry;
  /** Chemin de la requête courante. */
  readonly pathname: string;
}

/**
 * Entrée de la navigation basse.
 *
 * @param props Entrée et chemin courant.
 * @returns Le lien.
 */
function BottomNavLink({ entry, pathname }: BottomNavLinkProps) {
  const t = useTranslations("nav");
  const Icon = SHELL_NAV_ICONS[entry.icon];
  const isActive = isShellEntryActive(pathname, entry.href);

  return (
    <Link
      href={entry.href}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex min-h-touch flex-col items-center justify-center gap-1 rounded-control px-2 py-2 type-caption font-medium transition-colors duration-fast ease-clay",
        isActive
          ? "bg-primary text-primary-foreground"
          : "text-foreground enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="truncate">{t(entry.labelKey)}</span>
    </Link>
  );
}

/** Propriétés d'un lien de la feuille « Plus ». */
interface SheetLinkProps {
  /** Entrée affichée. */
  readonly entry: ShellNavEntry;
}

/**
 * Entrée de la feuille « Plus ».
 *
 * @param props Entrée affichée.
 * @returns Le lien.
 */
function SheetLink({ entry }: SheetLinkProps) {
  const t = useTranslations("nav");
  const Icon = SHELL_NAV_ICONS[entry.icon];

  return (
    <Link
      href={entry.href}
      className="flex min-h-touch items-center gap-3 rounded-control border border-border-subtle bg-surface-1 px-4 py-3 type-body font-medium shadow-elev-1 transition-colors duration-fast ease-clay enabled:hover:bg-surface-2"
    >
      <Icon className="size-5 shrink-0 text-brand-emerald" aria-hidden="true" />
      <span>{t(entry.labelKey)}</span>
    </Link>
  );
}
