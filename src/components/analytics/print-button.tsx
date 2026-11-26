"use client";

import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Bouton d'**impression** de la vue d'impression — `FCT-804`, décision `D10`
 * de l'architecte (sous-lot `P4.4`).
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D10`)
 *
 * Aucune bibliothèque PDF n'est introduite : le bouton appelle
 * `window.print()`, et le navigateur propose « Enregistrer en PDF »
 * (Ordinateur) ou « Imprimer → Enregistrer en PDF » (Android). Le fichier
 * produit porte donc **exactement** la mise en page affichée, avec les
 * accents corrects — un PDF généré côté serveur exigerait une police
 * embarquée, indisponible hors ligne.
 *
 * Le bouton est **masqué à l'impression** (`print:hidden`) : il ne doit pas
 * figurer sur le document remis au comptable.
 */

/**
 * Bouton d'impression.
 *
 * @returns Le bouton.
 */
export function PrintButton() {
  const t = useTranslations("analytics");

  return (
    <Button
      variant="outline"
      className="print:hidden"
      onClick={() => {
        window.print();
      }}
    >
      <Printer aria-hidden="true" />
      {t("exports.printButton")}
    </Button>
  );
}
