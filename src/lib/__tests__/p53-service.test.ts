import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EneoModeToggleView } from "@/components/offline/eneo-mode-toggle";
import { NetworkIndicatorView } from "@/components/offline/network-indicator";
import {
  applyEneoMode,
  ENEO_DARK_CLASS,
  type EneoMode,
  ENEO_MODE_NORMAL,
  ENEO_MODE_OLED,
  ENEO_MODE_STORAGE_KEY,
  readEneoMode,
  toggleEneoMode,
  type EneoElement,
  type EneoStorage,
} from "@/lib/offline/eneo-mode";
import { resolveNetworkIndicator } from "@/lib/offline/network-indicator";
import { createMemoryOfflineStore } from "@/lib/offline/memory-store";
import { countOfflinePendingSales } from "@/lib/offline/offline-store";
import type { OfflinePendingSaleRow } from "@/lib/offline/offline-types";

/**
 * Tests de **service** du sous-lot `P5.3` — `FCT-904`, `FCT-905`, `D2`,
 * `D3`, `D5`, `D10`, `D12`, `D13`, `NFR-07`.
 *
 * ## Ce que ces tests vérifient
 *
 * - l'indicateur rend les **deux** états (🌐 « En ligne » / ⚠️ « Hors-ligne —
 *   N ventes en attente ») ;
 * - le nombre affiché est **exact** (il vient de la base locale) ;
 * - le bouton du Mode ENEO Outage porte `aria-pressed` et **un clic** vaut
 *   **une** bascule ;
 * - le rendu et la lecture du compteur ne produisent **aucune écriture** et
 *   **aucune requête** (`D13`).
 *
 * ## Pourquoi le rendu est vérifié sans navigateur
 *
 * La suite du projet s'exécute dans Node (`vitest`, environnement `node`) :
 * il n'y a donc ni DOM, ni bibliothèque de rendu piloté. Le rendu est vérifié
 * par `renderToStaticMarkup` (le **même** rendu que celui produit par le
 * serveur), et l'interaction est vérifiée **par la fonction de bascule
 * elle-même** — le composant ne fait qu'appeler cette fonction.
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/**
 * Stockage local **simulé** — `D6`.
 */
class FakeStorage implements EneoStorage {
  /** Valeurs conservées. */
  private readonly values = new Map<string, string>();

  /**
   * Lit une valeur.
   *
   * @param key Clé lue.
   * @returns La valeur, ou `null`.
   */
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  /**
   * Écrit une valeur.
   *
   * @param key Clé écrite.
   * @param value Valeur écrite.
   */
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

/**
 * Élément `<html>` **simulé** — `D4`.
 */
class FakeRoot implements EneoElement {
  /** Classes portées par l'élément. */
  public readonly classes = new Set<string>();

  /** Attributs portés par l'élément. */
  public readonly attributes = new Map<string, string>();

  /** Liste des classes de l'élément. */
  public readonly classList = {
    add: (token: string): void => {
      this.classes.add(token);
    },
    remove: (token: string): void => {
      this.classes.delete(token);
    },
    contains: (token: string): boolean => this.classes.has(token),
  };

