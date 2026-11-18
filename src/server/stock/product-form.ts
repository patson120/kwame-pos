import type { RawProductInput } from "./product-validation";

/**
 * Lecture des formulaires produit — `FCT-502`.
 *
 * Module **pur** (aucune directive `"use server"`) : il est donc importable
 * par les Server Actions sans contraindre la forme de leurs exports (un
 * fichier `"use server"` ne peut exporter que des fonctions asynchrones).
 *
 * Les valeurs lues sont **brutes** : leur validation est faite par
 * `validateProductInput()` et par le service, **côté serveur**.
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
 * Lit une case à cocher d'un `FormData`.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns `true` si la case est cochée.
 */
export function readFormCheckbox(formData: FormData, name: string): boolean {
  const value = formData.get(name);

  return value === "on" || value === "true" || value === "1";
}

/**
 * Lit les données d'un formulaire produit.
 *
 * @param formData Données du formulaire.
 * @returns La saisie brute (nom, code-barres, catégorie, unité, prix, seuils,
 *          visuel, pack).
 */
export function readProductForm(formData: FormData): RawProductInput {
  return {
    name: readFormValue(formData, "name"),
    barcode: readFormValue(formData, "barcode"),
    categoryId: readFormValue(formData, "categoryId"),
    unit: readFormValue(formData, "unit"),
    costPrice: readFormValue(formData, "costPrice"),
    sellPrice: readFormValue(formData, "sellPrice"),
    wholesalePrice: readFormValue(formData, "wholesalePrice"),
    wholesaleMinQty: readFormValue(formData, "wholesaleMinQty"),
    alertThreshold: readFormValue(formData, "alertThreshold"),
    image3dUrl: readFormValue(formData, "image3dUrl"),
    isParentPack: readFormCheckbox(formData, "isParentPack"),
    childProductId: readFormValue(formData, "childProductId"),
    packSize: readFormValue(formData, "packSize"),
  };
}

/**
 * Lit l'identifiant du produit visé par une action.
 *
 * @param formData Données du formulaire.
 * @returns L'identifiant, ou une chaîne vide si le champ est absent.
 */
export function readTargetId(formData: FormData): string {
  return readFormValue(formData, "targetId").trim();
}
