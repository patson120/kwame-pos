import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import { readActionId } from "@/lib/__tests__/action-id-reader";

/**
 * Preuve d'exécution **HTTP** du catalogue produit — `FCT-501`, `FCT-502`,
 * `RG-003`, `SEC-01`.
 *
 * Les autres tests du module (`product-catalog.test.ts`) exercent le service
 * **en base**. Celui-ci interroge l'**application réellement servie** (build de
 * production, `npm run start`) et prouve donc :
 *
 *  - (a) `/inventory` est accessible avec la permission `stock` (ADMIN,
 *    MANAGER), **403** pour un CASHIER, redirection vers `/login` pour un
 *    visiteur anonyme ;
 *  - (b) un produit créé **par la Server Action** (POST `Next-Action`)
 *    apparaît dans la liste avec le badge attendu ;
 *  - (c) recherche (nom, code-barres), filtres (stock faible, rupture) et tri
 *    par rentabilité — les filtres de `FCT-501` ne portent que sur la
 *    **liste des produits** : la preuve la vérifie **isolément** des
 *    panneaux métier (`FCT-502`, `FCT-503`), qui citent légitimement des
 *    produits ;
 *  - (d) les badges 🟢 / 🟡 / 🔴 ;
 *  - (e) la modification de prix par la Server Action, et sa trace
 *    `PRICE_CHANGE` en base ;
 *  - (f) le refus de suppression d'un produit avec historique, et l'acceptation
 *    de la suppression d'un produit sans historique ;
 *  - (g) les montants en FCFA, avec séparateur de milliers insécable.
 *
 * ## Condition d'exécution
 *
 * Le test est **opt-in** : il ne s'exécute que si le serveur de production
 * tourne et si `P21_HTTP_PROOF=1` est positionnée. Sans elle, le fichier est
 * ignoré (`npm test` reste vert sur une machine sans serveur).
 */

/** URL de base de l'application servie. */
const BASE_URL = process.env["P21_HTTP_BASE"] ?? "http://127.0.0.1:3000";

/** Le test est ignoré si la preuve HTTP n'est pas demandée explicitement. */
const enabled = process.env["P21_HTTP_PROOF"] === "1";

/**
 * Bundle serveur de la route `/inventory` — il porte les Server Actions du
 * stock.
 */
const INVENTORY_BUNDLE = ".next/server/app/(inventory)/inventory/page.js";

/**
 * Identifiants des Server Actions du stock — ils sont **relus dans le
 * build** (jamais recopiés en dur) : la preuve reste donc valide après un
 * rebuild.
 */
const ACTION_IDS = {
  get create(): string {
    return readActionId("createProductAction", INVENTORY_BUNDLE);
  },
  get update(): string {
    return readActionId("updateProductAction", INVENTORY_BUNDLE);
  },
  get delete(): string {
    return readActionId("deleteProductAction", INVENTORY_BUNDLE);
  },
};

/** Code-barres du produit de preuve. */
const PROOF_BARCODE = "7770005553331";

/** Nom du produit de preuve. */
const PROOF_NAME = "Produit preuve HTTP P2.1";

/** Client HTTP avec bocal à cookies. */
class Session {
  /** Bocal de cookies. */
  private readonly cookies = new Map<string, string>();

  /** Enregistre les cookies d'une réponse. */
  private store(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0] ?? "";
      const index = pair.indexOf("=");

      if (index > 0) {
        this.cookies.set(
          pair.slice(0, index).trim(),
          pair.slice(index + 1).trim(),
        );
      }
    }
  }

  /** Construit l'en-tête `Cookie`. */
  private header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  /** Effectue une requête HTTP avec le bocal de cookies. */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);
    headers.set("cookie", this.header());

    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      headers,
    });

    this.store(response);

    return response;
  }
}

