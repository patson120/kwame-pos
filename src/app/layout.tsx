import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { AppShell } from "@/components/shell/app-shell";
import type { ShellUser } from "@/components/shell/types";
import { ENEO_MODE_PREPARE_SCRIPT } from "@/lib/offline/eneo-mode";
import { SHELL_SCOPE_BARE, SHELL_SCOPE_HEADER } from "@/lib/shell/scope";
import { auth } from "@/server/auth/config";
import { registerSessionLocaleProvider } from "@/server/auth/session-locale";

import "./globals.css";

/**
 * Inter (UI-04) **auto-hébergée** : les fichiers `.woff2` de la police variable
 * officielle Inter sont versionnés dans le dépôt (`src/app/fonts/`), ce qui
 * supprime toute dépendance réseau au build (pipeline hors ligne garanti).
 *
 * - `src/app/fonts/Inter-Variable-latin.woff2` : sous-ensemble `latin`
 *   (U+0000-00FF, ponctuation, symboles, `Œ`/`œ`, `€`) — couvre FR et EN.
 * - `src/app/fonts/Inter-Variable-latin-ext.woff2` : sous-ensemble `latin-ext`
 *   (alphabets latins étendus : `ą`, `ć`, `č`, `ğ`, `ł`, `ř`, `ś`, `ű`, …).
 *
 * Les deux fichiers sont des polices variables (axe `wght` 100 → 900) au format
 * WOFF2, édités sous **SIL Open Font License 1.1** (voir `src/app/fonts/README.md`).
 *
 * Deux déclarations distinctes sont nécessaires : `next/font/local` attribue un
 * seul nom de famille à l'ensemble des `@font-face` qu'il génère, de sorte que
 * deux fichiers déclarés dans le même appel partagent la même famille et que
 * le navigateur ne retienne que la dernière. La police étendue est donc
 * déclarée dans sa propre famille (`--font-inter-latin-ext`), assortie d'une
 * `unicode-range` restreinte aux seuls caractères absents du sous-ensemble
 * `latin` : le rendu FR/EN reste couvert par Inter, les caractères latins
 * étendus basculent proprement sur le fichier `latin-ext`.
 */
const inter = localFont({
  src: [
    {
      path: "./fonts/Inter-Variable-latin.woff2",
      weight: "100 900",
      style: "normal",
    },
  ],
  variable: "--font-inter",
  display: "swap",
});

const interLatinExt = localFont({
  src: [
    {
      path: "./fonts/Inter-Variable-latin-ext.woff2",
      weight: "100 900",
      style: "normal",
    },
  ],
  variable: "--font-inter-latin-ext",
  display: "swap",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0148, U+014A-0151, U+0154-01C3, U+01C5-0254, U+0256-027B, U+027E-0284, U+0286-0290, U+0292-02A4, U+02A6-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00, U+1D0D, U+1D1B, U+1D43, U+1D47-1D49, U+1D4D, U+1D4F-1D50, U+1D52, U+1D56-1D58, U+1D5B, U+1D62-1D65, U+1D9C, U+1DA0, U+1DBB, U+1DBF, U+1E00-1E9B, U+1E9D-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20AF, U+20B1-20B5, U+20B8-20BA, U+20BC-20BF, U+2113, U+2C7C, U+2C7F, U+A7FF",
    },
  ],
});

/**
 * Métadonnées du document — traduites dans la langue active (`I18N-01`).
 *
 * Le titre et la description sont visibles par l'utilisateur (onglet du
 * navigateur, partage de lien) : ils passent donc par les traductions, comme
 * tout texte d'interface.
 *
 * ## Manifeste d'installation — `FCT-901`, garde-fou §4.1 n° 7
 *
 * Le manifeste est produit par la **route de métadonnées** `src/app/manifest.ts`
 * (servie à `/manifest.webmanifest`) : sa description suit la **langue
 * active** de la requête. Il déclare `start_url: "/pos"`,
 * `display: "standalone"`, `theme_color` / `background_color` `#09090B` et
 * des icônes **PNG** 192 / 512 + `maskable` (installation Android, `UI-01`).
 *
 * L'écran de démarrage iOS (`appleWebApp.startupImage`) est la raster **PNG**
 * `public/icons/splash-1024.png`.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");

  return {
    title: t("title"),
    description: t("description"),
    applicationName: t("title"),
    appleWebApp: {
      capable: true,
      title: t("title"),
      statusBarStyle: "black-translucent",
      startupImage: "/icons/splash-1024.png",
    },
    icons: {
      icon: [
        {
          url: "/icons/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          url: "/icons/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    formatDetection: {
      telephone: false,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090B",
};

/**
 * Rendu **dynamique assumé** — point de validation n° 17, ④ — en attente
 * d'arbitrage.
 *
 * La langue active est lue dans le cookie `KWAME_LOCALE` (et, à partir de
 * P1.4, dans la session authentifiée) : le contenu dépend donc de la
 * requête, pas du build. Le rendu est **explicitement** dynamique plutôt que
 * d'être le produit d'un effet de bord : le choix est visible, assumé et
 * documenté.
 *
 * Justification :
 *  - `NFR-01` n'exige **aucune** page statique ; l'application est un point
 *    de vente authentifié, dont les écrans (caisse, stock, dettes, tableaux de
 *    bord) dépendent de l'utilisateur connecté et de l'état de la base ;
 *  - la lecture du cookie est **isolée** dans `src/i18n/active-locale.ts`
 *    (point d'injection unique) : le jour où le middleware de P1.4 injectera
 *    la locale dans un en-tête, la bascule de source restera confinée à ce
 *    module ;
 *  - le cache serveur n'est pas requis pour ce produit : la base est locale
 *    (PostgreSQL embarqué) et la fenêtre de fraîcheur de l'application est
 *    déjà de l'ordre de la seconde.
 */
