import {
  CART_MAX_NOTE_LENGTH,
  CART_MAX_QUANTITY_MILLI,
  type CartDetailPriceAuthorization,
  type CartLine,
  type CartLineDiscount,
  type CartLineWholesale,
  type CartState,
  type CartTicketDiscount,
} from "@/lib/pos-cart";
import type { StockLevel } from "@/lib/stock-level";

/**
 * Persistance du **panier client** — `AD-01`.
 *
 * ## Pourquoi `sessionStorage`
 *
 * Le panier est un **état client** : aucune vente n'est créée en base avant
 * l'encaissement (`P3.8`). Il doit néanmoins **survivre à un rechargement**
 * de la page (coupure réseau, redémarrage du navigateur, aller-retour sur la
 * liste des produits) : `sessionStorage` offre exactement ce périmètre — la
 * durée de vie de l'onglet — sans jamais laisser de données de vente sur le
 * poste après la fin de la session de caisse.
 *
 * ## Robustesse — aucune exception ne sort de ce module
 *
 * - clé **absente** → panier vide ;
 * - charge utile **corrompue** (JSON invalide, version inconnue, champ
 *   inattendu, ligne malformée) → panier vide, **jamais** d'exception ;
 * - `sessionStorage` inaccessible (navigation privée, quota atteint, contexte
 *   serveur) → le panier **courant** est conservé, l'écriture échoue en
 *   silence.
 *
 * Le modèle est celui de `src/lib/pos-preferences.ts` (préférences du poste).
 *
 * ## Versionnement
 *
 * La clé porte un **suffixe de version** (`….v1`) : un changement de format
 * de stockage ne peut donc pas corrompre un panier déjà enregistré — il
 * l'ignore simplement.
 */

/** Clé de stockage du panier (versionnée). */
export const POS_CART_STORAGE_KEY = "kwame.pos.cart.v1";

/** Clé de stockage du réglage « gestes du panier » (versionnée). */
export const POS_CART_GESTURES_STORAGE_KEY = "kwame.pos.cart.gestures.v1";

/** Version du format de stockage du panier. */
const CART_PAYLOAD_VERSION = 1;

/** Version du format de stockage du réglage « gestes ». */
const GESTURES_PAYLOAD_VERSION = 1;

/**
 * Sérialise le panier en charge utile JSON.
 *
 * @param state Panier courant.
 * @returns La charge utile JSON.
 */
export function serializeCart(state: CartState): string {
  return JSON.stringify({
    version: CART_PAYLOAD_VERSION,
    customerId: state.customerId ?? null,
    sourceTicketId: state.sourceTicketId ?? null,
    ticketDiscount: state.ticketDiscount ?? null,
    lines: state.lines,
  });
}

/**
 * Analyse une charge utile JSON et en déduit un panier.
 *
 * La fonction est **pure** et **ne lève jamais** : une charge utile
 * corrompue produit un panier vide.
 *
 * @param raw Charge utile brute (JSON), ou `null` / `undefined`.
 * @returns Le panier lu (vide si la charge utile est illisible).
 */
export function parseCartPayload(raw: string | null | undefined): CartState {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { lines: [], ticketDiscount: null };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return { lines: [], ticketDiscount: null };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { lines: [], ticketDiscount: null };
  }

  const record = parsed as Record<string, unknown>;

  if (record["version"] !== CART_PAYLOAD_VERSION) {
    return { lines: [], ticketDiscount: null };
  }

  const rawLines = record["lines"];

  if (!Array.isArray(rawLines)) {
    return { lines: [], ticketDiscount: null };
  }

  const customerId = record["customerId"];
  const sourceTicketId = record["sourceTicketId"];
  const lines: CartLine[] = [];

  for (const entry of rawLines) {
    const line = parseCartLine(entry);

    if (line !== null) {
      lines.push(line);
    }
  }

  return {
    lines,
    customerId: typeof customerId === "string" ? customerId : null,
    sourceTicketId:
      typeof sourceTicketId === "string" ? sourceTicketId : null,
    ticketDiscount: parseCartTicketDiscount(record["ticketDiscount"]),
  };
}

/**
 * Analyse une remise **globale** brute — `FCT-308`.
 *
 * @param raw Remise brute.
 * @returns La remise, ou `null` si elle est inexploitable ou absente.
 */
function parseCartTicketDiscount(raw: unknown): CartTicketDiscount | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const kind = record["kind"];

  if (kind === "amount") {
    const amountCents = record["amountCents"];

    if (
      typeof amountCents !== "number" ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0
    ) {
      return null;
    }

    return { kind: "amount", amountCents };
  }

  if (kind === "percent") {
    const basisPoints = record["basisPoints"];

    if (
      typeof basisPoints !== "number" ||
      !Number.isSafeInteger(basisPoints) ||
      basisPoints <= 0
    ) {
      return null;
    }

    return { kind: "percent", basisPoints };
  }

  return null;
}

