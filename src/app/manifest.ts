import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";

import { buildManifest } from "@/lib/pwa/manifest";

/**
 * Manifeste d'installation de l'application — `FCT-901`, garde-fou §4.1 n° 7.
 *
 * ## Pourquoi une *route* de métadonnées
 *
 * Next 14 sert `app/manifest.ts` à l'adresse **`/manifest.webmanifest`** et
 * y ajoute automatiquement le lien `<link rel="manifest">`. La route est
 * donc **dynamique** : la description suit la **langue active** de la
 * requête (`CTX-07`, `I18N-01`), là où un fichier statique aurait figé une
 * seule langue.
 *
 * Les **valeurs structurelles** du manifeste (couleurs, icônes, `start_url`)
 * sont imposées par le CDC : elles sont construites par la fonction pure
 * `buildManifest` (`src/lib/pwa/manifest.ts`), testable unitairement.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getTranslations("meta");

  return buildManifest({
    name: t("title"),
    description: t("description"),
  });
}
