import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PinManagerProvider } from "@/components/pos/pin-manager-provider";
import { PosToastProvider } from "@/components/pos/pos-toast";
import { RefundManager } from "@/components/pos/refund-manager";
import { auth } from "@/server/auth/config";
import {
  getRefundShift,
  listRefundableSales,
  parseRefundSearch,
} from "@/server/sales/refunds";

/**
 * Écran de **remboursement** d'une vente — `FCT-408`, `SEC-02`, `NFR-06`
 * (sous-lot `P3.8c`).
 *
 * ## La route `/pos/refunds` exige la permission `checkout`
 *
 * Le rattachement est **structurel** (§16.11) : la route `/pos` — dont
 * `/pos/refunds` est une sous-route — est protégée par la permission
 * `checkout` dans `src/server/auth/permissions.ts`, et le **middleware**
 * l'applique. Le contrôle ci-dessous est une **défense en profondeur** : il
 * ne remplace pas le middleware et ne le contourne pas (`FCT-105`,
 * `FCT-116`).
 *
 * ## Le remboursement exige un **tiroir ouvert** (`CDC v2.19`)
 *
 * L'argent rendu sort d'un tiroir identifié : l'écran affiche donc le shift
 * dans lequel le remboursement sera écrit, et signale explicitement
 * l'absence de caisse ouverte.
 *
 * ## La liste est **bornée** aux 30 derniers jours
 *
 * Seules les ventes **encaissées** (`PAID`) des 30 derniers jours sont
 * proposées, recherche par **numéro de reçu** ou par **client** (nom,
 * téléphone). Le filtrage est appliqué **en base** : le client ne reçoit
 * que les lignes demandées.
 */

/**
 * Paramètres de requête de la page.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface RefundsPageProps {
  /** Paramètres d'URL de la requête courante. */
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Rendu dynamique : l'écran dépend de la session (qui accède ?) et de l'état
 * des ventes (quelles ventes sont remboursables ?).
 */
export const dynamic = "force-dynamic";

/**
 * Écran de remboursement.
 *
 * @param props Propriétés de la page.
 * @returns L'écran.
 */
export default async function RefundsPage({ searchParams }: RefundsPageProps) {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/pos/refunds");
  }

  // Défense en profondeur : le middleware exige déjà la permission `checkout`
  // sur `/pos/refunds` (`FCT-105`, `FCT-116`).
  if (!user.capabilities.includes("checkout")) {
    redirect("/unauthorized");
  }

  const t = await getTranslations("refunds");

  const resolvedSearchParams = await searchParams;
  const rawQuery = resolvedSearchParams["q"];
  const query = parseRefundSearch(
    typeof rawQuery === "string" ? rawQuery : undefined,
  );

  const [sales, shift] = await Promise.all([
    listRefundableSales({ query }),
    getRefundShift(user.id),
  ]);

  return (
    <PinManagerProvider>
      <PosToastProvider>
        <section className="flex flex-col gap-4">
          <header className="flex flex-col gap-1">
            <h2 className="type-title text-foreground">{t("title")}</h2>
            <p className="type-body text-muted-foreground">{t("subtitle")}</p>
          </header>

          <RefundManager
            sales={sales}
            query={query}
            registerName={shift?.registerName ?? null}
            shiftOpenedAt={shift?.openedAt ?? null}
          />
        </section>
      </PosToastProvider>
    </PinManagerProvider>
  );
}
