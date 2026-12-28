/**
 * Catalogue de **démonstration** — données pures, sans base de données.
 *
 * ## Pourquoi ce module existe
 *
 * Le **seed d'amorçage** (`prisma/seed.ts`) installe l'état de **production** :
 * les catégories, les comptes, les permissions, la caisse, les réglages de la
 * boutique et les charges — **aucun produit**. Le catalogue de la boutique
 * réelle est **saisi par le gérant** dans l'application (écran `/inventory`) :
 * l'amorçage ne doit **pas** y laisser de marchandise fictive.
 *
 * Les **20 produits** de démonstration, en revanche, ne sont pas perdus : ils
 * sont le **référentiel de la recette** — le scénario du reçu de référence
 * (`TEMPLATE_RECU.md`, § 14.8) et les preuves HTTP du catalogue ne peuvent pas
 * jouer sans marchandise. Ils sont donc **isolés** ici, et chargés **à la
 * demande** :
 *
 * ```bash
 * npm run db:seed:demo     # charge le catalogue de démonstration
 * npm run db:purge-demo    # le repurge (retour à l'état de production)
 * ```
 *
 * ## Ce que le module ne fait pas
 *
 * Il ne contient **que** des données : aucun import de Prisma, aucun effet de
 * bord. Le chargement (et la purge) sont dans `prisma/seed-demo.ts` et
 * `prisma/purge-demo.ts`.
 *
 * ## Les invariants du catalogue
 *
 * - les **7 lots** de départ respectent `Σ (quantités des lots) = currentStock`
 *   (`RG-005`) ;
 * - tout produit **périssable** (catégorie `Frais`) en stock porte **au moins
 *   un lot** ;
 * - le carton #4 est le **parent** de la boîte #3, `packSize = 24` (`RG-002`) ;
 * - le code-barres `6134001234503` est à **0** en stock (décomposition
 *   automatique, `RG-002`) et le lot `LOT-NIDO-001` est à **J-30** (alerte de
 *   péremption, `RG-007`).
 *
 * @example
 * DEMO_PRODUCTS.length;   // 20
 * DEMO_BATCHES.length;    // 7
 */

/** Catégorie de démonstration — nom bilingue. */
export interface DemoCategory {
  /** Nom français — la catégorie est un libellé traduit. */
  readonly nameFr: string;
  /** Nom anglais. */
  readonly nameEn: string;
  /** Emoji de la catégorie. */
  readonly emoji: string;
  /** Couleur de la catégorie (palette de marque). */
  readonly color: string;
}

/** Produit de démonstration. */
export interface DemoProduct {
  /** Nom commercial — affiché et imprimé tel quel. */
  readonly name: string;
  /** Code-barres unique (13 chiffres). */
  readonly barcode: string;
  /** `nameFr` d'une catégorie du catalogue. */
  readonly categoryFr: string;
  /** Unité de vente. */
  readonly unit: string;
  /** Prix d'achat unitaire, en FCFA (entier). */
  readonly costPrice: number;
  /** Prix de vente unitaire, en FCFA (entier). */
  readonly sellPrice: number;
  /** Prix de gros, en FCFA — `null` si le produit n'est pas vendu en gros. */
  readonly wholesalePrice: number | null;
  /** Quantité minimale déclenchant le prix de gros. */
  readonly wholesaleMinQty: number;
  /** Stock d'ouverture. */
  readonly currentStock: number;
  /** Seuil d'alerte de stock. */
  readonly alertThreshold: number;
}

/** Lot de démonstration. */
export interface DemoBatch {
  /** Code-barres du produit concerné. */
  readonly productBarcode: string;
  /** Numéro de lot. */
  readonly batchNumber: string;
  /** Quantité du lot. */
  readonly quantity: number;
  /** Péremption, en jours **après** l'ancre de seed (minuit du jour). */
  readonly expirationOffsetDays: number;
}

