import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  applyEneoMode,
  buildEneoModePrepareScript,
  ENEO_DARK_CLASS,
  ENEO_MODE_ATTRIBUTE,
  ENEO_MODE_NORMAL,
  ENEO_MODE_OLED,
  ENEO_MODE_PREPARE_SCRIPT,
  ENEO_MODE_STORAGE_KEY,
  isEneoMode,
  nextEneoMode,
  readEneoMode,
  toggleEneoMode,
  writeEneoMode,
  type EneoElement,
  type EneoStorage,
} from "@/lib/offline/eneo-mode";
import {
  resolveNetworkIndicator,
  type NetworkIndicatorTone,
} from "@/lib/offline/network-indicator";

/**
 * Tests de **domaine** du sous-lot `P5.3` — `FCT-904`, `FCT-905`, `UI-09`,
 * `CTX-01`, `I18N-03`, `NFR-07`, `NFR-05`, `D1`…`D14`.
 *
 * Les règles vérifiées ici sont **celles du poste** : le libellé de
 * l'indicateur, la persistance du Mode ENEO Outage, le script inline de
 * préparation, et la lisibilité du thème OLED (contrastes AA mesurés).
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/**
 * Traducteur du namespace `offline`, pour une locale donnée.
 *
 * @param locale Locale de la traduction.
 * @returns Le traducteur.
 */
function offlineTranslator(locale: "fr" | "en") {
  const translator = createTranslator({
    locale,
    messages: locale === "fr" ? frCatalog : enCatalog,
    namespace: "offline",
  });

  return translator as unknown as (
    key: string,
    values?: Record<string, string | number>,
  ) => string;
}

/**
 * Stockage local **simulé** — `D6`.
 */
class FakeStorage implements EneoStorage {
  /** Valeurs conservées. */
  private readonly values = new Map<string, string>();

  /** Erreur levée à la lecture, si le poste refuse le stockage. */
  public failOnRead = false;

  /** Erreur levée à l'écriture, si le poste refuse le stockage. */
  public failOnWrite = false;

  /**
   * Lit une valeur.
   *
   * @param key Clé lue.
   * @returns La valeur, ou `null`.
   */
  getItem(key: string): string | null {
    if (this.failOnRead) {
      throw new Error("stockage refusé");
    }

    return this.values.get(key) ?? null;
  }

