import { Prisma } from "@prisma/client";

import { sumDecimals, toDecimal } from "@/lib/analytics-money";

/**
 * Domaine **pur** de la **marge** — `RG-026`, `RG-027`, `RG-028`, `D7`, `D8`,
 * `D9` et `D12` de l'architecte (sous-lot `P4.3`).
 *
 * ## Ce que ce module contient
 *
 * - la **marge brute** d'une ligne : `(unitPrice − unitCost) × quantity` ;
 * - la **répartition au prorata** de la remise de ticket sur les lignes d'une
 *   vente, au centime près ;
 * - la **marge nette** : la marge brute **moins** les remises ;
 * - le **seuil de rentabilité** : `charges fixes ÷ taux de marge brute` ;
 * - le **bénéfice net** : `marge nette − pertes − dépenses` ;
 * - le **classement des produits par marge** (top 5).
 *
 * ## L'arithmétique est **exacte** (`RG-014`)
 *
 * Aucun montant ne traverse un `Float`. Les prix et les coûts sont lus en
 * `Decimal`, la **quantité** — qui est un `Float` en base (`SaleItem
 * .quantity`) — est convertie par `new Prisma.Decimal(String(quantity))`, qui
 * produit la **représentation décimale la plus courte** de la valeur
 * binaire : `2` reste `2`, `2.5` reste `2.5`.
 *
 * ## La remise de ticket est **répartie** (`RG-026`, `D7`)
 *
 * La remise d'une vente (`Sale.discountAmount`) réduit la marge de **toutes**
 * les lignes de la vente, pas seulement de celle qui l'a déclenchée. Sans
 * répartition, le **classement par marge** serait faux : deux produits
 * Aeuvrés dans la même vente ne seraient pas comparables.
 *
 * La répartition est **au prorata du montant brut de chaque ligne**
 * (`unitPrice × quantity`), et le **reliquat de centimes** est imputé à la
 * **ligne la plus longue** : la somme des quotes-parts est alors
 * **exactement** la remise, et le classement reste réconciliable avec la
 * marge nette affichée.
 *
 * Module **pur** : aucune base de données, aucun `next/*`, aucun `next-intl`.
 */

/** Ligne de vente réduite aux montants utiles à la marge. */
export interface MarginLine {
  /** Prix unitaire **figé** à la vente. */
  readonly unitPrice: string;
  /** Coût de revient **figé** à la vente. */
  readonly unitCost: string;
  /**
   * Quantité vendue, sous sa **représentation décimale la plus courte**
   * (`"2"`, `"2.5"`).
   *
   * La colonne `SaleItem.quantity` est un `Float` : la conversion passe par
   * `new Prisma.Decimal(String(quantity))`, qui restitue la représentation
   * décimale la plus courte de la valeur binaire — `"2"` reste `"2"`.
   */
  readonly quantity: string;
}

/** Ligne de vente **identifiée**, pour le classement par produit. */
export interface RankedMarginLine extends MarginLine {
  /** Identifiant du produit (`Product.id`). */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly productName: string;
}

/** Résultat de la répartition d'une remise sur les lignes d'une vente. */
export interface DiscountAllocation {
  /** Quote-part imputée à la ligne (chaîne décimale exacte). */
  readonly share: string;
  /** Rang de la ligne dans la vente. */
  readonly index: number;
}

/**
 * Convertit une quantité (`Float` en base) en **chaîne décimale** exacte.
 *
 * @param quantity Quantité stockée.
 * @returns La quantité sous sa représentation décimale la plus courte.
 */
export function toQuantityString(quantity: number): string {
  return String(quantity);
}

/**
 * Calcule la **marge brute** d'une ligne — `RG-026`.
 *
 * ```
 * marge brute = (unitPrice − unitCost) × quantity
 * ```
 *
 * @param line Ligne de vente.
 * @returns La marge brute de la ligne.
 */
export function computeLineGrossMargin(line: MarginLine): Prisma.Decimal {
  const unitPrice = toDecimal(line.unitPrice);
  const unitCost = toDecimal(line.unitCost);
  const quantity = new Prisma.Decimal(line.quantity);

  return unitPrice.minus(unitCost).times(quantity);
}

/**
 * Calcule la **marge brute** d'une vente — `RG-026`.
 *
 * @param lines Lignes de la vente.
 * @returns La marge brute.
 */
