import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * **Lecture robuste de l'identifiant d'une Server Action dans le build** —
 * sous-lot `P7.2` (`AN-P6.2BIS-1`).
 *
 * ## Le problème que ce module résout
 *
 * Les preuves HTTP `P41` et `P42A` appellent une Server Action en
 * reproduisant le protocole HTTP de React : l'identifiant de l'action est
 * placé dans l'en-tête `next-action`. Cet identifiant n'existe que dans le
 * **build** : il est lu **dans le bundle de production**, au marqueur
 * `.then(e=>e.<action>)` suivi de l'identifiant hexadécimal qui le précède.
 *
 * Une lecture naïve — « le bundle de la route, et rien d'autre » — est
 * **fragile** : Next.js peut extraire le manifeste d'actions dans un
 * **chunk** partagé entre plusieurs écrans, et le marqueur quitte alors le
 * bundle de la route. C'est exactement ce qui est arrivé : le composant
 * client `customer-debts-panel-refund.tsx` importait le module
 * `"use server"` du carnet, partagé par `/customers` et `/debts` ; le
 * manifeste de `/customers` a quitté son bundle, et les preuves `P41` et
 * `P42A` sont devenues **inexécutables**.
 *
 * ## La stratégie de recherche
 *
 * | Étape | Emplacement | Pourquoi |
 * | :--- | :--- | :--- |
 * | `1` | le **bundle de la route** | cas nominal : le manifeste est inliné dans la route |
 * | `2` | les **chunks référencés** par ce bundle | le manifeste a été extrait dans un chunk |
 * | `3` | **tous** les chunks serveur | le chunk n'est plus listé par la route |
 * | `4` | **tout** le build serveur | dernier filet : le manifeste a migré ailleurs |
 *
 * L'échec reste un **échec franc** : si l'action est introuvable **partout**,
 * la fonction **lève** — elle ne renvoie jamais une chaîne vide, qui
 * produirait une comparaison à vide (`"" === ""`) toujours vraie.
 */

/** Racine du build serveur de production. */
const SERVER_BUILD_DIR = resolve(process.cwd(), ".next/server");

/** Dossier des chunks serveur. */
const CHUNKS_DIR = join(SERVER_BUILD_DIR, "chunks");

/**
 * Motif d'un identifiant d'action : 40 caractères hexadécimaux, **quoted** ou
 * non, suivis du deux-points de l'entrée de l'objet manifeste.
 */
const ACTION_ID_PATTERN = /(?:"([a-f0-9]{40})"|([a-f0-9]{40})):/g;

/**
 * Motif de la **liste des chunks** référencés par un bundle de route.
 *
 * Le runtime de webpack écrit cette liste sous la forme
 * `.X(0,[8948,1993,…])` : le nom de la variable minifiée est libre, le
 * motif ne s'accroche donc qu'à la **forme** de l'appel.
 */
const CHUNK_LIST_PATTERN = /\.X\(\s*\d+\s*,\s*\[([0-9,\s]+)\]/;

/**
 * Recherche l'identifiant d'une action **dans un contenu** de bundle.
 *
 * Le marqueur `.then(e=>e.<action>)` est cherché ; l'identifiant est
 * l'**dernier** identifiant hexadécimal qui le **précède** : c'est la clé
 * de l'entrée du manifeste qui porte l'action.
 *
 * @param content Contenu du bundle.
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action, ou `null` si le marqueur est absent.
 */
function findActionId(content: string, actionName: string): string | null {
  const marker = `.then(e=>e.${actionName})`;
  const index = content.indexOf(marker);

  if (index < 0) {
    return null;
  }

  const head = content.slice(0, index);

  ACTION_ID_PATTERN.lastIndex = 0;

  let actionId: string | null = null;
  let match: RegExpExecArray | null = ACTION_ID_PATTERN.exec(head);

  while (match !== null) {
    const candidate = match[1] ?? match[2];

    if (candidate !== undefined) {
      actionId = candidate;
    }

    match = ACTION_ID_PATTERN.exec(head);
  }

  return actionId;
}

/**
 * Liste les fichiers `.js` d'un dossier, **récursivement**.
 *
 * @param directory Dossier à parcourir.
 * @returns Les chemins absolus des fichiers `.js` trouvés.
 */
function listJavaScriptFiles(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }

  const files: string[] = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      files.push(...listJavaScriptFiles(path));
      continue;
    }

    if (path.endsWith(".js")) {
      files.push(path);
    }
  }

  return files;
}

/**
 * Lit l'identifiant d'une Server Action **dans un bundle unique**, sans
 * repli.
 *
 * Cette lecture est **stricte** : elle ne cherche que dans le bundle
 * indiqué. Elle sert à vérifier une **invariants de build** — par exemple
 * que la route `/debts` **porte elle-même** le manifeste de l'action
 * d'encaissement, et non qu'elle l'hériterait d'une autre route.
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Chemin du bundle à inspecter.
 * @returns L'identifiant de l'action, ou `null` si le bundle ne la porte pas.
 */
export function findActionIdInBundle(
  actionName: string,
  bundlePath: string,
): string | null {
  const bundle = resolve(process.cwd(), bundlePath);

  if (!existsSync(bundle)) {
    return null;
  }

  return findActionId(readFileSync(bundle, "utf8"), actionName);
}

/**
 * Lit l'identifiant d'une Server Action dans le **build** de production.
 *
 * ## Échec franc
 *
 * Si l'action est introuvable dans **toute** la chaîne de recherche, la
 * fonction **lève** : une preuve qui ne trouve plus son action doit
 * échouer, pas comparer une chaîne vide à une chaîne vide.
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Chemin du bundle de la route qui porte l'action.
 * @returns L'identifiant de l'action.
 */
export function readActionId(actionName: string, bundlePath: string): string {
  const routeBundle = resolve(process.cwd(), bundlePath);
  const routeContent = readFileSync(routeBundle, "utf8");

  /* Étape 1 — le bundle de la route. */
  const inRoute = findActionId(routeContent, actionName);

  if (inRoute !== null) {
    return inRoute;
  }

  /* Étape 2 — les chunks référencés par ce bundle. */
  const chunkList = CHUNK_LIST_PATTERN.exec(routeContent);
  const chunkIds = chunkList?.[1] ?? "";

  for (const chunkId of chunkIds.split(",").map((value) => value.trim())) {
    if (chunkId.length === 0) {
      continue;
    }

    const chunkPath = join(CHUNKS_DIR, `${chunkId}.js`);

    if (!existsSync(chunkPath)) {
      continue;
    }

    const inChunk = findActionId(readFileSync(chunkPath, "utf8"), actionName);

    if (inChunk !== null) {
      return inChunk;
    }
  }

  /* Étape 3 — tous les chunks serveur. */
  for (const chunkPath of listJavaScriptFiles(CHUNKS_DIR)) {
    const inChunk = findActionId(readFileSync(chunkPath, "utf8"), actionName);

    if (inChunk !== null) {
      return inChunk;
    }
  }

  /* Étape 4 — tout le build serveur : dernier filet. */
  for (const filePath of listJavaScriptFiles(SERVER_BUILD_DIR)) {
    const inFile = findActionId(readFileSync(filePath, "utf8"), actionName);

    if (inFile !== null) {
      return inFile;
    }
  }

  throw new Error(
    `action ${actionName} introuvable dans le build (bundle ${bundlePath}, chunks serveur inclus)`,
  );
}
