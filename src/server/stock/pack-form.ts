/**
 * Lecture du formulaire de décomposition carton → détail — `RG-002`.
 *
 * Module **pur** (aucune directive `"use server"`) : il est donc importable
 * par les Server Actions sans contraindre la forme de leurs exports (un
 * fichier `"use server"` ne peut exporter que des fonctions asynchrones).
 *
 * Les valeurs lues sont **brutes** : leur validation est faite côté serveur,
 * dans la Server Action et le service.
 */

/**
 * Saisie brute du formulaire de décomposition.
 */
export interface RawPackForm {
  /** Identifiant du carton parent visé. */
  readonly parentId: string;
  /** Nombre de cartons à décomposer (brut). */
  readonly packCount: string;
  /** Motif lisible portée par les mouvements (brut). */
  readonly reason: string;
}

/**
 * Lit une valeur textuelle d'un `FormData`.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide si le champ est absent.
 */
function readFormValue(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Lit les données du formulaire de décomposition.
 *
 * @param formData Données du formulaire.
 * @returns La saisie brute.
 */
export function readPackForm(formData: FormData): RawPackForm {
  return {
    parentId: readFormValue(formData, "targetId").trim(),
    packCount: readFormValue(formData, "packCount").trim(),
    reason: readFormValue(formData, "reason").trim(),
  };
}

/**
 * Valide le nombre de cartons à décomposer.
 *
 * La valeur doit être un **entier positif** : une valeur fractionnaire ou
 * négative serait refusée avant toute écriture.
 *
 * @param raw Valeur brute du champ.
 * @returns Le nombre de cartons, ou `null` si la valeur est invalide.
 */
export function parsePackCount(raw: string): number | null {
  if (raw.length === 0) {
    return null;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < 1 || value > 1000) {
    return null;
  }

  return value;
}