/**
 * Analyse une ligne brute et en déduit une ligne de panier valide.
 *
 * @param entry Entrée brute.
 * @returns La ligne, ou `null` si l'entrée est inexploitable.
 */
function parseCartLine(entry: unknown): CartLine | null {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return null;
  }

  const record = entry as Record<string, unknown>;
  const productId = record["productId"];
  const name = record["name"];
  const unit = record["unit"];
  const unitPriceCents = record["unitPriceCents"];
  const quantityMilli = record["quantityMilli"];

  if (
    typeof productId !== "string" ||
    productId.length === 0 ||
    typeof name !== "string" ||
    typeof unit !== "string" ||
    typeof unitPriceCents !== "number" ||
    !Number.isSafeInteger(unitPriceCents) ||
    unitPriceCents < 0 ||
    typeof quantityMilli !== "number" ||
    !Number.isSafeInteger(quantityMilli) ||
    quantityMilli <= 0 ||
    quantityMilli > CART_MAX_QUANTITY_MILLI
  ) {
    return null;
  }

  const barcode = record["barcode"];
  const note = record["note"];
  const stockLevel = record["stockLevel"];

  /*
   * Les données de **prix de gros** (`RG-008`) ont été ajoutées après la
   * première version du format : elles sont donc **optionnelles**. Un panier
   * enregistré avant `P3.3` est relu avec le prix de détail inchangé, sans
   * donnée de gros — la version du format n'a donc pas besoin de changer.
   */
  const detailUnitPriceCents = record["detailUnitPriceCents"];
  const wholesale = parseCartWholesale(record["wholesale"]);

  /*
   * L'indicateur « prix de gros » est un **fait** : il est relu tel qu'il a
   * été écrit. Il ne doit **pas** être conditionné à la présence des données
   * de gros du catalogue — le gérant peut avoir retiré le prix de gros
   * entre la suspension et la reprise du ticket, et le badge « Prix gros
   * appliqué » doit **survivre** à ce rechargement (`CDC v2.10`).
   */
  const isWholesale = record["isWholesale"] === true;

  return {
    productId,
    name,
    unit,
    barcode: typeof barcode === "string" ? barcode : null,
    unitPriceCents,
    detailUnitPriceCents:
      typeof detailUnitPriceCents === "number" &&
      Number.isSafeInteger(detailUnitPriceCents) &&
      detailUnitPriceCents >= 0
        ? detailUnitPriceCents
        : unitPriceCents,
    wholesale,
    isWholesale,
    detailPriceAuthorization: parseCartDetailPriceAuthorization(
      record["detailPriceAuthorization"],
    ),
    quantityMilli,
    discount: parseCartDiscount(record["discount"]),
    note: typeof note === "string" ? note.slice(0, CART_MAX_NOTE_LENGTH) : "",
    stockLevel: parseStockLevel(stockLevel),
  };
}

/**
 * Analyse une dérogation « prix détail autorisé » brute — `RG-008`.
 *
 * La dérogation est **optionnelle** : un panier enregistré avant `P3.4 bis`
 * est relu sans dérogation. Une dérogation **inexploitable** est également
 * ignorée : la ligne conserve alors le prix **figé** qu'elle porte.
 *
 * @param raw Données brutes.
 * @returns La dérogation, ou `null` si elle est inexploitable ou absente.
 */
function parseCartDetailPriceAuthorization(
  raw: unknown,
): CartDetailPriceAuthorization | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const token = record["token"];
  const reason = record["reason"];
  const managerName = record["managerName"];
  const productId = record["productId"];
  const quantityMilli = record["quantityMilli"];
  const detailUnitPriceCents = record["detailUnitPriceCents"];

  if (
    (token !== null && typeof token !== "string") ||
    typeof reason !== "string" ||
    reason.length === 0 ||
    typeof managerName !== "string" ||
    typeof productId !== "string" ||
    productId.length === 0 ||
    typeof quantityMilli !== "number" ||
    !Number.isSafeInteger(quantityMilli) ||
    quantityMilli <= 0 ||
    typeof detailUnitPriceCents !== "number" ||
    !Number.isSafeInteger(detailUnitPriceCents) ||
    detailUnitPriceCents < 0
  ) {
    return null;
  }

  return {
    token,
    reason,
    managerName,
    productId,
    quantityMilli,
    detailUnitPriceCents,
  };
}

/**
 * Analyse les données de **prix de gros** brutes d'une ligne.
 *
 * @param raw Données brutes.
 * @returns Les données de gros, ou `null` si elles sont inexploitables.
 */
