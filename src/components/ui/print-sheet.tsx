import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Feuille d'**impression** — `FCT-120`, décision `D2` de l'architecte.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * Le Mode ENEO est un **OLED pur** (`UI-09`, `CTX-01`) : le texte y est
 * **clair** et le fond **noir**. Imprimer cette feuille telle quelle
 * produirait un document **illisible** (texte blanc sur papier blanc). La
 * feuille porte donc **sa propre** règle d'impression — `.print-sheet` force
 * le **noir sur blanc** et annule les fonds de surface — et elle est **hors
 * du thème OLED** : elle reste lisible dans les deux thèmes.
 *
 * La règle est **identique** à celle du rapport du tableau de bord
 * (`src/app/analytics/print/page.tsx`) : la coquille applicative (barre
 * supérieure, barre latérale, barre basse, panneau de session) est **masquée**
 * à l'impression — le document ne contient que les données.
 *
 * ## Le bouton d'impression n'est pas imprimé (`D3`)
 *
 * Il est un outil, pas une donnée du document : il porte `print:hidden`.
 */

/**
 * Règle d'impression de la feuille — **noir sur blanc**, quel que soit le
 * thème de l'écran (Mode ENEO compris).
 */
const PRINT_RULES = `@media print {
  header,
  aside,
  nav {
    display: none !important;
  }

  main {
    padding: 0 !important;
  }

  .print-sheet,
  .print-sheet * {
    color: #000 !important;
    background: transparent !important;
  }

  .print-sheet {
    background: #fff !important;
  }
}`;

/** Propriétés de la feuille d'impression. */
export interface PrintSheetProps {
  /** Contenu du document. */
  readonly children: ReactNode;
  /** Classes complémentaires. */
  readonly className?: string;
}

/**
 * Feuille d'impression.
 *
 * @param props Propriétés de la feuille.
 * @returns La feuille.
 */
export function PrintSheet({ children, className }: PrintSheetProps) {
  return (
    <section
      className={cn(
        "print-sheet mx-auto flex max-w-4xl flex-col gap-6 print:gap-4",
        className,
      )}
    >
      <style>{PRINT_RULES}</style>

      {children}
    </section>
  );
}
