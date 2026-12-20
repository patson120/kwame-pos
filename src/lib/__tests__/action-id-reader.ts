import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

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
 * ## Les **deux** formes du marqueur — `next@14` et `next@16`
 *
 * Le format de la référence serveur **a changé** avec la migration de la
 * pile (CDC `v2.30` § 4). Les deux formes sont reconnues :
 *
 * | Version | Forme dans le bundle | Exemple (mesuré) |
 * | :--- | :--- | :--- |
 * | `next@14` | le manifeste précède le marqueur `.then(e=>e.<action>)` | `…"405e80…fb184":[…]… .then(e=>e.validatePosSaleAction)` |
 * | `next@16` | la référence est créée par `createServerReference("<id>", …, "<action>")` | `d.createServerReference("405e80193c9ab6ef406690996511e8013a962fb184",d.callServer,void 0,d.findSourceMapURL,"validatePosSaleAction")` |
 *
 * Sous `next@16.4.6`, la forme `.then(e=>e.<action>)` a **complètement
 * disparu** du build serveur (mesuré : **0** occurrence dans `.next/server`),
 * et `createServerReference` y apparaît **55** fois. La lecture des actions
 * repose donc aujourd'hui sur la seconde forme.
 *
 * ## La **troisième** forme — le manifeste des références serveur
 *
 * Une Server Action **jamais importée par un composant client** (ici :
 * `recordDebtPaymentAction`, appelée par une Server Action et non par un
 * composant) ne produit **aucune** référence `createServerReference` : sous
 * `next@16.4.6`, elle n'apparaît alors que dans le **manifeste** des
 * références serveur, `.next/server/server-reference-manifest.json`, sous la
 * forme `{ "<identifiant>": { "workers": {…}, "filename": "…",
 * "exportedName": "<nom de l'action>" } }`.
 *
 * ## Le manifeste **global** et la table `workers`
 *
 * Sous `next@16.4.6`, le build ne produit **plus** de manifeste **par
 * route** (`.next/server/<route>/<entrée>/server-reference-manifest.json`) :
 * il ne produit **qu'un manifeste global**. L'équivalent exact de
 * l'invariant « *le manifeste de la route porte l'action* » est alors
 * « *le manifeste global porte l'action **et** sa table `workers` la
 * rattache à la route* ».
 *
 * La table `workers` d'une entrée porte les routes qui **utilisent**
 * l'action, sous la forme `{ "app/(admin)/debts/page": { "moduleId": "…",
 * "async": false } }` — c'est-à-dire le chemin du bundle **relatif** à
 * `.next/server/`, sans extension.
 *
 * Le lecteur est donc **strict** : si la route ne figure **pas** dans
 * `workers`, il **renvoie `null`** — la preuve rougit. C'est ce qui la rend
 * **discriminante** : une action présente dans le build mais **non**
 * rattachée à la route ne peut pas la faire passer.
 *
 * ## La stratégie de recherche
 *
 * | Étape | Emplacement | Pourquoi |
 * | :--- | :--- | :--- |
 * | `1` | le **bundle de la route** | cas nominal : la référence est inlinée dans la route |
 * | `2` | les **chunks référencés** par ce bundle | la référence a été extraite dans un chunk |
 * | `3` | **tous** les chunks serveur | le chunk n'est plus listé par la route |
 * | `4` | **tout** le build serveur | dernier filet : la référence a migré ailleurs |
 * | `5` | le **manifeste** des références serveur | action **serveur seule** : aucune référence n'est émise dans les bundles |
 *
 * Pour la **forme stricte** — « *la route porte l'action* » — la lecture
 * passe par le manifeste **global** et sa table `workers` (voir
 * `findActionIdInGlobalManifest`).
 *
 * L'échec reste un **échec franc** : si l'action est introuvable **partout**,
 * la fonction **lève** — elle ne renvoie jamais une chaîne vide, qui
 * produirait une comparaison à vide (`"" === ""`) toujours vraie.
 */

/** Racine du build serveur de production. */
const SERVER_BUILD_DIR = resolve(process.cwd(), ".next/server");

/** Dossier des chunks serveur. */
const CHUNKS_DIR = join(SERVER_BUILD_DIR, "chunks");

/** Manifeste des références serveur produit par le build. */
const SERVER_REFERENCE_MANIFEST_PATH = join(
  SERVER_BUILD_DIR,
  "server-reference-manifest.json",
);

/**
 * Motif d'un identifiant d'action : caractères hexadécimaux, **quoted** ou non,
 * suivis du deux-points de l'entrée de l'objet manifeste.
 *
 * La longueur **n'est pas fixée** : elle vaut **40** caractères sous
 * `next@14` et **42** sous `next@16.4.6` (mesuré : les **59** identifiants
 * du manifeste `node` de `.next/server/server-reference-manifest.json` font
 * tous **42** caractères). Le motif accepte donc **40 ou plus**.
 */
const ACTION_ID_PATTERN = /(?:"([a-f0-9]{40,})"|([a-f0-9]{40,})):/g;

/**
 * Motif de la **liste des chunks** référencés par un bundle de route.
 *
 * Le runtime de webpack écrit cette liste sous la forme
 * `.X(0,[8948,1993,…])` : le nom de la variable minifiée est libre, le
 * motif ne s'accroche donc qu'à la **forme** de l'appel.
 */
const CHUNK_LIST_PATTERN = /\.X\(\s*\d+\s*,\s*\[([0-9,\s]+)\]/;

/**
 * Motif d'une **référence serveur** — la forme du build `next@16`.
 *
 * `createServerReference("<identifiant>", …, "<nom de l'action>")` : le nom
 * de la fonction exportée est le **dernier** argument littéral de l'appel.
 *
 * L'appel est **minifié** de deux façons selon le bundle : soit
 * `createServerReference("…", …)`, soit `(0,p.createServerReference)("…", …)`
 * — le second cas est la forme **réellement mesurée** sous `next@16.4.6`.
 * Le motif accepte donc les **deux** (`\)?`).
 */
const SERVER_REFERENCE_PATTERN =
  /createServerReference\)?\s*\(\s*["']([a-f0-9]{40,})["']([^)]*)\)/g;

/**
 * Recherche l'identifiant d'une action dans un appel
 * `createServerReference` — forme du build `next@16`.
 *
 * @param content Contenu du bundle.
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action, ou `null` si la forme est absente.
 */
function findActionIdInServerReference(
  content: string,
  actionName: string,
): string | null {
  SERVER_REFERENCE_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = SERVER_REFERENCE_PATTERN.exec(content);

  while (match !== null) {
    const argumentsText = match[2] ?? "";

    if (
      argumentsText.includes(`"${actionName}"`) ||
      argumentsText.includes(`'${actionName}'`)
    ) {
      return match[1] ?? null;
    }

    match = SERVER_REFERENCE_PATTERN.exec(content);
  }

  return null;
}

/**
 * Recherche l'identifiant d'une action **dans un contenu** de bundle.
 *
 * Le marqueur `.then(e=>e.<action>)` est cherché ; l'identifiant est
 * l'**dernier** identifiant hexadécimal qui le **précède** : c'est la clé
 * de l'entrée du manifeste qui porte l'action. C'est la forme du build
 * `next@14`.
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
 * Recherche l'identifiant d'une action dans le **manifeste** des références
 * serveur — la forme du build `next@16` pour une action **serveur seule**.
 *
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action, ou `null` si elle n'y figure pas.
 */
function findActionIdInManifest(actionName: string): string | null {
  if (!existsSync(SERVER_REFERENCE_MANIFEST_PATH)) {
    return null;
  }

  const manifest = JSON.parse(
    readFileSync(SERVER_REFERENCE_MANIFEST_PATH, "utf8"),
  ) as Record<string, unknown>;

  const sections: unknown[] = [manifest["node"], manifest["edge"]];

  for (const section of sections) {
    if (typeof section !== "object" || section === null) {
      continue;
    }

    for (const [id, entry] of Object.entries(section)) {
      if (
        typeof entry === "object" &&
        entry !== null &&
        (entry as { exportedName?: unknown }).exportedName === actionName
      ) {
        return id;
      }
    }
  }

  return null;
}

/**
 * Recherche l'identifiant d'une action dans le **manifeste des références
 * serveur d'une route** — l'artefact qui accompagne le bundle de la route.
 *
 * ## Ce que ce manifeste porte
 *
 * Chaque route publie son propre manifeste,
 * `.next/server/<route>/<entrée>/server-reference-manifest.json` : il
 * énumère les Server Actions **accessibles depuis cette route** — donc
 * celles que la route **importe** — avec l'identifiant de chacune.
 *
 * C'est le manifeste qui porte l'action lorsqu'elle est appelée
 * **directement** par un composant serveur : le bundle expose alors l'action
 * sous son nom **minifié** (`export { recordDebtPaymentAction as 'l' }`), et
 * l'identifiant n'y figure pas.
 *
 * ## Ce que le build `next@16.4.6` produit **réellement**
 *
 * Le build courant **ne produit pas** cet artefact : mesuré sur le build
 * de production, le dossier `.next/server` ne contient **aucun**
 * `server-reference-manifest.json` en dehors de la racine, et le manifeste
 * **global** `.next/server/server-reference-manifest.json` est le **seul**
 * manifeste du build. La lecture est **conservée** — elle reste la forme
 * du build `next@14` — et la forme `next@16` est lue par
 * `findActionIdInGlobalManifest`.
 *
 * @param actionName Nom exporté de l'action.
 * @param bundlePath Chemin du bundle de la route.
 * @returns L'identifiant de l'action, ou `null` si la route ne la porte pas.
 */
function findActionIdInRouteManifest(
  actionName: string,
  bundlePath: string,
): string | null {
  const bundle = resolve(process.cwd(), bundlePath);
  const manifestPath = join(
    dirname(bundle),
    basename(bundle, ".js"),
    "server-reference-manifest.json",
  );

  if (!existsSync(manifestPath)) {
    return null;
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<
    string,
    unknown
  >;

  const sections: unknown[] = [manifest["node"], manifest["edge"]];

  for (const section of sections) {
    if (typeof section !== "object" || section === null) {
      continue;
    }

    for (const [id, entry] of Object.entries(section)) {
      if (
        typeof entry === "object" &&
        entry !== null &&
        (entry as { exportedName?: unknown }).exportedName === actionName
      ) {
        return id;
      }
    }
  }

  return null;
}

/**
 * Déduit la **clé de route** d'un bundle serveur — la forme employée par la
 * table `workers` du manifeste global des références serveur.
 *
 * Sous `next@16.4.6`, la clé est le chemin du bundle **relatif** à
 * `.next/server/`, extension retirée :
 * `.next/server/app/(admin)/debts/page.js` ⇒ `app/(admin)/debts/page`.
 *
 * @param bundlePath Chemin du bundle de la route.
 * @returns La clé de route, telle que la table `workers` l'écrit.
 */
function routeKeyFromBundlePath(bundlePath: string): string {
  const bundle = resolve(process.cwd(), bundlePath);

  return relative(SERVER_BUILD_DIR, bundle).replace(/\.js$/, "");
}

/**
 * Recherche l'identifiant d'une action dans le **manifeste global** des
 * références serveur, **à condition** que sa table `workers` la rattache à
 * la route concernée — la forme du build `next@16` pour une action
 * **serveur seule**.
 *
 * ## L'invariant vérifié
 *
 * « *le manifeste de la route porte l'action* » — l'invariant de build
 * vérifié par la preuve `P7.2`. Sous `next@16.4.6`, le manifeste **de
 * route** n'existe plus : l'équivalent exact est « *le manifeste global
 * porte l'action **et** sa table `workers` la rattache à la route* ».
 *
 * ## La striceté
 *
 * Si la route **ne** figure pas dans `workers`, la fonction **renvoie
 * `null`** : la preuve rougit. C'est ce qui la rend **discriminante** —
 * une action présente dans le build mais **non** rattachée à la route ne
 * peut pas la faire passer.
 *
 * @param actionName Nom exporté de l'action.
 * @param routeKey Clé de route attendue (forme de la table `workers`).
 * @returns L'identifiant de l'action, ou `null` si la route ne la porte pas.
 */
function findActionIdInGlobalManifest(
  actionName: string,
  routeKey: string,
): string | null {
  if (!existsSync(SERVER_REFERENCE_MANIFEST_PATH)) {
    return null;
  }

  const manifest = JSON.parse(
    readFileSync(SERVER_REFERENCE_MANIFEST_PATH, "utf8"),
  ) as Record<string, unknown>;

  const sections: unknown[] = [manifest["node"], manifest["edge"]];

  for (const section of sections) {
    if (typeof section !== "object" || section === null) {
      continue;
    }

    for (const [id, entry] of Object.entries(section)) {
      if (typeof entry !== "object" || entry === null) {
        continue;
      }

      const { exportedName, workers } = entry as {
        readonly exportedName?: unknown;
        readonly workers?: unknown;
      };

      if (exportedName !== actionName) {
        continue;
      }

      if (typeof workers !== "object" || workers === null) {
        continue;
      }

      if (Object.hasOwn(workers, routeKey)) {
        return id;
      }
    }
  }

  return null;
}

/**
 * Recherche l'identifiant d'une action dans un contenu de bundle, sous
 * l'une des **deux** formes connues du marqueur.
 *
 * @param content Contenu du bundle.
 * @param actionName Nom exporté de l'action.
 * @returns L'identifiant de l'action, ou `null` si aucune forme n'est présente.
 */
function findActionIdInBundleContent(
  content: string,
  actionName: string,
): string | null {
  const inServerReference = findActionIdInServerReference(content, actionName);

  if (inServerReference !== null) {
    return inServerReference;
  }

  return findActionId(content, actionName);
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
 * repli sur les autres fichiers du build.
 *
 * Cette lecture est **stricte** : elle ne cherche que dans le bundle
 * indiqué **et** dans le manifeste qui l'accompagne. Elle sert à vérifier
 * une **invariants de build** — par exemple que la route `/debts` **porte
 * elle-même** le manifeste de l'action d'encaissement, et non qu'elle
 * l'hériterait d'une autre route.
 *
 * ## Le nom exporté est *minifié* sous `next@16`
 *
 * Dans le bundle, une action appelée directement par un composant serveur
 * est exposée sous son nom **minifié**
 * (`export { recordDebtPaymentAction as 'l' }`) : la recherche par le nom
 * lisible échoue donc. L'**identifiant** de l'action, lui, est porté par le
 * **manifeste** — `.next/server/server-reference-manifest.json` — dont la
 * table `workers` rattache l'action aux routes qui l'utilisent.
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

  const found = findActionIdInBundleContent(readFileSync(bundle, "utf8"), actionName);

  if (found !== null) {
    return found;
  }

  const inRouteManifest = findActionIdInRouteManifest(actionName, bundlePath);

  if (inRouteManifest !== null) {
    return inRouteManifest;
  }

  /*
   * Sous `next@16.4.6`, le manifeste **de route** n'existe plus : le
   * manifeste **global** porte l'action, et sa table `workers` la rattache
   * à la route. La route **doit** y figurer — sinon l'action n'est **pas**
   * portée par la route, et la preuve doit rougir.
   */
  return findActionIdInGlobalManifest(
    actionName,
    routeKeyFromBundlePath(bundlePath),
  );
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
  const inRoute = findActionIdInBundleContent(routeContent, actionName);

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

    const inChunk = findActionIdInBundleContent(
      readFileSync(chunkPath, "utf8"),
      actionName,
    );

    if (inChunk !== null) {
      return inChunk;
    }
  }

  /* Étape 3 — tous les chunks serveur. */
  for (const chunkPath of listJavaScriptFiles(CHUNKS_DIR)) {
    const inChunk = findActionIdInBundleContent(
      readFileSync(chunkPath, "utf8"),
      actionName,
    );

    if (inChunk !== null) {
      return inChunk;
    }
  }

  /* Étape 4 — tout le build serveur : dernier filet. */
  for (const filePath of listJavaScriptFiles(SERVER_BUILD_DIR)) {
    const inFile = findActionIdInBundleContent(
      readFileSync(filePath, "utf8"),
      actionName,
    );

    if (inFile !== null) {
      return inFile;
    }
  }

  /* Étape 5 — le manifeste des références serveur. */
  const inManifest = findActionIdInManifest(actionName);

  if (inManifest !== null) {
    return inManifest;
  }

  throw new Error(
    `action ${actionName} introuvable dans le build (bundle ${bundlePath}, chunks serveur et manifeste inclus)`,
  );
}
