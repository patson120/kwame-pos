import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Page « **client introuvable** » — `D11`.
 *
 * Un client inexistant ne donne **ni** une page vide, **ni** une erreur
 * brute : la route `/customers/<id>` rend cette page, dans la **langue de
 * l'interface** (`I18N-03`).
 *
 * Le lien de retour ramène au carnet `/customers`, qui reste l'écran
 * d'entrée du module clients.
 */
export default async function CustomerHistoryNotFound() {
  const t = await getTranslations("customers");

  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-2xl font-semibold tracking-tight">
        {t("history.notFound.title")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t("history.notFound.description")}
      </p>

      <div>
        <Button variant="outline" asChild>
          <Link href="/customers">{t("history.back")}</Link>
        </Button>
      </div>
    </section>
  );
}