export function computeSaleGrossMargin(
  lines: readonly MarginLine[],
): Prisma.Decimal {
  return sumDecimals(lines.map((line) => computeLineGrossMargin(line)));
}

/**
 * Répartit une remise de vente au **prorata** des lignes — `D7`.
 *
 * ## L'algorithme
 *
 * 1. le **montant brut** de chaque ligne est `unitPrice × quantity` ;
 * 2. la quote-part de chaque ligne est
 *    `remise × montant brut ÷ Σ des montants bruts`, **arrondie au centime
 *    inférieur** ;
 * 3. le **reliquat** (la remise moins la somme des quotes-parts) est imputé à
 *    la **ligne la plus longue** — la ligne de plus gros montant brut.
 *
 * La somme des quotes-parts est donc **exactement** la remise : aucun centime
 * ne se perd, aucun centime n'est créé.
 *
 * ## Le cas « vente sans ligne」
 *
 * Une vente sans ligne ne porte aucune quote-part : la remise n'est alors
 * imputée à personne. Ce cas est **défensif** (une vente encissée porte
 * toujours au moins une ligne) ; il est traité explicitement pour que la
 * fonction ne produise jamais de partage par zéro.
 *
 * @param lines Lignes de la vente.
 * @param discount Remise de la vente (chaîne décimale exacte).
 * @returns Les quotes-parts, dans l'ordre des lignes.
 */
export function allocateSaleDiscount(
  lines: readonly MarginLine[],
  discount: string,
): DiscountAllocation[] {
  const total = toDecimal(discount);

  if (lines.length === 0 || total.isZero()) {
    return lines.map((_line, index) => ({ share: "0.00", index }));
  }

  const bases = lines.map((line) =>
    toDecimal(line.unitPrice).times(new Prisma.Decimal(line.quantity)),
  );

  const baseTotal = sumDecimals(bases);

  if (baseTotal.isZero()) {
    return lines.map((_line, index) => ({ share: "0.00", index }));
  }

  const shares = bases.map((base) =>
    total.times(base).dividedBy(baseTotal).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN),
  );

  const allocated = sumDecimals(shares);
  const remainder = total.minus(allocated);

  if (!remainder.isZero()) {
    let longestIndex = 0;

    for (let index = 1; index < bases.length; index += 1) {
      const current = bases[index];
      const longest = bases[longestIndex];

      if (current !== undefined && longest !== undefined && current.gt(longest)) {
        longestIndex = index;
      }
    }

    const target = shares[longestIndex];

    if (target !== undefined) {
      shares[longestIndex] = target.plus(remainder);
    }
  }

  return shares.map((share, index) => ({
    share: share.toFixed(2),
    index,
  }));
}

/**
 * Calcule la **marge nette** d'une vente — `RG-026`.
 *
 * ```
 * marge nette = marge brute − remises de la vente
 *             = total de la vente − coût de revient
 * ```
 *
 * Les deux expressions sont **équivalentes** : le total de la vente
 * vaut `sous-total − remises`, et le coût de revient vaut
 * `Σ (unitCost × quantity)`. La seconde forme est celle affichée à l'écran
 * (elle est vérifiable par le gérant sur le ticket), la première est celle
 * qui sert au classement.
 *
 * @param lines Lignes de la vente.
 * @param discount Remise de la vente (chaîne décimale exacte).
 * @returns La marge nette.
 */
export function computeSaleNetMargin(
  lines: readonly MarginLine[],
  discount: string,
): Prisma.Decimal {
  return computeSaleGrossMargin(lines).minus(toDecimal(discount));
}

/** Agrégat de marge d'un produit. */
export interface ProductMargin {
  /** Identifiant du produit. */
  readonly productId: string;
  /** Nom du produit, **tel que stocké** (`I18N-04`). */
  readonly productName: string;
  /** Quantité totale vendue. */
  readonly quantity: Prisma.Decimal;
  /** Marge totale du produit, remise de ticket répartie. */
  readonly margin: Prisma.Decimal;
}

/** Vente réduite aux lignes utiles au classement par produit. */
export interface SaleMarginInput {
  /** Remise de la vente (chaîne décimale exacte). */
  readonly discount: string;
  /** Lignes de la vente. */
  readonly lines: readonly RankedMarginLine[];
}

/**
 * Ligne de vente rattachée à une **catégorie de produit** — `FCT-803`,
 * `D3` de l'architecte (sous-lot `P4.4`).
 *
 * La catégorie est **bilingue** en base (`Category.nameFr` / `Category.nameEn`) :
 * le libellé affiché est résolu **par le serveur**, jamais par le client
 * (`I18N-04`).
 */
