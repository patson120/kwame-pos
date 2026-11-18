import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { UserRoundCog } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Bouton « **Changer de caissier** » — `FCT-103`.
 *
 * ## Une seule action, depuis n'importe quel écran
 *
 * Le bouton est ancré dans l'**en-tête** du shell, présent sur **tous** les
 * écrans et sur **tous** les formats (mobile, tablette, desktop) : le
 * caissier passe donc d'un écran à l'autre sans jamais parcourir le menu.
 *
 * Sur mobile, seule l'icône est affichée (l'espace de l'en-tête est
 * contraint) ; le libellé complet est porté par `aria-label` et reste
 * annoncé par les lecteurs d'écran. Sur tablette et desktop, le libellé est
 * visible.
 *
 * La cible est l'écran `/switch-cashier` (livré en `P1.4`) : la session de
 * caisse reste ouverte et seul le caissier change.
 */
export async function SwitchCashierButton() {
  const t = await getTranslations("shell");

  return (
    <Button
      asChild
      variant="outline"
      size="icon"
      className="lg:w-auto lg:gap-2 lg:px-4"
    >
      <Link href="/switch-cashier" aria-label={t("switchCashier")}>
        <UserRoundCog aria-hidden="true" />
        <span className="hidden lg:inline">{t("switchCashier")}</span>
      </Link>
    </Button>
  );
}
