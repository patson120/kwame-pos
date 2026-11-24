import type { RawCustomerInput } from "./validation";

/**
 * Lecture des **formulaires client** — `FCT-701`.
 *
 * Module **pur** (aucune directive `"use server"`) : il est donc importable
 * par les Server Actions sans contraindre la forme de leurs exports (un
 * fichier `"use server"` ne peut exporter que des fonctions asynchrones).
 *
 * Les valeurs lues sont **brutes** : leur validation est faite par
 * `validateCustomerInput()` et par le service, **côté serveur**.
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
 * Lit la saisie d'un client depuis un formulaire.
 *
 * @param formData Données du formulaire.
 * @returns La saisie brute (nom, téléphone, quartier, langue, plafond).
 */
export function readCustomerForm(formData: FormData): RawCustomerInput {
  return {
    name: readFormValue(formData, "name"),
    phone: readFormValue(formData, "phone"),
    address: readFormValue(formData, "address"),
    preferredLang: readFormValue(formData, "preferredLang"),
    creditLimit: readFormValue(formData, "creditLimit"),
  };
}

/**
 * Lit l'identifiant du client visé par une action.
 *
 * @param formData Données du formulaire.
 * @returns L'identifiant du client, ou une chaîne vide si le champ est
 *          absent.
 */
export function readTargetId(formData: FormData): string {
  return readFormValue(formData, "targetId").trim();
}
