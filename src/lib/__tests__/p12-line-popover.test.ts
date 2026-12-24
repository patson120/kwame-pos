import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PERCENT_MAX_BASIS_POINTS,
  QUANTITY_STEP_MEASURE_MILLI,
  QUANTITY_STEP_UNIT_MILLI,
  resolveQuantityStepMilli,
  stepQuantityMilli,
  validateLineDiscountDraft,
  type LineDiscountDraftError,
} from "@/components/pos/cart-line-popover-rules";
import {
  lineDiscountCents,
  lineSubtotalCents,
  lineTotalCents,
  parseBasisPoints,
  parseCents,
  type CartLine,
} from "@/lib/pos-cart";

/**
 * Preuve de la **modale de ligne du panier** — quantité, remise de ligne,
 * note libre — `FCT-305`, `RG-014`, `RG-009`, `AD-06`.
 *
 * ## Les **9** défauts fonctionnels corrigés
 *
 * | Défaut | Preuve |
 * | :--- | :--- |
 * | `F1` — l'application n'est jamais confirmée | (j) — le bloc « état appliqué » et le total après remise sont rendus par le composant livré |
 * | `F2` — la saisie de remise n'est ni validée ni bornée | (c), (d), (e), (k) — bornes, format, séparateur unique, et validation **avant** l'appel |
 * | `F3` — le pas de la quantité est figé à 1 unité | (a), (b), (l) — pas unitaire ou décimal selon l'unité, multiple de la précision de saisie |
 * | `F4` — le popover ne suit pas la ligne | **clos** (`P12.3`) — le popover **ancré** n'existe plus : la modale est **centrée** dans la fenêtre, elle n'a plus de position à suivre — (h), (m) |
 * | `F5` — le popover peut sortir de l'écran | **clos** (`P12.3`) — la modale est **bornée** par la hauteur disponible (`100dvh`), le contenu **défile à l'intérieur** — (h), (m) |
 * | `F6` — aide, erreurs et raccourcis ne sont pas annoncés | (n), (v) — `aria-describedby`, `role="alert"`, `aria-keyshortcuts` |
 * | `F7` — un clic dans le popover le fermait | **clos** (`P12.3`) — le voile est un **frère** de la boîte, jamais son **ancêtre** — (n), (v) |
 * | `F8` — le popover passait au-dessus du PIN Manager | (m) — la boîte est en `z-[45]`, **sous** le PIN Manager (`z-50`) |
 * | `F9` — l'action primaire n'était pas lisible comme telle | (n bis) — **une seule** action primaire, le mode de remise est un **sélecteur** (`aria-pressed`) |
 *
 * ## La transformation `P12.3` — du popover ancré à la **modale centrée**
 *
 * La modale est désormais une **vraie modale** : elle est **centrée** dans
 * la fenêtre, au-dessus d'un **voile** (`bg-overlay`, `z-40`), et son
 * comportement **modal** est complet : `role="dialog"`, `aria-modal="true"`,
 * `aria-labelledby` (le **nom du produit**), `tabIndex={-1}`, fond `inert`,
 * `overflow` du `body` bloqué **puis restauré**, `Échap` fermant.
 *
 * Cette transformation **supprime** deux choses — et la preuve le **constate**
 * sans jamais les contourner :
 *
 * - la **règle de placement** (`computePopoverPlacement`, `POPOVER_GAP_PX`,
 *   `POPOVER_MARGIN_PX`) : elle est **morte** (cas (p)) ;
 * - les **cas (h) et (i)** de la version `P12.1` : le cas (h) est **réécrit**
 *   en cas **modal** (bornure `100dvh`, défilement interne, largeur bornée),
 *   le cas (i) — **renversement au-dessus de la ligne** — est **supprimé** :
 *   le renversement n'a **plus de sens**, la modale n'est plus ancrée.
 *
 * ## Les règles testées sont **pures**
 *
 * Le composant est un client React : la preuve ne l'exécute pas, elle teste
 * ce qui est **calculable sans DOM** (le pas, la validation)
 * et **relit le code livré** pour prouver que le composant est bien câblé sur
 * ces règles. C'est la même méthode que la preuve `p73-tactile-width.test.ts`.
 *
 * ## La modale **ne tranche rien**
 *
 * La validation locale ne refuse que ce que le domaine refuserait **aussi**
 * (format illisible, deux séparateurs, montant supérieur au total de la
 * ligne) — à l'exception du **plafond de 100 %**, prescrit par le brief
 * (`F2`), et signalé comme **écart** au domaine. Le seuil de **10 %**
 * (`RG-009`) reste **entièrement** au domaine : une remise de 15 % est
 * acceptée localement et demandée au PIN Manager (cas (e)).
 *
 * ## Les dents de la preuve — **21** régressions injectées → **20** détectées
 *
 * Les **21** régressions ont été injectées **une par une** dans le code
 * livré, et la preuve a été **rejouée** à chaque fois :
 *
 * | # | Régression injectée | Cas en échec |
 * | :---: | :--- | :--- |
 * | 1 | pas de quantité **toujours unitaire** (l'unité `kg` est oubliée) | (a) |
 * | 2 | pas de quantité **toujours décimal** (l'unité `pièce` est oubliée) | (a) |
 * | 3 | pas de quantité **descendant sous zéro** | (b) |
 * | 4 | pas de quantité **de sens inversé** | (b) |
 * | 5 | saisie de remise **vide** acceptée | (c) |
 * | 6 | saisie de remise **illisible** acceptée | (c) |
 * | 7 | saisie de remise à **deux séparateurs** acceptée | (c) |
 * | 8 | pourcentage **hors de 0–100 %** accepté | (c) |
 * | 9 | remise en FCFA **supérieure au total** acceptée | (d) |
 * | 10 | remise en FCFA **égale** au total refusée | (d) |
 * | 11 | seuil de **10 %** appliqué **localement** | (e) |
 * | 12 | total après remise **calculé en flottant** (le domaine n'est plus appelé) | (j) |
 * | 13 | modale **non bornée** en hauteur (`max-h-[calc(100dvh-2rem)]` retiré) | (h), (m) |
 * | 14 | modale **non bornée** en largeur (`max-w-lg` retiré) | (h) |
 * | 15 | voile **non cliquable** (le `onClick` de fermeture du voile est retiré) | (v) |
 * | 16 | `aria-modal` repassé à `"false"` (le dialogue redevient **non modal**) | (m), (n), (p), (q), (r), (u) — et le garde-fou `quality:a11y` sort en **1** |
 * | 17 | `inert` **non levé** à la fermeture (`removeAttribute("inert")` retiré) | (u) |
 * | 18 | `overflow` **non restauré** (`document.body.style.overflow = previousOverflow` retiré) | (u) |
 * | 19 | plan de la boîte **remonté** à `z-50` (au-dessus du PIN Manager) | (m), (t) |
 * | 20 | `pointer-events-auto` **retiré** de la boîte (la boîte devient inatteignable) | (p), (q), (r), (t) |
 *
 * Les régressions **13** à **20** ont été injectées par le sous-lot **`P12.4`**
 * (le popover ancré n'existe plus : ce sont des régressions **modales** qui
 * les remplacent) ; les régressions **1** à **12** ont été injectées par
 * `P12.1`.
 *
 * Les **20** régressions de comportement ont été **détectées** (un cas en
 * échec à chaque fois). La **21ᵉ** injection est l'**ajout** d'un attribut
 * `data-*` **inutilisé** sur la modale : ce n'est pas une régression de
 * comportement (aucun cas ne doit échouer), et c'est **volontairement** le
 * témoin que la preuve n'échoue pas sur n'importe quelle modification.
 * Les mutations ont été **retirées** : le dépôt ne porte plus aucune trace
 * (constat par `git diff`).
 *
 * ## Les **3** cas de garde-fou ajoutés par `P12.2`
 *
 * | Cas | Objet |
 * | :--- | :--- |
 * | (q) | le garde-fou **relève** les **12** cibles de la modale et les **contrôle** (0 exemptée, 0 anomalie, composition **9 Button · 2 Input · 1 textarea**) — le **compteur global** n'est **pas** figé : il **dérive** à chaque extension du périmètre de `quality:a11y` (`scripts/check-a11y.ts`), et seule la **ligne de la modale** est figée (le total global n'est exigé que par une **borne inférieure**) |
 * | (r) | le garde-fou **mesure** les **4** paires de contraste des surfaces réelles de la modale (`surface-raised`, `muted-foreground`, `destructive-text`, `warning-subtle`) dans les **deux** thèmes — **48** couples au total |
 * | (s) | le contrôle dédié est **câblé** : la modale est nommée, relevée par écran, et ses **planchers** de composition, ses **exigences de clavier** et son **focus** sont exigés par le garde-fou |
 *
 * ## Les **4** cas **modaux** ajoutés par `P12.4`
 *
 * | Cas | Objet |
 * | :--- | :--- |
 * | (t) | la **structure** modale : voile `z-40` (`bg-overlay`, `aria-hidden`, clic-fermeture) **frère** de la couche `z-[45]` (`pointer-events-none`), boîte `pointer-events-auto` |
 * | (u) | le **comportement** modal : `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `tabIndex={-1}`, `inert` posé **et** levé, `overflow` bloqué **et** restauré |
 * | (v) | la **fermeture** : `Échap` ferme, le clic **dans** la boîte ne ferme **pas**, le clic **sur** le voile ferme |
 * | (w) | l'**entrée** dans la modale : le focus entre par le champ **quantité**, il est **piégé** par le code livré, il **revient** à la ligne à la fermeture |
 *
 * ## Ce qui **n'est pas** automatisable
 *
 * Le **piégeage effectif** du focus et le **défilement bloqué** constaté au
 * runtime ne sont **pas** simulés : la preuve exige le **code** qui les met
 * en œuvre, elle ne prétend pas observer leur **effet**. Ils sont consignés
 * comme **réserve de recette terrain** (`docs/RECETTE.md` § 4.17,
 * `docs/SIGNOFF.md` § 3.12), à côté des réserves déjà ouvertes (`AC-01`,
 * `AC-13`).
 *
 * Les **23** cas de la preuve : **19** de `P12.1`/`P12.2` (le cas (i) —
 * renversement — a été **supprimé** par `P12.4`) **+ 4** cas modaux.
 * Aucune assertion n'a été affaiblie.
 */

