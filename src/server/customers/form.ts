import type { RawCustomerInput } from "./validation";
import type { RawDebtRefundInput } from "./debt-refund-service";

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

/**
 * Lit la saisie d'un **remboursement de dette** depuis un formulaire.
 *
 * Les valeurs lues sont **brutes** : le serveur relit la dette, recalcule le
 * solde restant dû et **borne** le montant (`D2`, `D7`). Aucun montant
 * d'affichage n'est accepté comme vérité.
 *
 * @param formData Données du formulaire de remboursement.
 * @returns La saisie brute (dette, montant, mode, référence).
 */
export function readDebtRefundForm(formData: FormData): RawDebtRefundInput {
  return {
    debtId: readFormValue(formData, "debtId").trim(),
    amount: readFormValue(formData, "amount"),
    method: readFormValue(formData, "method"),
    reference: readFormValue(formData, "reference"),
  };
}