function parseCartWholesale(raw: unknown): CartLineWholesale | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const unitPriceCents = record["unitPriceCents"];
  const minQtyMilli = record["minQtyMilli"];

  if (
    typeof unitPriceCents !== "number" ||
    !Number.isSafeInteger(unitPriceCents) ||
    unitPriceCents <= 0 ||
    typeof minQtyMilli !== "number" ||
    !Number.isSafeInteger(minQtyMilli) ||
    minQtyMilli <= 0
  ) {
    return null;
  }

  return { unitPriceCents, minQtyMilli };
}

/**
 * Analyse une remise brute.
 *
 * @param raw Remise brute.
 * @returns La remise, ou `null` si elle est inexploitable.
 */
function parseCartDiscount(raw: unknown): CartLineDiscount | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const kind = record["kind"];

  if (kind === "amount") {
    const amountCents = record["amountCents"];

    if (
      typeof amountCents !== "number" ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0
    ) {
      return null;
    }

    return { kind: "amount", amountCents };
  }

  if (kind === "percent") {
    const basisPoints = record["basisPoints"];

    if (
      typeof basisPoints !== "number" ||
      !Number.isSafeInteger(basisPoints) ||
      basisPoints <= 0
    ) {
      return null;
    }

    return { kind: "percent", basisPoints };
  }

  return null;
}

/**
 * Analyse un état de stock brut — `RG-003`.
 *
 * @param raw État brut.
 * @returns L'état de stock, ou `null` s'il est inconnu ou inattendu.
 */
function parseStockLevel(raw: unknown): StockLevel | null {
  if (
    raw === "in-stock" ||
    raw === "low-stock" ||
    raw === "out-of-stock"
  ) {
    return raw;
  }

  return null;
}

/**
 * Lit le panier depuis un magasin de clés/valeurs.
 *
 * @param storage Magasin visé (`sessionStorage` par défaut). `null` force la
 *                lecture d'un panier vide.
 * @returns Le panier lu (vide si rien n'est lisible).
 */
export function readCart(storage?: Storage | null): CartState {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return { lines: [], ticketDiscount: null };
  }

  try {
    return parseCartPayload(target.getItem(POS_CART_STORAGE_KEY));
  } catch {
    return { lines: [], ticketDiscount: null };
  }
}

/**
 * Écrit le panier dans un magasin de clés/valeurs.
 *
 * L'écriture **n'échoue jamais** : un magasin inaccessible est ignoré, le
 * panier courant reste utilisable.
 *
 * @param state Panier à écrire.
 * @param storage Magasin visé (`sessionStorage` par défaut).
 * @returns `true` si l'écriture a abouti.
 */
export function writeCart(state: CartState, storage?: Storage | null): boolean {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return false;
  }

  try {
    target.setItem(POS_CART_STORAGE_KEY, serializeCart(state));

    return true;
  } catch {
    return false;
  }
}

/**
 * Lit le réglage « gestes du panier » — `FCT-306`.
 *
 * Le réglage est **activé par défaut** ; il permet de **désactiver** les
 * gestes swipe (suppression accidentelle d'une ligne).
 *
 * @param storage Magasin visé (`sessionStorage` par défaut).
 * @returns `true` si les gestes sont activés.
 */
export function readCartGesturesEnabled(storage?: Storage | null): boolean {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return true;
  }

  try {
    const raw = target.getItem(POS_CART_GESTURES_STORAGE_KEY);

    if (typeof raw !== "string" || raw.trim().length === 0) {
      return true;
    }

    const parsed: unknown = JSON.parse(raw);

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return true;
    }

    const record = parsed as Record<string, unknown>;

    if (record["version"] !== GESTURES_PAYLOAD_VERSION) {
      return true;
    }

    return record["enabled"] !== false;
  } catch {
    return true;
  }
}

/**
 * Écrit le réglage « gestes du panier ».
 *
 * @param enabled `true` pour activer les gestes.
 * @param storage Magasin visé (`sessionStorage` par défaut).
 * @returns `true` si l'écriture a abouti.
 */
export function writeCartGesturesEnabled(
  enabled: boolean,
  storage?: Storage | null,
): boolean {
  const target = storage ?? resolveDefaultStorage();

  if (target === null) {
    return false;
  }

  try {
    target.setItem(
      POS_CART_GESTURES_STORAGE_KEY,
      JSON.stringify({ version: GESTURES_PAYLOAD_VERSION, enabled }),
    );

    return true;
  } catch {
    return false;
  }
}

/**
 * Résout le magasin de stockage par défaut (`sessionStorage` du navigateur).
 *
 * @returns Le magasin, ou `null` s'il est inaccessible (ou hors navigateur).
 */
function resolveDefaultStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
