import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { auth } from "@/server/auth/config";
import { sanitizeCallbackUrl } from "@/server/auth/credentials";

import { SwitchCashierForm } from "./switch-cashier-form";

/**
 * Écran « changer de caissier » — `FCT-103`.
 *
 * ## Bascule rapide (≤ 2 s)
 *
 * L'écran ne demande qu'un code PIN : la saisie se fait sur le pavé tactile
 * géant, la Server Action ré-authentifie le caissier et **ré-émet la
 * session** pour le nouvel utilisateur. Aucun shift n'est lu, modifié ni
 * clôturé : la session de caisse reste ouverte.
 *
 * L'écran est protégé par le middleware : il exige une session authentifiée
 * (c'est une action « dans le shell »).
 *
 * @see `src/server/auth/actions.ts` — `switchCashierAction`.
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de l'écran de bascule.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface SwitchCashierPageProps {
  readonly searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}

/**
 * Extrait la première valeur d'un paramètre de requête.
 *
 * @param value Valeur brute du paramètre.
 * @returns La valeur, ou `null` si le paramètre est absent.
 */
function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return null;
}

/**
 * Page « changer de caissier ».
 *
 * @param props Paramètres de requête.
 * @returns L'écran de bascule.
 */
export default async function SwitchCashierPage({
  searchParams,
}: SwitchCashierPageProps) {
  const t = await getTranslations("auth");
  const session = await auth();

  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(firstValue(params.callbackUrl));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("switchCashierTitle")}</CardTitle>
        <CardDescription>{t("switchCashierHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {session?.user ? (
          <p className="text-sm text-muted-foreground">
            {t("signedInAs", { role: session.user.role })}
          </p>
        ) : null}
        <SwitchCashierForm callbackUrl={callbackUrl} />
      </CardContent>
    </Card>
  );
}
