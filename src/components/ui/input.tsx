"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Champ de saisie claymorphic : ombre interne (inset), hauteur minimale 48 px
 * (NFR-07) et taille de police 16 px pour éviter le zoom automatique sur iOS.
 */
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex min-h-touch w-full rounded-2xl border border-input bg-card px-4 py-3",
        "text-base text-foreground shadow-clay-inset transition-colors duration-200 ease-clay",
        "disabled:cursor-not-allowed disabled:opacity-60",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