  /**
   * Écrit une valeur.
   *
   * @param key Clé écrite.
   * @param value Valeur écrite.
   */
  setItem(key: string, value: string): void {
    if (this.failOnWrite) {
      throw new Error("stockage refusé");
    }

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
 * Calcule le ratio de contraste WCAG entre deux couleurs RVB.
 *
 * @param foreground Couleur du texte.
 * @param background Couleur du fond.
 * @returns Le ratio, arrondi au centième.
 */
function contrastRatio(
  foreground: readonly [number, number, number],
  background: readonly [number, number, number],
): number {
  const luminance = (color: readonly [number, number, number]): number => {
    const channels = color.map((channel) => {
      const ratio = channel / 255;

      return ratio <= 0.04045
        ? ratio / 12.92
        : ((ratio + 0.055) / 1.055) ** 2.4;
    });

    const [red = 0, green = 0, blue = 0] = channels;

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };

  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));

  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

/**
 * Convertit une couleur HSL en RVB — utilitaire de test.
 *
 * @param hue Teinte, en degrés.
 * @param saturation Saturation, en pourcentage.
 * @param lightness Luminosité, en pourcentage.
 * @returns La couleur RVB.
 */
function hslToRgb(
  hue: number,
  saturation: number,
  lightness: number,
): readonly [number, number, number] {
  const h = hue / 360;
  const s = saturation / 100;
  const l = lightness / 100;

  if (s === 0) {
    const grey = Math.round(l * 255);

    return [grey, grey, grey];
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  const channel = (t: number): number => {
    let value = t;

    if (value < 0) {
      value += 1;
    }

    if (value > 1) {
      value -= 1;
    }

    if (value < 1 / 6) {
      return p + (q - p) * 6 * value;
    }

    if (value < 1 / 2) {
      return q;
    }

    if (value < 2 / 3) {
      return p + (q - p) * (2 / 3 - value) * 6;
    }

    return p;
  };

  return [
    Math.round(channel(h + 1 / 3) * 255),
    Math.round(channel(h) * 255),
    Math.round(channel(h - 1 / 3) * 255),
  ];
}

/**
 * Superpose une couleur translucide sur un fond — utilitaire de test.
 *
 * @param overlay Couleur superposée.
 * @param background Couleur de fond.
 * @param alpha Opacité de la superposition.
 * @returns La couleur résultante.
 */
function blend(
  overlay: readonly [number, number, number],
  background: readonly [number, number, number],
  alpha: number,
): readonly [number, number, number] {
  return [
    Math.round(overlay[0] * alpha + background[0] * (1 - alpha)),
    Math.round(overlay[1] * alpha + background[1] * (1 - alpha)),
    Math.round(overlay[2] * alpha + background[2] * (1 - alpha)),
  ];
}

/**
 * Lit un jeton du bloc `.dark` de `globals.css`.
 *
 * Les jetons sont soit en HSL (`240 10% 4%`), soit en triplets RVB exacts
 * (`245 158 11` pour l'ambre de marque).
 *
 * @param block Bloc CSS `.dark`.
 * @param token Nom du jeton.
 * @returns La couleur RVB du jeton.
 */
function readDarkToken(
  block: string,
  token: string,
): readonly [number, number, number] {
  const match = new RegExp(`${token}:\\s*([^;]+);`).exec(block);

  expect(match, `jeton « ${token} » introuvable dans le thème OLED`).not.toBeNull();

  const raw = (match?.[1] ?? "").trim();
  const parts = raw.split(/\s+/);

  if (raw.includes("%")) {
    const hue = Number(parts[0]);
    const saturation = Number((parts[1] ?? "0").replace("%", ""));
    const lightness = Number((parts[2] ?? "0").replace("%", ""));

    return hslToRgb(hue, saturation, lightness);
  }

  return [
    Number(parts[0] ?? 0),
    Number(parts[1] ?? 0),
    Number(parts[2] ?? 0),
  ];
}

describe("indicateur réseau — libellé selon l'état et le nombre (FCT-904, D2)", () => {
  it("affiche « En ligne » quand le poste est en ligne, sans nombre", () => {
    const model = resolveNetworkIndicator({ isOnline: true, pendingCount: 0 });

    expect(model.tone).toBe<NetworkIndicatorTone>("online");
    expect(model.showsPendingCount).toBe(false);

    const fr = offlineTranslator("fr");

    expect(fr("indicator.online")).toBe("En ligne");
  });

  it("affiche « Hors-ligne — N ventes en attente », au pluriel exact", () => {
    const fr = offlineTranslator("fr");
    const en = offlineTranslator("en");

    for (const count of [1, 7]) {
      const model = resolveNetworkIndicator({ isOnline: false, pendingCount: count });

      expect(model.tone).toBe<NetworkIndicatorTone>("offline");
      expect(model.showsPendingCount).toBe(true);
      expect(model.pendingCount).toBe(count);

      expect(fr("indicator.offline", { count })).toBe(
        `Hors-ligne — ${String(count)} ${count === 1 ? "vente" : "ventes"} en attente`,
      );
      expect(en("indicator.offline", { count })).toBe(
        `Offline — ${String(count)} ${count === 1 ? "sale" : "sales"} waiting for synchronization`,
      );
    }
  });

  it("n'annonce jamais « 0 » : le compteur inconnu reste inconnu", () => {
    const model = resolveNetworkIndicator({ isOnline: false, pendingCount: null });

    expect(model.tone).toBe<NetworkIndicatorTone>("offline");
    expect(model.showsPendingCount).toBe(false);
    expect(model.pendingCount).toBeNull();

    const fr = offlineTranslator("fr");

    expect(fr("indicator.offlineUnknown")).toContain("Hors-ligne");
    expect(fr("indicator.offlineUnknown")).not.toContain("0 ventes");

    /*
     * La base locale inaccessible est un cas **distinct** de la lecture en
     * cours : le nombre est alors indisponible, et non nul (`D2`).
     */
    expect(fr("indicator.offlineUnavailable")).toContain("Hors-ligne");
    expect(fr("indicator.offlineUnavailable")).not.toContain("0 ventes");
  });

  it("annonce le pluriel « aucune » quand le compteur vaut zéro", () => {
    const fr = offlineTranslator("fr");

    expect(fr("indicator.offline", { count: 0 })).toBe(
      "Hors-ligne — aucune vente en attente",
    );

    /*
     * Un compteur **connu** à zéro n'est pas un compteur **inconnu** : hors
     * ligne, l'indicateur annonce donc « aucune vente en attente », et non
     * « comptage en cours » (`D2`).
     */
    const model = resolveNetworkIndicator({ isOnline: false, pendingCount: 0 });

    expect(model.showsPendingCount).toBe(true);
    expect(model.pendingCount).toBe(0);
  });
});

describe("Mode ENEO Outage — persistance et bascule (FCT-905, D5, D6)", () => {
  it("persiste le mode sous une clé versionnée", () => {
    expect(ENEO_MODE_STORAGE_KEY).toBe("kwame.eneo-mode.v1");
    expect(ENEO_MODE_STORAGE_KEY).toMatch(/\.v\d+$/);
  });

  it("ne reconnaît que les deux modes connus", () => {
    expect(isEneoMode(ENEO_MODE_NORMAL)).toBe(true);
    expect(isEneoMode(ENEO_MODE_OLED)).toBe(true);
    expect(isEneoMode("dark")).toBe(false);
    expect(isEneoMode(null)).toBe(false);
    expect(isEneoMode(1)).toBe(false);
  });

  it("bascule d'un mode à l'autre", () => {
    expect(nextEneoMode(ENEO_MODE_NORMAL)).toBe(ENEO_MODE_OLED);
    expect(nextEneoMode(ENEO_MODE_OLED)).toBe(ENEO_MODE_NORMAL);
  });

  it("lit la préférence persistée et l'écrit", () => {
    const storage = new FakeStorage();

    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);

    expect(writeEneoMode(storage, ENEO_MODE_OLED)).toBe(true);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_OLED);

    expect(writeEneoMode(storage, ENEO_MODE_NORMAL)).toBe(true);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);
  });

