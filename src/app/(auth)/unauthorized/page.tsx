import { ShieldAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROLE_LABEL_KEYS } from "@/lib/auth-messages";
import { auth } from "@/server/auth/config";

import { SignOutButton } from "./sign-out-button";

/**
 * Page « accès refusé » (403) — `FCT-105`, `SEC-05`.
 *
 * Le middleware sert cette page — avec un statut HTTP **403** — lorsqu'un
 * utilisateur authentifié tente d'accéder à une route réservée à un autre
 * rôle (`/admin/*`, `/analytics`, `/inventory`, `/suppliers` pour un
 * `CASHIER`).
 *
 * La page est **publique** pour le middleware : sans cela, la réponse 403
 * déclencherait une nouvelle redirection vers `/login` (boucle). Elle propose
 * la déconnexion, afin que l'utilisateur puisse se reconnecter avec un compte
 * mieux autorisé.
 */
export const dynamic = "force-dynamic";

/**
 * Page d'accès refusé.
 *
 * @returns L'écran 403.
 */
export default async function UnauthorizedPage() {
  const t = await getTranslations();
  const tErrors = await getTranslations("errors");

  const session = await auth();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldAlert aria-hidden="true" className="size-5 text-destructive-text" />
          {t("auth.unauthorizedTitle")}
        </CardTitle>
        <CardDescription>{tErrors("forbidden")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {session?.user ? (
          <p className="text-sm text-muted-foreground">
            {t("auth.unauthorizedHint", {
              role: t(ROLE_LABEL_KEYS[session.user.role]),
            })}
          </p>
        ) : null}
        <SignOutButton />
      </CardContent>
    </Card>
  );
}
