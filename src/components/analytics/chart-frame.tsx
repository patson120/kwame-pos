"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * **Cadre de graphique** — squelette de chargement des graphiques Recharts —
 * `CDC v2.32` § 4.3, « Patterns d'interface » (pattern **squelette**).
 *
 * ## Pourquoi le squelette est **nécessaire** ici
 *
 * Les graphiques Recharts sont des **composants clients** : leur tracé est
 * produit **après** l'hydratation. Le HTML servi par le serveur contient la
 * donnée (les résumés textuels sont rendus côté serveur), mais **pas** le
 * tracé : sans squelette, l'emplacement du graphique est vide jusqu'à ce que
 * le navigateur dessine.
 *
 * ## Le squelette est **la forme de la donnée qui arrive**
 *
 * Il occupe exactement la place du graphique (`h-64`), et il est une
 * **surface enfoncée** (`surface-sunken`) : il occupe le plan du creux, pas
 * celui de l'élément (`§ 4.3` n° 1). Sa respiration est bornée par le design
 * system et arrêtée sous `prefers-reduced-motion`.
 *
 * ## Aucune divergence d'hydratation
 *
 * L'état démarre à `false` **des deux côtés** (serveur et client) : le
 * premier rendu client est identique au HTML servi. L'effet retire ensuite
 * le squelette — jamais avant.
 */

/** Propriétés du {@link ChartFrame}. */
export interface ChartFrameProps {
  /** Graphique rendu par le client. */
  readonly children: ReactNode;
  /** Classes supplémentaires. */
  readonly className?: string;
}

/**
 * Cadre de graphique, avec squeleton de chargement.
 *
 * @param props Propriétés du cadre.
 * @returns Le cadre.
 */
export function ChartFrame({ children, className }: ChartFrameProps) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(true);
  }, []);

  return (
    <div className={cn("relative", className)}>
      {isReady ? null : (
        <Skeleton className="absolute inset-0 h-full w-full rounded-card" />
      )}

      {children}
    </div>
  );
}