  it("ne lève jamais quand le stockage est illisible", () => {
    const storage = new FakeStorage();

    storage.failOnRead = true;

    expect(() => readEneoMode(storage)).not.toThrow();
    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);

    storage.failOnWrite = true;

    expect(() => writeEneoMode(storage, ENEO_MODE_OLED)).not.toThrow();
    expect(writeEneoMode(storage, ENEO_MODE_OLED)).toBe(false);
  });

  it("ne lève jamais quand le stockage est absent", () => {
    expect(readEneoMode(null)).toBe(ENEO_MODE_NORMAL);
    expect(writeEneoMode(undefined, ENEO_MODE_OLED)).toBe(false);
  });

  it("traite une valeur illisible comme une absence de préférence", () => {
    const storage = new FakeStorage();

    storage.setItem(ENEO_MODE_STORAGE_KEY, "d unbekannte-Variante");

    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);
  });

  it("applique la classe OLED sur l'élément du poste", () => {
    const root = new FakeRoot();

    applyEneoMode(root, ENEO_MODE_OLED);

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
    expect(root.attributes.get(ENEO_MODE_ATTRIBUTE)).toBe(ENEO_MODE_OLED);

    applyEneoMode(root, ENEO_MODE_NORMAL);

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(false);
    expect(root.attributes.get(ENEO_MODE_ATTRIBUTE)).toBe(ENEO_MODE_NORMAL);
  });

  it("bascule en un clic : classe appliquée et préférence persistée", () => {
    const storage = new FakeStorage();
    const root = new FakeRoot();

    const after = toggleEneoMode(ENEO_MODE_NORMAL, {
      storage,
      element: root,
    });

    expect(after).toBe(ENEO_MODE_OLED);
    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_OLED);

    const back = toggleEneoMode(after, { storage, element: root });

    expect(back).toBe(ENEO_MODE_NORMAL);
    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(false);
    expect(readEneoMode(storage)).toBe(ENEO_MODE_NORMAL);
  });
});

