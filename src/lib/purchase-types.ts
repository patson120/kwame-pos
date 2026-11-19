/**
 * Types de vue des **fournisseurs**, **bons de commande** et **dettes
 * fournisseurs** — `FCT-601`, `FCT-602`, `FCT-603`, `RG-030`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des types,
 * aucune dépendance à Prisma ni à `next-auth`.
 *
 * ## Les montants sont transportés en **chaîne**
 *
 * Les soldes et montants sont stockés en `Decimal @db.Decimal(12, 2)`
 * (`RG-014`) : ils **jamais** ne transitent par un `Float`. Le serveur les
 * sérialise donc en **chaîne décimale exacte** (`"125000.00"`), que l'interface
 * formate avec `formatFCFA()` (`RG-029`).
 *
 * ## Les dettes fournisseurs sont **distinctes** des dettes clients — `RG-030`
 *
 * Les types ci-dessous ne portent que des données **fournisseur**
 * (`Supplier`, `PurchaseOrder`) : aucune donnée du modèle `Debt` (dettes
 * **clients**) n'y figure. La séparation est donc structurelle, et pas
 * seulement visuelle (`RG-030`).
 *
 * ## Le grand livre des dettes — `FCT-603`
 *
 * Le détail des dettes et des règlements est typé dans
 * `src/lib/supplier-debt-types.ts` (amendement CDC v2.7) : il provient des
 * modèles `SupplierDebt` / `SupplierDebtPayment`, et **plus** du journal
 * d'audit, qui ne conserve que la trace de l'action (`SEC-01`).
 */

import type { SupplierDebtDetail } from "@/lib/supplier-debt-types";

/**
 * Fournisseur affiché dans la liste — `FCT-601`.
 */
export interface SupplierListItem {
  /** Identifiant du fournisseur (`Supplier.id`). */
  readonly id: string;
  /** Nom du fournisseur. */
  readonly name: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si non renseignée). */
  readonly company: string | null;
  /** Adresse du fournisseur (`null` si non renseignée). */
  readonly address: string | null;
  /** Solde impayé (chaîne décimale exacte) — **agrégat** du grand livre. */
  readonly balance: string;
  /** Nombre de bons de commande du fournisseur (reçus ou non). */
  readonly orderCount: number;
  /** Nombre de dettes de bons de commande **ouvertes** (reste dû > 0). */
  readonly unpaidOrderCount: number;
  /** Montant total restant dû sur les dettes de bons de commande ouvertes. */
  readonly unpaidOrderTotal: string;
  /**
   * Dette **d'ouverture** du fournisseur : la part de sa dette qui n'est pas
   * adossée à un bon de commande (solde d'ouverture du seed, ajustements
   * manuels tracés).
   */
  readonly openingBalance: string;
}

/**
 * Produit proposé dans un bon de commande — `FCT-602`.
 */
export interface PurchaseProductOption {
  /** Identifiant du produit (`Product.id`). */
  readonly id: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly name: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Prix d'achat du catalogue (chaîne décimale exacte). */
  readonly costPrice: string;
  /** Stock courant du produit (quantité). */
  readonly currentStock: number;
  /** `true` si le produit porte au moins un lot. */
  readonly hasBatches: boolean;
}

/**
 * Ligne de bon de commande affichée — `FCT-602`.
 */
export interface PurchaseOrderLineView {
  /** Identifiant de la ligne. */
  readonly id: string;
  /** Identifiant du produit (`Product.id`). */
  readonly productId: string;
  /** Nom du produit, tel que stocké (`I18N-04`). */
  readonly productName: string;
  /** Unité de vente du produit, telle que stockée. */
  readonly unit: string;
  /** Quantité commandée. */
  readonly quantity: number;
  /** Coût unitaire de la ligne (chaîne décimale exacte). */
  readonly unitCost: string;
  /** Montant de la ligne (`quantité × coût unitaire`, chaîne décimale exacte). */
  readonly lineTotal: string;
}

/**
 * Bon de commande affiché — `FCT-602`.
 */
