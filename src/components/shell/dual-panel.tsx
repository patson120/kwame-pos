import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

/**
 * Charpente **dual-panel** du shell — `UI-08`.
 *
 * ## Deux panneaux, pas deux pages
 *
 * Sur tablette et desktop (≥ 1024 px), le contenu de l'application est
 * organisé en **deux panneaux** :
 *
 *  - le **panneau principal**, qui accueille l'écran métier (catalogue et
 *    panier pour la caisse) ;
 *  - le **panneau latéral**, qui accueille le contexte de poste (identité du
 *    caissier connecté).
 *
 * Le **contenu** des panneaux de la caisse (grille produits, panier) est
 * livré par la phase 3 (`P3.1`) : le shell ne fournit ici que la
 * **structure** responsive et les libellés accessibles des deux régions.
 *
 * ## Plans de surfaces (`CDC v2.32` § 4.3)
 *
 * Les deux panneaux reposent sur le **plan 0** (le fond de l'application) :
 * les surfaces qu'ils contiennent — cartes, panneaux de session — portent
 * elles-mêmes leur plan (`surface-1`) et leur bordure de 1 px. Aucun panneau
 * ne porte d'ombre : l'ombre ne sert qu'aux surfaces **hors plan** (dialogue,
 * feuille basse).
 *
 * ## Accessibilité
 *
 * Chaque région porte un libellé accessible (`aria-label`) : un lecteur
 * d'écran annonce « Contenu principal » puis « Panneau latéral », et non
 * deux zones anonymes.
 */
export interface DualPanelProps {
  /** Contenu du panneau principal. */
  readonly main: ReactNode;
  /** Contenu du panneau latéral. */
  readonly side: ReactNode;
}

/**
 * Charpente dual-panel du shell.
 *
 * @param props Contenu des deux panneaux.
 * @returns La charpente.
 */
export async function DualPanel({ main, side }: DualPanelProps) {
  const t = await getTranslations("shell");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section
        aria-label={t("mainPanel")}
        className="min-w-0 flex-1"
      >
        {main}
      </section>
      <aside
        aria-label={t("sidePanel")}
        className="hidden lg:block"
      >
        {side}
      </aside>
    </div>
  );
}