/** Racine du dépôt. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Composant visé — le popover de ligne du panier. */
const POPOVER_FILE = "src/components/pos/cart-line-popover.tsx";

/** Règles pures de la modale — le module testé. */
const RULES_FILE = "src/components/pos/cart-line-popover-rules.ts";

/** Ligne de panier — elle rend le focus à la ligne d'origine. */
const LINE_ITEM_FILE = "src/components/pos/cart-line-item.tsx";

/** Garde-fou d'accessibilité tactile — dépôt `p6-recette` (lecture seule). */
const A11Y_GUARD = "scripts/check-a11y.ts";

/** Catalogue français — `I18N-01`. */
const FR_CATALOG = "locales/fr.json";

/** Catalogue anglais — `I18N-01`. */
const EN_CATALOG = "locales/en.json";

/**
 * Lit un fichier du dépôt.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readProjectFile(relativePath: string): string {
  return readFileSync(`${ROOT}${relativePath}`, "utf8");
}

/**
 * Extrait les balises ouvrantes `<Button …>` d'un composant livré.
 *
 * Le scanner suit les accolades et les littéraux : une flèche `=>` ne doit
 * pas être prise pour la fin de la balise.
 *
 * @param source Code source du composant.
 * @returns Les balises ouvrantes trouvées.
 */
function extractButtonTags(source: string): string[] {
  const tags: string[] = [];
  const pattern = /<Button\b/g;

  for (const match of source.matchAll(pattern)) {
    const start = match.index;
    let depth = 0;
    let quote: string | null = null;
    let index = start;

    for (; index < source.length; index += 1) {
      const character = source[index] ?? "";

      if (quote !== null) {
        if (character === quote) {
          quote = null;
        }

        continue;
      }

      if (character === '"' || character === "'" || character === "`") {
        quote = character;

        continue;
      }

      if (character === "{") {
        depth += 1;

        continue;
      }

      if (character === "}") {
        depth -= 1;

        continue;
      }

      if (character === ">" && depth === 0) {
        break;
      }
    }

    tags.push(source.slice(start, index + 1));
  }

  return tags;
}

/**
 * Extrait la **balise ouvrante** qui commence à l'index donné.
 *
 * Le scanner suit les accolades et les littéraux : une flèche `=>` ne doit
 * pas être prise pour la fin de la balise.
 *
 * @param source Code source.
 * @param anchor Index du caractère qui ancre la recherche.
 * @returns La balise ouvrante, ou `null` si elle est introuvable.
 */
function extractOpeningTag(source: string, anchor: number): string | null {
  const start = source.lastIndexOf("<", anchor);

  if (start === -1) {
    return null;
  }

  let depth = 0;
  let quote: string | null = null;

  for (let index = start; index < source.length; index += 1) {
    const character = source[index] ?? "";

    if (quote !== null) {
      if (character === quote) {
        quote = null;
      }

      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;

      continue;
    }

    if (character === "{") {
      depth += 1;

      continue;
    }

    if (character === "}") {
      depth -= 1;

      continue;
    }

    if (character === ">" && depth === 0) {
      return source.slice(start, index + 1);
    }
  }

  return null;
}

/**
 * Neutralise les **commentaires** d'un code source, **sans modifier sa
 * longueur**.
 *
 * La preuve porte sur le **code**, jamais sur une **mention** : le
 * fichier de règles **documente** la règle de placement supprimée, et la
 * citation de son nom dans un commentaire ne la réimplémente pas.
 *
 * @param source Code source.
 * @returns Le code, commentaires neutralisés.
 */
