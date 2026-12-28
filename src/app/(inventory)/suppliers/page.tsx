import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { InventoryKpiRow } from "@/components/inventory/inventory-kpi";
import { PurchaseOrderManager } from "@/components/inventory/purchase-order-manager";
import { SupplierDebtsPanel } from "@/components/inventory/supplier-debts-panel";
import { SupplierCsvActions } from "@/components/inventory/supplier-csv-actions";
import { SupplierManager } from "@/components/inventory/supplier-manager";
import { formatFCFA } from "@/lib/format";
import { auth } from "@/server/auth/config";
import { listSupplierDebts } from "@/server/purchase/debts";
import {
  listPurchaseOrders,
  listPurchaseProductOptions,
} from "@/server/purchase/orders";
import { listSuppliers } from "@/server/purchase/suppliers";

/**
 * Écran des **fournisseurs**, **bons de commande** et **dettes
 * fournisseurs** — `FCT-601`, `FCT-602`, `FCT-603`, `RG-030`.
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base (quels
 * fournisseurs, quels bons, quelles dettes ?) : le rendu est donc **dynamique**.
 *
 * ## La protection de la route
 *
 * La route `/suppliers` est protégée par la permission **`purchases`**
 * (§16.11) : c'est le **middleware** (`src/middleware.ts`) qui l'applique, et
 * un profil sans cette permission reçoit une **page 403**
 * (`/unauthorized`). Le contrôle ci-dessous est une **défense en profondeur** :
 * il ne remplace pas le middleware et ne le contourne pas.
 *
 * ## Les écritures passent par des Server Actions
 *
 * La page ne fait **que lire**. La création, la modification et la
 * suppression des fournisseurs, la création, la réception et le paiement des
 * bons de commande sont des **Server Actions**
 * (`src/server/purchase/actions.ts`), dont la permission `purchases` est
 * revérifiée **côté serveur** (`NFR-03`, `FCT-116`).
 *
 * ## Les dettes fournisseurs sont **distinctes** des dettes clients — `RG-030`
 *
 * L'écran ne lit **aucune** donnée du modèle `Debt` (dettes **clients**) : les
 * deux dettes sont donc séparées **par construction**. Le **total global** des
 * dettes fournisseurs est exposé au tableau de bord par la fonction serveur
 * `getSupplierDebtTotals()` ; son **affichage** dans le tableau de bord
 * graphique est livré par le sous-lot `P4.3`.
 *
 * ## La structure de l'écran (`CDC v2.32` § 4.3)
 *
 * Trois **grappes** se succèdent : les **fournisseurs** (action primaire :
 * « Nouveau fournisseur »), les **bons de commande** (un **tableau** à en-tête
 * collant) et les **dettes fournisseurs** (montants alignés à droite en
 * chiffres tabulaires). Les **indicateurs** du haut résument la situation en
 * trois chiffres : fournisseurs, dettes, bons de commande.
 */
export const dynamic = "force-dynamic";

/**
 * Écran des fournisseurs et des achats.
 *
 * @returns L'écran.
 */
export default async function SuppliersPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/suppliers");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `purchases` sur `/suppliers` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("purchases")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("suppliers");

  const [suppliers, orders, debts, products] = await Promise.all([
    listSuppliers(),
    listPurchaseOrders(),
    listSupplierDebts(),
    listPurchaseProductOptions(),
  ]);

  /*
   * Le nombre de fournisseurs **endettés** est lu dans le grand livre lu par
   * le serveur : il détermine la **tonalité** de la tuile « dettes » sans
   * qu'aucun montant ne soit recalculé par le client (`RG-030`).
   */
  const debtors = debts.suppliers.filter(
    (supplier) => supplier.hasDebt || supplier.debts.length > 0,
  ).length;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      {/*
       * Les gestes **CSV** et d'**impression** du module achats (`FCT-511`,
       * `FCT-604`) : export des fournisseurs, des bons de commande et des
       * dettes, import des fournisseurs, et vue imprimable.
       */}
      <SupplierCsvActions />

      <InventoryKpiRow
        items={[
          {
            label: t("suppliers.title"),
            value: String(suppliers.length),
          },
          {
            label: t("debts.totalGlobal"),
            value: formatFCFA(debts.totalGlobal),
            tone: debtors > 0 ? "warning" : "success",
          },
          {
            label: t("orders.title"),
            value: String(orders.length),
          },
        ]}
      />

      <SupplierManager suppliers={suppliers} />

      <PurchaseOrderManager
        orders={orders}
        suppliers={suppliers}
        products={products}
      />

      <SupplierDebtsPanel debts={debts} />
    </section>
  );
}
