import "dotenv/config";

import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

/**
 * Montage global de la suite de tests — **catalogue de démonstration**.
 *
 * ## Pourquoi
 *
 * La base de **production** n'a **aucun produit** : le catalogue de la
 * boutique est saisi par le gérant dans l'application. Les preuves de la
 * suite, en revanche, travaillent sur de la marchandise — le reçu de
 * référence (`TEMPLATE_RECU.md`), les décompositions de carton, les ventes en
 * gros, les preuves HTTP du catalogue : sans catalogue, **81 tests** échouent.
 *
 * Le catalogue de démonstration est donc **chargé avant** la suite et **purgé
 * après** : la base revient dans l'état de **production** à la fin de
 * l'exécution — le gérant retrouve une base **vide** de catalogue.
 *
 * ## Ce que le montage ne touche pas
 *
 * - la purge ne retire que les produits **de démonstration** (plage de
 *   code-barres `61340012345…`) : un produit saisi par le gérant **survit** ;
 * - les ventes, dettes, clients, fournisseurs, dépenses et traces d'audit ne
 *   sont **pas** purgés par ce montage : chaque preuve nettoie **sa** trace
 *   (comme avant) ;
 * - la purge supprime les ventes devenues **sans ligne** et leurs dettes : une
 *   vente sans ligne serait une pièce comptable fausse.
 *
 * ## Le contrat Vitest
 *
 * Vitest appelle les exports nommés `setup` et `teardown` du fichier déclaré
 * dans `globalSetup` : ils sont **consommés par le runner**, pas importés par
 * le code du projet.
 */

const ROOT = resolve(import.meta.dirname);

/**
 * Exécute un script npm du dépôt, sans bruit dans la sortie de la suite.
 *
 * @param script Nom du script (`package.json` → `scripts`).
 */
function runScript(script: string): void {
  execFileSync("npm", ["run", script], {
    cwd: ROOT,
    stdio: "ignore",
  });
}

/**
 * Charge le catalogue de démonstration.
 */
export function setup(): void {
  runScript("db:seed:demo");
}

/**
 * Purge le catalogue de démonstration — la base revient à l'état de production.
 */
export function teardown(): void {
  runScript("db:purge-demo");
}
