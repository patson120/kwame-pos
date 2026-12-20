import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * Squelette de chargement — `CDC v2.32` § 4.3, n° 7 (mouvement) et n° 1
 * (plans de surfaces).
 *
 * - le squelette est une **surface enfoncée** (`surface-sunken`) : il occupe le
 *   plan du creux, pas celui de l'élément ;
 * - la respiration est **bornée** à `--dur-slow` (240 ms × 5 = 1,2 s) — la
 *   règle globale `prefers-reduced-motion` l'arrête et la rend **statique** ;
 * - le rayon suit le rôle de l'élément remplacé (`r-card`).
 */
const Skeleton = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("animate-skeleton-pulse rounded-card bg-surface-sunken", className)}
    {...props}
  />
);
Skeleton.displayName = "Skeleton";

export { Skeleton };
