/**
 * Détection de rafale de frappes d'une **douchette USB** — `FCT-303`.
 *
 * ## Le principe
 *
 * Une douchette USB (que le CDC appelle « émulation clavier ») ne fait
 * qu'envoyer des frappes de clavier, à la vitesse de l'appareil : entre
 * 10 ms et 50 ms entre deux caractères, puis un `Entrée`. Une saisie humaine
 * est **beaucoup** plus lente (au moins 100 ms entre deux frappes, souvent
 * bien plus).
 *
 * La détection repose donc sur deux propriétés **mesurables** :
 *
 * 1. l'**intervalle** entre deux frappes consécutives est très court ;
 * 2. la frappe est **terminée par `Entrée`**.
 *
 * ## Une fonction **pure**
 *
 * La reconnaissance est factorisée dans {@link detectScannerBurst}, qui ne
 * dépend **d'aucun état du navigateur** : elle ne reçoit qu'une **séquence
 * de frappes** et rend un verdict. Elle est donc testable **sans matériel**
 * (`src/lib/__tests__/pos-scanner.test.ts`), ce qui est la seule façon
 *asonable de prouver le comportement d'une douchette.
 *
 * ## Ce qui n'est **jamais** capté
 *
 * La fonction ne décide pas *où* capter : elle décide *ce qu'est* une rafale.
 * La décision de **capturer ou non** (champ focalisé, scanner caméra actif)
 * est prise par l'appelant, via {@link shouldCaptureScannerBurst} — qui
 * s'appuie sur {@link isEditableTarget}.
 */

/**
 * Intervalle maximal entre deux frappes consécutives pour qu'elles soient
 * considérées comme une rafale de douchette (ms).
 *
 * 50 ms est la borne haute de la plage observée sur les douchettes
 * (10–50 ms) : au-delà, la frappe est considérée comme humaine.
 */
export const SCANNER_MAX_KEY_INTERVAL_MS = 50;

/**
 * Longueur minimale d'un code-barres capté.
 *
 * Les codes-barres du commerce ont au moins 6 caractères (EAN-8 : 8,
 * EAN-13 : 13, Code-128 : variable). En dessous, une rafale est presque
 * toujours une frappe accidentelle suivie d'`Entrée`.
 */
export const SCANNER_MIN_CODE_LENGTH = 6;

/**
 * Facteur appliqué à l'intervalle maximal pour tolérer le délai entre la
 * dernière frappe et la frappe `Entrée`.
 *
 * Une douchette envoie `Entrée` quasi immédiatement après le dernier
 * caractère ; certains modèles laissent toutefois passer quelques
 * dizaines de millisecondes.
 */
export const SCANNER_ENTER_INTERVAL_FACTOR = 2;

/**
 * Une frappe de clavier, telle qu'observée par l'écouteur global.
 */
export interface ScannerKeyEvent {
  /** Touche pressée (`"a"`, `"1"`, `"Enter"`…). */
  readonly key: string;
  /** Horodatage de la frappe, en millisecondes (`KeyboardEvent.timeStamp`). */
  readonly timeStamp: number;
}

/**
 * Motifs de rejet d'une rafale.
 *
 * - `empty` : aucune frappe exploitable ;
 * - `too-short` : rafale trop courte pour un code-barres ;
 * - `not-terminated` : la rafale n'est pas terminée par `Entrée` ;
 * - `too-slow` : l'intervalle entre deux frappes est trop long (saisie
 *   humaine).
 */
export type ScannerBurstRejection =
  | "empty"
  | "too-short"
  | "not-terminated"
  | "too-slow";

/**
 * Verdict de la détection de rafale.
 */
export interface ScannerBurstOutcome {
  /** `true` si une rafale de douchette a été reconnue. */
  readonly detected: boolean;
  /** Code-barres capté (`null` si la rafale n'est pas reconnue). */
  readonly code: string | null;
  /** Motif du verdict. */
  readonly reason: "detected" | ScannerBurstRejection;
}

/**
 * Options de la détection de rafale.
 */
export interface ScannerBurstOptions {
  /** Intervalle maximal entre deux frappes (ms). */
  readonly maxIntervalMs?: number;
  /** Longueur minimale du code capté. */
  readonly minLength?: number;
  /**
   * Intervalle maximal entre la dernière frappe et la frappe `Entrée` (ms).
   *
   * Par défaut : `maxIntervalMs × 2`.
   */
  readonly enterMaxIntervalMs?: number;
}

/**
 * Touche de validation d'une rafale de douchette.
 */
export const SCANNER_TERMINATOR_KEY = "Enter";

/**
 * Vérifie qu'une touche produit **un seul caractère imprimable**.
 *
 * Les touches de contrôle (`Shift`, `ArrowLeft`, `Control`…) ne produisent
 * pas de caractère : elles marquent la **fin** de la rafale en cours.
 *
 * @param key Touche pressée.
 * @returns `true` si la touche produit un caractère imprimable.
 */
function isPrintableKey(key: string): boolean {
  return Array.from(key).length === 1;
}

