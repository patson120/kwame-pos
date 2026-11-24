import type { RawShopSettingsInput } from "@/lib/settings-types";

/**
 * Lecture du **formulaire de paramètres** — `FCT-702`.
 *
 * Module **pur** (aucune directive `"use server"`) : il est importable par
 * les Server Actions sans contraindre la forme de leurs exports.
 *
 * Les valeurs lues sont **brutes** : leur validation est faite par
 * `validateShopSettings()` et par le service, **côté serveur**.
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
 * Lit la saisie des paramètres de la boutique.
 *
 * @param formData Données du formulaire.
 * @returns La saisie brute (nom, quartier, téléphone, valeur du point).
 */
export function readShopSettingsForm(
  formData: FormData,
): RawShopSettingsInput {
  return {
    shopName: readFormValue(formData, "shopName"),
    shopArea: readFormValue(formData, "shopArea"),
    shopPhone: readFormValue(formData, "shopPhone"),
    loyaltyPointValue: readFormValue(formData, "loyaltyPointValue"),
  };
}
