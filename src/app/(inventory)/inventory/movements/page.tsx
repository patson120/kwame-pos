import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";

import { MovementHistory } from "@/components/inventory/movement-history";
import { Button } from "@/components/ui/button";
import {
  MOVEMENT_PAGE_SIZE,
  parseMovementQuery,
  toMovementDateRange,
} from "@/lib/movement-query";
import { auth } from "@/server/auth/config";
import {
  listMovementProductOptions,
  listStockMovements,
} from "@/server/stock/movements";

/**
 * Écran de l'**historique des mouvements de stock** — `FCT-506`.
 *
 * ## Le rendu est **dynamique**
 *
 * L'écran dépend de la session (qui accède ?) et de l'état de la base (quels
 * mouvements existent ?) : le rendu est donc **dynamique**.
 *
 * ## La protection de la route
 *
 * La route `/inventory/movements` est couverte par le préfixe `/inventory` :
 * la permission requise est donc **`stock`** (§16.11). C'est le **middleware**
 * (`src/middleware.ts`) qui l'applique ; le contrôle ci-dessous est une
 * **défense en profondeur** (`FCT-105`, `FCT-116`).
 *
 * ## Le filtrage et la pagination sont faits par le serveur
 *
 * L'état de recherche vit dans l'**URL** (`?q=…&product=…&type=…&from=…&to=…
 * &page=…`) : il est interprété ici, puis appliqué **en base**. Le client ne
 * reçoit jamais l'historique complet, mais **une page** de mouvements.
 *
 * ## L'historique est **immuable**
 *
 * `StockMovement` est le grand livre du stock : cet écran ne propose **aucune**
 * écriture (`SEC-01`). La seule action possible est un **lien** vers la fiche
 * produit correspondante.
 *
 * ## La structure de l'écran (`CDC v2.32` § 4.3)
 *
 * L'écran est une **seule** grappe : la barre de filtres (outil du tableau)
 * et le tableau d'historique partagent la même carte. Le **retour au stock**
 * est un geste **tertiaire** (`ghost`) : il ne concurrence pas la lecture.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promise** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface MovementsPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Écran de l'historique des mouvements.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function MovementsPage({ searchParams }: MovementsPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/inventory/movements");
  }

  // Défense en profondeur : le middleware exige déjà la permission `stock`
  // sur `/inventory` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("stock")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("movements");

  const resolvedSearchParams = await searchParams;
  const state = parseMovementQuery(resolvedSearchParams);
  const range = toMovementDateRange(state);

  const [result, products] = await Promise.all([
    listStockMovements({
      productId: state.productId,
      search: state.search,
      type: state.type,
      from: range.from,
      to: range.to,
      page: state.page,
      pageSize: MOVEMENT_PAGE_SIZE,
    }),
    listMovementProductOptions(),
  ]);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Button variant="ghost" asChild className="w-fit">
          <Link href="/inventory">
            <ArrowLeft aria-hidden="true" />
            {t("actions.backToInventory")}
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          <History aria-hidden="true" className="size-6 text-primary" />
          <h2 className="type-title text-foreground">{t("title")}</h2>
        </div>

        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      <MovementHistory result={result} state={state} products={products} />
    </section>
  );
}
