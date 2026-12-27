import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PLUS_SHEET_BODY_CLASS,
  PLUS_SHEET_CLOSE,
  PLUS_SHEET_CONTENT_CLASS,
  PLUS_SHEET_INITIAL_STATE,
  PLUS_SHEET_OPEN,
  plusSheetReducer,
} from "@/components/shell/plus-sheet";

/**
 * Preuve de l'**ergonomie de la feuille « Plus »** — le menu modal du shell
 * mobile (`UI-07`, `UI-08`, `NFR-07`).
 *
 * ## Les **deux** défauts corrigés
 *
 * | Défaut | Symptôme | Correctif |
 * | :--- | :--- | :--- |
 * | `D1` — la feuille **ne défile pas** | sur écran court, la déconnexion passe sous le bord inférieur : elle est **inatteignable** | le corps est **borné** (`max-h`) et **défile** (`overflow-y-auto`) |
 * | `D2` — la feuille **ne se ferme pas** à la sélection | la navigation cliente ne démonte pas le shell : la feuille reste **ouverte par-dessus** la page d'arrivée | chaque entrée — et la déconnexion — **referme** la feuille |
 *
 * ## La méthode : **règles pures** + **câblage relu**
 *
 * La feuille est un **client React** : elle dépend de Next.js, de Radix et de
 * `next-intl`, et le runner de tests du dépôt s'exécute en environnement
 * **node** (ni `jsdom`, ni Testing Library — aucune dépendance ne peut être
 * ajoutée). La feuille ne peut donc **pas** être montée hors application.
 *
 * La preuve contourne cette limite en **deux** temps :
 *
 * 1. **comportement** — les règles de la feuille sont **pures** et **exports**
 *    (`src/components/shell/plus-sheet.ts`) : elles sont **exécutées** ici
 *    (`plusSheetReducer`), et le composant livré les **consomme** ;
 * 2. **câblage** — le code livré est **relu** (`bottom-nav.tsx`,
 *    `sign-out-button.tsx`) : la preuve vérifie que le composant utilise
 *    bien ces règles, et non une copie.
 *
 * Aucune copie du code livré n'est donc testée : la preuve porte sur les
 * **symboles importés** et sur le **câblage** du composant.
 *
 * ## Les dents de la preuve
 *
 * - retirer `onClick={onSelect}` du lien de la feuille → le cas (e) échoue ;
 * - retirer `onSelect?.()` du bouton de déconnexion → le cas (f) échoue ;
 * - retirer `overflow-y-auto` du corps → le cas (c) échoue ;
 * - retirer la borne `max-h-[calc(90dvh_-_6rem)]` du corps → le cas (d)
 *   échoue ;
 * - ne plus lier `open` à l'état de la feuille → le cas (g) échoue ;
 * - ne plus refermer la feuille à la déconnexion → le cas (f) échoue.
 *
 * @example
 * npx vitest run src/lib/__tests__/plus-sheet-ergonomics.test.ts
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/**
 * Lit un fichier du dépôt.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readProjectFile(relativePath: string): string {
  return readFileSync(`${ROOT}${relativePath}`, "utf8");
}

/** Code livré de la barre basse — la feuille « Plus » y est rendue. */
const BOTTOM_NAV_SOURCE = readProjectFile("src/components/shell/bottom-nav.tsx");

/** Code livré du bouton de déconnexion — il referme la feuille. */
const SIGN_OUT_SOURCE = readProjectFile("src/components/shell/sign-out-button.tsx");

/** Bloc du lien de la feuille « Plus » (dernière fonction du fichier). */
const SHEET_LINK_SOURCE = BOTTOM_NAV_SOURCE.slice(
  BOTTOM_NAV_SOURCE.indexOf("function SheetLink("),
);

describe("feuille « Plus » — fermeture à la sélection", () => {
  it("l'état ouvert du dialogue passe à false", () => {
    expect(plusSheetReducer({ isOpen: true }, PLUS_SHEET_CLOSE).isOpen).toBe(false);
  });

  it("l'état initial de la feuille est fermé", () => {
    expect(PLUS_SHEET_INITIAL_STATE.isOpen).toBe(false);
  });

  it("l'ouverture de la feuille passe l'état à true", () => {
    expect(plusSheetReducer(PLUS_SHEET_INITIAL_STATE, PLUS_SHEET_OPEN).isOpen).toBe(
      true,
    );
  });

  it("une fermeture sur une feuille fermée conserve l'état", () => {
    expect(plusSheetReducer(PLUS_SHEET_INITIAL_STATE, PLUS_SHEET_CLOSE)).toBe(
      PLUS_SHEET_INITIAL_STATE,
    );
  });

  it("le dialogue est piloté par l'état réel de la feuille", () => {
    expect(BOTTOM_NAV_SOURCE).toContain("open={sheetState.isOpen}");
    expect(BOTTOM_NAV_SOURCE).toContain(
      "dispatchSheet(nextOpen ? PLUS_SHEET_OPEN : PLUS_SHEET_CLOSE);",
    );
  });

  it("le bouton « Plus » reflète l'état réel de la feuille", () => {
    expect(BOTTOM_NAV_SOURCE).toContain("aria-expanded={sheetState.isOpen}");
  });

  it("chaque entrée referme la feuille avant la navigation", () => {
    expect(BOTTOM_NAV_SOURCE).toContain(
      "<SheetLink key={entry.id} entry={entry} onSelect={closeSheet} />",
    );
    expect(SHEET_LINK_SOURCE).toContain("onClick={onSelect}");
  });

  it("la déconnexion referme la feuille", () => {
    expect(BOTTOM_NAV_SOURCE).toContain("<SignOutButton onSelect={closeSheet} />");
    expect(SIGN_OUT_SOURCE).toContain("onSelect?.();");
  });
});

describe("feuille « Plus » — défilement borné", () => {
  it("le corps porte un défilement vertical", () => {
    expect(PLUS_SHEET_BODY_CLASS).toContain("overflow-y-auto");
  });

  it("le corps est borné en hauteur", () => {
    expect(PLUS_SHEET_BODY_CLASS).toContain("max-h-[calc(90dvh_-_6rem)]");
  });

  it("la feuille est bornée à la hauteur de l'écran", () => {
    expect(PLUS_SHEET_CONTENT_CLASS).toContain("max-h-[90dvh]");
  });

  it("le défilement ne se chaîne pas à la page du fond", () => {
    expect(PLUS_SHEET_BODY_CLASS).toContain("overscroll-contain");
  });

  it("le corps rendu est le corps borné livré", () => {
    expect(BOTTOM_NAV_SOURCE).toContain("<div className={PLUS_SHEET_BODY_CLASS}>");
  });

  it("le corps defectueux — sans borne ni défilement — a disparu", () => {
    expect(BOTTOM_NAV_SOURCE).not.toContain(
      'className="flex flex-col gap-3 px-6 pb-8 pt-2"',
    );
  });
});
