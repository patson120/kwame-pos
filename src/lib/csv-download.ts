/**
 * Téléchargement d'un **fichier CSV** — `FCT-120`, décision `D4` de
 * l'architecte.
 *
 * ## Le fichier est déjà **prêt à être écrit**
 *
 * Le contenu produit par le serveur porte déjà le **BOM UTF-8** (`D4`) :
 * l'encodage de la chaîne en UTF-8 conserve ces trois octets, et Excel lit
 * donc le fichier correctement. Le helper ne les ajoute **pas** une seconde
 * fois — un double BOM s'afficherait comme un caractère parasite dans la
 * première cellule.
 *
 * ## Module **client**
 *
 * Le helper manipule le DOM (`Blob`, `URL.createObjectURL`) : il n'est
 * appelé que depuis un composant client.
 */

/**
 * Provoque le **téléchargement** d'un fichier CSV.
 *
 * @param filename Nom du fichier téléchargé.
 * @param content Contenu du fichier (BOM UTF-8 inclus).
 */
export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
