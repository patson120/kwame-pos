import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { sanitizeCallbackUrl } from "@/server/auth/credentials";

import { LoginForm } from "./login-form";

/**
 * Écran de connexion — `FCT-101`, `FCT-102`, `I18N-01`.
 *
 * La page est un **Server Component** : elle lit l'URL de retour
 * (`?callbackUrl=…`) fournie par le middleware, l'assainit (aucune
 * redirection ouverte vers un site tiers) et la transmet au formulaire.
 *
 * Le rendu est **dynamique** : la page dépend du cookie de langue et des
 * paramètres de requête.
 *
 * ## Design system (`CDC v2.32` § 4.3)
 *
 * Le message d'erreur renvoyé par le middleware est un **bloc de texte** :
 * rayon `rounded-field` (10 px), fond `destructive-subtle`, texte
 * `destructive`, rôle `type-body`. Il reste **annoncé** (`role="alert"`).
 */
export const dynamic = "force-dynamic";

/**
 * Paramètres de requête de la page de connexion.
 *
 * `searchParams` est une **Promesse** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : la compatibilité synchrone de `next@15` est retirée.
 */
interface LoginPageProps {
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
 * Page de connexion.
 *
 * @param props Paramètres de requête.
 * @returns L'écran de connexion.
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const t = await getTranslations("auth");
  const tErrors = await getTranslations("errors");

  const params = await searchParams;
  const callbackUrl = sanitizeCallbackUrl(firstValue(params.callbackUrl));
  const hasAuthError = firstValue(params.error) !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("pinHintRange")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {hasAuthError ? (
          <p
            role="alert"
            className="rounded-field bg-destructive-subtle px-4 py-3 type-body font-medium text-destructive-text"
          >
            {tErrors("generic")}
          </p>
        ) : null}
        <LoginForm callbackUrl={callbackUrl} />
      </CardContent>
    </Card>
  );
}