/** Relation carton → détail du catalogue de démonstration. */
export interface DemoPackRelation {
  /** Code-barres du carton (parent). */
  readonly parentBarcode: string;
  /** Code-barres de la boîte (détail). */
  readonly childBarcode: string;
  /** Nombre d'unités contenues dans le carton. */
  readonly packSize: number;
}

/** Catégories du catalogue de démonstration — les **5** du § 14.3. */
export const DEMO_CATEGORIES: readonly DemoCategory[] = [
  { nameFr: "Boulangerie", nameEn: "Bakery", emoji: "🥖", color: "#F59E0B" },
  { nameFr: "Frais", nameEn: "Fresh Dairy", emoji: "🥛", color: "#10B981" },
  { nameFr: "Épicerie", nameEn: "Grocery", emoji: "🌾", color: "#059669" },
  { nameFr: "Boissons", nameEn: "Beverages", emoji: "🍾", color: "#FBBF24" },
  { nameFr: "Ménage", nameEn: "Household", emoji: "🧴", color: "#1E293B" },
];

/** Les **20** produits de démonstration — § 14.5. */
export const DEMO_PRODUCTS: readonly DemoProduct[] = [
  { name: "Riz Dinor 5kg", barcode: "6134001234501", categoryFr: "Épicerie", unit: "sac", costPrice: 3200, sellPrice: 3800, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 40, alertThreshold: 5 },
  { name: "Huile Palme 1L", barcode: "6134001234502", categoryFr: "Épicerie", unit: "L", costPrice: 950, sellPrice: 1100, wholesalePrice: 1050, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 8 },
  { name: "Lait Nido (boîte)", barcode: "6134001234503", categoryFr: "Frais", unit: "boîte", costPrice: 290, sellPrice: 350, wholesalePrice: 320, wholesaleMinQty: 10, currentStock: 0, alertThreshold: 6 },
  { name: "Carton Nido (24 boîtes)", barcode: "6134001234504", categoryFr: "Frais", unit: "carton", costPrice: 6500, sellPrice: 7200, wholesalePrice: 6900, wholesaleMinQty: 4, currentStock: 12, alertThreshold: 3 },
  { name: "Maggi Cube x100", barcode: "6134001234505", categoryFr: "Épicerie", unit: "paquet", costPrice: 1800, sellPrice: 2100, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 25, alertThreshold: 4 },
  { name: "Sucre 1kg", barcode: "6134001234506", categoryFr: "Épicerie", unit: "kg", costPrice: 620, sellPrice: 750, wholesalePrice: 700, wholesaleMinQty: 10, currentStock: 35, alertThreshold: 6 },
  { name: "Sel de Guérewol 1kg", barcode: "6134001234507", categoryFr: "Épicerie", unit: "kg", costPrice: 280, sellPrice: 400, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 45, alertThreshold: 8 },
  { name: "Riz parfumé 25kg", barcode: "6134001234508", categoryFr: "Épicerie", unit: "sac", costPrice: 14000, sellPrice: 16500, wholesalePrice: 15500, wholesaleMinQty: 4, currentStock: 8, alertThreshold: 2 },
  { name: "Huile 5L", barcode: "6134001234509", categoryFr: "Épicerie", unit: "bidon", costPrice: 4500, sellPrice: 5400, wholesalePrice: 5100, wholesaleMinQty: 6, currentStock: 18, alertThreshold: 3 },
  { name: "Baguette de pain", barcode: "6134001234510", categoryFr: "Boulangerie", unit: "pièce", costPrice: 100, sellPrice: 150, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 15 },
  { name: "Pain de mie 500g", barcode: "6134001234511", categoryFr: "Boulangerie", unit: "paquet", costPrice: 1250, sellPrice: 1600, wholesalePrice: 1500, wholesaleMinQty: 6, currentStock: 14, alertThreshold: 4 },
  { name: "Croissant", barcode: "6134001234512", categoryFr: "Boulangerie", unit: "pièce", costPrice: 180, sellPrice: 250, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 30, alertThreshold: 8 },
  { name: "Yaourt 500ml", barcode: "6134001234513", categoryFr: "Frais", unit: "pot", costPrice: 300, sellPrice: 400, wholesalePrice: 370, wholesaleMinQty: 10, currentStock: 22, alertThreshold: 6 },
  { name: "Fromage râpé 200g", barcode: "6134001234514", categoryFr: "Frais", unit: "sachet", costPrice: 1100, sellPrice: 1400, wholesalePrice: null, wholesaleMinQty: 8, currentStock: 9, alertThreshold: 3 },
  { name: "Tomates fraîches", barcode: "6134001234515", categoryFr: "Frais", unit: "kg", costPrice: 250, sellPrice: 400, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 18, alertThreshold: 5 },
  { name: "Pommes de terre", barcode: "6134001234516", categoryFr: "Frais", unit: "kg", costPrice: 200, sellPrice: 320, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 50, alertThreshold: 10 },
  { name: "Bière Flag 33cl", barcode: "6134001234517", categoryFr: "Boissons", unit: "bouteille", costPrice: 350, sellPrice: 500, wholesalePrice: 450, wholesaleMinQty: 12, currentStock: 48, alertThreshold: 12 },
  { name: "Sucrerie 33cl", barcode: "6134001234518", categoryFr: "Boissons", unit: "bouteille", costPrice: 150, sellPrice: 250, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 15 },
  { name: "Eau 1,5L", barcode: "6134001234519", categoryFr: "Boissons", unit: "bouteille", costPrice: 200, sellPrice: 300, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 72, alertThreshold: 18 },
  { name: "Gaz 12kg", barcode: "6134001234520", categoryFr: "Épicerie", unit: "bouteille", costPrice: 5200, sellPrice: 6500, wholesalePrice: 6200, wholesaleMinQty: 4, currentStock: 6, alertThreshold: 2 },
];

