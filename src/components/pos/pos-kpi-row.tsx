"use client";

import { useTranslations } from "next-intl";

import { usePosCatalog } from "@/components/offline/offline-catalog-provider";
import { formatCartFCFA } from "@/lib/pos-cart";

import { PosKpiTile } from "./pos-kpi-tile";
import { usePosCart } from "./pos-cart-provider";
import { POS_MATCH_MODE_LABEL_KEYS } from "./pos-match-mode";

/**
 * Rangée d'**indicateurs** du terminal de caisse — `CDC v2.32` § 4.3, «
 * Patterns d'interface » (pattern **tuile KPI**).
 *
 * ## Elle ne **vole** pas de place à la vente
 *
 * Deux tuiles seulement, en lecture seule : le caissier lit l'état du ticket
 * et l'état du catalogue **sans** faire défiler la grille. La rangée est donc
 * **compacte** et elle est placée **au-dessus** de la grille, jamais dessus.
 *
 * ## Elle reste **lisible** sur un écran de 360 px (`NFR-07`)
 *
 * Le montant du ticket est un **chiffre tabulaire** de 20 px : à deux
 * colonnes, une tuile ne dispose que de 126 px de largeur utile — un ticket
 * de plus de 100 000 FCFA **déborderait** de la tuile. La rangée passe donc
 * sur **une colonne** en dessous de 420 px, et retrouve ses deux colonnes dès
 * que la largeur le permet. Aucun montant n'est jamais tronqué (`RG-029`).
 *
 * ## Les chiffres viennent de l'**état client**
 *
 * Le total du ticket vient du panier (`usePosCart`) et le nombre de produits
 * du catalogue servi (`usePosCatalog`) : aucune requête supplémentaire n'est
 * émise, et la rangée reste **juste** avec l'affichage de la grille.
 *
 * ## L'indice décrit le catalogue **affiché** (`E7`)
 *
 * Le mode de correspondance affiché par la tuile est celui que le
 * **catalogue réellement affiché** applique : hors ligne, c'est le mode
 * **local** (`prefix`, `contains`, `barcode`), et non « tout le catalogue ».
 * La tuile ne contredit donc plus le compteur de la grille.
 */

/**
 * Rangée d'indicateurs du terminal.
 *
 * @returns La rangée de tuiles KPI.
 */
export function PosKpiRow() {
  const t = useTranslations("pos");
  const tc = useTranslations("common");
  const { total, matchMode } = usePosCatalog();
  const { totals } = usePosCart();

  return (
    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2 sm:gap-3">
      <PosKpiTile
        label={t("payment.total")}
        value={formatCartFCFA(totals.totalCents)}
        hint={t("cart.count", { count: totals.lineCount })}
      />

      <PosKpiTile
        label={tc("product")}
        value={String(total)}
        hint={t(POS_MATCH_MODE_LABEL_KEYS[matchMode])}
      />
    </div>
  );
}
