import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { SaleDetailView } from "@/components/pos/sale-detail-view";
import { auth } from "@/server/auth/config";
import { getSalesJournalEntry } from "@/server/sales/sales-journal";

/**
 * **Détail d'une vente** du journal des ventes — `FCT-312`, `RG-029`,
 * `I18N-03`.
 *
 * ## La fiche est **en lecture seule** (`D5`)
 *
 * La page affiche les lignes, les encaissements, les remises et les totaux
 * de la vente. Elle ne propose **aucune** écriture : un remboursement ne se
 * fait que par `/pos/refunds`, et le reçu ESC/POS s'imprime à l'encaissement
 * — il n'est donc pas réimprimé ici.
 *
 * ## La permission est **revérifiée côté serveur** (`FCT-116`)
 *
 * Le contrôle ci-dessous est une **défense en profondeur** : un profil sans
 * la permission `reports` reçoit une page 403 (`/unauthorized`).
 */

/**
 * Paramètres de la page.
 *
 * `params` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1).
 */
interface SalesJournalEntryPageProps {
  /** Paramètres de la requête. */
  readonly params: Promise<{ readonly id: string }>;
}

/**
 * Rendu dynamique : la fiche dépend de la session et de l'état de la vente.
 */
export const dynamic = "force-dynamic";

/**
 * Fiche d'une vente du journal des ventes.
 *
 * @param props Propriétés de la page.
 * @returns La fiche.
 */
export default async function SalesJournalEntryPage({
  params,
}: SalesJournalEntryPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/sales");
  }

  // Défense en profondeur : la permission `reports` protège les rapports.
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.report.sales");
  const { id } = await params;
  const detail = await getSalesJournalEntry(id);

  if (detail === null) {
    notFound();
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="type-title text-foreground">{t("detail.title", { invoice: detail.invoiceNo })}</h2>
        <p className="type-body text-muted-foreground">{t("readOnly")}</p>
      </header>

      <SaleDetailView detail={detail} />
    </section>
  );
}
