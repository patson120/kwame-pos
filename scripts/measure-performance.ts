/**
 * Mesure de la **performance client** du terminal — livrable CDC **6.4**
 * (`NFR-01`).
 *
 * Ce script mesure l'**ajout au panier**, la seule étape du geste de vente
 * qui n'a **aucun** temps serveur : le panier est un état **client**
 * (`AD-01`). Le budget du CDC est de **100 ms**.
 *
 * ## Méthode
 *
 * - **jeu de données** : un produit de référence, dans un panier vide puis
 *   dans un panier déjà rempli (le cas le plus coûteux : la ligne existe
 *   déjà, le prix est recalculé) ;
 * - **échauffement** : 200 exécutions non mesurées, pour que le JIT et le
 *   cache de formes soient dans leur régime ;
 * - **mesures** : 1 000 exécutions mesurées par scénario ;
 * - **statistiques** : **médiane** (robuste face à un écart du ramasse-miettes)
 *   et **maximum** (le pire cas observé) ;
 * - **machine** : modèle de processeur, nombre de cœurs, version de Node —
 *   relevés à l'exécution, jamais supposés.
 *
 * Aucune valeur n'est estimée : tout chiffre affiché est **relevé**.
 *
 * @example
 * npm run quality:performance
 */

import { cpus, totalmem } from "node:os";

import { addProductToCart, type CartState } from "@/lib/pos-cart";

/** Nombre d'exécutions d'échauffement (non mesurées). */
const WARMUP_RUNS = 200;

/** Nombre d'exécutions mesurées par scénario. */
const MEASURED_RUNS = 1000;

/** Budget du CDC pour l'ajout au panier (`NFR-01`). */
const CART_BUDGET_MS = 100;

/** Produit de référence (prix en centimes entiers, `RG-014`). */
const REFERENCE_PRODUCT = {
  productId: "produit-reference-p62",
  name: "Article de mesure P6.2",
  unit: "pièce",
  barcode: "6999900099999",
  unitPriceCents: 100_000,
  wholesaleUnitPriceCents: 95_000,
  wholesaleMinQtyMilli: 10_000,
  stockLevel: "in-stock",
} as const;

/**
 * Médiane d'une série de durées.
 *
 * @param durations Durées mesurées (ms).
 * @returns La médiane.
 */
function median(durations: readonly number[]): number {
  const sorted = [...durations].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return sorted[middle] ?? 0;
}

/**
 * Mesure la durée d'un scénario.
 *
 * @param label Libellé du scénario.
 * @param run Scénario à exécuter.
 * @returns Médiane et maximum, en millisecondes.
 */
function measure(
  label: string,
  run: (index: number) => void,
): { readonly median: number; readonly max: number; readonly min: number } {
  for (let index = 0; index < WARMUP_RUNS; index += 1) {
    run(index);
  }

  const durations: number[] = [];

  for (let index = 0; index < MEASURED_RUNS; index += 1) {
    const startedAt = performance.now();
    run(index);
    durations.push(performance.now() - startedAt);
  }

  const middle = median(durations);

  console.log(
    `  ${label.padEnd(42)} min ${Math.min(...durations).toFixed(3).padStart(8)} ms · médiane ${middle.toFixed(3).padStart(8)} ms · max ${Math.max(...durations).toFixed(3).padStart(8)} ms`,
  );

  return { median: middle, max: Math.max(...durations), min: Math.min(...durations) };
}

/**
 * Point d'entrée de la mesure.
 */
function main(): void {
  const processor = cpus()[0];

  console.log("quality:performance — mesure de l'ajout au panier (NFR-01)");
  console.log(`  Machine               : ${processor?.model ?? "inconnue"} — ${String(cpus().length)} cœurs`);
  console.log(`  Mémoire               : ${(totalmem() / 1_073_741_824).toFixed(1)} Gio`);
  console.log(`  Node                  : ${process.version}`);
  console.log(`  Échauffement          : ${String(WARMUP_RUNS)} exécutions · mesures : ${String(MEASURED_RUNS)} exécutions par scénario`);
  console.log("");

  const emptyCart: CartState = { lines: [] };
  const filledCart = addProductToCart(emptyCart, REFERENCE_PRODUCT);

  const insertion = measure("ajout — panier vide (1re ligne)", () => {
    addProductToCart(emptyCart, REFERENCE_PRODUCT);
  });

  const increment = measure("ajout — panier rempli (incrément)", () => {
    addProductToCart(filledCart, REFERENCE_PRODUCT);
  });

  console.log("");
  console.log(
    `  Budget NFR-01 (ajout au panier < ${String(CART_BUDGET_MS)} ms) : médiane ${insertion.median.toFixed(3)} ms → ${insertion.median < CART_BUDGET_MS ? "TENU" : "NON TENU"}`,
  );
  console.log(
    `  pire cas mesuré : ${Math.max(insertion.max, increment.max).toFixed(3)} ms (marge sur le budget : ${(CART_BUDGET_MS - Math.max(insertion.max, increment.max)).toFixed(3)} ms)`,
  );

  const worstMedian = Math.max(insertion.median, increment.median);

  if (worstMedian >= CART_BUDGET_MS) {
    process.exitCode = 1;
  }
}

main();
