"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Révélation progressive des blocs du design system — `CDC v2.32` § 4.3,
 * n° 7 (mouvement).
 *
 * La durée est celle du dialogue (`--dur-slow`, **240 ms**) et la courbe est
 * l'unique courbe d'entrée du design system (`--ease-out`,
 * `cubic-bezier(0.16, 1, 0.3, 1)`). Sous `prefers-reduced-motion`, le bloc est
 * rendu **sans animation** : la durée est nulle (accessibilité `NFR-07`).
 */
export interface RevealProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly delay?: number;
}

/** Courbe d'entrée du design system — `--ease-out`. */
const DESIGN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Durée de la révélation — `--dur-slow` (240 ms). */
const DESIGN_DURATION = 0.24;

export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DESIGN_DURATION, delay, ease: DESIGN_EASE }}
    >
      {children}
    </motion.div>
  );
}
