"use client";

import { CSV_BOM } from "@/lib/pos-shift";

/**
 * Téléchargement d'un **CSV** — `AD-14`.
 *
 * ## Pourquoi côté client
 *
 * Le CDC exige que le Rapport Z soit « exportable » sans fixer le format.
 * L'export est donc produit **dans le navigateur**, à partir des données déjà
 * reçues : aucune dépendance supplémentaire n'est introduite dans le projet
 * (`AD-14`), et le fichier exporté contient exactement ce que l'écran affiche.
 *
 * ## Compatibilité Excel francophone
 *
 * Le contenu est préfixé par le **marqueur d'ordre des octets UTF-8** et le
 * séparateur de colonnes est le **point-virgule** : c'est la configuration
 * attendue par Excel en français, où la virgule sépare les décimales.
 */

/**
 * Provoque le téléchargement d'un fichier CSV.
 *
 * @param filename Nom du fichier proposé.
 * @param content Contenu CSV (sans le marqueur d'ordre des octets).
 */
export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([CSV_BOM, content], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
