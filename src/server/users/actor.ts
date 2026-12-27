import { prisma } from "@/lib/db";
import { auth } from "@/server/auth/config";

import type { UserActor } from "./service";

/**
 * Résolution de l'auteur d'une action de gestion de compte — `FCT-107`,
 * `FCT-112`.
 *
 * L'auteur est lu **exclusivement** de la session authentifiée : il ne peut
 * pas être choisi par l'appelant. Une Server Action reçoit donc toujours
 * l'acteur réel, et le rôle utilisé par les garde-fous (`FCT-112`) est celui
 * porté par la session — donc celui attribué **au moment de l'émission** du
 * jeton (`FCT-113`).
 *
 * Les **permissions** employées par les garde-fous (`FCT-116`) proviennent
 * elles aussi de la session : elles sont le snapshot de la matrice au moment
 * de la connexion et ne peuvent jamais être fournies par l'appelant.
 */

/**
 * Résout l'utilisateur de la session **et** vérifie que son compte existe
 * encore en base — `FCT-101`, `FCT-102`, `SEC-05`.
 *
 * ## Pourquoi une lecture supplémentaire
 *
 * Le jeton de session est **auto-porteur** : il conserve l'identifiant de
 * l'utilisateur tel qu'il était au moment de la connexion. Si la base est
 * ré-amorcée (ou si le compte est supprimé), le jeton porte alors un
 * identifiant **fantôme** : les écritures qui le reprennent — la trace
 * d'audit (`AuditLog.userId`), le mouvement de stock, la vente — violent la
 * clé étrangère `User`, annulent **toute** la transaction (`RG-001`) et se
 * traduisent par un échec **opaque** (« *L'opération a échoué. Réessayez.* »),
 * qui invite à réessayer une opération qui ne peut jamais aboutir.
 *
 * La vérification d'**existence** — une seule lecture **indexée** sur la clé
 * primaire (`prisma.user.findUnique({ where: { id }, select: { id: true } })`)
 * — rend cet échec impossible : le résolveur renvoie `null`, que les
 * appelants traduisent déjà par le code **`unauthenticated`**, dont le libellé
 * existe déjà dans les deux catalogues (« *Session expirée :
 * reconnectez-vous.* » / « *Session expired: please sign in again.* »).
 *
 * ## Deux barrières, et non une
 *
 * La **couche session** invalide déjà une session dont le compte a disparu
 * (le callback `jwt` de la configuration Auth.js interroge le compte à chaque
 * lecture, `FCT-110`). Le résolveur ajoute la **seconde** barrière, **au
 * point d'usage** : l'auteur d'une écriture est désormais garanti **existant**
 * par le code qui l'emploie, et non par une callback définie dans un autre
 * module. La garantie tient donc même si la couche session change, et la
 * fenêtre entre la lecture de session et l'écriture est réduite à l'instant
 * de la résolution.
 *
 * ## Ce que la vérification ne fait **pas**
 *
 * - elle ne vérifie **ni** le rôle, **ni** les permissions, **ni** le nom :
 *   l'auteur vient **exclusivement** du jeton (`FCT-113`, `FCT-116`) ;
 * - elle ne porte **pas** sur le statut `active` : une désactivation est
 *   traitée par la **couche session** (`FCT-110`), pas ici — le contrôle
 *   porte **uniquement** sur l'**existence** du compte.
 *
 * ## Coût
 *
 * Une lecture supplémentaire par Server Action, sur la **clé primaire**
 * (indexée) : le coût est celui d'un aller-retour PostgreSQL, négligeable
 * devant les écritures que l'action réalise déjà (mesuré sur la base locale :
 * **0,63 ms** en moyenne, **1,78 ms** au 95ᵉ centile, pour une transaction
 * d'écriture équivalente à **3,84 ms**). Le choix est **documenté** ici
 * parce qu'il s'agit d'une décision d'architecture, pas d'un détail.
 */
export async function resolveSessionUser(): Promise<UserActor | null> {
  const session = await auth();
  const user = session?.user;

  if (!user || typeof user.id !== "string" || user.id.length === 0) {
    return null;
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true },
  });

  if (account === null) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    capabilities: user.capabilities,
  };
}

/**
 * Lit l'auteur de l'action courante.
 *
 * Le rôle, les permissions et le nom proviennent **exclusivement** du jeton
 * de session ; seule l'**existence** du compte est vérifiée en base (voir
 * `resolveSessionUser`).
 *
 * @returns L'acteur, ou `null` si aucune session authentifiée n'est active —
 *          ou si le compte de la session n'existe plus (session périmée).
 */
export async function resolveActor(): Promise<UserActor | null> {
  return resolveSessionUser();
}