  /**
   * Pose un attribut.
   *
   * @param name Nom de l'attribut.
   * @param value Valeur de l'attribut.
   */
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
}

/**
 * Construit une ligne de vente en attente — `D2`.
 *
 * @param id Identifiant local de la vente.
 * @param status Statut de la vente.
 * @returns La ligne.
 */
function pendingSaleFixture(
  id: string,
  status: OfflinePendingSaleRow["status"] = "pending",
): OfflinePendingSaleRow {
  return {
    id,
    payload: {
      shiftId: "shift-preuve",
      sourceTicketId: null,
      customerId: null,
      lines: [],
      ticketDiscountCents: 0,
      entries: [{ method: "CASH", amountCents: 100, reference: null }],
      credit: null,
      managerAuthorizations: [],
      loyaltyPointsToRedeem: 0,
    },
    createdAt: "2026-11-26T08:00:00.000Z",
    status,
    cashierName: "Caissier de la preuve",
    total: "1.00",
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("indicateur réseau — rendu des deux états (FCT-904, D2)", () => {
  it("rend l'état nominal « En ligne », discret et sans nombre", () => {
    const model = resolveNetworkIndicator({ isOnline: true, pendingCount: 0 });

    const markup = renderToStaticMarkup(
      createElement(NetworkIndicatorView, { model, label: "En ligne" }),
    );

    expect(markup).toContain("En ligne");
    expect(markup).toContain("🌐");
    expect(markup).not.toContain("0 vente");
    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-live="polite"');
  });

  it("rend l'état d'alerte « Hors-ligne — N ventes en attente »", () => {
    const model = resolveNetworkIndicator({ isOnline: false, pendingCount: 7 });

    const markup = renderToStaticMarkup(
      createElement(NetworkIndicatorView, {
        model,
        label: "Hors-ligne — 7 ventes en attente",
      }),
    );

    expect(markup).toContain("Hors-ligne — 7 ventes en attente");
    expect(markup).toContain("⚠️");
    expect(markup).toContain('data-network-tone="offline"');
  });

  it("n'affiche aucun nombre quand le compteur est inconnu", () => {
    const model = resolveNetworkIndicator({ isOnline: false, pendingCount: null });

    const markup = renderToStaticMarkup(
      createElement(NetworkIndicatorView, {
        model,
        label: "Hors-ligne — comptage des ventes en attente en cours",
      }),
    );

    expect(markup).not.toContain("undefined");
    expect(markup).not.toContain("NaN");
    expect(markup).not.toMatch(/\b0 ventes?\b/);
  });

  it("porte l'information dans le texte, jamais dans la seule couleur", () => {
    const model = resolveNetworkIndicator({ isOnline: false, pendingCount: 1 });

    const markup = renderToStaticMarkup(
      createElement(NetworkIndicatorView, {
        model,
        label: "Hors-ligne — 1 vente en attente",
      }),
    );

    /* L'icône **et** le libellé portent le sens (`D12`). */
    expect(markup).toContain("⚠️");
    expect(markup).toContain("1 vente en attente");
  });
});

describe("indicateur réseau — nombre exact des ventes en attente (FCT-904, D2, D3)", () => {
  it("compte exactement les ventes locales en attente", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.put(pendingSaleFixture("vente-1"));
    await store.pendingSales.put(pendingSaleFixture("vente-2"));
    await store.pendingSales.put(pendingSaleFixture("vente-3", "sent"));
    await store.pendingSales.put(pendingSaleFixture("vente-4", "partial"));
    await store.pendingSales.put(pendingSaleFixture("vente-5", "conflict"));

    expect(await countOfflinePendingSales(store)).toBe(2);
  });

  it("ne lit jamais plus que les ventes `pending`", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.put(pendingSaleFixture("vente-1", "sending"));
    await store.pendingSales.put(pendingSaleFixture("vente-2", "sent"));

    expect(await countOfflinePendingSales(store)).toBe(0);
  });
});

describe("Mode ENEO Outage — bouton en un clic (FCT-905, D5, D10, D12)", () => {
  it("porte `aria-pressed` et l'icône du mode courant", () => {
    const normal = renderToStaticMarkup(
      createElement(EneoModeToggleView, {
        mode: ENEO_MODE_NORMAL,
        label: "Mode ENEO Outage",
        tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
        onToggle: (): void => undefined,
      }),
    );

    expect(normal).toContain('aria-pressed="false"');
    expect(normal).toContain("☀️");
    expect(normal).toContain('aria-label="Mode ENEO Outage"');

    const oled = renderToStaticMarkup(
      createElement(EneoModeToggleView, {
        mode: ENEO_MODE_OLED,
        label: "Mode ENEO Outage",
        tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
        onToggle: (): void => undefined,
      }),
    );

    expect(oled).toContain('aria-pressed="true"');
    expect(oled).toContain("📴");
  });

  it("n'expose qu'une seule action : un clic vaut une bascule", () => {
    const onToggle = vi.fn();

    const element = EneoModeToggleView({
      mode: ENEO_MODE_NORMAL,
      label: "Mode ENEO Outage",
      tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
      onToggle,
    }) as ReactElement<{ readonly onClick: () => void }>;

    element.props.onClick();

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("change d'état au clic : le bouton passe de « non pressé » à « pressé »", () => {
    const storage = new FakeStorage();
    const root = new FakeRoot();

    let mode: EneoMode = ENEO_MODE_NORMAL;

    const render = (): string =>
      renderToStaticMarkup(
        createElement(EneoModeToggleView, {
          mode,
          label: "Mode ENEO Outage",
          tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
          onToggle: (): void => {
            mode = toggleEneoMode(mode, { storage, element: root });
          },
        }),
      );

    const before = render();

    expect(before).toContain('aria-pressed="false"');
    expect(before).toContain("☀️");

    /* Un **seul** clic : l'état du bouton change. */
    const element = EneoModeToggleView({
      mode,
      label: "Mode ENEO Outage",
      tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
      onToggle: (): void => {
        mode = toggleEneoMode(mode, { storage, element: root });
      },
    }) as ReactElement<{ readonly onClick: () => void }>;

    element.props.onClick();

    const after = render();

    expect(after).toContain('aria-pressed="true"');
    expect(after).toContain("📴");
    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_OLED);
  });

  it("bascule le thème et la préférence en un clic", () => {
    const storage = new FakeStorage();
    const root = new FakeRoot();

    const next = toggleEneoMode(ENEO_MODE_NORMAL, {
      storage,
      element: root,
    });

    expect(next).toBe(ENEO_MODE_OLED);
    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
    expect(root.attributes.get("data-eneo-mode")).toBe(ENEO_MODE_OLED);
    expect(storage.getItem(ENEO_MODE_STORAGE_KEY)).toBe(ENEO_MODE_OLED);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_OLED);

    /* Le clic suivant revient au thème clair : la boucle est stable. */
    const back = toggleEneoMode(next, { storage, element: root });

    expect(back).toBe(ENEO_MODE_NORMAL);
    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(false);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);
  });

  it("applique le mode sans jamais lever quand le poste refuse le stockage", () => {
    const root = new FakeRoot();

    expect(() => {
      applyEneoMode(root, ENEO_MODE_OLED);
    }).not.toThrow();

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
  });
});

