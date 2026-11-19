import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { SUPPLIER_AUDIT_ACTIONS } from "@/lib/purchase-messages";
import type {
  SupplierDebtsResult,
  SupplierDebtTotals,
  SupplierDebtView,
  SupplierPaymentView,
} from "@/lib/purchase-types";

/**
 * Service de lecture des **dettes fournisseurs** — `FCT-603`, `RG-030`.
 *
 * ## La séparation avec les dettes **clients** est **stricte** — `RG-030`
 *
 * Cette vue ne lit que :
 *
 * - le modèle `Supplier` (le **solde impayé** du fournisseur) ;
 * - le modèle `PurchaseOrder` (les bons de commande **impayés**) ;
 * - les entrées d'audit `SUPPLIER_PAYMENT` (le **détail des paiements**).
 *
 * **Aucune** donnée du modèle `Debt` — qui porte les dettes **clients** —
 * n'est lue, affichée ni agrégée ici. Les deux dettes sont donc distinctes
 * par construction, et pas seulement par le libellé affiché (`RG-030`).
 *
 * ## Le détail des paiements provient du **journal d'audit** — `SEC-01`
 *
 * Le modèle `PurchaseOrder` ne porte **aucun** modèle de paiement (§12 est
 * figé) : l'historique des **paiements échelonnés** est donc reconstitué à
 * partir des entrées d'audit `SUPPLIER_PAYMENT`, qui sont **append-only**
 * (`SEC-01`). Le journal est la source de vérité : il ne peut pas être
 * réécrit.
 */

/**
 * Détail d'une entrée d'audit `SUPPLIER_PAYMENT`, une fois validé.
 */
interface ParsedPaymentDetails {
  /** Identifiant du fournisseur payé. */
  readonly supplierId: string;
  /** Identifiant du bon de commande payé. */
  readonly purchaseOrderId: string;
  /** Référence affichée du bon payé. */
  readonly purchaseOrderReference: string;
  /** Montant du paiement (chaîne décimale exacte). */
  readonly amount: string;
  /** Montant cumulé payé sur le bon après ce paiement. */
  readonly paidAmountAfter: string;
}

/**
 * Lecteur minimal dont le calcul de dette a besoin.
 *
 * Le calcul est réutilisé par la liste des fournisseurs, la vue des dettes et
 * les contrôles d'invariant : il accepte donc aussi bien une transaction que
 * le client Prisma global.
 */
export type DebtReader = Pick<
  Prisma.TransactionClient,
  "supplier" | "purchaseOrder"
>;

/**
 * Situation de dette d'un fournisseur — `FCT-603`, `RG-030`.
 *
 * ## Les deux composantes de la dette
 *
 * | Composante | Origine |
 * | :--- | :--- |
 * | `balance` | `Supplier.unpaidBalance` — **source de vérité** de la dette totale |
 * | `unpaidOrderTotal` | somme des restes dus sur les bons de commande **reçus** |
 * | `openingBalance` | `balance − unpaidOrderTotal` — dette **d'ouverture** (seed) et ajustements manuels tracés |
 *
 * L'invariant de cohérence est : **`balance ≥ unpaidOrderTotal`**. Il est
 * vérifié à l'écriture (mise à jour du solde d'un fournisseur) : un solde
 * saisi **en dessous** du reste dû des bons de commande est **refusé**
 * (`balance-below-orders`).
 */
export interface SupplierDebtLedger {
  /** Identifiant du fournisseur. */
  readonly supplierId: string;
  /** Dette totale du fournisseur (`Supplier.unpaidBalance`). */
  readonly balance: Prisma.Decimal;
  /** Reste dû total sur les bons de commande **reçus**. */
  readonly unpaidOrderTotal: Prisma.Decimal;
  /** Dette **d'ouverture** (non adossée à un bon de commande). */
  readonly openingBalance: Prisma.Decimal;
}

/**
 * Calcule la situation de dette de **tous** les fournisseurs.
 *
 * Seuls les bons de commande **reçus** (`ProductBatch.purchaseOrderId` non
 * nul) portent une dette : un bon en attente de livraison n'a pas de stock
 * livré, donc rien à payer (`RG-030`).
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @returns La situation de dette de chaque fournisseur.
 */
