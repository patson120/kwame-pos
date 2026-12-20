import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Badge d'état du design system « claymorphic modernisé » — `CDC v2.32` § 4.3.
 *
 * ## Ce qui change
 *
 * - les variantes **teintées** utilisent des **jetons de surface** du design
 *   system (`success-subtle`, `warning-subtle`, `destructive-subtle`) et non
 *   des aplats Tailwind bruts (`emerald-100` / `amber-100`) : le badge suit le
 *   thème, OLED compris ;
 * - le **fond** des teintes est **solide** (jamais translucide) : le contraste
 *   du texte est donc garanti, quel que soit le plan sur lequel le badge est
 *   posé ;
 * - rayon `r-pill`, corps `type-caption` (12/16) en graisse moyenne.
 *
 * Le badge est un composant **non interactif** : les puces cliquables doivent
 * utiliser `Button` (cible ≥ 48 px, NFR-07) et non ce composant.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 type-caption font-medium transition-colors duration-fast ease-clay",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-surface-2 text-secondary-foreground",
        accent: "border-transparent bg-accent text-accent-foreground",
        success: "border-transparent bg-success-subtle text-success",
        warning: "border-transparent bg-warning-subtle text-warning",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        outline: "border-border-subtle bg-surface-1 text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <span ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
  ),
);
Badge.displayName = "Badge";

export { Badge, badgeVariants };
