import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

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
 * deux fichiers déclarés dans le même appel partagent la même famille et que le
 * navigateur ne retienne que la dernière. La police étendue est donc déclarée
 * dans sa propre famille (`--font-inter-latin-ext`), assortie d'une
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

export const metadata: Metadata = {
  title: "KWAMÉ POS",
  description:
    "KWAMÉ POS Super-App — application de point de vente pour les commerces de proximité.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090B",
};

/**
 * Layout racine de l'application (App Router).
 *
 * `lang="fr"` : le français est la langue par défaut (I18N-01). Le basculement
 * FR/EN et le provider `next-intl` arrivent en P1.3.
 */
export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fr" className={`${inter.variable} ${interLatinExt.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