export const dynamic = "force-dynamic";

/**
 * Layout racine de l'application (App Router).
 *
 * `lang` reflète la **langue active** (`I18N-01`) : elle est résolue par
 * `resolveActiveLocale()` (cookie → locale de session → français) et lue via
 * `getLocale()`. Le `NextIntlClientProvider` reçoit la locale et les messages
 * correspondants : les composants clients (`useTranslations`) et les composants
 * serveur (`getTranslations`) partagent donc la même langue.
 *
 * La langue **n'est pas** portée par l'URL (ni segment `[locale]`, ni
 * middleware i18n) : voir le choix technique de routage documenté dans
 * `src/i18n/config.ts` (point de validation n° 17, ① — en attente
 * d'arbitrage).
 *
 * ## Câblage de l'authentification — corollaire `SUIVI.md` #19 / #20
 *
 * Le layout racine **charge la configuration d'authentification** (`auth()`) :
 * le module `src/server/auth/config.ts` enregistre alors le **fournisseur de
 * locale de session** (`setSessionLocaleProvider`, livré en `P1.3`), qui
 * permet à la langue de profil de l'utilisateur authentifié (`User.language`)
 * de servir de défaut lorsque aucun choix explicite n'a été exprimé.
 *
 * L'enregistrement est **idempotent** : il est rappelé explicitement ici,
 * avant toute résolution de locale, pour que l'ordre d'évaluation des modules
 * ne puisse pas inverser la chaîne de résolution.
 *
 * ## Charpente du shell — `UI-07`, `UI-08`
 *
 * Le layout habille les pages authentifiées de la charpente du shell
 * (barre latérale, navigation basse, sélecteur de langue, bouton « Changer de
 * caissier »). Les écrans d'authentification restent nus : le middleware
 * publie à cet effet l'en-tête `x-kwame-shell-scope` (voir
 * `src/lib/shell/scope.ts`).
 *
 * ## Mode ENEO Outage — `FCT-905`, `UI-09`, `CTX-01`
 *
 * Le script inline `ENEO_MODE_PREPARE_SCRIPT` est rendu **au premier rang du
 * `<body>`** : il applique la classe `dark` (thème OLED `#09090B`) **avant
 * l'hydratation**, dès lors que le Mode ENEO Outage est persisté sur le
 * poste. L'écran ne flashe donc jamais en thème clair — le noir OLED étant
 * précisément ce qui **économise la batterie** en coupure ENEO (`CTX-01`).
 *
 * Le script est **robuste** : une lecture impossible du `localStorage`
 * (navigation privée, stockage refusé) est absorbée, et l'application démarre
 * **normalement**, en thème clair.
 *
 * La classe étant posée **par le client**, l'élément `<html>` porte
 * `suppressHydrationWarning` : React ne signale donc pas l'écart entre le
 * HTML servi et le DOM hydraté.
 */
export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  // Avant `getLocale()` : le fournisseur de locale de session doit être
  // enregistré pour que la chaîne cookie → session → français soit complète.
  registerSessionLocaleProvider();

  const locale = await getLocale();
  const messages = await getMessages();
  const shellScope = (await headers()).get(SHELL_SCOPE_HEADER);
  const session = await auth();
  const sessionUser = session?.user;

  const user: ShellUser | null = sessionUser
    ? {
        id: sessionUser.id,
        name: sessionUser.name,
        role: sessionUser.role,
        capabilities: sessionUser.capabilities,
      }
    : null;

  const isShellVisible = user !== null && shellScope !== SHELL_SCOPE_BARE;

  return (
    <html
      lang={locale}
      className={`${inter.variable} ${interLatinExt.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {/*
          Préparation du Mode ENEO Outage — **avant** l'hydratation (`FCT-905`,
          `D6`). Le script est inline : il ne dépend d'aucune requête réseau
          (le poste peut être hors ligne) et s'exécute au premier rang du
          `<body>`.
        */}
        <script dangerouslySetInnerHTML={{ __html: ENEO_MODE_PREPARE_SCRIPT }} />

        {/*
          Le fuseau horaire est **explicite** (`Africa/Douala`) : le provider
          racine le renseigne pour **tous** les rendus clients, y compris les
          `error.tsx` de segment — l'avertissement `ENVIRONMENT_FALLBACK` de
          `next-intl` (aucun fuseau configuré) disparaît alors. Le fuseau du
          poste de vente est constant : Cameroon (WAT, UTC+1), quelle que
          soit la locale active.
        */}
        <NextIntlClientProvider
          locale={locale}
          messages={messages}
          timeZone="Africa/Douala"
        >
          {isShellVisible ? (
            <AppShell user={user}>{children}</AppShell>
          ) : (
            children
          )}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
