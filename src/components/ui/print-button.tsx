"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Bouton d'**impression** d'une vue d'impression — `FCT-120`, décision `D1`
 * de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * Aucune bibliothèque PDF n'est introduite : le bouton appelle
 * `window.print()`, et le navigateur propose « Enregistrer en PDF »
 * (Ordinateur) ou « Imprimer → Enregistrer en PDF » (Android). Le fichier
 * produit porte donc **exactement** la mise en page affichée, avec les
 * accents corrects — un PDF généré côté serveur exigerait une police
 * embarquée, indisponible hors ligne.
 *
 * Le même motif est déjà établi par le rapport du tableau de bord
 * (`src/components/analytics/print-button.tsx`) : le bouton y est un outil,
 * pas une donnée du document.
 *
 * ## Le bouton est **masqué à l'impression** (`D3`)
 *
 * Il ne doit pas figurer sur le document remis au comptable : il porte donc
 * la classe `print:hidden`.
 *
 * ## Le libellé vient de l'appelant (`I18N-03`)
 *
 * La primitive est **agnostique** de la langue : elle reçoit un libellé
 * **déjà traduit**.
 */

/** Propriétés du bouton d'impression. */
export interface PrintButtonProps {
  /** Libellé du bouton — **déjà traduit** par l'appelant. */
  readonly label: string;
}

/**
 * Bouton d'impression.
 *
 * @param props Propriétés du bouton.
 * @returns Le bouton.
 */
export function PrintButton({ label }: PrintButtonProps) {
  return (
    <Button
      variant="outline"
      className="print:hidden"
      onClick={() => {
        window.print();
      }}
    >
      <Printer aria-hidden="true" />
      {label}
    </Button>
  );
}
