import { cookies } from "next/headers";

/**
 * Mémorisation du **dernier choix de caisse** — `FCT-201`, règle `R3` de
 * l'audit `P13.1`.
 *
 * ## Une commodité, **jamais** une contrainte
 *
 * Le cookie `KWAME_LAST_REGISTER` retient la caisse sur laquelle le caissier
 * a ouvert son dernier shift. Il **pré-sélectionne** le sélecteur de caisse
 * de l'écran d'ouverture : le caissier retrouve son poste sans le ressaisir.
 * Il ne **contraint** jamais l'ouverture — une autre caisse reste ouvrable,
 * et le refus serveur ne dépend d'aucun état d'interface (`NFR-03`).
 *
 * ## Pourquoi un cookie, et non une colonne
 *
 * La préférence est **locale au poste** : elle décrit l'usage d'un poste de
 * travail, pas une donnée de gestion. Elle n'est donc ni dans la base, ni
 * dans la session : aucun changement de schéma n'est requis, et la
 * préférence ne suit pas le caissier d'un poste à l'autre.
 *
 * ## Le cookie est **écrit côté serveur** (`next@16`)
 *
 * `cookies()` est **asynchrone** depuis la migration `next@16` (CDC `v2.30`
 * § 4.2, Règle 1). L'écriture n'est possible que depuis une Server Action
 * ou un Route Handler : elle est donc faite par `openShiftAction`, **après**
 * une ouverture **réussie**.
 *
 * Module **serveur uniquement** : il dépend de `next/headers`.
 */

/** Nom du cookie portant le dernier choix de caisse. */
const LAST_REGISTER_COOKIE_NAME = "KWAME_LAST_REGISTER";

/**
 * Durée de vie du cookie de dernier choix de caisse (un an).
 *
 * La préférence est conservée au-delà de la session : un poste de travail
 * retrouve son poste après un redémarrage, comme la langue active
 * (`I18N-02`).
 */
const LAST_REGISTER_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Lit le **dernier choix de caisse** mémorisé sur le poste.
 *
 * @returns L'identifiant de la caisse retenue, ou `null` si le poste n'a
 *          encore jamais mémorisé de choix.
 */
export async function readLastRegisterCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(LAST_REGISTER_COOKIE_NAME)?.value;

  if (value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Mémorise le **dernier choix de caisse** — appelé **après** une ouverture
 * réussie.
 *
 * Le cookie est en lecture **serveur** (`httpOnly`) : le client ne peut pas
 * le forger, et la valeur reste une **commodité** — elle ne conditionne
 * jamais une ouverture.
 *
 * @param registerId Identifiant de la caisse ouverte.
 */
export async function writeLastRegisterCookie(
  registerId: string,
): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set({
    name: LAST_REGISTER_COOKIE_NAME,
    value: registerId,
    path: "/",
    maxAge: LAST_REGISTER_COOKIE_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: true,
  });
}
