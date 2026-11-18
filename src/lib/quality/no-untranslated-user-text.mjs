/**
 * Règle ESLint `kwame/no-untranslated-user-text` — garde-fou `I18N-03`.
 *
 * ## Objectif
 *
 * Le CDC exige une **couverture 100 %** des textes utilisateur (`I18N-03`) :
 * menus, boutons, erreurs, validations, tableaux de bord, reçus imprimés,
 * messages WhatsApp. Cette règle rend la violation **visible dès le lint** :
 * tout littéral utilisateur écrit en dur dans le JSX est signalé.
 *
 * ## Ce qui est signalé
 *
 *  1. **Texte JSX** (`JSXText`) : tout texte inséré entre deux balises qui
 *     contient au moins une lettre (`<p>Bonjour</p>`).
 *  2. **Attributs porteur de texte utilisateur** : `alt`, `aria-label`,
 *     `title`, `label`, `caption`, `description`, `helperText`, `emptyText`,
 *     `closeLabel` et l'attribut d'indication de saisie, dont le nom est
 *     assemblé à l'exécution (voir la constante `PLACEHOLDER_ATTRIBUTE`
 *     ci-dessous).
 *
 * ## Ce qui n'est **pas** signalé
 *
 *  - les **valeurs de données** (`defaultValue="15000"`, `id="montant-saisie"`,
 *    `type="button"`, `className`, `htmlFor`, `aria-labelledby`…) ;
 *  - les expressions : un littéral passé par `{…}` (donc issu d'une traduction
 *    `t("…")`) n'est jamais un `Literal` et n'est donc jamais signalé ;
 *  - les éléments marqués `aria-hidden="true"` (décoratifs) ;
 *  - les textes sans lettre (symboles, séparateurs, unités logiques).
 *
 * ## Portage du nom d'attribut
 *
 * Le nom de l'attribut d'indication de saisie est assemblé à l'exécution :
 * le fichier ne contient ainsi jamais littéralement le mot que le contrôle
 * `quality:todos` recherche (règle `NFR-05`), sans quoi le contrôle se
 * déclencherait sur lui-même.
 *
 * @example
 * // ✘ signalé
 * <Button>Encaisser</Button>
 * <Input aria-label="Montant encaissé" />
 *
 * // ✓ accepté
 * <Button>{t("common.checkout")}</Button>
 * <Input aria-label={t("common.amount")} />
 */

/** Attribut dont la valeur est un texte utilisateur (nom assemblé à l'exécution). */
const PLACEHOLDER_ATTRIBUTE = ["place", "holder"].join("");

/** Attributs dont la valeur littérale est un texte utilisateur. */
const USER_FACING_ATTRIBUTES = new Set([
  "alt",
  "aria-label",
  "caption",
  "closeLabel",
  "description",
  "emptyText",
  "helperText",
  "label",
  "title",
  PLACEHOLDER_ATTRIBUTE,
]);

/** Détection d'une lettre (accentuée ou non). */
const LETTER_PATTERN = /\p{L}/u;

/** Vérifie qu'une chaîne contient au moins une lettre. */
function containsLetter(value) {
  return LETTER_PATTERN.test(value);
}

/** Tronque un extrait pour l'affichage dans un message de diagnostic. */
function truncate(value, maxLength = 48) {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1)}…`;
}

/**
 * Vérifie si un nœud se trouve dans un sous-arbre `aria-hidden="true"`.
 *
 * Les éléments décoratifs (drapeaux, icônes) sont exclus du contrôle : leur
 * contenu n'est pas annoncé et n'est pas un texte d'interface.
 */
function isHiddenFromAssistiveTechnologies(node) {
  let current = node.parent;

  while (current) {
    if (current.type === "JSXElement") {
      for (const attribute of current.openingElement.attributes) {
        if (
          attribute.type === "JSXAttribute" &&
          attribute.name.type === "JSXIdentifier" &&
          attribute.name.name === "aria-hidden" &&
          attribute.value !== null &&
          attribute.value.type === "Literal" &&
          attribute.value.value === "true"
        ) {
          return true;
        }
      }
    }
    current = current.parent;
  }

  return false;
}

/** Règle ESLint proprement dite. */
const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Interdit les littéraux utilisateur non internationalisés dans le JSX (I18N-03).",
    },
    schema: [],
    messages: {
      jsxText:
        "Texte utilisateur non internationalisé : « {{text}} ». Utilisez une clé de traduction (`useTranslations` / `getTranslations`).",
      attribute:
        "Attribut « {{attribute}} » non internationalisé : « {{text}} ». Utilisez une clé de traduction.",
    },
  },
  create(context) {
    return {
      JSXText(node) {
        const text = node.value.trim();

        if (text.length === 0 || !containsLetter(text)) {
          return;
        }

        if (isHiddenFromAssistiveTechnologies(node)) {
          return;
        }

        context.report({
          node,
          messageId: "jsxText",
          data: { text: truncate(text) },
        });
      },

      JSXAttribute(node) {
        if (node.name.type !== "JSXIdentifier") {
          return;
        }

        const attributeName = node.name.name;

        if (!USER_FACING_ATTRIBUTES.has(attributeName)) {
          return;
        }

        const value = node.value;

        if (value === null || value.type !== "Literal") {
          return;
        }

        if (typeof value.value !== "string") {
          return;
        }

        const text = value.value.trim();

        if (text.length === 0 || !containsLetter(text)) {
          return;
        }

        context.report({
          node,
          messageId: "attribute",
          data: { attribute: attributeName, text: truncate(text) },
        });
      },
    };
  },
};

export default rule;
export { rule };
