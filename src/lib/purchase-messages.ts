/**
 * Vocabulaire d'erreur et journal d'audit du module **achats** — `FCT-601`,
 * `FCT-602`, `FCT-603`, `SEC-01`.
 *
 * Module **pur et partagé** (serveur + client) : il porte le vocabulaire
 * d'erreur du module, la correspondance code → **clé de traduction** et les
 * **actions d'audit** tracées.
 *
 * Aucun de ces codes ne divulgue d'information sensible : les refus sont
 * explicites (garde-fou d'interface attendu) et ne contiennent jamais de donnée
 * technique (clé étrangère, trace SQL, hachage).
 */

/** Codes d'erreur du module achats — `FCT-601`, `FCT-602`, `FCT-603`. */
export type PurchaseErrorCode =
  /** Aucune session authentifiée. */
  | "unauthenticated"
  /** La session ne porte pas la permission `purchases`. */
  | "forbidden"
  /**
   * La requête a été **refusée par le middleware** avant d'atteindre la
   * Server Action : celle-ci ne renvoie alors aucun résultat, et l'interface
   * affiche ce refus de protocole — traduit (`FCT-105`, `SEC-05`).
   */
  | "access-denied"
  /** La ressource visée (fournisseur, bon de commande) n'existe pas. */
  | "not-found"
  /** Le nom du fournisseur est vide ou trop court. */
  | "invalid-name"
  /** Le téléphone du fournisseur est vide ou invalide. */
  | "invalid-phone"
  /** Un fournisseur porte déjà ce nom. */
  | "duplicate-supplier"
  /** Le solde saisi est invalide (négatif ou non fini). */
  | "invalid-balance"
  /**
   * Le solde saisi est **inférieur** au reste dû porté par les bons de
   * commande du fournisseur : l'invariant de cohérence de la dette
   * (`FCT-603`) serait rompu.
   */
  | "balance-below-orders"
  /**
   * Le fournisseur porte des **bons de commande** : sa suppression romprait
   * la traçabilité des achats et des dettes (`FCT-602`, `FCT-603`).
   */
  | "has-purchase-orders"
  /**
   * Le fournisseur est rattaché à des **produits** : sa suppression romprait
   * le lien produit → fournisseur (`FCT-502`).
   */
  | "has-products"
  /**
   * Le fournisseur porte une **dette non soldée** : sa suppression effacerait
   * une dette encore due (`FCT-603`, `RG-030`).
   */
  | "has-outstanding-debt"
  /** Le bon de commande ne comporte aucune ligne. */
  | "empty-lines"
  /** Une ligne du bon de commande est invalide (produit, quantité, coût). */
  | "invalid-line"
  /** Le produit d'une ligne n'existe pas. */
  | "unknown-product"
  /** Le bon de commande a déjà été reçu. */
  | "already-received"
  /**
   * Le bon de commande n'a **pas** été reçu : une dette n'existe qu'après
   * livraison du stock (`RG-030`).
   */
  | "not-received"
  /** Le bon de commande est déjà entièrement payé. */
  | "already-paid"
  /** Le montant du paiement est invalide (nul, négatif ou non fini). */
  | "invalid-amount"
  /** Le paiement dépasse le reste dû sur le bon de commande. */
  | "amount-exceeds-balance"
  /**
   * Le paiement dépasse le **solde du fournisseur** : le solde ne peut pas
   * devenir négatif.
   */
  | "insufficient-supplier-balance"
  /** Le numéro de lot saisi est vide. */
  | "invalid-batch-number"
  /** La date de péremption saisie est invalide ou déjà dépassée. */
  | "invalid-expiration-date"
  /** Le numéro de lot existe déjà pour ce produit. */
  | "duplicate-batch"
  /**
   * La **date de péremption du stock existant** est **obligatoire** : elle
   * l'est pour la réception qui crée un **lot d'ouverture** (produit sans lot
   * et stock non nul).
   */
  | "missing-opening-expiration-date"
  /** Le produit d'une ligne de bon n'est pas suivi en stock. */
  | "stock-not-tracked"
  /**
   * La dette fournisseur visée n'existe pas (dette d'ouverture ou dette
   * d'un bon de commande).
   */
  | "debt-not-found"
  /** La dette fournisseur visée est **déjà soldée**. */
  | "debt-already-settled"
  /**
   * Le mode de règlement saisi n'est pas dans la liste blanche des modes
   * fournisseurs (`CASH`, `MOMO`, `ORANGE_MONEY`) : `CREDIT` et `SPLIT`
   * appartiennent à la **vente** et sont refusés.
   */
  | "invalid-payment-method"
  /**
   * La **référence** de la transaction est obligatoire pour un règlement
   * Mobile Money (`MOMO`, `ORANGE_MONEY`).
   */
  | "missing-payment-reference"
  /**
   * Le nouveau total du solde impayé est **inférieur** au montant déjà
   * réglé sur la dette d'ouverture du fournisseur : l'invariant du grand
   * livre serait rompu.
   */
  | "opening-below-paid"
  /**
   * Le fournisseur porte un **historique de dettes** : sa suppression
   * romprait la traçabilité des règlements.
   */
  | "has-debt-history"
  /**
   * La **référence** du bon de commande n'a pas pu être allouée : la
   * contention sur le rang du jour est trop forte. L'opération est refusée
   * et l'opérateur peut **réessayer** (la référence n'est jamais attribuée
   * deux fois).
   */
  | "reference-unavailable"
  /** Échec inattendu. */
  | "unknown";