describe("Mode ENEO Outage — script inline de préparation (FCT-905, D6)", () => {
  it("pose la classe OLED avant l'hydratation quand le mode est persisté", () => {
    const root = new FakeRoot();

    runInNewContext(ENEO_MODE_PREPARE_SCRIPT, {
      window: { localStorage: { getItem: () => ENEO_MODE_OLED } },
      document: { documentElement: root },
    });

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(true);
    expect(root.attributes.get(ENEO_MODE_ATTRIBUTE)).toBe(ENEO_MODE_OLED);
  });

  it("laisse le thème clair quand aucune préférence n'est persistée", () => {
    const root = new FakeRoot();

    runInNewContext(ENEO_MODE_PREPARE_SCRIPT, {
      window: { localStorage: { getItem: () => null } },
      document: { documentElement: root },
    });

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(false);
  });

  it("absorbe une lecture de stockage impossible", () => {
    const root = new FakeRoot();

    expect(() => {
      runInNewContext(ENEO_MODE_PREPARE_SCRIPT, {
        window: {
          localStorage: {
            getItem: (): string => {
              throw new Error("stockage refusé");
            },
          },
        },
        document: { documentElement: root },
      });
    }).not.toThrow();

    expect(root.classes.has(ENEO_DARK_CLASS)).toBe(false);
  });

  it("porte la clé de persistance et la classe de thème", () => {
    expect(ENEO_MODE_PREPARE_SCRIPT).toContain(ENEO_MODE_STORAGE_KEY);
    expect(ENEO_MODE_PREPARE_SCRIPT).toContain(ENEO_DARK_CLASS);
    expect(ENEO_MODE_PREPARE_SCRIPT).toContain("try{");
    expect(ENEO_MODE_PREPARE_SCRIPT).not.toContain("</script");
    expect(buildEneoModePrepareScript()).toBe(ENEO_MODE_PREPARE_SCRIPT);
  });

  it("est inséré dans le layout racine, avant le contenu rendu", () => {
    const layout = readFileSync(`${ROOT}src/app/layout.tsx`, "utf8");

    expect(layout).toContain("ENEO_MODE_PREPARE_SCRIPT");
    expect(layout).toContain("suppressHydrationWarning");

    const scriptIndex = layout.indexOf("<script dangerouslySetInnerHTML");
    const providerIndex = layout.indexOf("<NextIntlClientProvider");

    expect(scriptIndex).toBeGreaterThan(0);
    expect(providerIndex).toBeGreaterThan(scriptIndex);
  });
});

