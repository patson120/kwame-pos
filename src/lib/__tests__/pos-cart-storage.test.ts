import { describe, expect, it } from "vitest";

import {
  addProductToCart,
  type CartProductInput,
  type CartState,
} from "@/lib/pos-cart";
import {
  POS_CART_GESTURES_STORAGE_KEY,
  POS_CART_STORAGE_KEY,
  parseCartPayload,
  readCart,
  readCartGesturesEnabled,
  serializeCart,
  writeCart,
  writeCartGesturesEnabled,
} from "@/lib/pos-cart-storage";

/**
 * Tests de la **persistance du panier** — sous-lot `P3.2` (`AD-01`).
 *
 * ## Ce que ces tests verrouillent
 *
 * 1. le panier **survit à un rechargement** : il est écrit dans le
 *    `sessionStorage` et relu à l'identique ;
 * 2. une charge utile **corrompue** ne produit **jamais** d'exception : le
 *    panier est simplement **vide** ;
 * 3. la clé est **versionnée** : un format inconnu est ignoré, jamais
 *    interprété ;
 * 4. une ligne **malformée** est **écartée**, sans faire échouer les autres ;
 * 5. le réglage « gestes du panier » est persisté et **activé par
 *    défaut** (`FCT-306`).
 */

/** Magasin de clés/valeurs en mémoire (double de `sessionStorage`). */
class MemoryStorage {
  /** Contenu du magasin. */
  private readonly entries = new Map<string, string>();

  /** Nombre d'entrées. */
  get length(): number {
    return this.entries.size;
  }

  /**
   * Vide le magasin.
   */
  clear(): void {
    this.entries.clear();
  }

  /**
   * Lit une entrée.
   *
   * @param key Clé lue.
   * @returns La valeur, ou `null`.
   */
  getItem(key: string): string | null {
    return this.entries.get(key) ?? null;
  }

  /**
   * Renvoie la clé d'un index.
   *
   * @param index Index demandé.
   * @returns La clé, ou `null`.
   */
  key(index: number): string | null {
    return [...this.entries.keys()][index] ?? null;
  }

  /**
   * Supprime une entrée.
   *
   * @param key Clé supprimée.
   */
  removeItem(key: string): void {
    this.entries.delete(key);
  }

  /**
   * Écrit une entrée.
   *
   * @param key Clé écrite.
   * @param value Valeur écrite.
   */
  setItem(key: string, value: string): void {
    this.entries.set(key, value);
  }
}

/** Produit de test : riz à 3 800 FCFA. */
const RIZ: CartProductInput = {
  productId: "prod-riz",
  name: "Riz Dinor 5kg",
  unit: "sac",
  barcode: "6134001234501",
  unitPriceCents: 380_000,
  stockLevel: "in-stock",
};

/** Construit un magasin mémoire utilisable par le module. */
function memoryStorage(): Storage {
  return new MemoryStorage() as unknown as Storage;
}

describe("panier — persistance (AD-01)", () => {
  it("écrit et relit le panier à l'identique", () => {
    const storage = memoryStorage();
    const cart: CartState = addProductToCart({ lines: [] }, RIZ);

    expect(writeCart(cart, storage)).toBe(true);

    const restored = readCart(storage);

    expect(restored.lines).toHaveLength(1);
    expect(restored.lines[0]?.productId).toBe("prod-riz");
    expect(restored.lines[0]?.unitPriceCents).toBe(380_000);
    expect(restored.lines[0]?.quantityMilli).toBe(1_000);
    expect(restored.lines[0]?.stockLevel).toBe("in-stock");
  });

  it("utilise une clé versionnée", () => {
    const storage = memoryStorage();

    writeCart({ lines: [] }, storage);

    expect(POS_CART_STORAGE_KEY).toBe("kwame.pos.cart.v1");
    expect(storage.getItem(POS_CART_STORAGE_KEY)).not.toBeNull();
  });

  it("renvoie un panier vide quand rien n'est enregistré", () => {
    expect(readCart(memoryStorage()).lines).toHaveLength(0);
    expect(readCart(null).lines).toHaveLength(0);
  });

  it("ne lève jamais d'exception sur une charge utile corrompue", () => {
    expect(parseCartPayload("{ceci n'est pas du JSON").lines).toHaveLength(0);
    expect(parseCartPayload("[]").lines).toHaveLength(0);
    expect(parseCartPayload("null").lines).toHaveLength(0);
    expect(parseCartPayload("").lines).toHaveLength(0);
    expect(parseCartPayload(null).lines).toHaveLength(0);
    expect(parseCartPayload(undefined).lines).toHaveLength(0);
  });

  it("ignore une version de format inconnue", () => {
    expect(parseCartPayload(JSON.stringify({ version: 99, lines: [] })).lines).toHaveLength(0);
    expect(parseCartPayload(JSON.stringify({ lines: [] })).lines).toHaveLength(0);
  });

  it("écarte les lignes malformées sans perdre les autres", () => {
    const payload = JSON.stringify({
      version: 1,
      lines: [
        { productId: "prod-riz", name: "Riz", unit: "sac", unitPriceCents: 380_000, quantityMilli: 1_000 },
        { productId: "", name: "Rupture", unit: "sac", unitPriceCents: 100, quantityMilli: 1_000 },
        { productId: "prod-x", name: "X", unit: "sac", unitPriceCents: "100", quantityMilli: 1_000 },
        { productId: "prod-y", name: "Y", unit: "sac", unitPriceCents: 100, quantityMilli: 0 },
        "ligne non objet",
      ],
    });

    const parsed = parseCartPayload(payload);

    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.productId).toBe("prod-riz");
  });

  it("sérialise une charge utile lisible par le module", () => {
    const cart = addProductToCart({ lines: [] }, RIZ);

    expect(parseCartPayload(serializeCart(cart)).lines).toHaveLength(1);
  });

  it("persiste le réglage des gestes, activé par défaut", () => {
    const storage = memoryStorage();

    expect(readCartGesturesEnabled(storage)).toBe(true);

    expect(writeCartGesturesEnabled(false, storage)).toBe(true);
    expect(readCartGesturesEnabled(storage)).toBe(false);
    expect(POS_CART_GESTURES_STORAGE_KEY).toBe("kwame.pos.cart.gestures.v1");

    writeCartGesturesEnabled(true, storage);
    expect(readCartGesturesEnabled(storage)).toBe(true);
  });

  it("rejoue la valeur par défaut si le réglage est corrompu", () => {
    const storage = memoryStorage();

    storage.setItem(POS_CART_GESTURES_STORAGE_KEY, "{corrompu");

    expect(readCartGesturesEnabled(storage)).toBe(true);
  });

  it("n'échoue jamais quand le magasin est inaccessible", () => {
    const hostile = {
      getItem: () => {
        throw new Error("accès refusé");
      },
      setItem: () => {
        throw new Error("quota atteint");
      },
    } as unknown as Storage;

    expect(readCart(hostile).lines).toHaveLength(0);
    expect(writeCart({ lines: [] }, hostile)).toBe(false);
    expect(readCartGesturesEnabled(hostile)).toBe(true);
    expect(writeCartGesturesEnabled(false, hostile)).toBe(false);
  });
});
