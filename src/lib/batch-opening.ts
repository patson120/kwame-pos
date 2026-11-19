/**
 * **Lot d'ouverture** — le lot créé pour le stock **déjà en place** d'un
 * produit qui ne portait **aucun lot** — `FCT-505`, `RG-005`, §14.5.
 *
 * ## Pourquoi ce lot existe
 *
 * L'invariant d'amorçage du §14.5 est :
 *
 * > « Tout produit **portant un lot** vérifie `Σ (quantités des lots) =
 * > currentStock`. »
 *
 * Un produit **sans** lot n'est donc **pas** contraint — mais dès qu'on lui
 * crée un lot, l'égalité doit tenir **exactement**. Or le cas le plus courant
 * d'une boutique de quartier est précisément celui d'un produit **vendu
 * depuis longtemps** (donc porteur de stock) **sans** lot : interdire la
 * réception sur ce produit condamnerait le commerçant à ne jamais
 * réceptionner.
 *
 * La correction apportée par le **lot d'ouverture** : la première réception sur
 * un tel produit crée **deux** lots dans **la même transaction** :
 *
 * | Lot | Quantité | Péremption | Origine |
 * | :--- | ---: | :--- | :--- |
 * | **ouverture** | le stock **exact** du produit | **fournie par l'opérateur** | l'application (numéro déterministe) |
 * | **reçu** | la quantité réceptionnée | fournie par l'opérateur | le fournisseur |
 *
 * L'invariant `Σ lots = currentStock` est alors respecté **exactement**, et
 * le stock n'est incrémenté que du **seul** quantum reçu.
 *
 * ## Le marqueur : un **préfixe** de numéro de lot
 *
 * Le lot d'ouverture est identifié par le **préfixe `OUVERTURE-`** de son
 * numéro de lot. C'est le marqueur le plus simple et le plus lisible :
 *
 * - il **n'exige aucun changement de schéma** (§12 est figé) ;
 * - il est **visible dans l'historique** (la colonne `ProductBatch.batchNumber`)
 *   et **dans l'écran** (panneau « Alertes de péremption », résultat de la
 *   réception) sans **aucun** traitement particulier ;
 * - il est **déterministe** : le même produit produit toujours le même numéro
 *   (le code-barres du produit quand il existe, son identifiant sinon), donc
 *   **reproductible** et **unique** — un produit ne peut porter qu'**un** lot
 *   d'ouverture, puisqu'après la première réception il porte un lot.
 *
 * Comme les autres identifiants métier du module (`LOT-…` dans le seed,
 * `BATCH_RECEIPT` pour le motif de mouvement), ce préfixe est **indépendant
 * de la langue** de l'interface : une trace d'audit ne doit pas changer selon
 * la langue du poste.
 *
 * Module **pur et partagé** (serveur + client) : il ne dépend ni de Prisma,
 * ni de `next-intl`.
 */

/**
 * Préfixe du numéro de lot d'ouverture — le **marqueur** du lot d'ouverture.
 *
 * Il est **distinct** des numéros de lot fournisseur (`LOT-…`, `LOT-NIDO-001`…)
 * : un lot d'ouverture est identifiable d'un simple coup d'œil, dans
 * l'historique comme à l'écran.
 */
export const OPENING_BATCH_PREFIX = "OUVERTURE-";

/**
 * Produit identifiant le lot d'ouverture — `FCT-505`.
 */
export interface OpeningBatchProduct {
  /** Identifiant interne du produit (`Product.id`). */
  readonly id: string;
  /** Code-barres du produit (`Product.barcode`), `null` s'il n'en porte pas. */
  readonly barcode: string | null;
}

/**
 * État d'un produit au moment de la réception — `FCT-505`.
 */
export interface OpeningBatchCandidate {
  /** `true` si le produit porte au moins un lot. */
  readonly hasBatches: boolean;
  /** Stock courant du produit. */
  readonly currentStock: number;
}

