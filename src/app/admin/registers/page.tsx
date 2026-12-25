import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { RegisterAdmin } from "@/components/admin/register-admin";
import { auth } from "@/server/auth/config";
import { listRegistersForAdmin } from "@/server/cash/shifts";

/**
 * Console d'administration des **caisses** — `FCT-206`, `FCT-207`, `FCT-210`.
 *
 * ## Accès
 *
 * L'écran est réservé aux porteurs de la permission **`cashRegisters`** : le
 * **middleware** applique déjà cette règle (§16.11) — un profil sans la
 * permission reçoit une **403** (`/unauthorized`). La vérification faite ici
 * est une **défense en profondeur** : elle protège l'écran même si la règle
 * du middleware était contournée (`SEC-05`).
 *
 * ## Contenu
 *
 * La liste des caisses — nom, état, CA encaissé, nombre de shifts, dernier
 * fond déclaré — est lue en base par `listRegistersForAdmin()`. Une caisse
 * **désactivée** reste visible : elle a servi, son historique ne disparaît
 * pas (`FCT-207`).
 *
 * La page ne **calcule** rien : elle transmet la vue serveur à l'écran, qui
 * l'affiche telle quelle (`NFR-03`).
 *
 * ## Rendu dynamique
 *
 * La page dépend de la session (qui administre ?) et de l'état de la base
 * (quelles caisses existent ?) : le rendu est donc **dynamique**.
 */
export const dynamic = "force-dynamic";

/**
 * Console d'administration des caisses.
 *
 * @returns L'écran.
 */
export default async function AdminRegistersPage() {
  const session = await auth();
  const user = session?.user;

  if (!user) {
    redirect("/login?callbackUrl=/admin/registers");
  }

  // Défense en profondeur : le middleware exige déjà la permission
  // `cashRegisters` sur `/admin/registers` (`FCT-210`, §16.11).
  const canManage = user.capabilities.includes("cashRegisters");

  if (!canManage) {
    redirect("/unauthorized");
  }

  const registers = await listRegistersForAdmin();

  const t = await getTranslations("registers");

  return (
    <section className="flex flex-col gap-6">
      {/*
       * L'**en-tête collant** : le titre de l'écran et son introduction
       * restent lisibles pendant le défilement de la liste des caisses. Il
       * est **posé sur le fond** (`bg-background`) : il ne porte donc aucune
       * ombre — la séparation est portée par le filet de 1 px.
       */}
      <header className="sticky top-16 z-20 flex flex-col gap-1 border-b border-border-subtle bg-background/95 py-3 backdrop-blur">
        <h2 className="type-title text-foreground">{t("title")}</h2>
        <p className="type-body text-muted-foreground">{t("intro")}</p>
      </header>

      <RegisterAdmin registers={registers} canManage={canManage} />
    </section>
  );
}
