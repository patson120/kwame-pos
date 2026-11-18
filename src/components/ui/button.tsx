"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Bouton claymorphic.
 *
 * NFR-07 : toutes les tailles guarantees une cible tactile d'au moins 48×48 px
 * (`min-h-touch` / `min-w-touch` = 3rem), utilisable à une main.
 */
const buttonVariants = cva(
  [
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap",
    "rounded-2xl font-medium transition-[transform,box-shadow,background-color,color]",
    "duration-200 ease-clay active:translate-y-px",
    "disabled:pointer-events-none disabled:opacity-55",
    "[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-clay hover:bg-primary/90",
        accent: "bg-accent text-accent-foreground shadow-clay-accent hover:bg-accent/90",
        secondary: "bg-secondary text-secondary-foreground shadow-clay-sm hover:bg-secondary/80",
        outline:
          "border border-border bg-card text-foreground shadow-clay-inset hover:bg-secondary",
        ghost: "text-foreground hover:bg-secondary",
        destructive:
          "bg-destructive text-destructive-foreground shadow-clay hover:bg-destructive/90",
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