export async function computeSupplierDebtLedgers(
  reader: DebtReader,
): Promise<readonly SupplierDebtLedger[]> {
  const [suppliers, orders] = await Promise.all([
    reader.supplier.findMany({
      select: { id: true, unpaidBalance: true },
    }),
    reader.purchaseOrder.findMany({
      where: { batches: { some: {} } },
      select: {
        supplierId: true,
        totalAmount: true,
        paidAmount: true,
      },
    }),
  ]);

  return suppliers.map((supplier) => {
    const unpaidOrderTotal = orders
      .filter((order) => order.supplierId === supplier.id)
      .map((order) => order.totalAmount.minus(order.paidAmount))
      .filter((amount) => amount.gt(0))
      .reduce(
        (total, amount) => total.plus(amount),
        new Prisma.Decimal(0),
      )
      .toDecimalPlaces(2);

    const balance = supplier.unpaidBalance.toDecimalPlaces(2);

    return {
      supplierId: supplier.id,
      balance,
      unpaidOrderTotal,
      openingBalance: balance.minus(unpaidOrderTotal).toDecimalPlaces(2),
    };
  });
}

/**
 * Calcule le reste dû porté par les bons **reçus** d'un fournisseur.
 *
 * @param reader Lecteur Prisma (transaction ou client global).
 * @param supplierId Identifiant du fournisseur.
 * @returns Le reste dû total (jamais négatif).
 */
export async function computeUnpaidOrderTotal(
  reader: DebtReader,
  supplierId: string,
): Promise<Prisma.Decimal> {
  const orders = await reader.purchaseOrder.findMany({
    where: { supplierId, batches: { some: {} } },
    select: { totalAmount: true, paidAmount: true },
  });

  return orders
    .map((order) => order.totalAmount.minus(order.paidAmount))
    .filter((amount) => amount.gt(0))
    .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
    .toDecimalPlaces(2);
}

/**
 * Lit une valeur **texte** d'un objet JSON déjà analysé.
 *
 * @param payload Objet analysé.
 * @param key Clé recherchée.
 * @returns La valeur, ou `null` si elle est absente ou n'est pas une chaîne.
 */
function readString(
  payload: Record<string, unknown>,
  key: string,
): string | null {
  const value = payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Valide le contenu d'une entrée d'audit `SUPPLIER_PAYMENT`.
 *
 * Le contenu du journal est une donnée **libre** : il est donc **relu** et
 * **validé** avant d'être utilisé. Une entrée mal formée est **ignorée** :
 * elle ne peut ni faire échouer la lecture, ni injecter de donnée inattendue
 * dans l'interface.
 *
 * @param details Contenu brut de l'entrée de journal.
 * @returns Le détail validé, ou `null` si l'entrée est inexploitable.
 */
export function parseSupplierPaymentDetails(
  details: string,
): ParsedPaymentDetails | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(details) as unknown;
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const payload = parsed as Record<string, unknown>;
  const supplierId = readString(payload, "supplierId");
  const purchaseOrderId = readString(payload, "purchaseOrderId");
  const amount = readString(payload, "amount");
  const paidAmountAfter = readString(payload, "paidAmountAfter");
  const purchaseOrderReference = readString(payload, "purchaseOrderReference");

  if (
    supplierId === null ||
    purchaseOrderId === null ||
    amount === null ||
    paidAmountAfter === null ||
    purchaseOrderReference === null
  ) {
    return null;
  }

  return {
    supplierId,
    purchaseOrderId,
    purchaseOrderReference,
    amount,
    paidAmountAfter,
  };
}

/**
 * Construit la vue des dettes fournisseurs — `FCT-603`, `RG-030`.
 *
 * @returns La dette de chaque fournisseur et le **total global**.
 */
