import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { UsersManager } from "@/components/admin/users/users-manager";
import { auth } from "@/server/auth/config";
import { canManageUsers, canViewUsers } from "@/server/users/guards";
import {
  listManagedUsers,
  listUserAuditEntries,
} from "@/server/users/service";

/**
 * Écran de gestion des utilisateurs / employés — `FCT-107`…`FCT-113`.
 *
 * ## Rendu dynamique
 *
 * La page dépend de la session (qui administre ?) et de l'état de la base
 * (quels comptes existent ?) : le rendu est donc **dynamique**.
 *
 * ## Session invalidée — `FCT-110`
 *
 * La lecture de session est faite **côté serveur** (`auth()`) : le callback
 * `jwt` de la configuration Auth.js vérifie le statut `active` du compte à
 * chaque lecture. Un compte désactivé n'a donc **plus de session** et l'écran
 * le renvoie vers la page de connexion.
 *
 * ## Rôle
 *
 * La **lecture** de la liste exige la permission `management` ; l'**écriture**
 * exige la permission `users` (`FCT-116`). L'`ADMIN` obtient donc le CRUD
 * complet ; le `MANAGER` obtient la **lecture seule** (`FCT-112`) : le
 * composant ne lui rend aucun bouton de modification, et les Server Actions
 * refusent ses appels de toute façon.
 */
export const dynamic = "force-dynamic";

/**
 * Écran de gestion des utilisateurs.
 *
 * @returns L'écran.
 */
export default async function AdminUsersPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/users");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `management` sur `/admin/*` (`FCT-105`, `FCT-116`).
  if (!canViewUsers(user.capabilities)) {
    redirect("/unauthorized");
  }

  const canManage = canManageUsers(user.capabilities);

  const [users, entries] = await Promise.all([
    listManagedUsers(),
    listUserAuditEntries(),
  ]);

  // L'horodatage est formaté **côté serveur**, dans la locale de la requête :
  // le formatage côté client provoquerait une divergence d'hydratation (le
  // fuseau du navigateur peut différer de celui du serveur).
  const formatter = await getFormatter();

  const auditEntries = entries.map((entry) => ({
    ...entry,
    createdAtLabel: formatter.dateTime(new Date(entry.createdAt), {
      dateStyle: "short",
      timeStyle: "medium",
    }),
  }));

  const t = await getTranslations("users");

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h2>
      </div>

      <UsersManager
        users={users}
        auditEntries={auditEntries}
        canManage={canManage}
      />
    </section>
  );
}
