/**
 * Limiteur de tentatives de connexion — anti-force brute.
 *
 * ## Fenêtre glissante
 *
 * Le limiteur retient, pour chaque identifiant, l'horodatage de **chaque**
 * échec. Un identifiant est bloqué dès que le nombre d'échecs sur la fenêtre
 *glissante dépasse le seuil ; il est de nouveau accepté une fois que les
 * échecs les plus anciens sont sortis de la fenêtre.
 *
 * ## Portée — à durcir en `P6.2`
 *
 * Le stockage est **en mémoire, dans le processus** : il est donc perdu au
 * redémarrage et propre à chaque instance. C'est suffisant pour un point de
 * vente mono-poste (poste de caisse local), mais **insuffisant** pour un
 * déploiement multi-instance. Le durcissement complet (limiteur distribué,
 * verrouillage de compte, journalisation des échecs, CAPTCHA après N échecs)
 * appartient au sous-lot **`P6.2` — durcissement anti-fraude** du CDC.
 *
 * Module **pur** : l'horloge est injectable, ce qui rend le comportement
 * entièrement déterministe en test unitaire.
 */

/** Nombre maximal d'échecs tolérés par identifiant et par fenêtre. */
export const LOGIN_MAX_ATTEMPTS = 5;

/** Durée de la fenêtre glissante, en millisecondes (une minute). */
export const LOGIN_WINDOW_MS = 60_000;

/** Résultat d'une vérification de limiteur. */
export interface AttemptWindow {
  /** `true` si une nouvelle tentative est autorisée. */
  readonly allowed: boolean;
  /** Secondes restantes avant la levée du blocage (0 si non bloqué). */
  readonly retryAfterSeconds: number;
}

/** Options de construction du limiteur. */
export interface AttemptLimiterOptions {
  /** Nombre d'échecs tolérés sur la fenêtre. */
  readonly maxAttempts: number;
  /** Durée de la fenêtre glissante, en millisecondes. */
  readonly windowMs: number;
  /** Horloge injectable (tests). Par défaut `Date.now`. */
  readonly now?: () => number;
}

/**
 * Limiteur de tentatives à fenêtre glissante, en mémoire.
 */
export class AttemptLimiter {
  readonly #maxAttempts: number;
  readonly #windowMs: number;
  readonly #now: () => number;
  readonly #failures = new Map<string, number[]>();

  constructor(options: AttemptLimiterOptions) {
    this.#maxAttempts = options.maxAttempts;
    this.#windowMs = options.windowMs;
    this.#now = options.now ?? (() => Date.now());
  }

  /**
   * Écarte les échecs sortis de la fenêtre glissante.
   *
   * @param identifier Identifiant contrôlé.
   * @returns Les horodatages encore dans la fenêtre.
   */
  #prune(identifier: string): number[] {
    const timestamps = this.#failures.get(identifier) ?? [];
    const threshold = this.#now() - this.#windowMs;
    const kept = timestamps.filter((timestamp) => timestamp > threshold);

    if (kept.length === 0) {
      this.#failures.delete(identifier);
      return [];
    }

    this.#failures.set(identifier, kept);
    return kept;
  }

  /**
   * Vérifie si une nouvelle tentative est autorisée.
   *
   * @param identifier Identifiant contrôlé (clé de comptage).
   * @returns L'état de la fenêtre.
   */
  check(identifier: string): AttemptWindow {
    const timestamps = this.#prune(identifier);

    if (timestamps.length < this.#maxAttempts) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const oldest = timestamps[0] ?? this.#now();
    const remainingMs = Math.max(
      0,
      oldest + this.#windowMs - this.#now(),
    );

    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(remainingMs / 1000),
    };
  }

  /**
   * Enregistre un échec.
   *
   * @param identifier Identifiant contrôlé (clé de comptage).
   */
  recordFailure(identifier: string): void {
    const timestamps = this.#prune(identifier);
    timestamps.push(this.#now());
    this.#failures.set(identifier, timestamps);
  }

  /**
   * Réinitialise le compteur d'un identifiant (connexion réussie).
   *
   * @param identifier Identifiant contrôlé (clé de comptage).
   */
  reset(identifier: string): void {
    this.#failures.delete(identifier);
  }
}

/**
 * Limiteur partagé par les deux flux de connexion (PIN et e-mail).
 *
 * Une seule instance vit dans le processus : les deux flux et le middleware
 * observent donc le même état de compte.
 */
export const loginAttemptLimiter = new AttemptLimiter({
  maxAttempts: LOGIN_MAX_ATTEMPTS,
  windowMs: LOGIN_WINDOW_MS,
});
