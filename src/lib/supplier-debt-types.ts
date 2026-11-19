/**
 * Types du **grand livre** des dettes fournisseurs — `FCT-603`, `RG-030`.
 *
 * Module **pur et partagé** (serveur + client) : il ne contient que des types,
 * aucune dépendance à Prisma ni à `next-intl`.
 *
 * ## Le journal d'audit n'est plus un support métier
 *
 * Le détail des dettes et des règlements provient **exclusivement** des
 * modèles `SupplierDebt` et `SupplierDebtPayment` (amendement CDC v2.7,
 * schéma Prisma v2.5). Le journal `AuditLog` conserve la **trace** de
 * l'action (`SEC-01`) : il n'est plus lu pour reconstituer l'historique des
 * paiements, et le panneau « Dettes fournisseurs » n'analyse plus son
 * contenu JSON.
 *
 * ## L'agrégat reste lisible tel quel
 *
 * `Supplier.unpaidBalance` (champ §12) demeure la **source affichée** du
 * solde impayé total d'un fournisseur : il n'est ni supprimé, ni redéfini. Il
 * devient un **agrégat vérifiable** contre le grand livre
 * (`balance === Σ des dettes ouvertes`).
 */

/**
 * Statut d'une dette fournisseur — `SupplierDebtStatus`.
 *
 * - `PENDING` : rien n'a été réglé ;
 * - `PARTIAL` : une partie a été réglée ;
 * - `PAID` : la dette est soldée.
 */
export type SupplierDebtStatusValue = "PENDING" | "PARTIAL" | "PAID";

/**
 * Modes de règlement **autorisés** pour un règlement fournisseur.
 *
 * `CREDIT` (le fournisseur accorde un délai) et `SPLIT` (paiement fractionné
 * d'une **vente**) appartiennent à la caisse : ils n'ont aucun sens pour un
 * règlement fournisseur et sont **refusés par le serveur**, qui ne les
 * expose donc jamais à l'interface.
 */
export type SupplierPaymentMethodValue = "CASH" | "MOMO" | "ORANGE_MONEY";

/**
 * Liste blanche des modes de règlement d'une dette fournisseur — `FCT-603`.
 *
 * L'ordre est celui de l'interface : espèces, MoMo, Orange Money.
 */
export const SUPPLIER_PAYMENT_METHODS: readonly SupplierPaymentMethodValue[] = [
  "CASH",
  "MOMO",
  "ORANGE_MONEY",
];

/**
 * Vérifie qu'un mode de règlement appartient à la liste blanche.
 *
 * @param method Mode de règlement.
 * @returns `true` si le mode est autorisé pour un règlement fournisseur.
 */
export function isSupplierPaymentMethod(
  method: string,
): method is SupplierPaymentMethodValue {
  return (SUPPLIER_PAYMENT_METHODS as readonly string[]).includes(method);
}

/**
 * Règlement d'une dette fournisseur — une ligne du grand livre.
 */
export interface SupplierDebtPaymentView {
  /** Identifiant du règlement (`SupplierDebtPayment.id`). */
  readonly id: string;
  /** Identifiant de la dette réglée (`SupplierDebt.id`). */
  readonly debtId: string;
  /** Montant réglé (chaîne décimale exacte). */
  readonly amount: string;
  /** Mode de règlement. */
  readonly method: SupplierPaymentMethodValue;
  /**
   * Référence de la transaction (`MOMO` / `ORANGE_MONEY`) — `null` pour un
   * règlement en espèces, où elle est facultative.
   */
  readonly reference: string | null;
  /** Date du règlement (format ISO). */
  readonly createdAt: string;
}

/**
 * Dette fournisseur — une ligne du grand livre.
 */
export interface SupplierDebtDetail {
  /** Identifiant de la dette (`SupplierDebt.id`). */
  readonly id: string;
  /** Libellé de la dette (« Solde d'ouverture » ou référence du bon). */
  readonly label: string;
  /** Identifiant du bon de commande (`null` pour une dette d'ouverture). */
  readonly purchaseOrderId: string | null;
  /**
   * Référence affichée du bon (`null` pour une dette d'ouverture).
   *
   * Elle provient de `PurchaseOrder.reference`, **écrite à la création** du
   * bon : elle est donc **gelée** et **toujours disponible**, y compris pour
   * un bon **non reçu** (la référence est écrite dès la création).
   */
  readonly purchaseOrderReference: string | null;
  /** Montant total de la dette (chaîne décimale exacte). */
  readonly totalAmount: string;
  /** Montant déjà réglé (chaîne décimale exacte). */
  readonly paidAmount: string;
  /** Reste dû (chaîne décimale exacte). */
  readonly remainingAmount: string;
  /** Statut de la dette. */
  readonly status: SupplierDebtStatusValue;
  /** `true` si la dette est la **dette d'ouverture** du fournisseur. */
  readonly isOpening: boolean;
  /** `true` si la dette est **ouverte** (reste dû strictement positif). */
  readonly isOpen: boolean;
  /** Règlements de la dette (du plus récent au plus ancien). */
  readonly payments: readonly SupplierDebtPaymentView[];
}
