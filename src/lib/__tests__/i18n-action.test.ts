import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tests de la Server Action de bascule de langue — `I18N-02`.
 *
 * La Server Action est testée **isolément** : les API Next.js (`cookies()`,
 * `revalidatePath()`) sont simulées, de sorte que le comportement observable
 * (cookie écrit, cache invalidé, locale refusée) soit vérifié sans serveur.
 *
 * `cookies()` est **asynchrone** depuis `next@16` (CDC `v2.30` § 4.2,
 * Règle 1) : le mock renvoie donc une **Promesse**, comme l'API réelle —
 * sinon le test simulerait une API qui n'existe plus.
 */

/** Faux magasin de cookies + faux `revalidatePath`, créés avant les mocks. */
const { cookieStore, revalidatePathMock } = vi.hoisted(() => {
  const cookieStore = {
    set: vi.fn(),
    get: vi.fn(),
  };

  return { cookieStore, revalidatePathMock: vi.fn() };
});

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(cookieStore),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

const { setLocaleAction } = await import("@/i18n/actions");
const { LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME } = await import(
  "@/i18n/config"
);

describe("i18n — Server Action de bascule de langue (I18N-02)", () => {
  beforeEach(() => {
    cookieStore.set.mockClear();
    revalidatePathMock.mockClear();
  });

  it("écrit le cookie de langue côté serveur et invalide le rendu", async () => {
    const result = await setLocaleAction("en");

    expect(result).toEqual({ ok: true, locale: "en", error: null });

    expect(cookieStore.set).toHaveBeenCalledTimes(1);
    expect(cookieStore.set).toHaveBeenCalledWith({
      name: LOCALE_COOKIE_NAME,
      value: "en",
      path: "/",
      maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
      sameSite: "lax",
      httpOnly: true,
    });

    expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
  });

  it("normalise les variantes de région avant d'écrire le cookie", async () => {
    const result = await setLocaleAction("fr-FR");

    expect(result.locale).toBe("fr");
    expect(cookieStore.set).toHaveBeenCalledWith(
      expect.objectContaining({ value: "fr" }),
    );
  });

  it("refuse une locale non supportée : aucun cookie n'est écrit", async () => {
    const result = await setLocaleAction("de");

    expect(result).toEqual({
      ok: false,
      locale: null,
      error: "unsupported-locale",
    });
    expect(cookieStore.set).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