export interface RankedCategoryLine extends RankedMarginLine {
  /** Identifiant de la catégorie (`Category.id`). */
  readonly categoryId: string;
  /** Libellé français de la catégorie. */
  readonly categoryNameFr: string;
  /** Libellé anglais de la catégorie. */
  readonly categoryNameEn: string;
}

/** Agrégat de marge d'une catégorie de produit. */
export interface CategoryMargin {
  /** Identifiant de la catégorie (`Category.id`). */
  readonly categoryId: string;
  /** Libellé français de la catégorie. */
  readonly nameFr: string;
  /** Libellé anglais de la catégorie. */
  readonly nameEn: string;
  /** Quantité totale vendue dans la catégorie. */
  readonly quantity: Prisma.Decimal;
  /** Marge totale de la catégorie, remise de ticket répartie. */
  readonly margin: Prisma.Decimal;
}

/** Vente réduite aux lignes utiles au regroupement par catégorie. */
export interface CategoryMarginInput {
  /** Remise de la vente (chaîne décimale exacte). */
  readonly discount: string;
  /** Lignes de la vente. */
  readonly lines: readonly RankedCategoryLine[];
}

/**
 * Agrège les marges **par catégorie de produit** — `FCT-803`, `D3`.
 *
 * ## Le **même moteur** que le classement par produit (`D3`)
 *
 * L'agrégation réutilise **les primitives existantes** de ce module :
 *
 * - `allocateSaleDiscount()` — la remise de ticket est répartie au prorata
 *   des lignes, exactement comme pour le top 5 produits (`D7`) ;
 * - `computeLineGrossMargin()` — la marge brute de ligne est calculée par la
 *   **même** formule, en `Decimal` (`RG-026`).
 *
 * Sans ce prorata, les marges par catégorie seraient fausses : une remise
 * de ticket doit réduire la marge de **toutes** les lignes de la vente, pas
 * seulement de celles d'une catégorie.
 *
 * @param sales Ventes de la période.
 * @returns Les agrégats par catégorie (une par catégorie rencontrée).
 */
export function accumulateCategoryMargins(
  sales: readonly CategoryMarginInput[],
): CategoryMargin[] {
  const accumulator = new Map<
    string,
    { nameFr: string; nameEn: string; quantity: Prisma.Decimal; margin: Prisma.Decimal }
  >();

  for (const sale of sales) {
    const allocations = allocateSaleDiscount(sale.lines, sale.discount);

    sale.lines.forEach((line, index) => {
      const allocation = allocations[index];
      const share = allocation === undefined ? "0.00" : allocation.share;

      const grossMargin = computeLineGrossMargin(line);
      const quantity = new Prisma.Decimal(line.quantity);

      const existing = accumulator.get(line.categoryId);

      if (existing === undefined) {
        accumulator.set(line.categoryId, {
          nameFr: line.categoryNameFr,
          nameEn: line.categoryNameEn,
          quantity,
          margin: grossMargin.minus(toDecimal(share)),
        });

        return;
      }

      existing.quantity = existing.quantity.plus(quantity);
      existing.margin = existing.margin.plus(grossMargin).minus(toDecimal(share));
    });
  }

  return [...accumulator.entries()].map(([categoryId, value]) => ({
    categoryId,
    nameFr: value.nameFr,
    nameEn: value.nameEn,
    quantity: value.quantity,
    margin: value.margin,
  }));
}

/**
 * Classe les catégories **par marge** décroissante — `FCT-803`, `D3`.
 *
 * L'égalité de marge est tranchée par le **libellé français** de la
 * catégorie : le classement est donc **déterministe**.
 *
 * @param margins Agrégats par catégorie.
 * @returns Le classement.
 */
export function rankCategoriesByMargin(
  margins: readonly CategoryMargin[],
): CategoryMargin[] {
  return [...margins].sort((left, right) => {
    if (!left.margin.equals(right.margin)) {
      return right.margin.comparedTo(left.margin);
    }

    return left.nameFr.localeCompare(right.nameFr);
  });
}

/**
 * Agrège les marges **par produit** — `D12`.
 *
 * La marge d'un produit est la somme de ses lignes, **diminuée** de la quote-
 * part de remise de ticket qui lui est imputée (répartition au prorata des
 * lignes, `D7`).
 *
 * @param sales Ventes de la période.
 * @returns Les agrégats par produit (un par produit rencontré).
 */
