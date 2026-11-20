/**
 * Domaine **pur** du **prix de gros** du terminal POS — `RG-008`, `FCT-309`,
 * `CTX-09`, et la décision d'architecture `AD-17`.
 *
 * ## Ce que ce module contient
 *
 * - la **règle de bascule** : à partir de quelle quantité le prix de gros
 *   s'applique à la ligne ;
 * - la **conversion** du seuil `wholesaleMinQty` (un `Float` de quantité) vers
 *   les **milli-unités entières** manipulées par le panier ;
 * - la **résolution** du prix unitaire applicable à une ligne, quantité donnée ;
 * - le **retour au prix de détail** d'une ligne, geste encadré par le PIN
 *   Manager (`RG-008`), y compris la **dérogation autorisée** (`P3.4 bis`).
 *
 * Il ne contient **aucune** dépendance à Prisma, à `next/*` ou à `next-intl` :
 * il est importable par un composant client, par un Server Component et par un
 * test unitaire, sans effet de bord.
 *
 * ## La tarification est **dérivée de la quantité**, jamais mémorisée
 * (`AD-17.2`)
 *
 * Le prix de gros n'est **pas** un choix du caissier : c'est une **conséquence**
 * de la quantité. Changer la quantité re-tarifie donc la ligne de façon
 * **déterministe** : au-dessus du seuil, la ligne repasse au prix de gros ;
 * en dessous, elle revient au prix de détail. Le panier ne mémorise donc
 * jamais une « intention » de prix : il ne mémorise que le **résultat** de la
 * règle.
 *
 * ## Les quantités sont comparées en **milli-unités entières** (`AD-19`)
 *
 * `wholesaleMinQty` est stocké en `Float` (quantité, `RG-014`) : il est
 * converti **une fois** en milli-unités entières (`10` → `10 000`) avant
 * toute comparaison. La comparaison est donc **exacte** : `9 999` milli-unités
 * ne franchissent pas un seuil de `10` unités.
 *
 * ## L'absence de prix de gros **désactive** la règle
 *
 * Un produit sans `wholesalePrice`, ou dont le seuil est absent ou nul, ne
 * bascule **jamais** : la ligne reste toujours au prix de détail.
 *
 * ## L'indicateur **figé** fait foi (CDC v2.10)
 *
 * La règle ci-dessus s'applique à une ligne **vivante** du panier, qui n'est
 * pas encore persistée. Dès qu'un ticket est **suspendu**, l'indicateur est
 * **figé en base** (`SaleItem.isWholesale`, schéma Prisma v2.7), comme le
 * prix unitaire et le coût unitaire (`RG-026`) : c'est alors **lui** qui
 * porte le badge « Prix gros appliqué » (`FCT-309`) et le libellé « (Prix
 * gros) » du reçu (§13, règle 3), et non le tarif du catalogue au moment de
 * la lecture.
 *
 * L'égalité de prix ne subsiste donc que comme **contrôle de cohérence**
 * ({@link isWholesaleIndicatorCoherent}) : un changement de tarif du
 * catalogue entre la suspension et la reprise est **constaté et signalé**, il
 * ne fait plus disparaître l'indicateur.
 */

/** Échelle des quantités : milli-unités (`1` unité = `1 000` milli-unités). */
export const WHOLESALE_QUANTITY_SCALE = 1000;

/**
 * Prix applicable à une ligne, compte tenu de sa quantité — `RG-008`.
 *
 * ## Les quatre montants
 *
 * | Champ | Sens |
 * | :--- | :--- |
 * | `detailUnitPriceCents` | prix de **détail** (catalogue), en centimes |
 * | `wholesaleUnitPriceCents` | prix de **gros** (catalogue), `null` si absent |
 * | `wholesaleMinQtyMilli` | seuil de bascule, en milli-unités, `null` si absent |
 * | `appliedUnitPriceCents` | prix **appliqué** à la ligne, en centimes |
 *
 * `isWholesale` indique si le prix appliqué est **le prix de gros** : c'est
 * l'indicateur qui pilote le badge « Prix gros appliqué » (`FCT-309`).
 */
export interface WholesalePricing {
  /** Prix de détail du produit, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** Prix de gros du produit, en centimes entiers (`null` si absent). */
  readonly wholesaleUnitPriceCents: number | null;
  /** Seuil de bascule, en milli-unités (`null` si absent ou nul). */
  readonly wholesaleMinQtyMilli: number | null;
  /** Prix unitaire appliqué à la ligne, en centimes entiers. */
  readonly appliedUnitPriceCents: number;
  /** `true` si le prix de gros est appliqué à la ligne (`RG-008`). */
  readonly isWholesale: boolean;
}

