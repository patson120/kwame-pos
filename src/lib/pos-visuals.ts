/**
 * Visuels 3D du terminal POS — `FCT-302`, `CTX-08`, `UI-01`, `UI-02`.
 *
 * ## Pourquoi ce module existe
 *
 * La grille du terminal doit afficher des **visuels 3D claymorphic**
 * (`FCT-302`), mais le catalogue n'en contient pas toujours : un produit
 * créé sans visuel (`Product.image3dUrl === null`) doit **toujours** avoir une
 * illustration — sinon la tuile retomberait sur une lettre seule, et la grille
 * cesserait d'être « claymorphic ».
 *
 * Ce module centralise donc **une seule décision** : quel visuel afficher.
 *
 * ## Les visuels sont des **WebP**
 *
 * `CTX-08` et `UI-01` imposent des visuels 3D **légers (WebP)** ; `UI-02`
 * interdit tout moteur 3D temps réel. Les deux seuls visuels du dépôt sont
 * des **images WebP pré-rendues** (`public/visuals/*.webp`) : ce module
 * refuse donc toute URL qui ne soit pas un WebP, et retombe sur le visuel
 * générique — la grille ne peut **jamais** afficher un PNG lourd ou une image
 * distante non maîtrisée.
 *
 * La liste blanche des visuels proposés par le formulaire produit
 * (`src/lib/product-options.ts`) est la référence : les deux valeurs sont
 * identiques. Un test (`src/lib/__tests__/pos-visuals.test.ts`) vérifie cette
 * correspondance, afin que le terminal ne diverge jamais du formulaire.
 *
 * ## Aucun moteur 3D
 *
 * Le terminal n'importe **que** des images : pas de Three.js, pas de WebGL,
 * pas de boucle d'animation. Le coût de rendu d'une tuile reste celui d'une
 * image JPEG/WebP décodée une fois (`CTX-08`, 60 FPS sur smartphone d'entrée
 * de gamme).
 */

/**
 * Visuel générique du terminal, utilisé quand un produit n'a **pas** de
 * visuel propre.
 *
 * C'est une **sphère claymorphic WebP** (~13 Ko), au format imposé par
 * `UI-01`. Elle est proposée dans le formulaire produit
 * (`src/lib/product-options.ts`) : les deux listes restent identiques.
 */
export const POS_FALLBACK_VISUAL_URL = "/visuals/clay-orb-emerald.webp";

/**
 * Extension attendue pour un visuel 3D in-app — `UI-01`.
 */
const WEBP_EXTENSION = ".webp";

/**
 * Indique si une URL désigne un **visuel WebP** — `CTX-08`.
 *
 * La vérification est faite sur l'extension : c'est la seule information
 * disponible sur une URL locale (`/visuals/…`).
 *
 * @param url URL du visuel.
 * @returns `true` si l'URL désigne un WebP.
 */
export function isWebpVisual(url: string): boolean {
  return url.toLowerCase().endsWith(WEBP_EXTENSION);
}

/**
 * Résout le visuel 3D à afficher pour un produit ou une catégorie —
 * `FCT-302`, `CTX-08`.
 *
 * ## Règles
 *
 * 1. un visuel **WebP** est toujours accepté : il est affiché tel quel ;
 * 2. une URL **vide**, **absente** ou **non WebP** est refusée : le visuel
 *    générique est utilisé à la place.
 *
 * La grille ne peut donc jamais afficher une image lourde, ni une image
 * distante non maîtrisée (`CTX-08`, `UI-02`).
 *
 * @param image3dUrl Visuel stocké en base (`Product.image3dUrl`,
 *                    `Category.image3dUrl`), ou `null`.
 * @returns L'URL du visuel à afficher.
 */
export function resolvePosVisual(image3dUrl: string | null | undefined): string {
  if (
    typeof image3dUrl === "string" &&
    image3dUrl.length > 0 &&
    isWebpVisual(image3dUrl)
  ) {
    return image3dUrl;
  }

  return POS_FALLBACK_VISUAL_URL;
}