export function accumulateProductMargins(
  sales: readonly SaleMarginInput[],
): ProductMargin[] {
  const accumulator = new Map<
    string,
    { name: string; quantity: Prisma.Decimal; margin: Prisma.Decimal }
  >();

  for (const sale of sales) {
    const allocations = allocateSaleDiscount(sale.lines, sale.discount);

    sale.lines.forEach((line, index) => {
      const allocation = allocations[index];
      const share = allocation === undefined ? "0.00" : allocation.share;

      const grossMargin = computeLineGrossMargin(line);
      const quantity = new Prisma.Decimal(line.quantity);

      const existing = accumulator.get(line.productId);

      if (existing === undefined) {
        accumulator.set(line.productId, {
          name: line.productName,
          quantity,
          margin: grossMargin.minus(toDecimal(share)),
        });

        return;
      }

      existing.quantity = existing.quantity.plus(quantity);
      existing.margin = existing.margin.plus(grossMargin).minus(toDecimal(share));
    });
  }

  return [...accumulator.entries()].map(([productId, value]) => ({
    productId,
    productName: value.name,
    quantity: value.quantity,
    margin: value.margin,
  }));
}

/**
 * Classe les produits **par marge** décroissante — `D12`.
 *
 * L'égalité de marge est tranchée par le **nom** du produit : le classement
 * est donc **déterministe**, et deux produits à la même marge ne changent
 * pas de place d'un affichage à l'autre.
 *
 * @param margins Agrégats par produit.
 * @param limit Nombre de produits conservés.
 * @returns Le classement.
 */
export function rankProductsByMargin(
  margins: readonly ProductMargin[],
  limit: number,
): ProductMargin[] {
  return [...margins]
    .sort((left, right) => {
      if (!left.margin.equals(right.margin)) {
        return right.margin.comparedTo(left.margin);
      }

      return left.productName.localeCompare(right.productName);
    })
    .slice(0, Math.max(0, limit));
}

/**
 * Calcule le **seuil de rentabilité** — `RG-027`, `D9`.
 *
 * ```
 * seuil = charges fixes ÷ taux de marge brute
 * taux de marge brute = marge brute ÷ chiffre d'affaires
 * ```
 *
 * ## Le chiffre d'affaires nul
 *
 * Un CA nul rend le taux de marge brute **indéfini** : le seuil l'est donc
 * aussi. Aucune division par zéro n'est effectuée, et l'interface affiche
 * « — » (`D9`).
 *
 * @param input Données de calcul.
 * @returns Le seuil, ou `null` si le CA est nul.
 */
export function computeBreakEvenThreshold(input: {
  /** Charges fixes de la période. */
  readonly fixedCosts: Prisma.Decimal;
  /** Marge brute de la période. */
  readonly grossMargin: Prisma.Decimal;
  /** Chiffre d'affaires de la période. */
  readonly revenue: Prisma.Decimal;
}): Prisma.Decimal | null {
  if (!input.revenue.gt(0)) {
    return null;
  }

  const marginRate = input.grossMargin.dividedBy(input.revenue);

  if (!marginRate.gt(0)) {
    return null;
  }

  return input.fixedCosts.dividedBy(marginRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Calcule le **bénéfice net** — `RG-028`, `D8`.
 *
 * ```
 * bénéfice net = marge nette − pertes − dépenses de la période
 * ```
 *
 * Chaque terme est renvoyé **séparément** : le calcul doit être vérifiable
 * à l'écran, terme à terme.
 *
 * @param input Données de calcul.
 * @returns Les termes et le bénéfice net.
 */
export function computeNetProfit(input: {
  /** Marge nette de la période. */
  readonly netMargin: Prisma.Decimal;
  /** Pertes de la période. */
  readonly losses: Prisma.Decimal;
  /** Dépenses de la période. */
  readonly expenses: Prisma.Decimal;
}): {
  readonly netMargin: Prisma.Decimal;
  readonly losses: Prisma.Decimal;
  readonly expenses: Prisma.Decimal;
  readonly netProfit: Prisma.Decimal;
} {
  const netProfit = input.netMargin.minus(input.losses).minus(input.expenses);

  return {
    netMargin: input.netMargin,
    losses: input.losses,
    expenses: input.expenses,
    netProfit,
  };
}
