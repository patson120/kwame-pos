import { describe, expect, it } from "vitest";

import {
  DEFAULT_POS_PREFERENCES,
  POS_PREFERENCES_STORAGE_KEY,
  parsePosPreferences,
  readPosPreferences,
  serializePosPreferences,
  writePosPreferences,
} from "@/lib/pos-preferences";

/**
 * Tests des préférences du poste de caisse — `UI-05`, `UI-06`.
 *
 * Le service ne doit **jamais** lever : une préférence absente ou corrompue
 * retombe sur les valeurs par défaut (son et vibreur activés), et un
 * `localStorage` inaccessible est silencieusement ignoré.
 */

/**
 * Magasin de clés/valeurs **de test** (l'API `Storage`).
 */
class MemoryStorage implements Storage {
  /** Contenu du magasin. */
  private readonly entries = new Map<string, string>();

  /**
   * Lit une valeur.
   *
   * @param key Clé lue.
   * @returns La valeur, ou `null`.
   */
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
  }

  /**
   * Écrit une valeur.
   *
   * @param key Clé écrite.
   * @param value Valeur écrite.
   */
  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }

  /**
   * Supprime une valeur.
   *
   * @param key Clé supprimée.
   */
  removeItem(key: string): void {
    this.entries.delete(key);
  }

  /**
   * Vide le magasin.
   */
  clear(): void {
    this.entries.clear();
  }

  /**
   * Énumère les clés.
   *
   * @param index Rang de la clé cherchée.
   * @returns La clé cherchée, si elle existe.
   */
  key(index: number): string | null {
    return Array.from(this.entries.keys())[index] ?? null;
  }

  /**
   * Nombre de clés du magasin.
   *
   * @returns La taille du magasin.
   */
  get length(): number {
    return this.entries.size;
  }
}

/**
 * Magasin qui **échoue** à chaque accès (navigation privée, quota atteint).
 */
class FailingStorage implements Storage {
  /**
   * Échoue volontairement.
   *
   * @returns Une erreur.
   */
  getItem(): string | null {
    throw new Error("stockage inaccessible");
  }

  /**
   * Échoue volontairement.
   */
  setItem(): void {
    throw new Error("stockage inaccessible");
  }

  /**
   * Échoue volontairement.
   */
  removeItem(): void {
    throw new Error("stockage inaccessible");
  }

  /**
   * Échoue volontairement.
   */
  clear(): void {
    throw new Error("stockage inaccessible");
  }

  /**
   * Échoue volontairement.
   *
   * @returns Une erreur.
   */
  key(): string | null {
    throw new Error("stockage inaccessible");
  }

  /**
   * Longueur du magasin.
   *
   * @returns `0`.
   */
  get length(): number {
    return 0;
  }
}

describe("préférences du poste (UI-06)", () => {
  it("active le son et les vibrations par défaut", () => {
    expect(DEFAULT_POS_PREFERENCES).toEqual({
      soundEnabled: true,
      hapticsEnabled: true,
    });
  });

  it("retombe sur les valeurs par défaut quand la clé est absente", () => {
    const storage = new MemoryStorage();

    expect(readPosPreferences(storage)).toEqual(DEFAULT_POS_PREFERENCES);
  });

  it("retombe sur les valeurs par défaut quand la charge utile est corrompue", () => {
    expect(parsePosPreferences("{ ceci n'est pas du JSON")).toEqual(
      DEFAULT_POS_PREFERENCES,
    );
    expect(parsePosPreferences("[1, 2, 3]")).toEqual(
      DEFAULT_POS_PREFERENCES,
    );
    expect(parsePosPreferences("\"une chaîne\"")).toEqual(
      DEFAULT_POS_PREFERENCES,
    );
    expect(parsePosPreferences("null")).toEqual(DEFAULT_POS_PREFERENCES);
    expect(parsePosPreferences(null)).toEqual(DEFAULT_POS_PREFERENCES);
    expect(parsePosPreferences(undefined)).toEqual(DEFAULT_POS_PREFERENCES);
    expect(parsePosPreferences("   ")).toEqual(DEFAULT_POS_PREFERENCES);
  });

  it("complète champ par champ une charge utile partielle ou mal typée", () => {
    expect(parsePosPreferences('{"soundEnabled": false}')).toEqual({
      soundEnabled: false,
      hapticsEnabled: true,
    });

    expect(parsePosPreferences('{"hapticsEnabled": false}')).toEqual({
      soundEnabled: true,
      hapticsEnabled: false,
    });

    expect(
      parsePosPreferences('{"soundEnabled": "oui", "hapticsEnabled": 3}'),
    ).toEqual(DEFAULT_POS_PREFERENCES);
  });

  it("écrit puis relit les préférences", () => {
    const storage = new MemoryStorage();

    expect(
      writePosPreferences({ soundEnabled: false, hapticsEnabled: true }, storage),
    ).toBe(true);

    expect(storage.getItem(POS_PREFERENCES_STORAGE_KEY)).toBe(
      serializePosPreferences({ soundEnabled: false, hapticsEnabled: true }),
    );

    expect(readPosPreferences(storage)).toEqual({
      soundEnabled: false,
      hapticsEnabled: true,
    });
  });

  it("n'échoue jamais quand le stockage est inaccessible", () => {
    const storage = new FailingStorage();

    expect(readPosPreferences(storage)).toEqual(DEFAULT_POS_PREFERENCES);
    expect(
      writePosPreferences({ soundEnabled: false, hapticsEnabled: false }, storage),
    ).toBe(false);
  });

  it("retombe sur les valeurs par défaut hors navigateur", () => {
    expect(readPosPreferences(null)).toEqual(DEFAULT_POS_PREFERENCES);
    expect(
      writePosPreferences(
        { soundEnabled: false, hapticsEnabled: false },
        null,
      ),
    ).toBe(false);
  });
});
