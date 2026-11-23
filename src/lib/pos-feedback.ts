/**
 * Retour sensoriel du terminal POS — `UI-05` (haptique) et `UI-06` (sonore).
 *
 * ## Aucun fichier audio
 *
 * Les bips sont **générés programmatiquement** par la Web Audio API
 * (oscillateur + enveloppe de gain) : aucun ressource audio n'est ajoutée au
 * dépôt, et le poids du terminal reste nul (`CTX-08`).
 *
 * ## Aucun moteur temps réel
 *
 * La synthèse est **ponctuelle** : quelques centaines de millisecondes d'un
 * oscillateur, puis rien. Il n'y a **aucune** boucle d'animation, aucun
 * `requestAnimationFrame` permanent : le budget de rendu de l'écran reste
 * entièrement disponible pour la grille (`CTX-08`, 60 FPS).
 *
 * ## Point d'extension — « Cha-Ching » d'encaissement
 *
 * Le « Cha-Ching » de la vente encaissée (`P3.8a`, `FCT-406`) est **devenu**
 * une entrée de {@link POS_TONE_RECIPES} (le motif `cha-ching`) : il
 * réutilise ce moteur — **aucune** seconde implémentation du retour sonore
 * n'existe dans le projet. Le registre reste le **seul** point à étendre.
 *
 * ## L'état du contexte audio
 *
 * Le `AudioContext` est créé **paresseusement**, à la première lecture, et
 * conservé dans le module. Les navigateurs imposent qu'il soit créé (ou
 * relancé) **à l'intérieur d'un geste utilisateur** : les trois points
 * d'appel du terminal (clic sur une tuile, clic sur « Scanner », résolution
 * d'un scan) sont des gestes.
 */

/**
 * Motifs de retour sensoriel du terminal.
 *
 * - `scan-success` : code-barres lu, produit trouvé ;
 * - `add` : produit sélectionné (ajout au panier, sous-lot `P3.2`) ;
 * - `error` : code-barres inconnu, refus, erreur technique ;
 * - `cha-ching` : vente encaissée (sous-lot `P3.8a`).
 *
 * Le « Cha-Ching » d'encaissement (`P3.8a`) extended ce registre : il y
 * ajoute une entrée, sans rien changer au reste du moteur.
 */
export type PosFeedbackKind = "scan-success" | "add" | "error" | "cha-ching";

/**
 * Recette d'un bip : fréquences jouées successivement, durée et timbre.
 */
export interface PosToneRecipe {
  /** Fréquences jouées successivement (Hz). */
  readonly frequencies: readonly number[];
  /** Durée de chaque note (ms). */
  readonly durationMs: number;
  /** Forme d'onde de l'oscillateur. */
  readonly waveform: OscillatorType;
  /** Gain crête de l'enveloppe (0–1). */
  readonly gain: number;
}

/**
 * Recettes des bips du terminal — `UI-06`.
 *
 * Les motifs sont **distincts** : le caissier distingue le scan réussi de
 * l'alerte d'erreur à l'oreille, sans regarder l'écran.
 */
export const POS_TONE_RECIPES: Readonly<Record<PosFeedbackKind, PosToneRecipe>> = {
  "scan-success": {
    frequencies: [880],
    durationMs: 90,
    waveform: "sine",
    gain: 0.18,
  },
  add: {
    frequencies: [660],
    durationMs: 70,
    waveform: "triangle",
    gain: 0.16,
  },
  error: {
    frequencies: [320, 240],
    durationMs: 130,
    waveform: "square",
    gain: 0.14,
  },
  /*
   * Le « Cha-Ching » d'encaissement (`FCT-406`, `P3.8a`) : deux notes
   * **brèves** et **aiguës**, comme le tintement d'une caisse enregistreuse.
   * Il reste **synthétisé** : aucun fichier audio n'est ajouté au dépôt
   * (`UI-06`, `CTX-08`).
   */
  "cha-ching": {
    frequencies: [1046, 1568],
    durationMs: 110,
    waveform: "triangle",
    gain: 0.2,
  },
};

/**
 * Motifs de vibration du terminal — `UI-05`.
 *
 * - `scan-success` et `add` : **une impulsion de 50 ms** (valeur imposée par
 *   le CDC pour l'ajout) ;
 * - `cha-ching` : **une impulsion de 50 ms** — le retour de succès est le
 *   même que celui d'une sélection validée (`FCT-406`) ;
 * - `error` : **double vibration** (deux impulsions séparées par une pause),
 *   comme l'exige le CDC pour les erreurs.
 *
 * Le motif est décrit de façon **explicite** (`impulsions` + `pause`) : la
 * Web API n'accepte qu'une suite de durées alternant impulsion et pause, et
 * cette suite ne dit pas, à la lecture, combien d'impulsions elle contient.
 */
export interface PosVibrationPattern {
  /** Durées des impulsions, en millisecondes. */
  readonly pulses: readonly number[];
  /** Pause séparant deux impulsions, en millisecondes. */
  readonly pauseMs: number;
}

