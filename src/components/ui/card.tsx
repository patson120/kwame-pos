import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Carte du design system « claymorphic modernisé » — `CDC v2.32` § 4.3.
 *
 * ## Ce qui la distingue de l'ancien « clay »
 *
 * - **plan** : la carte vit sur la `surface-1` (plan 1) et se distingue par sa
 *   **bordure** `border-subtle` de 1 px, pas par une ombre double à liseré
 *   blanc interne ;
 * - **élévation** : un seul niveau, `elev-1` — l'ombre ne porte plus la
 *   séparation, elle porte la distance ;
 * - **rayon** : `r-card` (16 px), un rayon **par rôle**.
 *
 * L'espacement suit l'échelle du design system (4 · 8 · 12 · 16 · 24 px) :
 * `p-6` pour les blocs, `gap-2` pour l'en-tête.
 */
const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-card border border-border-subtle bg-surface-1 text-card-foreground shadow-elev-1",
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = "Card";

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex flex-col gap-2 p-6", className)} {...props} />
  ),
);
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("type-heading text-foreground", className)}
      {...props}
    />
  ),
);
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("type-body text-muted-foreground", className)}
      {...props}
    />
  ),
);
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />
  ),
);
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("flex items-center gap-3 p-6 pt-0", className)}
      {...props}
    />
  ),
);
CardFooter.displayName = "CardFooter";

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