/**
 * Convertit un seuil de gros (`wholesaleMinQty`) en **milli-unités entières**.
 *
 * Le seuil est stocké en `Float` : il est arrondi au milli-unité le plus
 * proche pour que la comparaison avec la quantité du panier soit **exacte**.
 *
 * @param minQty Seuil stocké en base (`null` ou `undefined` si absent).
 * @returns Le seuil en milli-unités, ou `null` si la bascule est impossible.
 */
export function toWholesaleMinQtyMilli(
  minQty: number | null | undefined,
): number | null {
  if (minQty === null || minQty === undefined) {
    return null;
  }

  if (!Number.isFinite(minQty) || minQty <= 0) {
    return null;
  }

  return Math.round(minQty * WHOLESALE_QUANTITY_SCALE);
}

/**
 * Contrôle la **cohérence** de l'indicateur « prix de gros » figé.
 *
 * ## La règle du contrôle
 *
 * L'indicateur figé est **cohérent** si :
 *
 * - il vaut `false` : la ligne n'est pas au prix de gros — rien à contrôler ;
 * - il vaut `true` : le prix appliqué **est** le prix de gros du catalogue.
 *
 * ## Le prédicat est **aligné** sur `scripts/verify-db.ts`
 *
 * Le contrôle de base (`CDC v2.10 · un indicateur « prix de gros » est
 * cohérent avec le prix appliqué`) ne signale une ligne que si le catalogue
 * porte **encore** un prix de gros **et** que ce prix diffère du prix
 * appliqué. Le contrôle applicatif suit **exactement** le même prédicat :
 * les deux contrôles ne peuvent donc pas diverger.
 *
 * @param isWholesale Indicateur figé (`SaleItem.isWholesale`).
 * @param unitPriceCents Prix appliqué, en centimes.
 * @param wholesaleUnitPriceCents Prix de gros du catalogue, en centimes.
 * @returns `true` si l'indicateur est cohérent avec le prix appliqué.
 */
export function isWholesaleIndicatorCoherent(
  isWholesale: boolean,
  unitPriceCents: number,
  wholesaleUnitPriceCents: number | null,
): boolean {
  if (!isWholesale) {
    return true;
  }

  if (wholesaleUnitPriceCents === null) {
    // Le catalogue ne porte plus de prix de gros : le contrôle de base ne
    // signale pas ce cas, le contrôle applicatif non plus.
    return true;
  }

  return unitPriceCents === wholesaleUnitPriceCents;
}

/**
 * Ligne **tarifiable** — projection minimale du contrat de prix.
 *
 * Le module ne connaît pas la ligne de panier : il ne manipule que le trio
 * `prix appliqué` / `prix de détail` / `indicateur « gros »`.
 */
export interface RetailPricedLine {
  /** Prix unitaire **appliqué**, en centimes entiers. */
  readonly unitPriceCents: number;
  /** Prix unitaire de **détail**, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** `true` si le prix de gros est appliqué (`RG-008`). */
  readonly isWholesale: boolean;
}

/**
 * Applique le **prix de détail** à une ligne — `RG-008`.
 *
 * ## Le geste est **encadré**, pas libre
 *
 * `RG-008` n'autorise le retour au prix de détail qu'**avec** validation du
 * PIN Manager. Cette fonction est donc le **cœur** du geste, et non sa
 * garde : c'est à l'appelant — le PIN Manager (`P3.4`, `FCT-308`) — de
 * vérifier la validation **avant** d'appeler cette fonction. La ligne
 * retournée porte le prix de détail et perd son indicateur « prix de gros ».
 *
 * ## La règle `RG-008` reprend la main au changement de quantité
 *
 * Le prix de détail ainsi appliqué est **provisoire** : la ligne conserve ses
 * données de gros, et le prochain changement de quantité **re-tarife** la
 * ligne selon la règle (`quantité ≥ seuil` → prix de gros). Le panier ne
 * mémorise donc jamais une intention de prix, mais seulement le résultat de
 * la règle.
 *
 * @param line Ligne à re-tarifier au prix de détail.
 * @returns La ligne, au prix de détail.
 */
export function applyRetailPricing(line: RetailPricedLine): RetailPricedLine {
  return {
    ...line,
    unitPriceCents: line.detailUnitPriceCents,
    isWholesale: false,
  };
}

/**
 * Résout le prix unitaire applicable à une ligne — `RG-008`, `CTX-09`.
 *
 * ## La règle
 *
 * Le prix de gros s'applique **si et seulement si** :
 *
 * 1. le produit possède un **prix de gros** ;
 * 2. le produit possède un **seuil** de bascule ;
 * 3. la **quantité de la ligne est supérieure ou égale** au seuil.
 *
 * Le seuil est **inclusif** : une quantité **exactement** égale au seuil
 * déclenche la bascule (`quantité ≥ wholesaleMinQty`).
 *
 * @param input Données de tarification de la ligne.
 * @returns Le prix applicable et l'indicateur « prix de gros ».
 */
