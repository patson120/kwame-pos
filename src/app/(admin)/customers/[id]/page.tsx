import { notFound, redirect } from "next/navigation";

import { CustomerHistoryView } from "@/components/customers/customer-history-view";
import { parseCustomerHistoryQuery } from "@/lib/customers-history-query";
import { auth } from "@/server/auth/config";
import { canViewCustomers } from "@/server/customers/guards";
import { getCustomerHistory } from "@/server/customers/history-service";

/**
 * **Fiche client complète** — `FCT-706`, `RG-018`, `RG-019`, `RG-029`,
 * `I18N-03`, `I18N-04`, `SEC-01`, `CTX-04`, et les décisions `D1` à `D18` de
 * l'architecte (sous-lot `P4.2c`).
 *
 * ## Une route **dédiée**
 *
 * L'historique d'un client vit sur `/customers/<id>` : une route
 * **partageable** et **paginée**. Un historique long n'a pas sa place dans
 * une liste — le carnet `/customers` porte un lien « Historique » par client
 * (`D1`).
 *
 * ## La page ne fait que **lire** (`D10`)
 *
 * Il n'y a **aucune** Server Action sur cette route : ni création, ni
 * modification, ni suppression, ni entrée de journal d'audit, ni log. La
 * consultation est **pure** — même discipline que `listDebtReminders()`
 * (`P4.2b`).
 *
 * ## La protection de la route
 *
 * La route `/customers/<id>` est une **sous-route** de `/customers`, qui est
 * rattachée à la permission **`debts`** (§16.11, CDC v2.20) : le
 * **middleware** (`src/middleware.ts`) l'applique déjà, y compris pour les
 * sous-routes (`FCT-105`, `FCT-116`).
 *
 * Le contrôle ci-dessous est une **défense en profondeur** : le middleware
 * n'est pas une autorisation de page. Le profil `CASHIER` porte `debts` au
 * titre de la matrice de référence (§14.4) : il **peut** consulter
 * l'historique (`D11`).
 *
 * ## Le client inexistant donne une **page 404** (`D11`)
 *
 * Un identifiant inconnu ne donne **ni** une page vide, **ni** une erreur
 * brute : la route rend la page « client introuvable » (`not-found.tsx` du
 * segment), dans la langue de l'interface.
 */
export const dynamic = "force-dynamic";

/**
 * Forme **autorisée** d'un identifiant de client.
 *
 * L'identifiant est un `cuid` (`[a-z0-9]`) : toute autre forme ne peut pas
 * désigner un client, et la page rend donc directement le « client
 * introuvable » — sans requête inutile (`D11`).
 */
const CUSTOMER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Paramètres de la page.
 */
interface CustomerHistoryPageProps {
  /** Paramètres de route. */
  readonly params: Promise<{
    /** Identifiant du client (`Customer.id`). */
    readonly id: string;
  }>;
  /** Paramètres de requête. */
  readonly searchParams: Promise<{
    readonly [key: string]: string | string[] | undefined;
  }>;
}

/**
 * Fiche client complète.
 *
 * @param props Propriétés de la page.
 * @returns La fiche.
 */
export default async function CustomerHistoryPage({
  params,
  searchParams,
}: CustomerHistoryPageProps) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect(`/login?callbackUrl=/customers/${resolvedParams.id}`);
  }

  // Défense en profondeur : le middleware exige déjà la permission `debts`
  // sur `/customers` et ses sous-routes (§16.11, CDC v2.20 — `FCT-116`).
  if (!canViewCustomers(user.capabilities)) {
    redirect("/unauthorized");
  }

  if (!CUSTOMER_ID_PATTERN.test(resolvedParams.id)) {
    notFound();
  }

  const state = parseCustomerHistoryQuery(resolvedSearchParams);

  /*
   * La fiche est **relue en base** par le serveur : le composant ne reçoit
   * que des données déjà calculées (`D2`, `D4`).
   */
  const result = await getCustomerHistory({
    customerId: resolvedParams.id,
    salesPage: state.salesPage,
    debtsPage: state.debtsPage,
  });

  if (result === null) {
    notFound();
  }

  return <CustomerHistoryView result={result} state={state} />;
}
