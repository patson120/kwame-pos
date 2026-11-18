import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * Squelette de chargement (claymorphic : bloc en creux, respiration douce).
 */
const Skeleton = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("animate-pulse rounded-2xl bg-muted shadow-clay-inset", className)}
    {...props}
  />
);
Skeleton.displayName = "Skeleton";

export { Skeleton };
