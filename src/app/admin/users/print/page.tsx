import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/ui/print-button";
import { PrintSheet } from "@/components/ui/print-sheet";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import {
  USER_LANGUAGE_LABEL_KEYS,
  USER_ROLE_LABEL_KEYS,
} from "@/lib/user-messages";
import { auth } from "@/server/auth/config";
import { listManagedUsers } from "@/server/users/service";

/**
 * Vue d'**impression** de la liste des comptes — `FCT-120`, décisions `D1` à
 * `D3` de l'architecte.
 *
 * ## Le PDF passe par la **voie d'impression du navigateur** (`D1`)
 *
 * La page affiche la liste des comptes **mise en page pour l'impression**, et
 * le bouton « Imprimer / Enregistrer en PDF » appelle `window.print()`. Aucun
 * générateur PDF côté serveur, aucune police embarquée, aucune dépendance
 * supplémentaire : le fichier produit par le navigateur porte donc les
 * accents français sans aucun risque d'encodage.
 *
 * ## La permission est **revérifiée** (`FCT-116`, `SEC-05`)
 *
 * La route `/admin/users/print` est sous le préfixe `/admin/*`, déjà
 * rattaché à la permission `management` par le middleware (`FCT-105`) : le
 * contrôle ci-dessous est une **défense en profondeur**. Il exige la
 * permission **`users`** — le même niveau que l'export CSV de la liste
 * (`FCT-120`) : sortir la liste complète des comptes de l'application est un
 * geste d'administration.
 *
 * ## La page est **purement lectrice** (`D5`)
 *
 * Elle ne fait que lire : aucune écriture, aucun audit, aucun log. Elle
 * exporte **aucun** secret — ni PIN, ni hachage de mot de passe (`NFR-04`).
 *
 * ## La feuille est **noir sur blanc** (`D2`)
 *
 * La feuille porte la classe `print-sheet` et **sa propre** règle
 * d'impression : le Mode ENEO est un OLED noir, et un texte clair sur papier
 * blanc serait illisible (`UI-09`, `CTX-01`).
 */
export const dynamic = "force-dynamic";

/**
 * Vue d'impression de la liste des comptes.
 *
 * @returns La vue d'impression.
 */
export default async function AdminUsersPrintPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/users/print");
  }

  if (!user.capabilities.includes("users")) {
    redirect("/unauthorized");
  }

  const users = await listManagedUsers();
  const t = await getTranslations("users");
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

        <p className="type-caption text-muted-foreground">
          {t("print.count", { count: users.length })}
        </p>
      </div>

      <table className="w-full border-collapse">
        <caption className="sr-only">{t("print.title")}</caption>

        <thead>
          <tr className="border-b border-border-subtle text-left">
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.name")}
            </th>
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.email")}
            </th>
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.phone")}
            </th>
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.role")}
            </th>
            <th scope="col" className="py-2 pr-3 type-label text-muted-foreground">
              {t("columns.language")}
            </th>
            <th scope="col" className="py-2 type-label text-muted-foreground">
              {t("columns.status")}
            </th>
          </tr>
        </thead>

        <tbody>
          {users.map((managedUser) => (
            <tr key={managedUser.id} className="border-b border-border-subtle">
              <th
                scope="row"
                className="py-2 pr-3 text-left type-body font-medium"
              >
                {managedUser.name}
              </th>
              <td className="py-2 pr-3 type-body">
                {managedUser.email ?? t("notProvided")}
              </td>
              <td className="py-2 pr-3 type-body">
                {managedUser.phone ?? t("notProvided")}
              </td>
              <td className="py-2 pr-3 type-body">
                {t(USER_ROLE_LABEL_KEYS[managedUser.role])}
              </td>
              <td className="py-2 pr-3 type-body">
                {t(USER_LANGUAGE_LABEL_KEYS[managedUser.language])}
              </td>
              <td className="py-2 type-body">
                {t(managedUser.active ? "statuses.active" : "statuses.inactive")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </PrintSheet>
  );
}