export interface PurchaseOrderListItem {
  /** Identifiant du bon de commande (`PurchaseOrder.id`). */
  readonly id: string;
  /** Référence affichée du bon (écrite à la création, `PurchaseOrder.reference`). */
  readonly reference: string;
  /** Identifiant du fournisseur. */
  readonly supplierId: string;
  /** Nom du fournisseur. */
  readonly supplierName: string;
  /** Montant total du bon (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Montant déjà payé (chaîne décimale exacte). */
  readonly paidAmount: string;
  /** Reste dû (chaîne décimale exacte). */
  readonly remainingAmount: string;
  /** `true` si le bon est entièrement payé. */
  readonly isFullyPaid: boolean;
  /**
   * `true` si le bon a été **reçu** : la réception est déduite de la
   * présence des lots rattachés au bon (`ProductBatch.purchaseOrderId`).
   */
  readonly isReceived: boolean;
  /** Lignes du bon. */
  readonly lines: readonly PurchaseOrderLineView[];
  /** Date de création du bon (format ISO). */
  readonly createdAt: string;
}

/**
 * Dette d'un fournisseur — `FCT-603`, `RG-030`.
 */
export interface SupplierDebtView {
  /** Identifiant du fournisseur. */
  readonly supplierId: string;
  /** Nom du fournisseur. */
  readonly supplierName: string;
  /** Téléphone du fournisseur. */
  readonly phone: string;
  /** Société du fournisseur (`null` si non renseignée). */
  readonly company: string | null;
  /**
   * Solde impayé du fournisseur (`Supplier.unpaidBalance`, **agrégat**).
   *
   * L'agrégat est **vérifiable** : il est égal à la somme des restes dus des
   * dettes ouvertes du fournisseur. `isReconciled` porte le résultat de cette
   * vérification.
   */
  readonly balance: string;
  /** Nombre de dettes de bons de commande **ouvertes**. */
  readonly unpaidOrderCount: number;
  /** Montant total restant dû sur les dettes de bons de commande. */
  readonly unpaidOrderTotal: string;
  /**
   * Dette **d'ouverture** : part de la dette non adossée à un bon de commande
   * (solde d'ouverture du seed, ajustements manuels tracés).
   */
  readonly openingBalance: string;
  /** `true` si le fournisseur porte une dette (solde strictement positif). */
  readonly hasDebt: boolean;
  /**
   * `true` si l'agrégat `balance` est **exactement** la somme des restes dus
   * des dettes ouvertes du fournisseur (invariant de réconciliation).
   */
  readonly isReconciled: boolean;
  /** Détail des dettes du fournisseur (grand livre). */
  readonly debts: readonly SupplierDebtDetail[];
}

/**
 * Vue d'ensemble des dettes fournisseurs — `FCT-603`, `RG-030`.
 */
export interface SupplierDebtsResult {
  /** Dette de chaque fournisseur. */
  readonly suppliers: readonly SupplierDebtView[];
  /** **Total global** des dettes fournisseurs (chaîne décimale exacte). */
  readonly totalGlobal: string;
  /** Total des montants restant dus sur les bons de commande impayés. */
  readonly totalUnpaidOrders: string;
  /** Total des dettes d'ouverture (non adossées à un bon de commande). */
  readonly totalOpeningBalance: string;
}

/**
 * Totaux des **dettes fournisseurs** exposés au tableau de bord — `FCT-603`,
 * `RG-030`.
 *
 * ## Le contrat est celui du tableau de bord de `P4.3`
 *
 * L'**affichage** du total dans le tableau de bord graphique est livré par le
 * sous-lot **P4.3** (agent `p4-client`) : ce type est le **contrat** que ce
 * module met à disposition. Il ne contient **aucune** donnée de dette
 * **client** : les deux dettes sont distinctes par construction (`RG-030`).
 */
export interface SupplierDebtTotals {
  /** **Total des dettes fournisseurs** (chaîne décimale exacte). */
  readonly supplierDebtTotal: string;
  /** Part adossée aux bons de commande **reçus** (chaîne décimale exacte). */
  readonly unpaidOrderTotal: string;
  /** Dette d'ouverture et ajustements manuels (chaîne décimale exacte). */
  readonly openingBalanceTotal: string;
  /** Nombre de fournisseurs **endettés**. */
  readonly supplierCount: number;
  /** Nombre de fournisseurs portant au moins un bon impayé. */
  readonly supplierCountWithOrders: number;
}
