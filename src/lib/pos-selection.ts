/**
 * Contrat d'intégration du **panier** avec la grille du terminal — `FCT-302`,
 * `FCT-303`, et préparation de `FCT-304` (`P3.2`).
 *
 * ## Ce que `P3.1` livre — et ce qu'il ne livre pas
 *
 * `P3.1` livre la **grille** : produits, filtres, recherche, scan. Le
 * **panier** (`FCT-304`, `FCT-305`, `FCT-306`) relève de `P3.2` : ce
 * sous-lot ne construit donc **aucun** panier, aucune ligne, aucun total.
 *
 * En revanche, la grille produit **un événement** à chaque sélection : c'est
 * le point de branchement du panier.
 *
 * ## L'événement
 *
 * | Propriété | Type | Sens |
 * | :--- | :--- | :--- |
 * | `productId` | `string` | `Product.id` — la clé d'identification du produit |
 * | `barcode` | `string \| null` | code-barres du produit (`null` si absent) |
 * | `name` | `string` | nom **tel que stocké** (`I18N-04`) |
 * | `sellPrice` | `string` | prix de vente, **chaîne décimale exacte** (`RG-014`) |
 * | `wholesalePrice` | `string \| null` | prix de gros, **chaîne décimale exacte** (`null` si absent) |
 * | `wholesaleMinQty` | `number \| null` | seuil de bascule (quantité), `null` si absent |
 * | `unit` | `string` | unité de vente, telle que stockée |
 * | `source` | `"tile-click" \| "barcode-scan"` | origine de la sélection |
 *
 * ## Les garanties du contrat
 *
 * 1. l'événement est émis **après** le retour sensoriel (bip + vibration) :
 *    le caissier est donc certain que l'action a été prise en compte ;
 * 2. l'événement est émis **une seule fois** par sélection ;
 * 3. l'événement ne contient **aucune** donnée de panier : `P3.2` est
 *    entièrement libre de décider de ce qu'il en fait (quantité par défaut,
 *    incrémentation, prix de gros `P3.3`, ligne en rupture, etc.) ;
 * 4. le prix transmis est le **prix de vente unitaire de détail**, et il est
 *    accompagné des **données de gros** du produit (`wholesalePrice`,
 *    `wholesaleMinQty`) : c'est le panier (`P3.3`) qui applique la règle
 *    `RG-008` et qui porte le badge « Prix gros appliqué » ;
 * 5. l'événement est **local** : il ne traverse pas le réseau et n'est
 *    jamais persisté par `P3.1`.
 */

/**
 * Origine d'une sélection de produit.
 *
 * - `tile-click` : clic (ou activation clavier) sur une tuile de la grille ;
 * - `barcode-scan` : lecture d'un code-barres (caméra ou douchette).
 */
export type PosSelectionSource = "tile-click" | "barcode-scan";

/**
 * Sélection d'un produit, destined au panier — `FCT-304`.
 */
export interface PosSelection {
  /** Identifiant du produit (`Product.id`). */
  readonly productId: string;
  /** Code-barres du produit (`null` si le produit n'en a pas). */
  readonly barcode: string | null;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly name: string;
  /** Prix de vente unitaire **de détail**, en **chaîne décimale exacte** (`RG-014`). */
  readonly sellPrice: string;
  /**
   * Prix de **gros** unitaire, en **chaîne décimale exacte** (`null` si le
   * produit n'a pas de prix de gros) — `RG-008`.
   */
  readonly wholesalePrice: string | null;
  /**
   * Seuil de bascule du prix de gros (quantité), `null` si le produit n'a
   * pas de seuil — `RG-008`.
   */
  readonly wholesaleMinQty: number | null;
  /** Unité de vente, telle que stockée. */
  readonly unit: string;
  /** Origine de la sélection. */
  readonly source: PosSelectionSource;
}

/**
 * Gestionnaire d'une sélection de produit.
 *
 * Le panier (`P3.2`) s'abonne à ce gestionnaire et y décide de ce qu'il fait
 * de la sélection (ajout, incrémentation, refus en rupture…).
 */
export type PosSelectionHandler = (selection: PosSelection) => void;