describe("P5.3 — zéro écriture, zéro requête (D13)", () => {
  it("ne produit aucune écriture ni aucune requête pendant le rendu", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.put(pendingSaleFixture("vente-1"));

    const writes = {
      put: vi.spyOn(store.pendingSales, "put"),
      putMany: vi.spyOn(store.pendingSales, "putMany"),
      delete: vi.spyOn(store.pendingSales, "delete"),
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const model = resolveNetworkIndicator({
      isOnline: false,
      pendingCount: await countOfflinePendingSales(store),
    });

    renderToStaticMarkup(
      createElement(NetworkIndicatorView, {
        model,
        label: "Hors-ligne — 1 vente en attente",
      }),
    );

    renderToStaticMarkup(
      createElement(EneoModeToggleView, {
        mode: ENEO_MODE_NORMAL,
        label: "Mode ENEO Outage",
        tooltip: "Mode ENEO Outage — thème OLED noir (#09090B)",
        onToggle: (): void => undefined,
      }),
    );

    /* La lecture du compteur est une **lecture** : aucune écriture. */
    expect(writes.put).not.toHaveBeenCalled();
    expect(writes.putMany).not.toHaveBeenCalled();
    expect(writes.delete).not.toHaveBeenCalled();

    /* Aucune requête réseau n'est émise par l'indicateur. */
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("P5.3 — montage dans l'en-tête du shell (D1, D7)", () => {
  it("monte l'indicateur et le bouton dans l'en-tête", () => {
    const shell = readFileSync(
      `${ROOT}src/components/shell/app-shell.tsx`,
      "utf8",
    );

    expect(shell).toContain("<NetworkIndicator />");
    expect(shell).toContain("<EneoModeToggle />");

    const headerIndex = shell.indexOf("<header");
    const indicatorIndex = shell.indexOf("<NetworkIndicator />");

    expect(headerIndex).toBeGreaterThan(0);
    expect(indicatorIndex).toBeGreaterThan(headerIndex);
  });
});