/**
 * Motifs de vibration du terminal — `UI-05`.
 */
export const POS_VIBRATION_PATTERNS: Readonly<
  Record<PosFeedbackKind, PosVibrationPattern>
> = {
  "scan-success": { pulses: [50], pauseMs: 0 },
  add: { pulses: [50], pauseMs: 0 },
  "cha-ching": { pulses: [50], pauseMs: 0 },
  error: { pulses: [120, 120], pauseMs: 60 },
};


/**
 * Traduit un motif de vibration en motif accepté par `navigator.vibrate`.
 *
 * La Web API attend une suite alternant **impulsion**, **pause**,
 * **impulsion**… : la pause n'est insérée qu'**entre** deux impulsions, jamais
 * avant la première ni après la dernière.
 *
 * @param pattern Motif décrit par {@link PosVibrationPattern}.
 * @returns La suite de durées à transmettre à `navigator.vibrate`.
 */
export function toVibrationPattern(pattern: PosVibrationPattern): number[] {
  const sequence: number[] = [];

  pattern.pulses.forEach((pulse, index) => {
    if (index > 0) {
      sequence.push(pattern.pauseMs);
    }

    sequence.push(pulse);
  });

  return sequence;
}

/**
 * Constructeur de contexte audio, avec le préfixe historique des navigateurs.
 */
type AudioContextConstructor = new () => AudioContext;

/**
 * Constructeurs audio exposés par le navigateur.
 *
 * `AudioContext` est déclarée **optionnelle** : certains navigateurs
 * anciens (et les contextes non sécurisés) ne la fournissent pas, et le
 * préfixe `webkit` n'existe plus.
 */
interface AudioGlobals {
  readonly AudioContext?: AudioContextConstructor;
  readonly webkitAudioContext?: AudioContextConstructor;
}

/**
 * Contexte audio partagé, créé à la première lecture.
 */
let sharedAudioContext: AudioContext | null = null;

/**
 * Contexte audio disponible, ou `null` si le poste ne le supporte pas.
 *
 * @returns Le contexte audio, ou `null`.
 */
function resolveAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (sharedAudioContext !== null) {
    return sharedAudioContext;
  }

  const audioGlobals = window as unknown as AudioGlobals;
  const Constructor =
    audioGlobals.AudioContext ?? audioGlobals.webkitAudioContext ?? null;

  if (Constructor === null) {
    return null;
  }

  try {
    sharedAudioContext = new Constructor();
  } catch {
    return null;
  }

  return sharedAudioContext;
}

/**
 * Joue un motif sonore — `UI-06`.
 *
 * La lecture est **non bloquante** : une erreur de synthèse (contexte audio
 * suspendu, poste sans sortie sonore) n'interrompt jamais la vente.
 *
 * @param kind Motif à jouer.
 */
export function playPosTone(kind: PosFeedbackKind): void {
  const context = resolveAudioContext();

  if (context === null) {
    return;
  }

  const recipe = POS_TONE_RECIPES[kind];

  try {
    if (context.state === "suspended") {
      void context.resume();
    }

    let offset = 0;

    for (const frequency of recipe.frequencies) {
      const startAt = context.currentTime + offset;
      const duration = recipe.durationMs / 1000;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();

      oscillator.type = recipe.waveform;
      oscillator.frequency.setValueAtTime(frequency, startAt);

      envelope.gain.setValueAtTime(0.0001, startAt);
      envelope.gain.exponentialRampToValueAtTime(
        recipe.gain,
        startAt + duration * 0.2,
      );
      envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

      oscillator.connect(envelope);
      envelope.connect(context.destination);

      oscillator.start(startAt);
      oscillator.stop(startAt + duration);

      offset += duration;
    }
  } catch {
    // Le retour sonore est un confort, jamais une condition de vente.
  }
}

/**
 * Déclenche le retour haptique — `UI-05`.
 *
 * @param kind Motif à déclencher.
 */
export function vibratePos(kind: PosFeedbackKind): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }

  try {
    navigator.vibrate(toVibrationPattern(POS_VIBRATION_PATTERNS[kind]));
  } catch {
    // Idem : le retour haptique ne doit jamais interrompre la vente.
  }
}

/**
 * Joue le retour sensoriel complet (son + vibration) — `UI-05`, `UI-06`.
 *
 * Les deux canaux sont **indépendants** : un poste peut couper le son sans
 * perdre la vibration, et inversement.
 *
 * @param kind Motif à déclencher.
 * @param preferences Préférences du poste.
 */
export function playPosFeedback(
  kind: PosFeedbackKind,
  preferences: { readonly soundEnabled: boolean; readonly hapticsEnabled: boolean },
): void {
  if (preferences.soundEnabled) {
    playPosTone(kind);
  }

  if (preferences.hapticsEnabled) {
    vibratePos(kind);
  }
}
