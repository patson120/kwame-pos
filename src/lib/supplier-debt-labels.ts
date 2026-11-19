import type {
  SupplierDebtStatusValue,
  SupplierPaymentMethodValue,
} from "@/lib/supplier-debt-types";

/**
 * Clés de traduction du **grand livre** des dettes fournisseurs — `FCT-603`,
 * `I18N-01`.
 *
 * Module **pur et partagé** (client) : il ne contient que des **correspondances
 * stables** entre les identifiants métier stockés en base et les clés de
 * traduction de l'interface.
 *
 * ## Pourquoi des clés **statiques**
 *
 * Les catalogues de messages sont **typés** par leur structure : une clé
 * construite par interpolation (`\`debts.status.${statut}\``) perdrait cette
 * garantie à la compilation. Les correspondances ci-dessous sont donc
 * explicites : le typage vérifie **à la compilation** que chaque clé existe
 * bien dans les deux catalogues (`locales/fr.json` et `locales/en.json`).
 *
 * Les **identifiants métier** stockés en base (`PENDING`, `PARTIAL`, `PAID`,
 * `CASH`, `MOMO`, `ORANGE_MONEY`) restent **stables** : seul le libellé
 * affiché est traduit.
 */

/**
 * Clés de traduction du **statut** d'une dette fournisseur.
 */
export const SUPPLIER_DEBT_STATUS_LABEL_KEYS = {
  PENDING: "debts.status.pending",
  PARTIAL: "debts.status.partial",
  PAID: "debts.status.paid",
} as const satisfies Record<SupplierDebtStatusValue, string>;

/**
 * Clés de traduction du **mode de règlement** d'un règlement fournisseur.
 */
export const SUPPLIER_PAYMENT_METHOD_LABEL_KEYS = {
  CASH: "debts.method.cash",
  MOMO: "debts.method.momo",
  ORANGE_MONEY: "debts.method.orangeMoney",
} as const satisfies Record<SupplierPaymentMethodValue, string>;