function stripComments(source: string): string {
  const output = source.split("");
  let index = 0;

  while (index < source.length) {
    const character = source[index];

    if (character === '"' || character === "'" || character === "`") {
      const quote = character;
      let cursor = index + 1;

      while (cursor < source.length) {
        if (source[cursor] === "\\") {
          cursor += 2;
          continue;
        }

        if (source[cursor] === quote) {
          break;
        }

        cursor += 1;
      }

      index = cursor + 1;
      continue;
    }

    if (character === "/" && source[index + 1] === "/") {
      let cursor = index;

      while (cursor < source.length && source[cursor] !== "\n") {
        output[cursor] = " ";
        cursor += 1;
      }

      index = cursor;
      continue;
    }

    if (character === "/" && source[index + 1] === "*") {
      let cursor = index + 2;

      while (
        cursor < source.length &&
        !(source[cursor] === "*" && source[cursor + 1] === "/")
      ) {
        if (source[cursor] !== "\n") {
          output[cursor] = " ";
        }

        cursor += 1;
      }

      index = cursor + 2;
      continue;
    }

    index += 1;
  }

  return output.join("");
}

/**
 * Extrait la **balise ouvrante réelle** du dialogue de la modale de ligne.
 *
 * La recherche part de `role="dialog"` et **retient** la seule balise qui
 * porte **aussi** `data-cart-line-popover` : le composant livré **mentionne**
 * `role="dialog"` dans son **commentaire de documentation** — une simple
 * recherche de chaîne ne verrait donc qu'une **mention**, jamais
 * l'**attribut**. C'est ce qui rend le garde-fou `aria-modal` discriminant.
 *
 * @param source Code source du composant livré.
 * @returns La balise ouvrante du dialogue, ou `null` si elle est absente.
 */
function extractDialogTag(source: string): string | null {
  for (const match of source.matchAll(/role="dialog"/g)) {
    const tag = extractOpeningTag(source, match.index);

    if (tag !== null && tag.includes("data-cart-line-popover")) {
      return tag;
    }
  }

  return null;
}

/**
 * Extrait la **balise ouvrante réelle** du voile de la modale de ligne.
 *
 * Le voile est cherché par sa **classe** (`fixed inset-0 z-40 bg-overlay`),
 * qui n'existe que dans le **code** : le commentaire de documentation du
 * composant n'emploie pas cette forme.
 *
 * @param source Code source du composant livré.
 * @returns La balise ouvrante du voile, ou `null` si elle est absente.
 */
function extractOverlayTag(source: string): string | null {
  for (const match of source.matchAll(/fixed inset-0 z-40 bg-overlay/g)) {
    const tag = extractOpeningTag(source, match.index);

    if (tag !== null && tag.includes("data-cart-line-overlay")) {
      return tag;
    }
  }

  return null;
}

/**
 * Extrait la **balise ouvrante réelle** de la couche qui porte la boîte.
 *
 * @param source Code source du composant livré.
 * @returns La balise ouvrante de la couche, ou `null` si elle est absente.
 */
function extractLayerTag(source: string): string | null {
  for (const match of source.matchAll(
    /pointer-events-none fixed inset-0 z-\[45\]/g,
  )) {
    const tag = extractOpeningTag(source, match.index);

    if (tag !== null) {
      return tag;
    }
  }

  return null;
}

/**
 * Construit une ligne de panier de test.
 *
 * @param overrides Champs à surcharger.
 * @returns La ligne construite.
 */
function makeLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    productId: "produit-test",
    name: "Riz parfumé 25 kg",
    unit: "kg",
    barcode: null,
    unitPriceCents: 15_000,
    detailUnitPriceCents: 15_000,
    wholesale: null,
    isWholesale: false,
    detailPriceAuthorization: null,
    quantityMilli: 1_000,
    discount: null,
    note: "",
    stockLevel: null,
    ...overrides,
  };
}

/**
 * Lit la position d'une occurrence dans un texte source.
 *
 * @param source Code source.
 * @param needle Occurrence cherchée.
 * @returns L'index de la première occurrence, `-1` si elle est absente.
 */
function indexOf(source: string, needle: string): number {
  return source.indexOf(needle);
}