export async function listSupplierDebts(): Promise<SupplierDebtsResult> {
  const [suppliers, orders, payments] = await Promise.all([
    prisma.supplier.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        company: true,
        unpaidBalance: true,
      },
    }),
    prisma.purchaseOrder.findMany({
      where: { batches: { some: {} } },
      select: {
        id: true,
        supplierId: true,
        totalAmount: true,
        paidAmount: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { action: SUPPLIER_AUDIT_ACTIONS.payment },
      orderBy: { createdAt: "desc" },
      select: { details: true, createdAt: true },
    }),
  ]);

  const paymentsBySupplier = new Map<string, SupplierPaymentView[]>();

  for (const entry of payments) {
    const parsed = parseSupplierPaymentDetails(entry.details);

    if (parsed === null) {
      continue;
    }

    const view: SupplierPaymentView = {
      purchaseOrderId: parsed.purchaseOrderId,
      purchaseOrderReference: parsed.purchaseOrderReference,
      amount: parsed.amount,
      paidAmountAfter: parsed.paidAmountAfter,
      createdAt: entry.createdAt.toISOString(),
    };

    const existing = paymentsBySupplier.get(parsed.supplierId) ?? [];
    existing.push(view);
    paymentsBySupplier.set(parsed.supplierId, existing);
  }

  let totalGlobal = new Prisma.Decimal(0);
  let totalUnpaidOrders = new Prisma.Decimal(0);
  let totalOpening = new Prisma.Decimal(0);

  const views: readonly SupplierDebtView[] = suppliers.map((supplier) => {
    const supplierOrders = orders.filter(
      (order) => order.supplierId === supplier.id,
    );

    const unpaid = supplierOrders.map((order) =>
      order.totalAmount.minus(order.paidAmount),
    );

    const unpaidOrders = unpaid.filter((amount) => amount.gt(0));

    const unpaidOrderTotal = unpaidOrders
      .reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0))
      .toDecimalPlaces(2);

    const balance = supplier.unpaidBalance.toDecimalPlaces(2);
    const openingBalance = balance.minus(unpaidOrderTotal).toDecimalPlaces(2);

    totalGlobal = totalGlobal.plus(balance);
    totalUnpaidOrders = totalUnpaidOrders.plus(unpaidOrderTotal);
    totalOpening = totalOpening.plus(openingBalance);

    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      phone: supplier.phone,
      company: supplier.company,
      balance: balance.toString(),
      unpaidOrderCount: unpaidOrders.length,
      unpaidOrderTotal: unpaidOrderTotal.toString(),
      openingBalance: openingBalance.toString(),
      hasDebt: balance.gt(0),
      payments: paymentsBySupplier.get(supplier.id) ?? [],
    };
  });

  return {
    suppliers: views,
    totalGlobal: totalGlobal.toDecimalPlaces(2).toString(),
    totalUnpaidOrders: totalUnpaidOrders.toDecimalPlaces(2).toString(),
    totalOpeningBalance: totalOpening.toDecimalPlaces(2).toString(),
  };
}

/**
 * Expose le **total global des dettes fournisseurs** au tableau de bord —
 * `FCT-603`, `RG-030`.
 *
 * ## Le contrat du tableau de bord est ici — affichage en `P4.3`
 *
 * Le tableau de bord graphique est livré par le sous-lot **P4.3** (agent
 * `p4-client`) : ce module lui fournit **la fonction serveur** qui expose le
 * total, et **rien d'autre**. Aucune donnée du modèle `Debt` (dettes
 * **clients**) n'est lue ici : les deux dettes restent **distinctes**, comme
 * l'exige `RG-030`.
 *
 * Le contrat est stable et documenté :
 *
 * | Champ | Signification |
 * | :--- | :--- |
 * | `supplierDebtTotal` | **Total des dettes fournisseurs** (toutes dettes fournisseurs) |
 * | `unpaidOrderTotal` | Part adossée aux bons de commande **reçus** |
 * | `openingBalanceTotal` | Dette **d'ouverture** (seed) et ajustements manuels tracés |
 * | `supplierCount` | Nombre de fournisseurs **endettés** |
 * | `supplierCountWithOrders` | Nombre de fournisseurs ayant un bon impayé |
 *
 * @returns Les totaux des dettes fournisseurs.
 */
export async function getSupplierDebtTotals(): Promise<SupplierDebtTotals> {
  const ledgers = await computeSupplierDebtLedgers(prisma);

  const supplierDebtTotal = ledgers
    .reduce(
      (total, ledger) => total.plus(ledger.balance),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const unpaidOrderTotal = ledgers
    .reduce(
      (total, ledger) => total.plus(ledger.unpaidOrderTotal),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  const openingBalanceTotal = ledgers
    .reduce(
      (total, ledger) => total.plus(ledger.openingBalance),
      new Prisma.Decimal(0),
    )
    .toDecimalPlaces(2);

  return {
    supplierDebtTotal: supplierDebtTotal.toString(),
    unpaidOrderTotal: unpaidOrderTotal.toString(),
    openingBalanceTotal: openingBalanceTotal.toString(),
    supplierCount: ledgers.filter((ledger) => ledger.balance.gt(0)).length,
    supplierCountWithOrders: ledgers.filter(
      (ledger) => ledger.unpaidOrderTotal.gt(0),
    ).length,
  };
}