/** Se connecte avec un code PIN. */
async function login(pin: string): Promise<Session> {
  const session = new Session();

  const csrfResponse = await session.fetch(`${BASE_URL}/api/auth/csrf`);
  const payload = (await csrfResponse.json()) as { csrfToken?: string };

  if (typeof payload.csrfToken !== "string") {
    throw new Error("jeton CSRF absent");
  }

  const body = new URLSearchParams({
    csrfToken: payload.csrfToken,
    flow: "pin",
    pin,
    callbackUrl: `${BASE_URL}/inventory`,
    json: "true",
  });

  await session.fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  return session;
}

/**
 * Construit un corps `multipart/form-data` conforme au protocole React des
 * Server Actions (`encodeReply`).
 *
 * L'action reçoit un `FormData` : React l'encode sous la forme d'un champ
 * racine `0` valant `["$K1"]` (référence vers le `FormData`), puis d'un champ
 * `1_<nom>` par entrée du formulaire.
 *
 * Le champ racine `0` doit être envoyé **après** les entrées : React résout
 * la référence au `FormData` dès qu'il lit ce champ, et suppose alors que
 * toutes les entrées qu'il référence sont déjà présentes.
 *
 * @param fields Champs du formulaire.
 * @returns Le corps et le type MIME.
 */