describe("Mode ENEO Outage — lisibilité du thème OLED (UI-09, D9, NFR-07)", () => {
  it("atteint le contraste AA sur les écrans clés", () => {
    const globals = readFileSync(`${ROOT}src/app/globals.css`, "utf8");
    const start = globals.indexOf(".dark {");
    const block = globals.slice(start, globals.indexOf("}", start));

    const background = readDarkToken(block, "--background");
    const foreground = readDarkToken(block, "--foreground");

    /* Le fond OLED est bien le noir `#09090B` annoncé par le CDC. */
    expect(background).toEqual([9, 9, 11]);

    const pairs: readonly {
      readonly label: string;
      readonly foreground: readonly [number, number, number];
      readonly background: readonly [number, number, number];
      readonly minimum: number;
    }[] = [
      {
        label: "texte courant sur le fond",
        foreground,
        background,
        minimum: 4.5,
      },
      {
        label: "texte courant sur une carte",
        foreground: readDarkToken(block, "--card-foreground"),
        background: readDarkToken(block, "--card"),
        minimum: 4.5,
      },
      {
        label: "texte courant sur une fenêtre surgissante",
        foreground: readDarkToken(block, "--popover-foreground"),
        background: readDarkToken(block, "--popover"),
        minimum: 4.5,
      },
      {
        label: "texte d'une surface survolée",
        foreground: readDarkToken(block, "--secondary-foreground"),
        background: readDarkToken(block, "--secondary"),
        minimum: 4.5,
      },
      {
        label: "texte secondaire sur le fond",
        foreground: readDarkToken(block, "--muted-foreground"),
        background,
        minimum: 4.5,
      },
      {
        label: "texte secondaire sur une carte",
        foreground: readDarkToken(block, "--muted-foreground"),
        background: readDarkToken(block, "--card"),
        minimum: 4.5,
      },
      {
        label: "texte secondaire sur une surface survolée",
        foreground: readDarkToken(block, "--muted-foreground"),
        background: readDarkToken(block, "--muted"),
        minimum: 4.5,
      },
      {
        label: "texte d'un bouton principal",
        foreground: readDarkToken(block, "--primary-foreground"),
        background: readDarkToken(block, "--primary"),
        minimum: 4.5,
      },
      {
        label: "texte d'un bouton d'alerte",
        foreground: readDarkToken(block, "--accent-foreground"),
        background: readDarkToken(block, "--accent"),
        minimum: 4.5,
      },
      {
        label: "texte d'un bouton destructeur",
        foreground: readDarkToken(block, "--destructive-foreground"),
        background: readDarkToken(block, "--destructive"),
        minimum: 4.5,
      },
      {
        label: "bordure sur le fond (WCAG 1.4.11)",
        foreground: readDarkToken(block, "--border"),
        background,
        minimum: 3,
      },
      {
        label: "champ de saisie sur le fond (WCAG 1.4.11)",
        foreground: readDarkToken(block, "--input"),
        background,
        minimum: 3,
      },
      {
        label: "anneau de focus sur le fond (WCAG 1.4.11)",
        foreground: readDarkToken(block, "--ring"),
        background,
        minimum: 3,
      },
      {
        /*
         * L'indicateur hors ligne pose l'ambre de marque **translucide**
         * (`bg-accent/15`) sur le fond OLED : le contraste du texte est donc
         * mesuré sur le fond **réellement** obtenu.
         */
        label: "indicateur hors ligne (texte sur l'ambre translucide)",
        foreground,
        background: blend(
          readDarkToken(block, "--accent"),
          background,
          0.15,
        ),
        minimum: 4.5,
      },
    ];

    for (const pair of pairs) {
      const ratio = contrastRatio(pair.foreground, pair.background);

      expect(
        ratio,
        `${pair.label} — ratio ${String(ratio)} (minimum ${String(pair.minimum)})`,
      ).toBeGreaterThanOrEqual(pair.minimum);
    }
  });
});

describe("Mode ENEO Outage — icônes et thème (UI-09, D5)", () => {
  it("affiche l'icône 📴 en mode OLED et ☀️ en mode normal", () => {
    const toggle = readFileSync(
      `${ROOT}src/components/offline/eneo-mode-toggle.tsx`,
      "utf8",
    );

    expect(toggle).toContain("📴");
    expect(toggle).toContain("☀️");
    expect(toggle).toContain("aria-pressed");
  });

  it("affiche l'icône 🌐 en ligne et ⚠️ hors ligne", () => {
    const indicator = readFileSync(
      `${ROOT}src/components/offline/network-indicator.tsx`,
      "utf8",
    );

    expect(indicator).toContain("🌐");
    expect(indicator).toContain("⚠️");
    expect(indicator).toContain('role="status"');
  });
});
