import { getTranslations } from "next-intl/server";

import { getCurrentRegisterForCashier } from "@/server/cash/shifts";

/**
 * Badge de la **caisse courante** du caissier — `FCT-201`, `AD-16`.
 *
 * ## Le caissier sait **où** il encaisse
 *
 * Le poste de travail est **mobile** : un caissier encaisse sur une caisse
 * et peut en changer. L'en-tête de l'application affiche donc en permanence
 * la caisse sur laquelle il encaisse — sur **tous** les écrans, pas
 * seulement sur l'écran de caisse. Sans cette information, un caissier
 * qui change de poste ne sait plus sur quelle caisse il encaisse.
 *
 * ## L'identifiant du caissier **est reçu**, pas résolu
 *
 * Le badge ne **relit** pas la session : il **reçoit** l'identifiant du
 * caissier connecté en **prop**. La session a déjà été résolue, une seule
 * fois, par la charpente (`src/app/layout.tsx`) — la relire ici
 * (`resolveActor()`) était une **seconde** résolution de session pour un
 * simple libellé, et une lecture de base **inutilement** coûteuse à chaque
 * rendu de l'application.
 *
 * ## Le silence est le bon état
 *
 * Si le caissier **n'a aucun** shift ouvert, le badge **n'affiche rien** :
 * « aucune caisse » n'est pas une information, c'est un bruit. Le caissier
 * voit alors l'avertissement de l'écran `/pos` et l'action « Gérer la
 * caisse ».
 *
 * ## C'est une lecture **légère**
 *
 * Le badge est rendu **à chaque** affichage de l'application : la lecture
 * porte donc sur **deux champs** seulement — l'identifiant et le nom de la
 * caisse. Aucun montant, aucun mouvement, aucune vente n'est chargé : le
 * fond de caisse et le solde ne sont pas exposés par l'en-tête (`RG-021`).
 *
 * ## Ce n'est **pas** une cible tactile
 *
 * Le badge est du **texte**, pas un bouton : il ne crée aucune cible
 * interactive, et donc aucune cible tactile de moins de 48 px (`NFR-07`).
 */

/** Propriétés du {@link CurrentRegisterBadge}. */
export interface CurrentRegisterBadgeProps {
  /** Identifiant du caissier connecté. */
  readonly cashierId: string;
}

/**
 * Badge de la caisse courante du caissier connecté.
 *
 * @param props Propriétés du badge.
 * @returns Le badge, ou `null` si le caissier n'a aucun shift ouvert.
 */
export async function CurrentRegisterBadge({ cashierId }: CurrentRegisterBadgeProps) {
  const current = await getCurrentRegisterForCashier(cashierId);

  if (current === null) {
    return null;
  }

  const t = await getTranslations("common");

  return (
    <span className="rounded-control border border-border-subtle bg-surface-2 px-3 py-1.5 type-body text-foreground">
      {t("currentRegister", { name: current.registerName })}
    </span>
  );
}