/**
 * Indique si une réception exige la **date de péremption du stock existant**.
 *
 * La règle est **unique** : la date n'est demandée que pour le lot
 * d'ouverture, c'est-à-dire pour un produit **sans lot** dont le stock est
 * **non nul**. Elle est donc **absente** dans les deux autres cas :
 *
 * | Produit | Date de péremption du stock existant |
 * | :--- | :--- |
 * | **avec** des lots | **inutilisée** — le stock est déjà rattaché |
 * | **sans** lot, stock **nul** | **inutilisée** — il n'y a de stock à rattacher |
 * | **sans** lot, stock **non nul** | **obligatoire** — le stock à rattacher |
 *
 * @param product État du produit.
 * @returns `true` si la date de péremption du stock existant est obligatoire.
 */
export function requiresOpeningExpirationDate(
  product: OpeningBatchCandidate,
): boolean {
  return !product.hasBatches && product.currentStock > 0;
}

/**
 * Construit le **numéro du lot d'ouverture** d'un produit — `FCT-505`.
 *
 * ## Déterminisme et lisibilité
 *
 * Le numéro est **déterministe** : il ne dépend que du produit, jamais d'un
 * compteur, d'un aléa ou de l'instant de la réception. Deux exécutions sur le
 * même produit produisent donc **le même** numéro.
 *
 * Il est **lisible** : il reprend le **code-barres** du produit — que le
 * commerçant connaît — et se replie sur l'identifiant interne lorsque le
 * produit n'a pas de code-barres.
 *
 * Il est **unique par produit** : le produit ne portant aucun lot au moment
 * de la construction, aucun autre lot ne peut porter ce numéro.
 *
 * @param product Produit concerné.
 * @returns Le numéro du lot d'ouverture.
 */
export function buildOpeningBatchNumber(product: OpeningBatchProduct): string {
  const barcode =
    product.barcode === null ? "" : product.barcode.trim();

  const reference = barcode.length > 0 ? barcode : product.id;

  return `${OPENING_BATCH_PREFIX}${reference}`;
}

/**
 * Indique si un numéro de lot est celui d'un **lot d'ouverture** — `FCT-505`.
 *
 * @param batchNumber Numéro de lot.
 * @returns `true` si le numéro porte le marqueur du lot d'ouverture.
 */
export function isOpeningBatchNumber(batchNumber: string): boolean {
  return batchNumber.startsWith(OPENING_BATCH_PREFIX);
}

/**
 * Construit un numéro de lot d'ouverture **unique** pour un produit —
 * `FCT-505`, `FCT-507`.
 *
 * ## Pourquoi une séquence
 *
 * Le numéro d'ouverture de base (`OUVERTURE-<code-barres>`) est déterministe
 * pour un produit **sans lot**. Un même produit peut toutefois recevoir
 * **plusieurs** lots d'ouverture au fil de sa vie : le premier lors d'une
 * réception (`P2.3`), un autre lors d'un **surplus d'inventaire physique**
 * (`FCT-507`). Le numéro est donc complété d'un **suffixe numérique** — `-2`,
 * `-3`… — tant que le numéro candidat est déjà pris.
 *
 * La séquence reste **déterministe** : à partir du même état de base, le
 * même numéro est toujours proposé.
 *
 * @param product Produit concerné.
 * @param takenNumbers Numéros de lot déjà portés par le produit.
 * @returns Le numéro de lot d'ouverture libre.
 */
export function buildUniqueOpeningBatchNumber(
  product: OpeningBatchProduct,
  takenNumbers: readonly string[],
): string {
  const base = buildOpeningBatchNumber(product);
  const taken = new Set(takenNumbers);

  if (!taken.has(base)) {
    return base;
  }

  let sequence = 2;

  while (taken.has(`${base}-${String(sequence)}`)) {
    sequence += 1;
  }

  return `${base}-${String(sequence)}`;
}
