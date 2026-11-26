/**
 * **Mode ENEO Outage** — thème OLED du poste — `FCT-905`, `UI-09`, `CTX-01`,
 * `D4`, `D5`, `D6`, `D8`.
 *
 * ## Le mode est une **bascule de classe**
 *
 * Le thème OLED **existe déjà** : `src/app/globals.css` porte la classe
 * `.dark` (jetons `--brand-oled` = `#09090B`) et `tailwind.config.ts` est
 * configuré en `darkMode: ["class"]`. Le Mode ENEO Outage consiste donc
 * **uniquement** à poser — ou retirer — la classe `dark` sur `<html>` : aucun
 * design system n'est créé, aucun jeton n'est réécrit (`D4`).
 *
 * ## Le mode est **par poste**
 *
 * Le choix est **persé** dans le `localStorage` du poste : il suit le
 * téléphone, pas le compte. Deux postes de la même boutique peuvent donc
 * afficher des thèmes différents sans que rien ne soit incohérent (`D6`,
 * `D8`).
 *
 * ## Le mode ne change **rien** à la logique
 *
 * Le stock, la caisse, les prix, les règles de gestion, les permissions et
 * les écritures sont **inchangés** : le Mode ENEO Outage est une stricte
 * présentation (`D8`).
 */

/**
 * État du Mode ENEO Outage — `D4`.
 *
 * - `normal` : thème clair du poste ;
 * - `oled` : thème OLED noir `#09090B` (Mode ENEO Outage).
 */
export type EneoMode = "normal" | "oled";

/** Mode **normal** (thème clair) — `D4`. */
export const ENEO_MODE_NORMAL = "normal";

/** Mode **OLED** (thème noir `#09090B`) — `D4`, `FCT-905`. */
export const ENEO_MODE_OLED = "oled";

/**
 * Classe CSS du thème OLED — `D4`.
 *
 * Elle correspond à `darkMode: ["class"]` (`tailwind.config.ts`) et au
 * bloc `.dark` de `src/app/globals.css`.
 */
export const ENEO_DARK_CLASS = "dark";

/**
 * Attribut porté par `<html>` pour le mode ENEO — `D6`.
 *
 * Il rend l'état **observable** (inspection, tests, preuve d'exécution) sans
 * dépendre du style calculé.
 */
export const ENEO_MODE_ATTRIBUTE = "data-eneo-mode";

/**
 * Clé de persistance du mode ENEO — `D6`.
 *
 * La clé est **versionnée** : un changement de format du preference ne peut
 * donc pas être confondu avec une valeur d'un format antérieur, et la valeur
 * illisible est simplement ignorée (le poste démarre en thème clair).
 */
export const ENEO_MODE_STORAGE_KEY = "kwame.eneo-mode.v1";

/**
 * Stockage **local** du poste — le `localStorage` du navigateur.
 *
 * L'interface est **minimale** : le module ne dépend donc ni du DOM, ni
 * d'un navigateur, et reste testable hors navigateur.
 */
export interface EneoStorage {
  /**
   * Lit une valeur.
   *
   * @param key Clé lue.
   * @returns La valeur, ou `null` si la clé est absente.
   */
  getItem(key: string): string | null;
  /**
   * Écrit une valeur.
   *
   * @param key Clé écrite.
   * @param value Valeur écrite.
   */
  setItem(key: string, value: string): void;
}

/**
 * Élément porteur de la classe de thème — `<html>` du poste.
 */
export interface EneoElement {
  /** Liste des classes de l'élément. */
  readonly classList: {
    /**
     * Ajoute une classe.
     *
     * @param token Classe ajoutée.
     */
    add(token: string): void;
    /**
     * Retire une classe.
     *
     * @param token Classe retirée.
     */
    remove(token: string): void;
  };
  /**
   * Pose un attribut.
   *
   * @param name Nom de l'attribut.
   * @param value Valeur de l'attribut.
   */
  setAttribute(name: string, value: string): void;
}

/**
 * Vérifie qu'une valeur est un **mode ENEO** connu — `D6`.
 *
 * @param value Valeur vérifiée.
 * @returns `true` si la valeur est `normal` ou `oled`.
 */
export function isEneoMode(value: unknown): value is EneoMode {
  return value === ENEO_MODE_NORMAL || value === ENEO_MODE_OLED;
}

/**
 * Lit le mode ENEO **persé** — `D6`.
 *
 * ## Le mode est **robuste**
 *
 * Une lecture impossible (navigation privée, stockage refusé, quota atteint)
 * ne lève **jamais** : le poste démarre alors en thème clair, et l'application
 * démarre **normalement**. Une valeur illisible ou d'un format inconnu est
 * traitée comme une absence de préférence.
 *
 * @param storage Stockage local (peut être `null`).
 * @returns Le mode persisté, ou `normal` si aucune préférence n'est lisible.
 */
export function readEneoMode(storage: EneoStorage | null | undefined): EneoMode {
  if (storage === null || storage === undefined) {
    return ENEO_MODE_NORMAL;
  }

  try {
    const raw = storage.getItem(ENEO_MODE_STORAGE_KEY);

    return isEneoMode(raw) ? raw : ENEO_MODE_NORMAL;
  } catch {
    return ENEO_MODE_NORMAL;
  }
}