/**
 * Détecte une rafale de douchette dans une séquence de frappes.
 *
 * ## Algorithme
 *
 * 1. la rafale candidate est la **suite contiguë** de frappes imprimables qui
 *    précède la dernière frappe `Entrée` de la séquence ;
 * 2. le **suffixe rapide** de cette suite est retenu : il ne contient que les
 *    frappes dont l'intervalle avec la suivante est inférieur ou égal à
 *    `maxIntervalMs` (une frappe humaine lente **coupe** donc la rafale, au
 *    lieu de la rendre inutilisable) ;
 * 3. l'intervalle entre la dernière frappe et `Entrée` doit rester inférieur
 *    ou égal à `enterMaxIntervalMs` ;
 * 4. le code capté est le suffixe rapide ; sa longueur doit être au moins
 *    `minLength`.
 *
 * ## Pourquoi le suffixe et non la suite entière
 *
 * Le caissier saisit parfois une recherche à la main **avant** de scanner un
 * article. La suite complète des frappes serait alors « saisie humaine +
 * code-barres » : elle ne serait jamais rapide, et le scan serait perdu. En
 * ne retenant que le **suffixe** rapide, le code-barres est reconnu malgré la
 * saisie qui le précède.
 *
 * @param events Séquence de frappes, **dans l'ordre chronologique**.
 * @param options Options de détection.
 * @returns Le verdict.
 */
export function detectScannerBurst(
  events: readonly ScannerKeyEvent[],
  options: ScannerBurstOptions = {},
): ScannerBurstOutcome {
  const maxIntervalMs = options.maxIntervalMs ?? SCANNER_MAX_KEY_INTERVAL_MS;
  const minLength = options.minLength ?? SCANNER_MIN_CODE_LENGTH;
  const enterMaxIntervalMs =
    options.enterMaxIntervalMs ?? maxIntervalMs * SCANNER_ENTER_INTERVAL_FACTOR;

  const terminatorIndex = events.findIndex(
    (event) => event.key === SCANNER_TERMINATOR_KEY,
  );

  if (terminatorIndex === -1) {
    return { detected: false, code: null, reason: "not-terminated" };
  }

  // La rafale candidate est la suite contiguë de frappes imprimables qui
  // précède la frappe `Entrée` retenue.
  let start = terminatorIndex;

  while (start > 0) {
    const previous = events[start - 1];

    if (previous === undefined || !isPrintableKey(previous.key)) {
      break;
    }

    start -= 1;
  }

  const sequence = events.slice(start, terminatorIndex);

  if (sequence.length === 0) {
    return { detected: false, code: null, reason: "empty" };
  }

  const lastCharacter = sequence[sequence.length - 1];
  const terminator = events[terminatorIndex];

  if (lastCharacter === undefined || terminator === undefined) {
    return { detected: false, code: null, reason: "empty" };
  }

  if (terminator.timeStamp - lastCharacter.timeStamp > enterMaxIntervalMs) {
    return { detected: false, code: null, reason: "too-slow" };
  }

  // Suffixe « rapide » : on remonte la suite tant que les intervalles sont
  // courts. Une frappe lente (saisie humaine) arrête la remontée.
  let fastStart = sequence.length - 1;

  for (let index = sequence.length - 2; index >= 0; index -= 1) {
    const current = sequence[index];
    const next = sequence[index + 1];

    if (current === undefined || next === undefined) {
      break;
    }

    if (next.timeStamp - current.timeStamp > maxIntervalMs) {
      break;
    }

    fastStart = index;
  }

  const fastRun = sequence.slice(fastStart);

  if (fastRun.length < minLength) {
    return {
      detected: false,
      code: null,
      reason: sequence.length >= minLength ? "too-slow" : "too-short",
    };
  }

  return {
    detected: true,
    code: fastRun.map((event) => event.key).join(""),
    reason: "detected",
  };
}

/**
 * Élément focalisé, réduit à ce qu'il faut pour décider s'il capte la
 * saisie.
 *
 * Le type est **structurel** : la fonction est donc testable sans DOM.
 */
export interface EditableTargetLike {
  /** Nom de la balise (`"INPUT"`, `"TEXTAREA"`, `"SELECT"`…). */
  readonly tagName?: string;
  /** `true` si l'élément est éditable (`contenteditable`). */
  readonly isContentEditable?: boolean;
}

/**
 * Indique si l'élément focalisé est un champ de saisie.
 *
 * Une douchette **est** un clavier : la saisie manuelle doit rester
 * possible. Un code-barres tapé dans le champ de recherche est donc de la
 * **recherche**, pas un scan.
 *
 * @param target Élément focalisé (`null` si aucun).
 * @returns `true` si l'élément capte la saisie clavier.
 */
export function isEditableTarget(target: EditableTargetLike | null): boolean {
  if (target === null) {
    return false;
  }

  if (target.isContentEditable === true) {
    return true;
  }

  const tagName = target.tagName?.toUpperCase() ?? "";

  return (
    tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT"
  );
}

/**
 * Contexte de décision de capture d'une rafale.
 */
export interface ScannerCaptureContext {
  /** Élément focalisé au moment de la frappe (`null` si aucun). */
  readonly target: EditableTargetLike | null;
  /** `true` si la capture est désactivée (scanner caméra actif…). */
  readonly disabled: boolean;
}

/**
 * Décide si une rafale de douchette doit être **captée**.
 *
 * La capture est refusée dans deux cas :
 *
 * - un **champ de saisie** est focalisé : la frappe appartient à l'utilisateur
 *   (recherche, saisie manuelle du code-barres) ;
 * - la capture est **désactivée** (scanner caméra ouvert, fermeture en cours).
 *
 * @param context Contexte de la frappe.
 * @returns `true` si la rafale doit être captée.
 */
export function shouldCaptureScannerBurst(
  context: ScannerCaptureContext,
): boolean {
  if (context.disabled) {
    return false;
  }

  return !isEditableTarget(context.target);
}
