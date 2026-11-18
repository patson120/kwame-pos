import bcrypt from "bcryptjs";

import { MIN_PASSWORD_LENGTH } from "./credentials";

/**
 * Politique et vérification des mots de passe — `FCT-102`, `NFR-04`.
 *
 * ## Politique minimale
 *
 * Un mot de passe doit compter **au moins 8 caractères**. La politique est
 * exposée dans l'interface (indice sous le champ de saisie) et vérifiée à la
 * saisie ; l'échec de connexion reste néanmoins **générique** (« identifiants
 * invalides ») afin de ne jamais révéler si l'adresse e-mail existe ou si le
 * mot de passe est le mauvais.
 *
 * ## Hachage
 *
 * Les mots de passe ne sont **jamais** stockés en clair : `User.passwordHash`
 * ne contient que le hachage **bcrypt** (coût 10, identique à celui du
 * seed). La comparaison se fait par `bcrypt.compare`, qui est à temps
 * constant — elle ne révèle pas par sa durée combien de caractères ont été
 * devinés.
 *
 * La **création** d'un mot de passe (hachage) est réalisée par le seed
 * (`prisma/seed.ts`, §14.2 du CDC) : aucun écran de gestion des utilisateurs
 * n'est prévu par le CDC, ce sous-lot ne livre donc que la vérification.
 */

export { MIN_PASSWORD_LENGTH };


/** Coût bcrypt utilisé pour le hachage (identique au seed). */
export const BCRYPT_COST = 10;

/**
 * Compare un mot de passe saisi à un hachage bcrypt.
 *
 * @param plain Mot de passe saisi en clair.
 * @param hash Hachage bcrypt stocké en base.
 * @returns `true` si le mot de passe correspond au hachage.
 */
export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