/**
 * Correspondance code d'erreur → clé de traduction (namespace `suppliers`).
 *
 * Les clés sont **relatives** au namespace `suppliers` : l'interface les résout
 * avec `useTranslations("suppliers")`.
 */
export const PURCHASE_ERROR_MESSAGE_KEYS = {
  unauthenticated: "errors.unauthenticated",
  forbidden: "errors.forbidden",
  "access-denied": "errors.accessDenied",
  "not-found": "errors.notFound",
  "invalid-name": "errors.invalidName",
  "invalid-phone": "errors.invalidPhone",
  "duplicate-supplier": "errors.duplicateSupplier",
  "invalid-balance": "errors.invalidBalance",
  "balance-below-orders": "errors.balanceBelowOrders",
  "has-purchase-orders": "errors.hasPurchaseOrders",
  "has-products": "errors.hasProducts",
  "has-outstanding-debt": "errors.hasOutstandingDebt",
  "empty-lines": "errors.emptyLines",
  "invalid-line": "errors.invalidLine",
  "unknown-product": "errors.unknownProduct",
  "already-received": "errors.alreadyReceived",
  "not-received": "errors.notReceived",
  "already-paid": "errors.alreadyPaid",
  "invalid-amount": "errors.invalidAmount",
  "amount-exceeds-balance": "errors.amountExceedsBalance",
  "insufficient-supplier-balance": "errors.insufficientSupplierBalance",
  "invalid-batch-number": "errors.invalidBatchNumber",
  "invalid-expiration-date": "errors.invalidExpirationDate",
  "duplicate-batch": "errors.duplicateBatch",
  "missing-opening-expiration-date": "errors.missingOpeningExpirationDate",
  "stock-not-tracked": "errors.stockNotTracked",
  "debt-not-found": "errors.debtNotFound",
  "debt-already-settled": "errors.debtAlreadySettled",
  "invalid-payment-method": "errors.invalidPaymentMethod",
  "missing-payment-reference": "errors.missingPaymentReference",
  "opening-below-paid": "errors.openingBelowPaid",
  "has-debt-history": "errors.hasDebtHistory",
  "reference-unavailable": "errors.referenceUnavailable",
  unknown: "errors.unknown",
} as const satisfies Record<PurchaseErrorCode, string>;

/**
 * Actions du journal d'audit tracées par le module achats — `SEC-01`.
 *
 * | Action | Opération |
 * | :--- | :--- |
 * | `SUPPLIER_CREATE` | Création d'un fournisseur |
 * | `SUPPLIER_UPDATE` | Modification des coordonnées d'un fournisseur |
 * | `SUPPLIER_DELETE` | Suppression d'un fournisseur |
 * | `SUPPLIER_BALANCE_UPDATE` | Variation **manuelle** du solde impayé |
 * | `PURCHASE_ORDER_CREATE` | Création d'un bon de commande |
 * | `PURCHASE_ORDER_RECEIVE` | Réception d'un bon de commande |
 * | `SUPPLIER_PAYMENT` | Règlement d'une dette fournisseur (trace d'action) |
 *
 * Le journal est **append-only** : ces actions sont **écrites** et jamais
 * modifiées ni supprimées (`SEC-01`).
 *
 * ## `SUPPLIER_PAYMENT` est une **trace**, pas une source de données
 *
 * Le **support métier** des règlements est le modèle `SupplierDebtPayment`
 * (amendement CDC v2.7) : le journal ne conserve que la trace de l'action
 * (`SEC-01`), et n'est **plus** lu pour reconstituer l'historique des
 * paiements.
 */
export const SUPPLIER_AUDIT_ACTIONS = {
  create: "SUPPLIER_CREATE",
  update: "SUPPLIER_UPDATE",
  delete: "SUPPLIER_DELETE",
  balanceUpdate: "SUPPLIER_BALANCE_UPDATE",
  orderCreate: "PURCHASE_ORDER_CREATE",
  orderReceive: "PURCHASE_ORDER_RECEIVE",
  payment: "SUPPLIER_PAYMENT",
} as const;

/** Action d'audit du module achats. */
export type SupplierAuditAction =
  (typeof SUPPLIER_AUDIT_ACTIONS)[keyof typeof SUPPLIER_AUDIT_ACTIONS];

/**
 * Résultat d'une Server Action du module achats.
 *
 * Le résultat ne porte **aucune** donnée sensible : uniquement un code
 * d'erreur applicatif (traduit par l'interface).
 */
export interface PurchaseActionResult {
  /** `true` si l'opération a abouti. */
  readonly ok: boolean;
  /** Code d'erreur applicatif, `null` en cas de succès. */
  readonly code: PurchaseErrorCode | null;
  /** Identifiant de la ressource créée ou modifiée (`null` si non pertinent). */
  readonly targetId: string | null;
}
