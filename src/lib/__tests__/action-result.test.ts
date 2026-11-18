import { describe, expect, it } from "vitest";

import { callServerAction } from "@/lib/action-result";

/**
 * Normalisation du résultat d'une Server Action — `FCT-105`, `SEC-05`.
 *
 * ## Ce qui est prouvé
 *
 * Une Server Action refusée par le middleware ne renvoie **aucun payload RSC** :
 * le client React résout l'appel avec `undefined`. Sans normalisation, l'interface
 * lèverait une `TypeError` en lisant `result.ok` — l'utilisateur ne verrait
 * **rien**.
 *
 * | Situation | Résultat rendu |
 * | :--- | :--- |
 * | l'action répond normalement | son résultat, **inchangé** |
 * | l'action est refusée par le middleware (`undefined`) | le refus applicatif |
 * | l'action lève une exception | le refus applicatif |
 */

/** Résultat d'action simulé. */
interface FakeResult {
  readonly ok: boolean;
  readonly code: string | null;
}

/** Refus applicatif rendu à l'interface. */
const REFUSAL: FakeResult = { ok: false, code: "access-denied" };

describe("normalisation du résultat d'une Server Action — FCT-105", () => {
  it("renvoie le résultat de l'action lorsqu'il répond normalement", async () => {
    const success: FakeResult = { ok: true, code: null };

    const result = await callServerAction<FakeResult>(
      () => Promise.resolve(success),
      REFUSAL,
    );

    expect(result).toBe(success);
  });

  it("convertit un refus du middleware en refus applicatif", async () => {
    // Le middleware a refusé la requête : l'action n'a jamais été exécutée et
    // le client ne reçoit aucun payload.
    const result = await callServerAction<FakeResult>(
      () => Promise.resolve(undefined),
      REFUSAL,
    );

    expect(result).toEqual(REFUSAL);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("access-denied");
  });

  it("convertit une exception en refus applicatif", async () => {
    const result = await callServerAction<FakeResult>(
      () => Promise.reject(new Error("réseau indisponible")),
      REFUSAL,
    );

    expect(result).toEqual(REFUSAL);
  });
});
