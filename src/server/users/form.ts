import type { RawUserInput } from "./validation";

/**
 * Lecture des formulaires de gestion des comptes — `FCT-107`.
 *
 * Module **pur** (aucune directive `"use server"`) : il est donc importable
 * par les Server Actions sans contraindre la forme de leurs exports (un
 * fichier `"use server"` ne peut exporter que des fonctions asynchrones).
 *
 * Les valeurs lues sont **brutes** : leur validation est faite par
 * `validateUserProfile()` et par le service, **côté serveur**.
 */

/**
 * Lit une valeur textuelle d'un `FormData`.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide si le champ est absent.
 */
export function readFormValue(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Lit les données de profil d'un formulaire de compte.
 *
 * @param formData Données du formulaire.
 * @returns La saisie brute (nom, e-mail, téléphone, rôle, langue, PIN, mot de
 *          passe).
 */
export function readUserForm(formData: FormData): RawUserInput {
  return {
    name: readFormValue(formData, "name"),
    email: readFormValue(formData, "email"),
    phone: readFormValue(formData, "phone"),
    role: readFormValue(formData, "role"),
    language: readFormValue(formData, "language"),
    pin: readFormValue(formData, "pin"),
    password: readFormValue(formData, "password"),
  };
}

/**
 * Lit l'identifiant du compte visé par une action.
 *
 * @param formData Données du formulaire.
 * @returns L'identifiant du compte, ou une chaîne vide si le champ est absent.
 */
export function readTargetId(formData: FormData): string {
  return readFormValue(formData, "targetId").trim();
}