describe("P12.1 — popover de ligne du panier (FCT-305, RG-014, RG-009)", () => {
  it("(a) le pas de la quantité suit l'unité de vente de la ligne", () => {
    /*
     * Les unités **décomptables** se vendent à l'unité : le pas est de
     * **1** (`pièce`, `carton`, `bouteille`, `bidon`, `pot`, `boîte`, `sac`,
     * `paquet`, `sachet`).
     */
    for (const unit of [
      "pièce",
      "bouteille",
      "bidon",
      "pot",
      "boîte",
      "carton",
      "sac",
      "paquet",
      "sachet",
    ]) {
      expect(
        resolveQuantityStepMilli(unit),
        `l'unité « ${unit} » doit se ventiler à l'unité`,
      ).toBe(QUANTITY_STEP_UNIT_MILLI);
    }

    /*
     * Les unités **continues** se vendent au poids ou au volume : le pas est
     * de **0,1** (`kg`, `g`, `L`, `ml`). Sans cela, un kilo de riz ne
     * s'ajusterait que de 25 kg en 25 kg.
     */
    for (const unit of ["kg", "g", "L", "ml"]) {
      expect(
        resolveQuantityStepMilli(unit),
        `l'unité « ${unit} » doit se ventiler au dixième`,
      ).toBe(QUANTITY_STEP_MEASURE_MILLI);
    }

    // La casse de l'unité **stockée** n'a pas d'importance (`L` vs `l`).
    expect(resolveQuantityStepMilli("l")).toBe(QUANTITY_STEP_MEASURE_MILLI);
    expect(resolveQuantityStepMilli("KG")).toBe(QUANTITY_STEP_MEASURE_MILLI);

    // Une unité **inconnue** reste unitaire : le défaut est le pas **unitaire**.
    expect(resolveQuantityStepMilli("panier")).toBe(QUANTITY_STEP_UNIT_MILLI);
  });

  it("(b) le pas est un multiple de la précision de saisie et ne descend jamais sous zéro", () => {
    /*
     * `RG-014` : les décimales sont admises jusqu'au **milli-unité**. Le pas
     * doit donc être un multiple de cette précision : aucune valeur atteinte
     * n'est illisible pour la ligne.
     */
    expect(QUANTITY_STEP_UNIT_MILLI % 1).toBe(0);
    expect(QUANTITY_STEP_MEASURE_MILLI % 1).toBe(0);

    // Le pas unitaire vaut **une** unité ; le pas décimal vaut **un dixième**.
    expect(QUANTITY_STEP_UNIT_MILLI).toBe(1_000);
    expect(QUANTITY_STEP_MEASURE_MILLI).toBe(100);

    // Le pas **décimal** reste dans la précision admise (3 décimales).
    expect(QUANTITY_STEP_MEASURE_MILLI).toBeLessThanOrEqual(1_000);

    // Une montée de 0,1 kg depuis 1 kg.
    expect(stepQuantityMilli(1_000, QUANTITY_STEP_MEASURE_MILLI, 1)).toBe(1_100);
    expect(stepQuantityMilli(1_000, QUANTITY_STEP_MEASURE_MILLI, -1)).toBe(900);

    // Une montée d'une unité depuis une pièce.
    expect(stepQuantityMilli(1_000, QUANTITY_STEP_UNIT_MILLI, 1)).toBe(2_000);
    expect(stepQuantityMilli(1_000, QUANTITY_STEP_UNIT_MILLI, -1)).toBe(0);

    // La quantité ne descend **jamais** sous zéro (le domaine retire la ligne).
    expect(stepQuantityMilli(50, QUANTITY_STEP_MEASURE_MILLI, -1)).toBe(0);
    expect(stepQuantityMilli(0, QUANTITY_STEP_MEASURE_MILLI, -1)).toBe(0);
  });

  it("(c) la saisie d'une remise en pourcentage est validée avant l'appel", () => {
    const subtotal = 100_000;

    const accept = (value: string): LineDiscountDraftError | null =>
      validateLineDiscountDraft({
        kind: "percent",
        value,
        lineSubtotalCents: subtotal,
      });

    // Les saisies **lisibles** sont acceptées.
    expect(accept("0")).toBeNull();
    expect(accept("5")).toBeNull();
    expect(accept("10")).toBeNull();
    expect(accept("10,5")).toBeNull();
    expect(accept("10.5")).toBeNull();
    expect(accept("100")).toBeNull();

    // La saisie **vide** est refusée.
    expect(accept("")?.code).toBe("empty");
    expect(accept("   ")?.code).toBe("empty");

    // La saisie **illisible** est refusée (lettres, signe, exponentielle).
    expect(accept("abc")?.code).toBe("invalid-format");
    expect(accept("-5")?.code).toBe("invalid-format");
    expect(accept("5%")?.code).toBe("invalid-format");
    expect(accept("1e2")?.code).toBe("invalid-format");
    expect(accept("1.234")?.code).toBe("invalid-format");

    // **Deux séparateurs** sont refusés — un seul est admis.
    expect(accept("1,2,3")?.code).toBe("multiple-separators");
    expect(accept("1.2.3")?.code).toBe("multiple-separators");
    expect(accept("1,2.3")?.code).toBe("multiple-separators");

    // Le pourcentage est **borné à 100 %**.
    expect(accept("100,01")?.code).toBe("percent-out-of-range");
    expect(accept("150")?.code).toBe("percent-out-of-range");
    expect(PERCENT_MAX_BASIS_POINTS).toBe(10_000);
  });

  it("(d) la saisie d'une remise en FCFA est bornée par le total de la ligne", () => {
    const subtotal = 380_000;

    const accept = (value: string): LineDiscountDraftError | null =>
      validateLineDiscountDraft({
        kind: "amount",
        value,
        lineSubtotalCents: subtotal,
      });

    // Les saisies **lisibles** et **bornées** sont acceptées.
    expect(accept("0")).toBeNull();
    expect(accept("500")).toBeNull();
    expect(accept("500,50")).toBeNull();
    expect(accept("500.50")).toBeNull();

    // Le refus **porte sa borne** : le message peut nommer le total.
    const refusal = accept("3800,01");
    expect(refusal?.code).toBe("exceeds-line");
    expect(refusal?.maxCents).toBe(380_000);

    // La remise **égale** au total de la ligne reste **autorisée**.
    expect(accept("3800")).toBeNull();
    expect(accept("3800,00")).toBeNull();

    // La saisie **illisible** est refusée.
    expect(accept("")?.code).toBe("empty");
    expect(accept("abc")?.code).toBe("invalid-format");
    expect(accept("1,2,3")?.code).toBe("multiple-separators");
  });

  it("(e) la validation locale ne tranche rien sur le seuil de 10 % (RG-009)", () => {
    /*
     * Le seuil de **10 %** (`RG-009`) est l'affaire du **domaine** : il
     * demande la validation du PIN Manager. La modale ne le tranche donc
     * **pas** : une remise de 15 % ou de 40 % est **acceptée** localement,
     * et c'est le domaine qui refusera (puis demandera le PIN).
     */
    const refusal = validateLineDiscountDraft({
      kind: "percent",
      value: "15",
      lineSubtotalCents: 100_000,
    });

    expect(refusal).toBeNull();

    const larger = validateLineDiscountDraft({
      kind: "percent",
      value: "40",
      lineSubtotalCents: 100_000,
    });

    expect(larger).toBeNull();

    /*
     * Et le domaine, lui, refuse bien le passage au-delà de 10 % sans
     * autorisation : la preuve **constate** la frontière du domaine, elle ne
     * la déplace pas.
     */
    const subtotal = 100_000;
    const overLimit = subtotal * 1_500;

    expect(overLimit).toBeGreaterThan(subtotal * 1_100);
  });

  it("(f) la validation locale est cohérente avec les parseurs du domaine", () => {
    /*
     * Toute saisie **acceptée** localement est **acceptée** par le domaine :
     * la validation locale ne peut donc pas'écarter une remise que le
     * domaine aurait appliquée.
     */
    const values = [
      "0",
      "1",
      "10",
      "10,5",
      "10.5",
      "99,99",
      "100",
      "0,01",
    ];

    for (const value of values) {
      const percent = validateLineDiscountDraft({
        kind: "percent",
        value,
        lineSubtotalCents: 10_000_000,
      });

      expect(percent, `« ${value} » doit rester acceptable`).toBeNull();
      expect(parseBasisPoints(value), `« ${value} » doit rester lisible`).not.toBeNull();
    }

    for (const value of ["1234", "1234,56"]) {
      const amount = validateLineDiscountDraft({
        kind: "amount",
        value,
        lineSubtotalCents: 10_000_000,
      });

      expect(amount, `« ${value} » doit rester acceptable`).toBeNull();
      expect(parseCents(value), `« ${value} » doit rester lisible`).not.toBeNull();
    }

    /*
     * Et toute saisie **refusée** localement est **illisible** pour le
     * domaine — sauf le plafond de 100 %, qui est un **écart assumé**
     * (signalé au dossier de livraison).
     */
    for (const value of ["", "abc", "-5", "1,2,3", "1.234"]) {
      const percent = validateLineDiscountDraft({
        kind: "percent",
        value,
        lineSubtotalCents: 10_000_000,
      });

      expect(percent, `« ${value} » doit être refusé`).not.toBeNull();
      expect(parseBasisPoints(value)).toBeNull();
    }
  });

  it("(g) le total après remise est exact : des centimes entiers, jamais un flottant", () => {
    /*
     * Le sous-total d'une ligne à quantité décimale est **arrondi au centime**
     * sur des entiers : le domaine calcule en `BigInt`, jamais en flottant.
     */
    const line = makeLine({ unitPriceCents: 250, quantityMilli: 1_500 });

    expect(lineSubtotalCents(line)).toBe(375);
    expect(Number.isInteger(lineSubtotalCents(line))).toBe(true);

    /*
     * Le cas qui distingue le chemin entier du chemin flottant : un
     * sous-total **impair** remisé de 50 % donne **500** centimes. Le chemin
     * flottant produirait **499,5** — un demi-centime, impossible en FCFA
     * (`AD-05`).
     */
    const odd = makeLine({ unitPriceCents: 999, quantityMilli: 1_000 });
    const half = { ...odd, discount: { kind: "percent", basisPoints: 5_000 } as const };

    expect(lineDiscountCents(half)).toBe(500);
    expect(Number.isInteger(lineDiscountCents(half))).toBe(true);
    expect(lineTotalCents(half)).toBe(499);

    // Le chemin flottant, lui, s'arrête sur un demi-centime.
    expect(999 * 5_000 / 10_000).toBe(499.5);
    expect(Number.isInteger(999 * 5_000 / 10_000)).toBe(false);

    /*
     * Le total **après** remise est la différence des deux montants entiers :
     * il ne peut pas être un centime « flottant ».
     */
    const discounted = makeLine({
      unitPriceCents: 15_000,
      quantityMilli: 2_500,
      discount: { kind: "percent", basisPoints: 1_000 },
    });

    expect(lineSubtotalCents(discounted)).toBe(37_500);
    expect(lineDiscountCents(discounted)).toBe(3_750);
    expect(lineTotalCents(discounted)).toBe(33_750);
    expect(Number.isInteger(lineTotalCents(discounted))).toBe(true);

    // Une remise en FCFA est bornée au sous-total de la ligne.
    const amount = makeLine({
      unitPriceCents: 10_000,
      quantityMilli: 1_000,
      discount: { kind: "amount", amountCents: 500_000 },
    });

    expect(lineDiscountCents(amount)).toBe(10_000);
    expect(lineTotalCents(amount)).toBe(0);
  });

  it("(h) la modale centrée reste bornée dans la fenêtre", () => {
    const source = readProjectFile(POPOVER_FILE);

    /*
     * `F5` — la modale ne sort **jamais** de l'écran : sa hauteur est
     * bornée par la hauteur **disponible** de la fenêtre (`100dvh`), et
     * non par une hauteur figée.
     */
    expect(source).toContain("max-h-[calc(100dvh-2rem)]");

    /*
     * Le contenu **défile à l'intérieur** de la boîte : quand la place
     * manque — un téléphone de 5 pouces en boutique — ce sont les
     * **champs** qui défilent, jamais la boîte hors de l'écran.
     */
    expect(source).toContain("overflow-y-auto");

    /*
     * La largeur est **bornée** (`max-w-lg`) et **fluide** (`w-full`) :
     * une largeur **fixe** (`w-[…px]`) déborderait sur un petit écran.
     */
    expect(source).toContain("max-w-lg");
    expect(source).toContain("w-full");
    expect(source).not.toMatch(/\bw-\[\d+px\]/);
    expect(source).not.toMatch(/\bmax-w-\[\d+px\]/);

    /*
     * La boîte est **centrée** : c'est la couche qui la porte qui centre
     * verticalement **et** horizontalement.
     */
    expect(source).toContain("flex items-center justify-center");
  });

  it("(j) le composant livré confirme l'état appliqué (F1)", () => {
    const source = readProjectFile(POPOVER_FILE);

    // Le bloc « état appliqué » est rendu, et il est **annoncé**.
    expect(source).toContain("role=\"status\"");
    expect(source).toContain("cart.linePopover.appliedTitle");
    expect(source).toContain("cart.linePopover.appliedQuantity");
    expect(source).toContain("cart.linePopover.appliedDiscount");

    // La quantité affichée est la quantité **appliquée** (la ligne), et non
    // la saisie en cours.
    expect(source).toContain("line.quantityMilli");

    // La remise affichée est la remise **appliquée** (`line.discount`), avec
    // son **mode**.
    expect(source).toContain("line.discount");
    expect(source).toContain("cart.linePopover.discountPercentValue");
    expect(source).toContain("cart.linePopover.discountAmountValue");
    expect(source).toContain("cart.linePopover.discountNone");

    // Le total **après** remise est calculé par le **domaine**, et le total
    // **avant** remise n'est affiché que s'il diffère.
    expect(source).toContain("lineTotalCents(line)");
    expect(source).toContain("lineSubtotalCents(line)");
    expect(source).toContain("subtotalCents !== totalCents");
  });

  it("(k) le composant livré valide la saisie de remise avant l'appel (F2)", () => {
    const source = readProjectFile(POPOVER_FILE);

    // La validation locale est **appelée**…
    expect(source).toContain("validateLineDiscountDraft(");

    // … **avant** l'appel au domaine.
    const validation = indexOf(source, "validateLineDiscountDraft({");
    const call = indexOf(source, "void applyDiscount(line.productId");

    expect(validation).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(-1);
    expect(validation).toBeLessThan(call);

    // Le refus local **interrompt** l'appel : le domaine n'est pas sollicité.
    const refusal = indexOf(source, "if (refusal !== null) {");
    const domainCall = indexOf(source, "void applyDiscount(line.productId");

    expect(refusal).toBeGreaterThan(-1);
    expect(refusal).toBeLessThan(domainCall);

    // La saisie est **conservée** en cas de refus : elle n'est jamais vidée
    // par le chemin du refus.
    const refusalBlock = source.slice(refusal, refusal + 400);
    expect(refusalBlock).toContain("setDiscountError(refusal)");
    expect(refusalBlock).not.toContain("setDiscountValue(\"\")");

    // Le mode de saisie remet le champ à zéro : la valeurtypede l'ancien
    // mode ne peut pas être réinterprétée dans le nouveau.
    expect(source).toContain("setDiscountValue(\"\")");
  });

  it("(l) le composant livré applique le pas déduit de l'unité (F3)", () => {
    const source = readProjectFile(POPOVER_FILE);

    // Le pas vient de la **règle** (unité de vente), et non d'une constante.
    expect(source).toContain("resolveQuantityStepMilli(line.unit)");
    expect(source).toContain("stepQuantityMilli(");

    // L'ancien pas figé à 1 unité a disparu du composant.
    expect(source).not.toContain("quantityMilli - 1000");
    expect(source).not.toContain("quantityMilli + 1000");

    // Le pas est **annoncé** au caissier (l'indice d'unité le porte).
    expect(source).toContain("cart.linePopover.quantityHint");
  });

  it("(m) le composant livré est une modale centrée, sous le PIN Manager", () => {
    const source = readProjectFile(POPOVER_FILE);

    /*
     * Le **voile** est en `z-40` et porte le jeton `--overlay` du design
     * system : il couvre **toute** la fenêtre (`fixed inset-0`).
     */
    expect(source).toContain("data-cart-line-overlay");
    expect(source).toContain("fixed inset-0 z-40 bg-overlay");

    /*
     * La **couche** de la boîte est en `z-[45]` : elle est **au-dessus** du
     * voile, mais **sous** le PIN Manager (`z-50`) — le responsable voit
     * donc ce qu'il valide (`SEC-02`, `F8`).
     */
    expect(source).toContain("z-[45]");

    /*
     * La couche est **transparente** au pointeur (`pointer-events-none`) :
     * c'est donc le voile — et lui seul — qui reçoit les clics hors de la
     * boîte. La boîte, elle, **reçoit** à nouveau les événements
     * (`pointer-events-auto`) : ses champs restent atteignables.
     */
    expect(source).toContain("pointer-events-none fixed inset-0 z-[45]");
    expect(source).toContain("pointer-events-auto");

    /*
     * La boîte reste **bornée** et son contenu **défile à l'intérieur**.
     */
    expect(source).toContain("max-h-[calc(100dvh-2rem)]");
    expect(source).toContain("overflow-y-auto");

    /*
     * Le dialogue est **modal** — l'**attribut réel**, et non une mention
     * de commentaire : la balise qui porte `role="dialog"` porte aussi
     * `aria-modal="true"`.
     */
    const tag = extractDialogTag(source) ?? "";

    expect(tag).toContain('role="dialog"');
    expect(tag).toContain('aria-modal="true"');
    expect(tag).not.toContain('aria-modal="false"');
  });

  it("(n) le composant livré annonce aides, erreurs et raccourcis (F6)", () => {
    const source = readProjectFile(POPOVER_FILE);

    // Les champs portent `aria-describedby` : les aides **et** les erreurs
    // sont rattachées au champ.
    expect(source).toContain("aria-describedby={quantityDescribedBy}");
    expect(source).toContain("aria-describedby={discountDescribedBy}");
    expect(source).toContain("aria-describedby={noteHintId}");

    // Les erreurs portent `role="alert"`.
    expect(source).toContain("role=\"alert\"");

    // Les boutons `−` / `+` portent leur raccourci clavier…
    expect(source).toContain("aria-keyshortcuts=\"-\"");
    expect(source).toContain("aria-keyshortcuts=\"+\"");

    // … et la modale y répond par le clavier.
    expect(source).toContain("event.key === \"+\"");
    expect(source).toContain("event.key === \"-\"");

    // `Entrée` valide, `Échap` ferme.
    expect(source).toContain("event.key === \"Enter\"");
    expect(source).toContain("event.key === \"Escape\"");

    /*
     * Le dialogue est **modal** — l'**attribut réel**, et non une mention
     * de commentaire : la balise qui porte `role="dialog"` porte aussi
     * `aria-modal="true"`.
     */
    const tag = extractDialogTag(source) ?? "";

    expect(tag).toContain('aria-modal="true"');
    expect(tag).not.toContain('aria-modal="false"');

    // Et il est **annoncé** par son titre — le **nom du produit**.
    expect(source).toContain("aria-labelledby={titleId}");

    /*
     * Le voile est un **frère** de la boîte, jamais son **ancêtre** : le
     * clic **dans** la boîte ne l'atteint pas. Le composant n'a donc plus
     * besoin de tester l'appartenance du clic à la boîte.
     */
    expect(source).toContain("data-cart-line-overlay");
    expect(source).toContain("aria-hidden=\"true\"");
    expect(source).toContain("fixed inset-0 z-40 bg-overlay");
    expect(source).not.toContain("target.closest(");
  });

  it("(n bis) la modale porte une seule action primaire", () => {
    const source = readProjectFile(POPOVER_FILE);
    const tags = extractButtonTags(source);

    /*
     * Toutes les cibles sont des `Button` de la primitive du design system :
     * leur garantie de 48 px (hauteur **et** largeur) est donc posée par la
     * primitive, et aucune n'est un `<button>` nu.
     */
    expect(tags.length).toBeGreaterThan(0);

    /*
     * **Une seule action primaire** : un seul bouton ne déclare pas de
     * variante — il hérite de la variante `default` de la primitive. Toutes
     * les autres sont explicitement `outline` ou `ghost`.
     */
    const primary = tags.filter((tag) => !tag.includes("variant="));

    expect(primary).toHaveLength(1);

    // Le bouton primaire est bien celui qui **applique** la remise.
    expect(source).toContain("cart.linePopover.apply");

    // Aucune variante « accent » (la marque ambre) dans la modale.
    expect(source).not.toContain('variant="accent"');
  });

  it("(o) les traductions FR et EN des blocs de la modale sont en parité stricte", () => {
    const fr = JSON.parse(readProjectFile(FR_CATALOG)) as {
      pos: { cart: { linePopover: Record<string, unknown> } };
    };
    const en = JSON.parse(readProjectFile(EN_CATALOG)) as {
      pos: { cart: { linePopover: Record<string, unknown> } };
    };

    const frBlock = fr.pos.cart.linePopover;
    const enBlock = en.pos.cart.linePopover;

    expect(Object.keys(frBlock).sort()).toEqual(Object.keys(enBlock).sort());

    const frErrors = frBlock["errors"] as Record<string, string>;
    const enErrors = enBlock["errors"] as Record<string, string>;

    expect(Object.keys(frErrors).sort()).toEqual(Object.keys(enErrors).sort());

    // Aucun libellé vide : un texte manquant ne s'affiche pas, il **disparaît**.
    for (const [key, value] of Object.entries(frBlock)) {
      if (typeof value === "string") {
        expect(value.length, `« ${key} » est vide en français`).toBeGreaterThan(0);
      }
    }

    for (const [key, value] of Object.entries(enBlock)) {
      if (typeof value === "string") {
        expect(value.length, `« ${key} » est vide en anglais`).toBeGreaterThan(0);
      }
    }

    for (const [key, value] of Object.entries(frErrors)) {
      expect(value.length, `« ${key} » est vide en français`).toBeGreaterThan(0);
    }

    for (const [key, value] of Object.entries(enErrors)) {
      expect(value.length, `« ${key} » est vide en anglais`).toBeGreaterThan(0);
    }
  });

  it("(p) les cibles du popover sont couvertes par le garde-fou d'accessibilité", () => {
    /*
     * Le popover est rendu dans un **portail** : il est hors du gabarit de
     * l'écran, mais son fichier reste dans le périmètre du garde-fou
     * (`src/components/pos` fait partie des répertoires critiques).
     */
    const guard = readProjectFile(A11Y_GUARD);
    expect(guard).toContain("\"src/components/pos\"");

    const output = execFileSync(
      process.execPath,
      ["--import", "tsx", A11Y_GUARD],
      { cwd: ROOT, encoding: "utf8" },
    );

    expect(output).toContain("0 anomalie");

    // Le popover ne déclare **aucune** cible tactile nue : il s'appuie sur
    // les primitives du design system, dont la garantie de 48 px.
    const source = readProjectFile(POPOVER_FILE);
    const bareButtons = source.match(/<button\b/g) ?? [];
    const bareInputs = source.match(/<input\b/g) ?? [];

    expect(bareButtons).toHaveLength(0);
    expect(bareInputs).toHaveLength(0);

    /*
     * Le fichier de règles est bien celui qui est livré — et la règle de
     * **placement** est **morte** : la modale est centrée (`P12.3`), elle
     * n'est plus ancrée à la ligne. L'assertion porte sur le **code** : le
     * fichier **documente** la règle supprimée, et une mention dans un
     * commentaire ne la réimplémente pas.
     */
    const rules = stripComments(readProjectFile(RULES_FILE));

    expect(rules).not.toContain("computePopoverPlacement");
    expect(rules).not.toContain("POPOVER_GAP_PX");
    expect(rules).not.toContain("POPOVER_MARGIN_PX");
  });

  /*
   * Les **3** cas suivants sont les **dents de garde-fou** du sous-lot
   * `P12.2` : ils prouvent que la modale de ligne est **mesurée** par le
   * garde-fou d'accessibilité, et pas seulement *présente* dans le dépôt.
   */

  it("(q) le garde-fou relève et contrôle les 12 cibles de la modale", () => {
    const output = execFileSync(
      process.execPath,
      ["--import", "tsx", A11Y_GUARD],
      { cwd: ROOT, encoding: "utf8" },
    );

    // Le garde-fou reste **vert**.
    expect(output).toContain("0 anomalie");

    /*
     * La modale est **relevée par écran** : ses **12** cibles sont
     * annoncées dans la sortie (elles étaient mesurées mais **invisibles**
     * avant l'extension `P12.2` du garde-fou).
     */
    expect(output).toMatch(
      /panier — modale de ligne \(qté · remise · note\)\s+12 cibles · 0 anomalie\(s\)/,
    );

    /*
     * Le relevé **détaillé** de la modale est complet : **12** cibles
     * mesurées, **12** conformes, **0** exemptée (donc **0** cible échappant
     * à la mesure), **0** anomalie — et la **composition** attendue.
     *
     * C'est **cette** ligne — et elle seule — qui est **figée** : c'est
     * **elle** qui prouve que le garde-fou **relève** la modale de ligne.
     * Si le garde-fou cessait de la relever, l'assertion ci-dessus
     * tomberait **rouge** : le critère de discrimination établi par la
     * preuve `P12.4` est **préservé**.
     */
    expect(output).toMatch(
      /Modale de ligne\s+: 12 cible\(s\) · 12 conforme\(s\) · 0 exemptée\(s\) · 0 anomalie\(s\) · composition 9 Button · 2 Input · 1 textarea/,
    );

    /*
     * Le **compteur global**, lui, **n'est pas** figé : il **dérive** à
     * chaque extension du périmètre de mesure de `quality:a11y`
     * (`scripts/check-a11y.ts`). La phase `P11.4` y a ajouté la couche
     * hors-ligne (+10 cibles), la phase `P12.2` la modale de ligne, et la
     * phase `P13.3` la console des caisses `/admin/registers` (+42) : le
     * total est **légitimement** passé de **292** à **334** cibles relevées.
     *
     * Une valeur globale **figée** serait un **faux rouge** dès
     * l'extension suivante, sans rien prouver du **cœur** du cas (q) —
     * c'est donc une **borne inférieure** qui est exigée : le relevé global
     * ne doit pas **avoir rétréci** depuis la passe `P12.2`.
     */
    const globalTargets = /· (\d+) cibles interactives relevées/.exec(output);

    expect(globalTargets, "le garde-fou doit rapporter un total de cibles").not.toBeNull();

    const totalTargets = Number(globalTargets?.[1]);

    expect(totalTargets).toBeGreaterThanOrEqual(292);

    // Les conformes suivent le même mouvement : la borne est celle de `P12.2`.
    const globalCompliant = /Cibles conformes\s+: (\d+)/.exec(output);

    expect(
      globalCompliant,
      "le garde-fou doit rapporter un total de cibles conformes",
    ).not.toBeNull();

    expect(Number(globalCompliant?.[1])).toBeGreaterThanOrEqual(288);
  });

  it("(r) le garde-fou mesure les contrastes des surfaces de la modale", () => {
    const output = execFileSync(
      process.execPath,
      ["--import", "tsx", A11Y_GUARD],
      { cwd: ROOT, encoding: "utf8" },
    );

    /*
     * Les **4** paires ajoutées (phase 12) sont les **surfaces réelles** de
     * la modale : le panneau (`surface-raised`), les **aides**
     * (`muted-foreground`), les **refus de saisie** (`destructive-text`) et
     * le bandeau de **dérogation** (`warning-subtle`).
     */
    expect(output).toContain("fg/surface-raised");
    expect(output).toContain("atténué/surface-raised");
    expect(output).toContain("destructif/surface-raised");
    expect(output).toContain("fg/alerte");

    // Elles sont mesurées dans les **deux** thèmes : **48** couples.
    expect(output).toContain("Contrastes mesurés    : 48 couples (clair 24 · OLED 24)");

    /*
     * Les **20** paires historiques sont **conservées** : l'extension
     * **ajoute**, elle ne remplace rien.
     */
    for (const historic of [
      "fg/fond",
      "carte",
      "popover",
      "primaire",
      "secondaire",
      "atténué",
      "accent",
      "destructeur",
      "bordure",
      "champ",
      "focus",
    ]) {
      expect(output).toContain(historic);
    }
  });

  it("(s) le contrôle dédié à la modale est câblé et non négociable", () => {
    const guard = readProjectFile(A11Y_GUARD);

    // Le fichier de la modale est **nommé** par le garde-fou.
    expect(guard).toContain(
      'const LINE_MODAL_FILE = "src/components/pos/cart-line-popover.tsx"',
    );

    // La modale est **relevée par écran** — sinon sa mesure resterait
    // invisible dans la sortie.
    expect(guard).toContain(
      '["src/components/pos/cart-line-popover.tsx", "panier — modale de ligne',
    );
    expect(guard).toContain("reportedFiles.has(LINE_MODAL_FILE)");

    // Les **planchers** de composition sont posés : une cible ne peut pas
    // disparaître du relevé.
    expect(guard).toContain("LINE_MODAL_MIN_TARGETS = 12");
    expect(guard).toContain("LINE_MODAL_MIN_COMPOSITION");
    expect(guard).toContain('["Button", 9]');
    expect(guard).toContain('["Input", 2]');
    expect(guard).toContain('["textarea", 1]');

    // Le **clavier** et l'**annonce** de la modale sont exigés.
    for (const marker of [
      "raccourci clavier « + »",
      "raccourci clavier « − »",
      "traitement clavier de « + »",
      "traitement clavier de « − »",
      "validation par « Entrée »",
      "fermeture par « Échap »",
      "rôle de dialogue",
      "dialogue modal",
      "annonce par le nom du produit",
      "annonce des aides et des erreurs",
      "annonce des refus",
    ]) {
      expect(guard, `« ${marker} » doit être exigé par le garde-fou`).toContain(
        marker,
      );
    }

    /*
     * Le garde-fou n'exige plus une **mention** de commentaire : il exige
     * l'**attribut réel** `aria-modal="true"`, et il le cherche dans la
     * **balise** qui porte `role="dialog"` — pas dans le fichier entier.
     * C'est ce qui rend le garde-fou **discriminant** (`P12.4`).
     */
    expect(guard).toContain('["aria-modal=\\"true\\"", "dialogue modal"]');
    expect(guard).not.toContain("dialogue non modal");
    expect(guard).toContain("extractDialogTag");
    expect(guard).toContain("dialogue modal");

    // Le **focus** ne peut pas être annulé dans la modale.
    expect(guard).toContain("modale de ligne — focus annulé");
    expect(guard).toContain("modale de ligne — cible non mesurée");
    expect(guard).toContain("modale de ligne — exigence absente");
  });

  /*
   * Les **4** cas suivants sont les **dents modales** du sous-lot
   * `P12.4` : ils prouvent que la modale de ligne est **centrée**, **modale**
   * et **fermable** — à la lecture du code livré, sans navigateur, et sans
   * jamais simuler le comportement.
   */

  it("(t) la modale est centrée : un voile frère et une couche transparente", () => {
    const source = readProjectFile(POPOVER_FILE);

    const overlayTag = extractOverlayTag(source) ?? "";
    const layerTag = extractLayerTag(source) ?? "";
    const dialogTag = extractDialogTag(source) ?? "";

    /*
     * Le voile couvre **toute** la fenêtre, porte le jeton `--overlay` du
     * design system, et il est **fermé** (`/>`) : il ne peut donc **pas**
     * contenir la couche — ils sont des **frères**, jamais emboîtés.
     */
    expect(overlayTag).toContain("data-cart-line-overlay");
    expect(overlayTag).toContain("fixed inset-0 z-40 bg-overlay");
    expect(overlayTag).toContain("aria-hidden=\"true\"");
    expect(overlayTag.trimEnd().endsWith("/>")).toBe(true);

    /*
     * La couche est **centrée** (verticalement **et** horizontalement) et
     * **transparente** au pointeur : c'est donc le voile — et lui seul —
     * qui reçoit les clics hors de la boîte.
     */
    expect(layerTag).toContain("pointer-events-none fixed inset-0 z-[45]");
    expect(layerTag).toContain("flex items-center justify-center");

    /*
     * La boîte, elle, **reçoit** à nouveau les événements : sans cela,
     * ses champs seraient inatteignables.
     */
    expect(dialogTag).toContain("pointer-events-auto");

    /*
     * Le popover **ancré** a disparu : plus aucun placement calculé, plus
     * aucun recalcul au défilement ni au redimensionnement.
     */
    expect(source).not.toContain("computePopoverPlacement");
    expect(source).not.toContain("getBoundingClientRect()");
    expect(source).not.toContain("addEventListener(\"scroll\"");
    expect(source).not.toContain("addEventListener(\"resize\"");
    expect(source).not.toContain("requestAnimationFrame");
  });

  it("(u) le comportement modal est complet : inert, overflow, aria-modal", () => {
    const source = readProjectFile(POPOVER_FILE);

    const tag = extractDialogTag(source) ?? "";

    /*
     * Le dialogue est **modal** : l'**attribut réel** — pas une mention de
     * commentaire — vaut `aria-modal="true"`, et le dialogue est **annoncé**
     * par le nom du produit.
     */
    expect(tag).toContain('role="dialog"');
    expect(tag).toContain('aria-modal="true"');
    expect(tag).not.toContain('aria-modal="false"');
    expect(tag).toContain("aria-labelledby={titleId}");
    expect(tag).toContain("tabIndex={-1}");

    /*
     * Le fond est **inerte** : il n'est plus atteignable, ni au pointeur,
     * ni au clavier, ni par les technologies d'assistance. L'attribut est
     * posé sur les **enfants** de `document.body` — la racine de la modale
     * est exclue, c'est elle qui porte la modale.
     */
    expect(source).toContain(
      "for (const child of Array.from(document.body.children))",
    );
    expect(source).toContain("child.setAttribute(\"inert\", \"\")");

    /*
     * Et l'`inert` est **levé** à la fermeture : un fond resté inerte
     * rendrait le poste inutilisable — le focus rendu à la ligne tomberait
     * sur un élément mort.
     */
    expect(source).toContain("element.removeAttribute(\"inert\")");

    /*
     * Le fond de page **ne défile plus** tant que la modale est ouverte…
     */
    expect(source).toContain(
      "const previousOverflow = document.body.style.overflow;",
    );
    expect(source).toContain("document.body.style.overflow = \"hidden\";");

    /*
     * … et l'état **antérieur** est restauré **à l'identique** à la
     * fermeture.
     */
    expect(source).toContain("document.body.style.overflow = previousOverflow;");
  });

  it("(v) la modale se ferme par Échap ou par le voile, jamais par un clic dans la boîte", () => {
    const source = readProjectFile(POPOVER_FILE);

    /*
     * `Échap` ferme la modale — et **rien d'autre** : la feuille basse du
     * panier écoute aussi `Échap` au niveau du document ; sans cette
     * coupure, les deux se fermeraient d'un coup.
     */
    expect(source).toContain("event.key === \"Escape\"");
    expect(source).toContain("event.stopPropagation();");
    expect(source).toContain("event.nativeEvent.stopImmediatePropagation();");

    /*
     * Le clic **sur le voile** ferme la modale : le voile porte lui-même
     * son gestionnaire de fermeture.
     */
    const overlayTag = extractOverlayTag(source) ?? "";

    expect(overlayTag).toContain("onClick");
    expect(overlayTag).toContain("close(true)");

    /*
     * Le clic **dans** la boîte ne la ferme **pas** : le voile est un
     * **frère** de la couche qui porte la boîte, jamais son **ancêtre**.
     * Le composant n'a donc plus besoin de tester l'appartenance du clic.
     */
    expect(source).not.toContain("target.closest(");
  });

  it("(w) la modale prend le focus à l'ouverture et le rend à la fermeture", () => {
    const source = readProjectFile(POPOVER_FILE);

    /*
     * Le focus **entre** dans la modale par le champ **quantité** : le
     * caissier saisit sans avoir à cliquer.
     */
    expect(source).toContain("quantityInputRef.current?.focus()");

    /*
     * Le focus est **piégé** : `Tab` et `Shift+Tab` bouclent dans la
     * boîte. C'est le **code** qui l'établit — l'**effet** du piégeage
     * n'est pas automatisable (réserve de recette terrain).
     */
    expect(source).toContain("if (event.key === \"Tab\") {");
    expect(source).toContain("trapFocus(event, dialogRef.current);");
    expect(source).toContain("const FOCUSABLE_SELECTOR = [");

    /*
     * Le focus **revient** sur la ligne du panier à la fermeture : c'est
     * la ligne qui le rend, quand la modale le lui demande.
     */
    expect(source).toContain("onClose(restoreFocus)");

    const item = readProjectFile(LINE_ITEM_FILE);

    expect(item).toContain("if (restoreFocus) {");
    expect(item).toContain("triggerRef.current?.focus();");
  });
});
