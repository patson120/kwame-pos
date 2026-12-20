"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Bouton du design system « claymorphic modernisé » — `CDC v2.32` § 4.3.
 *
 * ## États (`§ 4.3` n° 6)
 *
 * | État | Traitement |
 * | :--- | :--- |
 * | `hover` | la surface **monte en clarté** (+3 points sur les aplats de marque, +2 sur les surfaces neutres) ; jamais de `transform`, jamais d'ombre |
 * | `active` | la surface **redescend** (−2 points) — l'appui est perçu |
 * | `focus-visible` | anneau de 2 px + halo de 4 px — règle **globale** (`globals.css`), aucune classe par composant |
 * | `disabled` | `surface-2` + texte atténué + `cursor-not-allowed` — **rendu visible**, jamais masqué |
 *
 * Les transitions ne portent que sur les **couleurs** (`transition-colors`) :
 * le survol ne déplace pas l'élément (`NFR-01`, 60 FPS sur smartphone d'entrée
 * de gamme).
 *
 * ## Ergonomie tactile — `NFR-07`, `UI-07`
 *
 * Toutes les tailles garantissent une cible d'au moins 48 × 48 px
 * (`min-h-touch` / `min-w-touch` = 3rem) : les classes `touch` sont un
 * **mécanisme**, lues par le garde-fou `quality:a11y` et par la preuve
 * `p73-tactile-width.test.ts` — elles ne sont ni supprimées ni renommées.
 */
const buttonVariants = cva(
  [
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap",
    "rounded-control font-medium transition-colors duration-fast ease-clay",
    "disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted-foreground",
    "disabled:opacity-55",
    "[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-active",
        accent:
          "bg-accent text-accent-foreground enabled:hover:bg-accent-hover enabled:active:bg-accent-active",
        secondary:
          "border border-border-subtle bg-surface-2 text-secondary-foreground enabled:hover:bg-surface-2-hover enabled:active:bg-surface-2-active",
        outline:
          "border border-border bg-surface-1 text-foreground enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken",
        ghost:
          "text-foreground enabled:hover:bg-surface-2 enabled:active:bg-surface-sunken",
        destructive:
          "bg-destructive text-destructive-foreground enabled:hover:bg-destructive-hover enabled:active:bg-destructive-active",
      },
      size: {
        default: "min-h-touch min-w-touch px-6 py-3",
        sm: "min-h-touch min-w-touch px-4 py-2 text-sm",
        lg: "min-h-[3.5rem] min-w-[3.5rem] px-8 py-4 text-base",
        icon: "min-h-touch min-w-touch",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Rend le style appliqué à l'élément enfant (utilisé pour les liens). */
  readonly asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }));

    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props} />
      );
    }

    return (
      <button
        className={classes}
        ref={ref}
        type={type ?? "button"}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