function multipart(fields: Readonly<Record<string, string>>): {
  body: Buffer;
  contentType: string;
} {
  const boundary = "----kwameproof0001";
  const parts: string[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      `--${boundary}\r\nContent-Disposition: form-data; name="_1_${name}"\r\n\r\n${value}\r\n`,
    );
  }

  parts.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="0"\r\n\r\n["$K1"]\r\n`,
  );
  parts.push(`--${boundary}--\r\n`);

  return {
    body: Buffer.from(parts.join(""), "utf8"),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/**
 * Extrait le **texte visible** d'une page HTML.
 *
 * Les balises `<script>` portent le payload RSC (qui contient les props des
 * composants clients, notamment la liste des candidats de pack) : elles sont
 * retirées pour que les assertions portent sur ce que l'utilisateur **voit**
 * réellement.
 *
 * @param html Page HTML.
 * @returns Le texte visible.
 */
function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ");
}

/**
 * Balises HTML **vides** — elles n'ont pas de balise fermante.
 */
const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/**
 * Élément HTML relevé dans une page.
 */
interface HtmlElement {
  /** Nom de la balise. */
  readonly name: string;
  /** Position de la balise ouvrante. */
  readonly start: number;
  /** Position du début du contenu. */
  readonly contentStart: number;
  /** Position de la balise fermante. */
  readonly contentEnd: number;
  /** Profondeur d'imbrication (0 pour l'élément racine). */
  readonly depth: number;
}

/**
 * Relève les éléments d'une page HTML, avec leurs plages.
 *
 * L'analyse est **structurelle** : elle ne dépend d'aucune classe Tailwind,
 * donc une refonte visuelle ne peut pas la rendre fausse. Elle sert à
 * délimiter une **région** d'écran (le catalogue) plutôt qu'à la confondre
 * avec le reste de la page.
 *
 * @param html Page HTML.
 * @returns Éléments relevés, du plus ancien au plus récent.
 */
function parseElements(html: string): HtmlElement[] {
  const elements: HtmlElement[] = [];
  const stack: {
    readonly name: string;
    readonly start: number;
    readonly contentStart: number;
    readonly depth: number;
  }[] = [];
  const pattern = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

  let match = pattern.exec(html);

  while (match !== null) {
    const full = match[0];
    const closing = match[1] ?? "";
    const name = match[2] ?? "";
    const attributes = match[3] ?? "";
    const tag = name.toLowerCase();

    /*
     * Le contenu d'un `<script>` ou d'un `<style>` peut contenir des `<` :
     * il est sauté d'un bloc, sans être analysé.
     */
    if (closing === "" && (tag === "script" || tag === "style")) {
      const closingTag = `</${tag}>`;
      const end = html.indexOf(closingTag, match.index);

      pattern.lastIndex = end < 0 ? html.length : end + closingTag.length;
      match = pattern.exec(html);
      continue;
    }

    if (closing === "/") {
      const open = stack.pop();

      if (open !== undefined) {
        elements.push({
          name: open.name,
          start: open.start,
          contentStart: open.contentStart,
          contentEnd: match.index,
          depth: open.depth,
        });
      }
    } else if (!VOID_TAGS.has(tag) && !attributes.trimEnd().endsWith("/")) {
      stack.push({
        name: tag,
        start: match.index,
        contentStart: match.index + full.length,
        depth: stack.length,
      });
    }

    match = pattern.exec(html);
  }

  return elements;
}

/**
 * Extrait la **région du catalogue** d'une page `/inventory`.
 *
 * ## Pourquoi une région
 *
 * L'écran `/inventory` juxtapose plusieurs panneaux métier — « Cartons et
 * décomposition » (`FCT-503`), alertes de péremption, lots, inventaire —
 * qui **citent** des produits **indépendamment** des filtres du catalogue :
 * le panneau des cartons nomme le **produit enfant** d'un carton parent
 * (`FCT-502`, `RG-002`), y compris lorsque la liste filtrée est vide.
 *
 * Or les filtres de `FCT-501` (recherche, catégorie, « stock faible »,
 * rupture, tri) ne portent que sur la **liste des produits**. La preuve
 * vérifie donc cette liste — et non le texte brut de la page, qui
 * confondrait la citation légitime d'un panneau avec une faulty de
 * filtrage.
 *
 * ## Comment la région est délimitée
 *
 * La région est **la section du catalogue** — l'élément de premier niveau de
 * l'écran qui porte le champ de recherche (`id="product-search"`,
 * identifiant DOM stable). La délimitation est **structurelle** (comptage
 * d'imbrication des balises) : elle ne dépend d'aucune classe CSS, donc une
 * refonte visuelle — comme le regroupement des panneaux métier **sous** le
 * catalogue, opéré en `P10.2` — ne peut pas élargir la région par accident.
 *
 * Si le marqueur disparaît, la preuve **échoue** (elle ne doit jamais passer
 * sur une région vide).
 *
 * @param html Page HTML.
 * @returns Le HTML de la région du catalogue.
 */
function catalogRegion(html: string): string {
  const marker = html.indexOf('id="product-search"');

  if (marker < 0) {
    throw new Error("barre de filtres du catalogue introuvable sur /inventory");
  }

  const elements = parseElements(html);
  const containing = elements
    .filter((element) => element.start <= marker && marker < element.contentEnd)
    .sort((left, right) => left.depth - right.depth);

  /*
   * L'écran `/inventory` est rendu dans une `<section>` : c'est elle qui
   * juxtapose le catalogue et les panneaux métier. Le catalogue est
   * l'**enfant direct** de cette section — les panneaux sont ses frères,
   * jamais ses enfants.
   */
  const pageSection = containing.filter(
    (element) => element.name === "section",
  ).pop();

  if (pageSection === undefined) {
    throw new Error("section du catalogue introuvable sur /inventory");
  }

  const section = containing.find(
    (element) => element.depth === pageSection.depth + 1,
  );

  if (section === undefined) {
    throw new Error("section du catalogue introuvable sur /inventory");
  }

  return html.slice(section.contentStart, section.contentEnd);
}

/** Appelle une Server Action par le protocole HTTP de Next.js. */
async function callAction(
  session: Session,
  actionId: string,
  fields: Readonly<Record<string, string>>,
): Promise<{ status: number; body: string }> {
  const { body, contentType } = multipart(fields);

  const response = await session.fetch(`${BASE_URL}/inventory`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "next-action": actionId,
      "next-router-state-tree": "%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%5D",
      origin: BASE_URL,
      accept: "text/x-component",
    },
    body,
  });

  return { status: response.status, body: await response.text() };
}

/** Identifiant de la catégorie du produit de preuve. */
let categoryId = "";

/** Identifiant du produit de preuve. */
let proofProductId = "";

describe.skipIf(!enabled)("catalogue produit — preuve HTTP (P2.1)", () => {
  beforeAll(async () => {
    const category = await prisma.category.findFirstOrThrow({
      select: { id: true },
    });

    categoryId = category.id;
  });

  afterAll(async () => {
    if (proofProductId.length > 0) {
      await prisma.product.deleteMany({ where: { id: proofProductId } });
      proofProductId = "";
    }

    await prisma.auditLog.deleteMany({
      where: {
        action: {
          in: ["PRODUCT_CREATE", "PRODUCT_UPDATE", "PRICE_CHANGE", "PRODUCT_DELETE"],
        },
      },
    });

    await prisma.$disconnect();
  });

  it("(a) protège la route par la permission stock", async () => {
    const admin = await login("1234");
    expect((await admin.fetch(`${BASE_URL}/inventory`)).status).toBe(200);

    const manager = await login("1111");
    expect((await manager.fetch(`${BASE_URL}/inventory`)).status).toBe(200);

    const cashier = await login("2222");
    expect((await cashier.fetch(`${BASE_URL}/inventory`)).status).toBe(403);

    const anonymous = await fetch(`${BASE_URL}/inventory`, { redirect: "manual" });

    expect([302, 307]).toContain(anonymous.status);
    expect(anonymous.headers.get("location")).toContain("/login");
  });

  it("(b) crée un produit par la Server Action et l'affiche avec son badge", async () => {
    const admin = await login("1234");

    const action = await callAction(admin, ACTION_IDS.create, {
      name: PROOF_NAME,
      barcode: PROOF_BARCODE,
      categoryId,
      unit: "pièce",
      costPrice: "1000",
      sellPrice: "1500",
      wholesalePrice: "",
      wholesaleMinQty: "",
      alertThreshold: "5",
      image3dUrl: "",
      isParentPack: "false",
      childProductId: "",
      packSize: "",
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    const created = await prisma.product.findUnique({
      where: { barcode: PROOF_BARCODE },
      select: { id: true },
    });

    expect(created).not.toBeNull();
    proofProductId = created?.id ?? "";

    const page = await admin.fetch(`${BASE_URL}/inventory?q=${PROOF_NAME}`);
    const text = visibleText(await page.text());

    expect(text).toContain(PROOF_NAME);
    // Un produit créé n'a pas de stock : badge 🔴 « Rupture ».
    expect(text).toContain("Rupture");
  });

  it("(c) recherche, filtres et tri par rentabilité", async () => {
    const admin = await login("1234");

    /*
     * L'état de la **base** fait référence : c'est lui qui dit ce que le
     * filtre doit produire. La preuve compare l'état affiché à l'état réel
     * (`FCT-501`).
     */
    const products = await prisma.product.findMany({
      select: {
        id: true,
        name: true,
        barcode: true,
        currentStock: true,
        alertThreshold: true,
        isParentPack: true,
        childProduct: { select: { name: true } },
      },
    });

    const lowStock = products.filter(
      (product) =>
        product.currentStock > 0 &&
        product.currentStock <= product.alertThreshold,
    );
    const outOfStock = products.filter((product) => product.currentStock === 0);

    /*
     * Les noms **cités** par la fiche d'un carton parent **listé** par le
     * filtre (`FCT-502`) : ils peuvent apparaître dans la liste sans que le
     * produit lui-même y soit listé — la preuve ne peut donc pas les
     * utiliser comme discriminant.
     */
    const citedChildNames = new Set(
      lowStock
        .filter((product) => product.isParentPack)
        .map((product) => product.childProduct?.name)
        .filter((name): name is string => typeof name === "string"),
    );

    const byName = await admin.fetch(`${BASE_URL}/inventory?q=riz%20dinor`);
    const byNameHtml = await byName.text();
    const byNameText = visibleText(catalogRegion(byNameHtml));

    expect(byNameText).toContain("Riz Dinor 5kg");
    expect(byNameText).not.toContain("Croissant");
    // Le compteur de la liste filtrée (il est rendu **avant** la barre de
    // filtres, donc hors de la région du catalogue).
    expect(visibleText(byNameHtml)).toContain("1 produit");

    const byBarcode = await admin.fetch(`${BASE_URL}/inventory?q=6134001234515`);
    const byBarcodeText = visibleText(catalogRegion(await byBarcode.text()));

    expect(byBarcodeText).toContain("Tomates fraîches");
    expect(byBarcodeText).not.toContain("Riz Dinor 5kg");

    // --- Filtre « stock faible » (`FCT-501`, `RG-003`) ---
    const low = await admin.fetch(`${BASE_URL}/inventory?stock=low`);
    const lowText = visibleText(catalogRegion(await low.text()));

    /*
     * Un produit **en rupture** ne doit pas être listé par le filtre « stock
     * faible ».
     *
     * La preuve porte sur le **code-barres** — l'identité que la fiche
     * produit imprime — et **non** sur le **nom** : le nom du produit enfant
     * d'un carton est légitimement cité par le panneau « Cartons et
     * décomposition » (`FCT-502`, `FCT-503`), même quand la liste filtrée
     * est vide. Citer un produit n'est pas le lister.
     */
    for (const product of outOfStock) {
      if (product.barcode !== null) {
        expect(lowText).not.toContain(product.barcode);
      }

      if (!citedChildNames.has(product.name)) {
        expect(lowText).not.toContain(product.name);
      }
    }

    // Le filtre liste **exactement** les produits dans la bande « stock
    // limite » : ni plus, ni moins.
    if (lowStock.length === 0) {
      expect(lowText).toContain("Aucun produit ne correspond à ces filtres");
    } else {
      for (const product of lowStock) {
        if (product.barcode !== null) {
          expect(lowText).toContain(product.barcode);
        }
      }
    }

    // --- Filtre « rupture » (`FCT-501`, `RG-003`) ---
    const out = await admin.fetch(`${BASE_URL}/inventory?stock=out`);
    const outText = visibleText(catalogRegion(await out.text()));

    /*
     * **Contrôle** : le filtre « rupture » liste, lui, les produits en
     * rupture — nom **et** code-barres. Sans ce contrôle, l'absence ci-dessus
     * ne prouverait rien (elle pourrait être due à une région vide ou à une
     * liste qui ne liste jamais rien).
     */
    for (const product of outOfStock) {
      expect(outText).toContain(product.name);

      if (product.barcode !== null) {
        expect(outText).toContain(product.barcode);
      }
    }

    expect(outText).not.toContain("Riz Dinor 5kg");

    const sorted = await admin.fetch(`${BASE_URL}/inventory?sort=margin-desc`);
    const sortedText = visibleText(catalogRegion(await sorted.text()));

    const positions = ["Riz parfumé 25kg", "Gaz 12kg", "Riz Dinor 5kg"].map(
      (name) => sortedText.indexOf(name),
    );

    expect(positions[0]).toBeGreaterThan(0);
    expect(positions[0]).toBeLessThan(positions[1] as number);
    expect(positions[1]).toBeLessThan(positions[2] as number);
  });

  it("(d) affiche les badges et (g) les montants en FCFA", async () => {
    const admin = await login("1234");

    // Le seed ne comporte aucun produit dans la bande « stock limite »
    // (0 < stock ≤ seuil d'alerte) : une fixture est donc créée le temps du
    // contrôle. Le stock n'appartient pas au formulaire produit (les
    // mouvements de stock relèvent de P2.4) : il est écrit directement en
    // base, puis la fixture est supprimée.
    const category = await prisma.category.findFirstOrThrow({
      select: { id: true },
    });

    const fixture = await prisma.product.create({
      data: {
        name: "Fixture stock limite P2.1",
        barcode: "7770005553332",
        categoryId: category.id,
        unit: "pièce",
        costPrice: "1000",
        sellPrice: "1500",
        alertThreshold: 5,
        currentStock: 3,
      },
      select: { id: true },
    });

    try {
      const page = await admin.fetch(`${BASE_URL}/inventory`);
      const text = visibleText(await page.text());

      // 🟢 stock au-dessus du seuil, 🟡 stock ≤ seuil, 🔴 stock nul.
      expect(text).toContain("En stock");
      expect(text).toContain("Stock limite");
      expect(text).toContain("Rupture");
      expect(text).toContain("Fixture stock limite P2.1");

      // Séparateur de milliers insécable (U+00A0) — `RG-029`.
      expect(text).toContain("3\u00A0800 FCFA");
      expect(/\d,\d\d\s?FCFA/.test(text)).toBe(false);
    } finally {
      await prisma.product.deleteMany({ where: { id: fixture.id } });
    }
  });

  it("(e) modifie un prix et le trace dans le journal d'audit", async () => {
    const admin = await login("1234");

    const action = await callAction(admin, ACTION_IDS.update, {
      targetId: proofProductId,
      name: PROOF_NAME,
      barcode: PROOF_BARCODE,
      categoryId,
      unit: "pièce",
      costPrice: "1200",
      sellPrice: "1800",
      wholesalePrice: "",
      wholesaleMinQty: "",
      alertThreshold: "5",
      image3dUrl: "",
      isParentPack: "false",
      childProductId: "",
      packSize: "",
    });

    expect(action.status).toBe(200);
    expect(action.body).toContain('"ok":true');

    const entries = await prisma.auditLog.findMany({
      where: { action: "PRICE_CHANGE" },
      orderBy: { createdAt: "asc" },
    });

    expect(entries.length).toBe(2);

    const details = entries.map(
      (entry) =>
        JSON.parse(entry.details) as {
          productName: string;
          field: string;
          from: string;
          to: string;
          fromFcfa: string;
          toFcfa: string;
        },
    );

    const cost = details.find((detail) => detail.field === "costPrice");

    expect(cost?.from).toBe("1000");
    expect(cost?.to).toBe("1200");
    expect(cost?.fromFcfa).toBe("1\u00A0000 FCFA");
    expect(cost?.toFcfa).toBe("1\u00A0200 FCFA");
    expect(cost?.productName).toBe(PROOF_NAME);

    for (const entry of entries) {
      expect(entry.details).not.toContain("password");
      expect(entry.details).not.toContain("$2");
    }
  });

  it("(f) refuse la suppression avec historique et l'accepte sans", async () => {
    const admin = await login("1234");

    const withHistory = await prisma.product.findUniqueOrThrow({
      where: { barcode: "6134001234501" },
      select: { id: true },
    });

    const refused = await callAction(admin, ACTION_IDS.delete, {
      targetId: withHistory.id,
    });

    expect(refused.status).toBe(200);
    expect(refused.body).toContain("has-history");

    const still = await prisma.product.findUnique({
      where: { id: withHistory.id },
      select: { id: true },
    });

    expect(still).not.toBeNull();

    const accepted = await callAction(admin, ACTION_IDS.delete, {
      targetId: proofProductId,
    });

    expect(accepted.status).toBe(200);
    expect(accepted.body).toContain('"ok":true');
    expect(accepted.body).not.toContain("has-history");

    const removed = await prisma.product.findUnique({
      where: { id: proofProductId },
      select: { id: true },
    });

    expect(removed).toBeNull();

    proofProductId = "";
  });
});
