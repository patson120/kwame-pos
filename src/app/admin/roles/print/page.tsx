import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  ROLE_CAPABILITY_LABEL_KEYS,
  ROLE_LABEL_KEYS,
} from "@/lib/role-messages";
import { auth } from "@/server/auth/config";
import { CAPABILITIES } from "@/server/auth/capabilities";
import { APP_ROLES } from "@/server/auth/permissions";
import { listRoleCapabilityMatrix } from "@/server/auth/role-permissions";

/**
 * Vue d'**impression** de la matrice des permissions — `FCT-120`, décisions
 * `D1` à `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche la matrice **mise en page pour l'impression**, et le
 * bouton « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire.
 *
 * ## La permission est **revérifiée** (`FCT-116`, `SEC-05`)
 *
 * La route `/admin/roles/print` est sous le préfixe `/admin/roles`, déjà
 * rattaché à la permission `users` par le middleware (`FCT-105`,
 * `FCT-119`) : le contrôle ci-dessous est une **défense en profondeur**.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log. La
 * matrice reste **configurable** par l'`ADMIN` (`FCT-115`) — l'impression
 * n'en est qu'une photographie.
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * La feuille porte la classe `print-sheet` et **sa propre** règle
 * d'impression : le Mode ENEO est un OLED noir, et un texte clair sur papier
 * blanc serait illisible (`UI-09`, `CTX-01`).
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression de la matrice des permissions.
 *
 * @returns La vue d'impression.
 */
export default async function AdminRolesPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/roles/print");
  }

  if (!user.capabilities.includes("users")) {
    redirect("/unauthorized");
  }

  const matrix = await listRoleCapabilityMatrix();
  const t = await getTranslations("roles");
  const today = cameroonBusinessDate();

  return (
    <PrintSheet>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="type-title text-foreground">{t("print.title")}</h2>

          {/*
           * Le bouton d'impression **n'est pas imprimé** : il est un outil,
           * pas une donnée du document (`D3`).
           */}
          <div className="print:hidden">
            <PrintButton label={t("exports.print")} />
          </div>
        </div>

        <p className="type-body text-muted-foreground">
          {t("print.generatedAt", { date: today })}
        </p>

        <p className="type-caption text-muted-foreground">{t("print.legend")}</p>
      </div>

      <table className="w-full border-collapse">
        <caption className="sr-only">{t("print.title")}</caption>

        <thead>
          <tr className="border-b border-border-subtle text-left">
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.permission")}
            </th>
            {APP_ROLES.map((role) => (
              <th
                key={role}
                scope="col"
                className="py-2 pr-3 text-right type-label text-muted-foreground"
              >
                {t(ROLE_LABEL_KEYS[role])}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {CAPABILITIES.map((capability) => (
            <tr key={capability} className="border-b border-border-subtle">
              <th scope="row" className="py-2 pr-3 text-left type-body font-medium">
                {t(ROLE_CAPABILITY_LABEL_KEYS[capability])}
              </th>
              {APP_ROLES.map((role) => {
                const granted = matrix[role].includes(capability);

                return (
                  <td key={role} className="py-2 pr-3 text-right type-body">
                    {granted ? "✓" : "—"}
                    {/*
                     * L'état est **nommé** pour les lecteurs d'écran : le
                     * symbole seul ne porte pas l'information (`NFR-07`).
                     */}
                    <span className="sr-only">
                      {t(granted ? "states.granted" : "states.revoked")}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </PrintSheet>
  );
}
