import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ShopSettingsForm } from "@/components/settings/shop-settings-form";
import { auth } from "@/server/auth/config";
import { canEditSettings } from "@/server/settings/guards";
import { getShopSettings } from "@/server/settings/service";

/**
 * Écran des **paramètres de la boutique** — `FCT-702`, `§1.3`, décision `D1`
 * et `D4` de l'architecte (sous-lot `P4.1`).
 *
 * ## Ce que porte l'écran
 *
 * - le **nom** de la boutique ;
 * - son **quartier** ;
 * - son **téléphone** (qui sert au lien `wa.me` du **reçu**, `B12`) ;
 * - la **valeur du point de fidélité** — par défaut **1 000 FCFA = 1 point**
 *   (`FCT-702`).
 *
 * ## La protection de la route
 *
 * La route `/admin/settings` est rattachée à la permission **`settings`**
 * (§16.11, CDC v2.20). Le **middleware** applique la règle `/admin/*`
 * (permission `management`) : le contrôle ci-dessous exige, **en plus**, la
 * permission `settings` — c'est la **défense en profondeur** (`D9`), et
 * elle rend effective la règle du §16.11 pour cette route.
 *
 * Dans la matrice de référence (§14.4), la permission `settings` n'est portée
 * que par l'`ADMIN` : un `MANAGER` reçoit donc une **page 403**.
 *
 * ## L'effet de la valeur du point est **futur** (`D4`)
 *
 * La valeur ne s'applique qu'aux ventes **à venir** : les points gagnés par
 * les ventes passées sont **figés** (`Sale.loyaltyPointsEarned`,
 * `Sale.loyaltyPointsBalanceAfter`) et ne sont jamais recalculés. L'écran ne
 * réécrit donc **aucune** vente.
 *
 * ## Les écritures passent par des Server Actions
 *
 * La page ne fait **que lire**. L'enregistrement est une Server Action
 * (`NFR-03`), dont la permission `settings` est revérifiée **côté serveur**.
 */
export const dynamic = "force-dynamic";

/**
 * Écran des paramètres de la boutique.
 *
 * @returns L'écran.
 */
export default async function AdminSettingsPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/settings");
  }

  // Défense en profondeur : le middleware exige `management` sur `/admin/*`
  // ; la permission `settings` est ici la condition propre à la route
  // (§16.11, CDC v2.20 — `FCT-116`).
  if (!canEditSettings(user.capabilities)) {
    redirect("/unauthorized");
  }

  const settings = await getShopSettings();
  const t = await getTranslations("settings");

  return (
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** (`P10.3`) : le titre de l'écran reste lisible
       * pendant le défilement du formulaire.
       */}
      <header className="sticky top-16 z-20 -mx-4 flex flex-col gap-1 border-b border-border-subtle bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("subtitle")}</p>
      </header>

      <ShopSettingsForm settings={settings} />
    </section>
  );
}