/**
 * Écrit le mode ENEO dans le stockage local — `D6`.
 *
 * L'écriture est **idempotente** et **non bloquante** : un stockage refusé
 * n'empêche pas la bascule visuelle (l'écran reste en OLED, la préférence
 * simplement ne sera pas conservée au prochain rechargement).
 *
 * @param storage Stockage local (peut être `null`).
 * @param mode Mode à conserver.
 * @returns `true` si la préférence a été écrite.
 */
export function writeEneoMode(
  storage: EneoStorage | null | undefined,
  mode: EneoMode,
): boolean {
  if (storage === null || storage === undefined) {
    return false;
  }

  try {
    storage.setItem(ENEO_MODE_STORAGE_KEY, mode);

    return true;
  } catch {
    return false;
  }
}

/**
 * Calcule le mode **suivant** — `D5`.
 *
 * @param mode Mode courant.
 * @returns Le mode après un clic.
 */
export function nextEneoMode(mode: EneoMode): EneoMode {
  return mode === ENEO_MODE_OLED ? ENEO_MODE_NORMAL : ENEO_MODE_OLED;
}

/**
 * Applique le mode ENEO à l'élément porteur du thème — `D4`.
 *
 * La classe `dark` est **posée** en mode OLED et **retirée** en mode normal :
 * le poste ne peut donc jamais afficher un thème incohérent avec la
 * préférence persistée.
 *
 * @param element Élément `<html>` (peut être `null`).
 * @param mode Mode à appliquer.
 */
export function applyEneoMode(
  element: EneoElement | null | undefined,
  mode: EneoMode,
): void {
  if (element === null || element === undefined) {
    return;
  }

  try {
    if (mode === ENEO_MODE_OLED) {
      element.classList.add(ENEO_DARK_CLASS);
    } else {
      element.classList.remove(ENEO_DARK_CLASS);
    }

    element.setAttribute(ENEO_MODE_ATTRIBUTE, mode);
  } catch {
    /*
     * Un `<html>` sans `classList` (environnement de test minimal) ne doit
     * pas empêcher l'application de démarrer : le mode reste simplement
     * inapplicable.
     */
  }
}

/**
 * Environnement du poste pour le Mode ENEO — `D6`.
 *
 * Les deux dépendances du navigateur sont **injectées** : le module reste
 * donc testable hors navigateur, et le refus d'accès au stockage (navigation
 * privée) est traité comme un cas **normal**.
 */
export interface EneoModeEnvironment {
  /** Stockage local du poste (`null` s'il est inaccessible). */
  readonly storage: EneoStorage | null;
  /** Élément `<html>` du poste (`null` s'il est inaccessible). */
  readonly element: EneoElement | null;
}

/**
 * Bascule le Mode ENEO Outage — `D5`.
 *
 * ## Un clic, une bascule
 *
 * L'action calcule le mode suivant, l'**applique** au document et le
 * **persiste** : elle est donc idempotente du point de vue de l'état, et ne
 * demande **aucune** confirmation, **aucun** menu, **aucune** étape
 * supplémentaire (`D5`).
 *
 * @param current Mode courant.
 * @param environment Stockage et élément du poste.
 * @returns Le mode appliqué.
 */
export function toggleEneoMode(
  current: EneoMode,
  environment: EneoModeEnvironment,
): EneoMode {
  const next = nextEneoMode(current);

  applyEneoMode(environment.element, next);
  writeEneoMode(environment.storage, next);

  return next;
}

/**
 * Construit le **script inline** de préparation du thème — `D6`.
 *
 * ## Pourquoi un script inline
 *
 * Le mode OLED doit être appliqué **avant l'hydratation** : sinon l'écran
 * flashe en thème clair à chaque rechargement — exactement ce qu'on ne veut
 * pas en coupure ENEO, le noir OLED étant précisément ce qui **économise la
 * batterie** d'un écran OLED (`CTX-01`).
 *
 * Un script externe ne Convient pas : il faudrait une requête réseau (le
 * poste est peut-être hors ligne) et il s'exécuterait **après** le premier
 * rendu. Le script est donc **inline**, placé **au premier rang du `<body>`**,
 * et ne dépend que de `window.localStorage` et de `document.documentElement`.
 *
 * ## Le script est **robuste**
 *
 * Toute erreur (stockage refusé, `localStorage` absent) est **absorbée** :
 * l'application démarre toujours, simplement en thème clair.
 *
 * @returns Le script, prêt à être inséré dans le HTML.
 */
export function buildEneoModePrepareScript(): string {
  return [
    "(function(){",
    "try{",
    `var v=window.localStorage.getItem(${JSON.stringify(ENEO_MODE_STORAGE_KEY)});`,
    "var e=document.documentElement;",
    `if(v===${JSON.stringify(ENEO_MODE_OLED)}){`,
    `e.classList.add(${JSON.stringify(ENEO_DARK_CLASS)});`,
    `e.setAttribute(${JSON.stringify(ENEO_MODE_ATTRIBUTE)},${JSON.stringify(ENEO_MODE_OLED)});`,
"}else{",
    `e.classList.remove(${JSON.stringify(ENEO_DARK_CLASS)});`,
    `e.setAttribute(${JSON.stringify(ENEO_MODE_ATTRIBUTE)},${JSON.stringify(ENEO_MODE_NORMAL)});`,
    "}",
    "}catch(err){}",
    "})();",
  ].join("");
}

/**
 * Script inline de préparation du thème — `D6`.
 *
 * Il est **construit une seule fois** : la clé de persistance et la classe
 * de thème ne peuvent donc pas diverger entre le script et le module.
 */
export const ENEO_MODE_PREPARE_SCRIPT = buildEneoModePrepareScript();
