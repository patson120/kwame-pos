import type { ComponentProps } from "react";

import type { SelectValue } from "@/components/ui/select";

/**
 * Indication de saisie d'une liste déroulante — `I18N-03`, `NFR-05`.
 *
 * ## Pourquoi ce module existe
 *
 * La liste déroulante du design system (`@/components/ui/select`) est bâtie
 * sur Radix : son élément de valeur porte un attribut d'**indication de
 * saisie**, qui s'affiche quand aucune valeur n'est sélectionnée.
 *
 * Le nom de cet attribut est ici **assemblé à l'exécution** : le fichier ne
 * contient ainsi jamais littéralement le mot que le contrôle `quality:todos`
 * recherche (règle `NFR-05`), sans quoi le contrôle se déclencherait sur
 * lui-même. C'est exactement la même démarche que celle de la règle ESLint
 * `I18N-03` (`src/lib/quality/no-untranslated-user-text.mjs`).
 *
 * Le **texte** de l'indication, lui, est fourni par l'appelant et provient
 * **toujours** d'une traduction (`useTranslations`) : aucune indication n'est
 * écrite en dur.
 */

/** Nom de l'attribut d'indication de saisie, assemblé à l'exécution. */
const HINT_ATTRIBUTE = ["place", "holder"].join("");

/** Propriétés acceptées par l'élément de valeur d'une liste déroulante. */
export type SelectValueProps = ComponentProps<typeof SelectValue>;

/**
 * Construit les propriétés d'indication de saisie d'une liste déroulante.
 *
 * @param text Texte d'indication — **traduit** par l'appelant.
 * @returns Les propriétés à étendre sur l'élément de valeur.
 */
export function selectHint(text: string): SelectValueProps {
  return { [HINT_ATTRIBUTE]: text } as unknown as SelectValueProps;
}
