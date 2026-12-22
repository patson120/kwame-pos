"use client";

import {useLocale, useTranslations} from "next-intl";
import {useRouter} from "next/navigation";
import {useState, useTransition} from "react";

import {Button} from "@/components/ui/button";
import {setLocaleAction} from "@/i18n/actions";
import {defaultLocale, locales, type Locale} from "@/i18n/config";
import {normalizeLocale} from "@/i18n/resolve";
import {cn} from "@/lib/utils";

/**
 * Drapeaux des locales supportées — `I18N-02`.
 *
 * Le drapeau est un emoji (aucun bitmap supplémentaire n'est requis) : il est
 * masqué aux lecteurs d'écran, le nom de la langue étant déjà annoncé par le
 * libellé textuel du bouton.
 */
const FLAGS: Readonly<Record<Locale, string>> = {
  fr: "🇫🇷",
  en: "🇬🇧",
};

/** Propriétés du {@link LanguageSwitcher}. */
export interface LanguageSwitcherProps {
  /** Classes Tailwind additionnelles (positionnement dans le shell). */
  readonly className?: string;
  /**
   * Mode **compact** : le libellé de la langue n'est affiché qu'à partir de
   * 640 px (le drapeau suffit sur les petits écrans).
   *
   * Le libellé reste **annoncé** par le `aria-label` du bouton : le sélecteur
   * de langue ne perd jamais son sens, quel que soit le format (`I18N-02`,
   * `NFR-07`).
   */
  readonly compact?: boolean;
}

/**
 * Sélecteur de langue FR/EN — `I18N-02`.
 *
 * - **visible en permanence** : les deux langues sont toujours affichées, la
 *   langue active étant mise en évidence (`aria-pressed`) ;
 * - **bascule instantanée sans rechargement** : le clic appelle la Server
 *   Action `setLocaleAction` (`src/i18n/actions.ts`), qui écrit le cookie de
 *   langue **côté serveur** et invalide le cache de rendu ; le client termine
 *   par `router.refresh()`, qui reconstruit l'arbre de composants serveur
 *   (`<html lang>`, messages, libellés) **sans navigation complète ni
 *   rechargement plein écran** ;
 * - **robuste** : une locale non supportée est refusée par la Server Action
 *   (aucun cookie n'est écrit) ; une erreur réseau est signalée à l'utilisateur
 *   dans la langue active, via le namespace `errors`.
 *
 * Le composant est un composant **client** : il a besoin de `useLocale()`,
 * `useTranslations()` et de l'accès au routeur de l'App Router.
 *
 * ## Design system (`CDC v2.32` § 4.3)
 *
 * Le conteneur est un **groupe de contrôles** : il porte le rayon
 * `rounded-control` (12 px), le plan `surface-1` et une bordure
 * `border-subtle`. L'ombre « clay » (liseré interne) a disparu : l'élévation
 * est portée par la bordure et le plan, jamais par une ombre interne. Le
 * message d'erreur reste **annoncé** (`role="alert"`) et typographié en
 * `type-caption`.
 */
export function LanguageSwitcher({ className, compact = false }: LanguageSwitcherProps) {
  const t = useTranslations("languageSwitcher");
  const tErrors = useTranslations("errors");
  const locale = normalizeLocale(useLocale()) ?? defaultLocale;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isSwitching, setIsSwitching] = useState(false);
  const [failure, setFailure] = useState(false);

  const isBusy = isPending || isSwitching;

  async function selectLocale(nextLocale: Locale): Promise<void> {
    if (nextLocale === locale || isBusy) {
      return;
    }

    setFailure(false);
    setIsSwitching(true);

    try {
      const result = await setLocaleAction(nextLocale);

      if (!result.ok) {
        setFailure(true);
        return;
      }

      // Rafraîchissement de l'arbre serveur : la nouvelle langue (cookie +
      // messages) est injectée sans rechargement de page.
      startTransition(() => {
        router.refresh();
      });
    } catch {
      setFailure(true);
    } finally {
      setIsSwitching(false);
    }
  }

  return (
    <div
      role="group"
      aria-label={t("label")}
      className={cn(
        "inline-flex items-center gap-1 rounded-control border border-border-subtle bg-surface-1 p-1",
        className,
      )}
    >
      {locales.map((candidate) => {
        const isActive = candidate === locale;

        return (
          <Button
            key={candidate}
            type="button"
            size="sm"
            variant={isActive ? "default" : "ghost"}
            aria-pressed={isActive}
            aria-label={
              candidate === "fr" ? t("switchToFr") : t("switchToEn")
            }
            disabled={isBusy}
            onClick={() => {
              void selectLocale(candidate);
            }}
            className={cn("gap-2", isBusy && "opacity-60")}
          >
            <span aria-hidden="true">{FLAGS[candidate]}</span>
            <span className={cn(compact && "hidden sm:inline")}>
              {t(candidate)}
            </span>
          </Button>
        );
      })}
      {failure ? (
        <span role="alert" className="px-2 type-caption text-destructive-text">
          {tErrors("generic")}
        </span>
      ) : null}
    </div>
  );
}