/** Les **7** lots de départ — § 14.5. */
export const DEMO_BATCHES: readonly DemoBatch[] = [
  { productBarcode: "6134001234504", batchNumber: "LOT-NIDO-001", quantity: 12, expirationOffsetDays: 30 },
  { productBarcode: "6134001234501", batchNumber: "LOT-DINOR-001", quantity: 40, expirationOffsetDays: 180 },
  { productBarcode: "6134001234502", batchNumber: "LOT-HUILE-001", quantity: 60, expirationOffsetDays: 240 },
  { productBarcode: "6134001234513", batchNumber: "LOT-YAOURT-001", quantity: 22, expirationOffsetDays: 20 },
  { productBarcode: "6134001234514", batchNumber: "LOT-FROMAGE-001", quantity: 9, expirationOffsetDays: 12 },
  { productBarcode: "6134001234515", batchNumber: "LOT-TOMATE-001", quantity: 18, expirationOffsetDays: 7 },
  { productBarcode: "6134001234516", batchNumber: "LOT-POMME-001", quantity: 50, expirationOffsetDays: 45 },
];

/** Relation carton → détail — `RG-002`, `FCT-503`. */
export const DEMO_PACK_RELATION: DemoPackRelation = {
  parentBarcode: "6134001234504",
  childBarcode: "6134001234503",
  packSize: 24,
};

/**
 * Plage de code-barres du catalogue de démonstration.
 *
 * Elle sert à **purger** le catalogue de façon bornée : la purge ne touche
 * jamais un produit saisi par le gérant.
 */
export const DEMO_BARCODE_PREFIX = "61340012345";

/**
 * Le code-barres appartient-il au catalogue de démonstration ?
 *
 * @param barcode Code-barres du produit.
 * @returns `true` si le produit fait partie du catalogue de démonstration.
 */
export function isDemoBarcode(barcode: string | null | undefined): boolean {
  return typeof barcode === "string" && barcode.startsWith(DEMO_BARCODE_PREFIX);
}
