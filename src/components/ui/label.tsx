"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "@/lib/utils";

/**
 * Étiquette de formulaire associée à un champ via `htmlFor`.
 *
 * L'étiquette porte le rôle typographique `label` (13/18, graisse moyenne,
 * interlettrage `+0,01em`) : elle est le plus souvent au-dessus d'un champ de
 * 48 px, elle doit donc rester **compacte** et lisible.
 *
 * La cible tactile est le champ associé (≥ 48 px), l'étiquette reste un texte
 * d'accessibilité (NFR-07).
 */
const Label = React.forwardRef<
  React.ComponentRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(
      "type-label text-foreground",
      "peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
      className,
    )}
    {...props}
  />
));
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
