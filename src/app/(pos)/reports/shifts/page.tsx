import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Printer } from "lucide-react";

import { PosToastProvider } from "@/components/pos/pos-toast";
import { ShiftHistoryTable } from "@/components/pos/shift-history-table";
import { Button } from "@/components/ui/button";
import { parseShiftHistoryFilters } from "@/lib/pos-shift";
import type { ShiftHistoryFilters } from "@/lib/pos-shift";
import { auth } from "@/server/auth/config";
import { listCashiers, listRegisters, listShiftHistory } from "@/server/cash/shifts";

/**
 * **Historique des shifts** — `FCT-205`, `AD-09`.
 *
 * ## La route `/reports/shifts` exige la permission `reports`
 *
 * La règle est déclarée dans `src/server/auth/permissions.ts` (§16.11) et
 * appliquée par le **middleware** : un profil sans cette permission reçoit
 * une page 403 (`/unauthorized`). Le contrôle ci-dessous est une **défense
 * en profondeur** (`FCT-105`, `FCT-116`).
 *
 * L'« historique » est ici la **consultation** des shifts (`FCT-205`) ; le
 * **Rapport Z** d'un shift est porté par la page `/reports/shifts/[id]`.
 *
 * ## Les filtres sont appliqués **en base**
 *
 * Caisse, caissier et période sont lus dans l'URL, validés, puis appliqués
 * par la requête Prisma : le client ne reçoit que les lignes demandées.
 *
 * ## L'impression de l'historique (`FCT-311`)
 *
 * Le lien « Imprimer » mène à la **vue d'impression** de l'historique
 * (`/reports/shifts/print`) : il porte **les mêmes filtres** que l'écran,
 * lus dans la même URL — le document montre donc exactement les shifts
 * affichés. Le PDF lui-même est produit par la voie d'impression du
 * navigateur (`D1` de l'architecte) : aucune dépendance.
 */

/**
 * Construit l'URL de la **vue d'impression** de l'historique.
 *
 * Les filtres appliqués sont repris tels quels : la vue d'impression lit
 * les **mêmes** paramètres d'URL que cet écran.
 *
 * @param filters Filtres appliqués.
 * @returns L'URL de la vue d'impression.
 */
function buildShiftHistoryPrintHref(filters: ShiftHistoryFilters): string {
  const params = new URLSearchParams();

  if (filters.registerId !== null) {
    params.set("register", filters.registerId);
  }

  if (filters.cashierId !== null) {
    params.set("cashier", filters.cashierId);
  }

  if (filters.from !== null) {
    params.set("from", filters.from);
  }

  if (filters.to !== null) {
    params.set("to", filters.to);
  }

  const query = params.toString();

  return query.length > 0
    ? `/reports/shifts/print?${query}`
    : "/reports/shifts/print";
}

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface ShiftHistoryPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Rendu dynamique : l'écran dépend de la session et de l'état des shifts.
 */
export const dynamic = "force-dynamic";

/**
 * Écran d'historique des shifts.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function ShiftHistoryPage({
  searchParams,
}: ShiftHistoryPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/reports/shifts");
  }

  // Défense en profondeur : le middleware exige déjà la permission `reports`
  // sur `/reports/shifts` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("reports")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("pos.report");
  const resolvedSearchParams = await searchParams;
  const filters = parseShiftHistoryFilters(resolvedSearchParams);
  const [shifts, registers, cashiers] = await Promise.all([
    listShiftHistory(filters),
    listRegisters(),
    listCashiers(),
  ]);

  return (
    <PosToastProvider>
      <section className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="type-title text-foreground">{t("title")}</h2>

            {/*
              * L'impression de l'historique (`FCT-311`) : le lien porte les
              **mêmes filtres** que l'écran — la vue d'impression les relit
              dans l'URL.
            */}
            <Button variant="outline" asChild>
              <Link href={buildShiftHistoryPrintHref(filters)}>
                <Printer aria-hidden="true" />
                {t("historyPrint.link")}
              </Link>
            </Button>
          </div>

          <p className="type-body text-muted-foreground">{t("subtitle")}</p>
        </header>

        <ShiftHistoryTable
          shifts={shifts}
          registers={registers}
          cashiers={cashiers}
          filters={filters}
        />
      </section>
    </PosToastProvider>
  );
}
