import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { IllustratedEmptyState } from "@/components/analytics/illustrated-empty-state";
import { Button } from "@/components/ui/button";

/**
 * Page « **client introuvable** » — `D11`, et `CDC v2.32` § 4.3 (phase
 * `P10.3`).
 *
 * Un client inexistant ne donne **ni** une page vide, **ni** une erreur
 * brute : la route `/customers/<id>` rend cette page, dans la **langue de
 * l'interface** (`I18N-03`).
 *
 * ## L'état vide est **illustré** (`P10.3`)
 *
 * La page ne rend pas un texte nu : elle porte l'**état vide illustré** (SVG
 * inline, palette de marque), le motif de l'absence et l'action qui ramène
 * à l'écran utile — le carnet.
 *
 * Le titre est **porté deux fois** : par le titre de niveau 2 (réservé aux
 * lecteurs d'écran, pour la structure du document) et par l'illustration
 * elle-même. L'écran reste ainsi court, sans répéter visuellement le même
 * message.
 *
 * Le lien de retour ramène au carnet `/customers`, qui reste l'écran
 * d'entrée du module clients.
 */
export default async function CustomerHistoryNotFound() {
  const t = await getTranslations("customers");

  return (
    <section className="flex flex-col gap-6">
      <h2 className="sr-only">{t("history.notFound.title")}</h2>

      <IllustratedEmptyState
        variant="search"
        title={t("history.notFound.title")}
        description={t("history.notFound.description")}
        action={
          <Button variant="outline" asChild>
            <Link href="/customers">{t("history.back")}</Link>
          </Button>
        }
      />
    </section>
  );
}
