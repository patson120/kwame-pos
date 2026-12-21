import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * Design system « claymorphic modernisé » (`CDC v2.32`, § 4.3) — `UI-01`,
 * `UI-03`, `UI-04`, `NFR-07`.
 *
 * - Les jetons sémantiques sont pilotés par des variables CSS (voir
 *   `src/app/globals.css`), ce qui permet d'appliquer le thème sombre OLED
 *   (Mode ENEO, `UI-09`) via la classe `dark`.
 * - Les plans de surfaces (`surface-*`), les trois rôles de bordure
 *   (`border-*`), les trois niveaux d'élévation (`elev-*`), les cinq rayons
 *   par rôle (`r-control`, `r-field`, `r-card`, `r-dialog`, `r-pill`), les six
 *   rôles typographiques (`type-*`) et les trois durées de mouvement sont
 *   exposés comme **utilitaires nommés** : le code applicatif ne connaît plus
 *   les valeurs.
 * - Les cibles tactiles utilisent l'échelle `touch` (48 px = 3rem), imposée par
 *   `NFR-07` : les classes `min-h-touch` / `min-w-touch` / `h-touch` /
 *   `w-touch` sont un **mécanisme** (lues par le garde-fou `quality:a11y` et
 *   par la preuve `p73-tactile-width.test.ts`) — elles ne sont ni supprimées
 *   ni renommées.
 */
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1280px",
      },
    },
    extend: {
      colors: {
        /* Bordures — trois rôles (`border-subtle` · `border-default` ·
           `border-strong`), teinte froide `220`. */
        border: {
          DEFAULT: "hsl(var(--border))",
          subtle: "hsl(var(--border-subtle))",
          strong: "hsl(var(--border-strong))",
        },
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        /* Plans de surfaces — six rôles nommés (§ 4.3 n° 1). */
        surface: {
          bg: "hsl(var(--surface-bg))",
          1: "hsl(var(--surface-1))",
          2: "hsl(var(--surface-2))",
          sunken: "hsl(var(--surface-sunken))",
          raised: "hsl(var(--surface-raised))",
        },
        overlay: "hsl(var(--overlay))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          hover: "hsl(var(--primary-hover))",
          active: "hsl(var(--primary-active))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
          hover: "hsl(var(--surface-2-hover))",
          active: "hsl(var(--surface-2-active))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          hover: "hsl(var(--destructive-hover))",
          active: "hsl(var(--destructive-active))",
          subtle: "hsl(var(--destructive-subtle))",
          text: "hsl(var(--destructive-text))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          // Ambre de marque UI-03 (#F59E0B) : triplet RGB exact, cf. globals.css.
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground))",
          hover: "rgb(var(--accent-hover) / <alpha-value>)",
          active: "rgb(var(--accent-active) / <alpha-value>)",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          subtle: "hsl(var(--success-subtle))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          subtle: "hsl(var(--warning-subtle))",
        },
        brand: {
          // Jetons UI-03 stockés en triplets RGB exacts (voir `src/app/globals.css`).
          emerald: "rgb(var(--brand-emerald) / <alpha-value>)",
          amber: "rgb(var(--brand-amber) / <alpha-value>)",
          oled: "rgb(var(--brand-oled) / <alpha-value>)",
        },
      },
      borderRadius: {
        /* Cinq rayons par rôle (§ 4.3 n° 5). */
        control: "var(--r-control)",
        field: "var(--r-field)",
        card: "var(--r-card)",
        dialog: "var(--r-dialog)",
        pill: "var(--r-pill)",
        /* Échelle historique — conservée pour les écrans non migrés (P10.2/P10.3). */
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 8px)",
        "3xl": "calc(var(--radius) + 16px)",
      },
      boxShadow: {
        /* Trois niveaux d'élévation, sans liseré interne (§ 4.3 n° 3). */
        "elev-1": "var(--elev-1)",
        "elev-2": "var(--elev-2)",
        "elev-3": "var(--elev-3)",
        /*
         * Compatibilité — les écrans non encore migrés (`P10.2` / `P10.3`)
         * portent encore `shadow-clay*`. Ces alias **suppriment le liseré
         * blanc interne** : l'élévation reste lisible, mais par la bordure et
         * le plan, plus par un « clay » daté.
         */
        clay: "var(--elev-1)",
        "clay-sm": "var(--elev-1)",
        "clay-lg": "var(--elev-3)",
        "clay-inset": "var(--elev-1)",
        "clay-primary": "var(--elev-1)",
        "clay-accent": "var(--elev-1)",
      },
      fontFamily: {
        // `--font-inter` : famille Inter (sous-ensemble `latin`, UI-04).
        // `--font-inter-latin-ext` : famille Inter étendue (caractères latins
        // étendus absents du sous-ensemble `latin`) — placée juste après, la
        // police principale reste prioritaire pour le FR et l'EN.
        sans: [
          "var(--font-inter)",
          "var(--font-inter-latin-ext)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "var(--font-inter)",
          "var(--font-inter-latin-ext)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
      },
      spacing: {
        touch: "3rem",
      },
      minHeight: {
        touch: "3rem",
      },
      minWidth: {
        touch: "3rem",
      },
      height: {
        touch: "3rem",
      },
      width: {
        touch: "3rem",
      },
      transitionDuration: {
        fast: "var(--dur-fast)",
        base: "var(--dur-base)",
        slow: "var(--dur-slow)",
      },
      transitionTimingFunction: {
        // Une seule courbe d'entrée (§ 4.3 n° 7).
        clay: "var(--ease-out)",
        out: "var(--ease-out)",
        in: "var(--ease-in)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        /* Squelette de chargement — la respiration est bornée à `--dur-slow`. */
        "skeleton-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.55" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-clay",
        "accordion-up": "accordion-up 0.2s ease-clay",
        "skeleton-pulse":
          "skeleton-pulse calc(var(--dur-slow) * 5) ease-in-out infinite",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
