import { describe, expect, it } from "vitest";

import {
  SHELL_BARE_PATHS,
  SHELL_SCOPE_APP,
  SHELL_SCOPE_BARE,
  SHELL_SCOPE_HEADER,
  isShellBarePath,
} from "@/lib/shell/scope";

/**
 * Contrôle de la **portée du shell** — communication entre le middleware et le
 * layout racine.
 *
 * Les écrans d'authentification (connexion, changement de caissier, accès
 * refusé) sont rendus **hors shell** ; tous les autres écrans sont rendus
 * **dans le shell**. La décision est prise côté serveur : aucun paramètre
 * d'URL ne peut faire apparaître une zone sensible.
 */
describe("shell — portée du rendu", () => {
  it("publie un en-tête de requête dédié", () => {
    expect(SHELL_SCOPE_HEADER).toBe("x-kwame-shell-scope");
    expect(SHELL_SCOPE_BARE).toBe("bare");
    expect(SHELL_SCOPE_APP).toBe("app");
  });

  it("liste les écrans d'authentification rendus hors shell", () => {
    expect(SHELL_BARE_PATHS).toEqual([
      "/login",
      "/switch-cashier",
      "/unauthorized",
    ]);
  });

  it("rend les écrans d'authentification hors shell", () => {
    expect(isShellBarePath("/login")).toBe(true);
    expect(isShellBarePath("/switch-cashier")).toBe(true);
    expect(isShellBarePath("/unauthorized")).toBe(true);
  });

  it("rend les écrans de l'application dans le shell", () => {
    expect(isShellBarePath("/")).toBe(false);
    expect(isShellBarePath("/admin/users")).toBe(false);
    expect(isShellBarePath("/admin/roles")).toBe(false);
    expect(isShellBarePath("/pos")).toBe(false);
  });

  it("respecte la frontière de segment", () => {
    expect(isShellBarePath("/login/identifier")).toBe(true);
    expect(isShellBarePath("/logins")).toBe(false);
  });
});
