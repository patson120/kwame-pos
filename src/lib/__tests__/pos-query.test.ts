import { describe, expect, it } from "vitest";

import {
  POS_PAGE_SIZE,
  POS_SEARCH_MAX_LENGTH,
  buildPosHref,
  normalizePosSearchTerm,
  parsePosQuery,
} from "@/lib/pos-query";

/**
 * Tests de l'état de recherche de la grille du terminal — `FCT-302`.
 *
 * L'état vit dans l'**URL** : il doit donc être **rejouable** (une URL
 * partagée rouvre la même grille) et **robuste** (un paramètre corrompu ne
 * doit jamais faire échouer l'écran).
 */

describe("état de recherche de la grille (FCT-302)", () => {
  it("lit un état vide par défaut", () => {
    expect(parsePosQuery({})).toEqual({
      search: "",
      categoryId: null,
      page: 1,
    });
  });

  it("lit les paramètres de l'URL", () => {
    expect(
      parsePosQuery({ q: "riz", category: "abc", page: "3" }),
    ).toEqual({
      search: "riz",
      categoryId: "abc",
      page: 3,
    });
  });

  it("ignore les paramètres invalides", () => {
    expect(
      parsePosQuery({ q: "   ", category: "  ", page: "-2" }),
    ).toEqual({
      search: "",
      categoryId: null,
      page: 1,
    });

    expect(parsePosQuery({ page: "abc" }).page).toBe(1);
    expect(parsePosQuery({ page: "0" }).page).toBe(1);
  });

  it("borne la longueur du terme de recherche", () => {
    const long = "a".repeat(POS_SEARCH_MAX_LENGTH + 50);

    expect(parsePosQuery({ q: long }).search.length).toBe(
      POS_SEARCH_MAX_LENGTH,
    );
  });

  it("ne retient que la première valeur d'un paramètre répété", () => {
    expect(parsePosQuery({ q: ["riz", "sucre"] }).search).toBe("riz");
  });

  it("construit une URL canonique", () => {
    expect(buildPosHref({ search: "", categoryId: null, page: 1 })).toBe(
      "/pos",
    );

    expect(
      buildPosHref({ search: "riz", categoryId: "abc", page: 2 }),
    ).toBe("/pos?q=riz&category=abc&page=2");
  });

  it("fait l'aller-retour entre lecture et écriture de l'URL", () => {
    const state = { search: "riz dinor", categoryId: "abc", page: 2 };
    const href = buildPosHref(state);
    const query = href.slice("/pos?".length);
    const params = new URLSearchParams(query);

    expect(parsePosQuery(Object.fromEntries(params.entries()))).toEqual(state);
  });

  it("retire les jokers SQL du terme de recherche", () => {
    expect(normalizePosSearchTerm("  riz%_dinor  ")).toBe("rizdinor");
    expect(normalizePosSearchTerm("%")).toBe("");
  });

  it("borne la taille de page de la grille", () => {
    expect(POS_PAGE_SIZE).toBeGreaterThan(0);
    expect(POS_PAGE_SIZE).toBeLessThanOrEqual(60);
  });
});
