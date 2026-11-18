import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * Design system claymorphic (UI-01, UI-03, UI-04, NFR-07).
 *
 * - Les tokens sémantiques sont pilotés par des variables CSS (voir `src/app/globals.css`),
 *   ce qui permet d'appliquer le thème sombre OLED (Mode ENEO, UI-09) via la classe `dark`.
 * - Les ombres claymorphic sont multi-couches (diffuse externe + inset lumière) et
 *   versionnées par thème via `--shadow-*`.
 * - Les cibles tactiles utilisent l'échelle `touch` (48 px = 3rem), imposé par NFR-07.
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
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          // Ambre de marque UI-03 (#F59E0B) : triplet RGB exact, cf. globals.css.
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        brand: {
          // Jetons UI-03 stockés en triplets RGB exacts (voir `src/app/globals.css`).
          emerald: "rgb(var(--brand-emerald) / <alpha-value>)",
          amber: "rgb(var(--brand-amber) / <alpha-value>)",
          oled: "rgb(var(--brand-oled) / <alpha-value>)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
        "2xl": "calc(var(--radius) + 8px)",
        "3xl": "calc(var(--radius) + 16px)",
      },
      boxShadow: {
        clay: "var(--shadow-clay)",
        "clay-sm": "var(--shadow-clay-sm)",
        "clay-lg": "var(--shadow-clay-lg)",
        "clay-inset": "var(--shadow-clay-inset)",
        "clay-primary": "var(--shadow-clay-primary)",
        "clay-accent": "var(--shadow-clay-accent)",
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
      transitionTimingFunction: {
        clay: "cubic-bezier(0.22, 1, 0.36, 1)",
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
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-clay",
        "accordion-up": "accordion-up 0.2s ease-clay",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
