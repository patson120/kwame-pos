"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Champ de saisie du design system « claymorphic modernisé » — `CDC v2.32` § 4.3.
 *
 * ## Caractéristiques
 *
 * - **plan** : le champ est posé sur la `surface-1` (plan 1) et délimité par
 *   une bordure **forte** (`border-input`, seuil 1.4.11 — 3:1 face au fond) :
 *   la séparation est portée par le **plan** et la bordure, pas par une ombre
 *   interne à liseré blanc ;
 * - **focus** : la bordure passe à la couleur de marque et l'anneau de 2 px
 *   doublé du halo de 4 px est posé par la **règle globale** ;
 * - **ergonomie** : hauteur **≥ 48 px** (`min-h-touch`) et corps de **16 px**
 *   (`text-base`) — en deçà, iOS zoome la page à la prise de focus.
 */
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex min-h-touch w-full rounded-field border border-input bg-surface-1 px-4 py-3",
        "text-base text-foreground transition-colors duration-fast ease-clay",
        "focus:border-primary",
        "disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted-foreground",
        "disabled:opacity-55",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