export function resolveWholesalePricing(input: {
  /** Prix de détail, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** Prix de gros, en centimes entiers (`null` si absent). */
  readonly wholesaleUnitPriceCents: number | null;
  /** Seuil de bascule, en milli-unités (`null` si absent). */
  readonly wholesaleMinQtyMilli: number | null;
  /** Quantité de la ligne, en milli-unités entières. */
  readonly quantityMilli: number;
}): WholesalePricing {
  const wholesaleUnitPriceCents = input.wholesaleUnitPriceCents;
  const threshold = input.wholesaleMinQtyMilli;

  /*
   * Le seuil est **inclusif** : une quantité exactement égale au seuil
   * déclenche la bascule (`quantité ≥ wholesaleMinQty`).
   */
  const reached =
    wholesaleUnitPriceCents !== null &&
    threshold !== null &&
    threshold > 0 &&
    input.quantityMilli >= threshold;

  return {
    detailUnitPriceCents: input.detailUnitPriceCents,
    wholesaleUnitPriceCents,
    wholesaleMinQtyMilli: threshold,
    appliedUnitPriceCents: reached
      ? wholesaleUnitPriceCents
      : input.detailUnitPriceCents,
    isWholesale: reached,
  };
}

/**
 * Dérogation « prix détail autorisé » — `RG-008` (dernière clause).
 *
 * ## Ce qu'est la dérogation
 *
 * Le caissier peut revenir au prix de détail **uniquement** avec la
 * validation du PIN Manager : l'autorisation est donc **liée à la ligne**
 * qu'elle a autorisée (produit **et** quantité).
 *
 * ## Ce qu'elle **n'est pas**
 *
 * Elle ne fige **jamais** un prix : elle porte la **quantité** autorisée, et
 * le prix de détail est **rejoué sur le tarif courant** au moment de
 * l'écriture (`B3`) — le serveur fait foi (`AD-17.2`).
 */
export interface DetailPriceDerogation {
  /**
   * Quantité (milli-unités) pour laquelle l'autorisation a été accordée.
   *
   * La dérogation **cesse** d'être valable dès que la quantité de la ligne
   * change : la ligne retombe alors sur le prix de gros automatique.
   */
  readonly quantityMilli: number;
  /**
   * Prix de détail à appliquer, en centimes entiers (`null` si la
   * dérogation est inconnue).
   */
  readonly detailUnitPriceCents: number | null;
}

/**
 * Tarification d'une ligne — **règle** et **dérogation** (`RG-008`).
 *
 * ## La fonction est **partagée**
 *
 * Le panier (client) et le service des tickets (serveur) passent tous deux
 * par cette fonction : l'aperçu ne peut donc pas diverger de l'écriture
 * (correction `D1`).
 *
 * ## La dérogation **prime** sur la règle, mais **pas** sur la quantité
 *
 * - la dérogation s'applique **uniquement** si la quantité de la ligne est
 *   **exactement** celle qui a été autorisée : un changement de quantité
 *   l'annule (`RG-008`, `B3`) ;
 * - la dérogation porte sur le **prix de détail** : le prix appliqué est donc
 *   le prix de detail courant, et l'indicateur « prix de gros » vaut
 *   `false` — il reste **cohérent** avec le prix appliqué (`CDC v2.10`).
 *
 * @param input Données de tarification de la ligne.
 * @returns Le prix appliqué, l'indicateur « prix de gros » et l'état de la
 *          dérogation.
 */
export function resolveLinePricing(input: {
  /** Prix de détail, en centimes entiers. */
  readonly detailUnitPriceCents: number;
  /** Prix de gros, en centimes entiers (`null` si absent). */
  readonly wholesaleUnitPriceCents: number | null;
  /** Seuil de bascule, en milli-unités (`null` si absent). */
  readonly wholesaleMinQtyMilli: number | null;
  /** Quantité de la ligne, en milli-unités entières. */
  readonly quantityMilli: number;
  /** Dérogation « prix détail autorisé » (`null` si aucune). */
  readonly derogation: DetailPriceDerogation | null;
}): WholesalePricing & {
  /** `true` si la dérogation est **appliquée** à la ligne. */
  readonly isDerogated: boolean;
} {
  const natural = resolveWholesalePricing({
    detailUnitPriceCents: input.detailUnitPriceCents,
    wholesaleUnitPriceCents: input.wholesaleUnitPriceCents,
    wholesaleMinQtyMilli: input.wholesaleMinQtyMilli,
    quantityMilli: input.quantityMilli,
  });

  const derogation = input.derogation;

  if (
    derogation === null ||
    derogation.detailUnitPriceCents === null ||
    derogation.quantityMilli !== input.quantityMilli
  ) {
    return { ...natural, isDerogated: false };
  }

  return {
    ...natural,
    appliedUnitPriceCents: derogation.detailUnitPriceCents,
    isWholesale: false,
    isDerogated: true,
  };
}
