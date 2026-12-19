/**
 * **Lecture du résultat d'une Server Action dans le flux « flight »** —
 * format **React 19** (`next@16.4.6`).
 *
 * ## Le format réel, mesuré
 *
 * La réponse d'une Server Action est un flux « flight » : une suite de
 * lignes `<identifiant hexadécimal>:<valeur JSON>`, séparées par `\n`.
 * Sous React 19, la **première** ligne n'est **pas** le résultat de
 * l'action : c'est l'**enveloppe** du flux.
 *
 * ```text
 * 0:{"a":"$@1","q":"","i":false,"b":"<BUILD_ID>"}
 * 1:{"ok":true,"code":null,"data":{…}}
 * ```
 *
 * - la ligne `0` est le **modèle racine** : `a` porte la **référence** du
 *   résultat de l'action (`$@1` : une *thenable* dont la valeur est la
 *   ligne `1`), `q` les indications de préchargement, `i` l'indicateur
 *   « interceptable », `b` l'identifiant de build ;
 * - la ligne `1` porte le **résultat** de l'action — ou `E{…}` si l'action a
 *   **levé** une exception.
 *
 * C'est pourquoi une lecture naïve — « la première ligne `{…}` du flux » —
 *fetait échouer les preuves : elle capturait l'**enveloppe**, dont aucune
 * propriété ne porte le résultat de l'action.
 *
 * ## Sources
 *
 * - `node_modules/next/dist/compiled/next-server/app-page.runtime.prod.js`
 *   — le modèle racine d'une réponse d'action est `{ a: actionResult, q, i }`
 *   et `b` y est ajouté par Next.js (`t.b = sharedContext.buildId`) ;
 * - `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.development.js`
 *   — format des lignes (`id.toString(16) + ":" + json + "\n"`), références
 *   (`"$" + id`, `"$L" + id`, `"$@" + id`), ligne d'erreur (`":E" + json`) ;
 * - `node_modules/next/dist/client/components/router-reducer/reducers/server-action-reducer.js`
 *   — le client lit le résultat de l'action dans `response.a`.
 *
 * @example
 * const result = readActionResult(payload) as { readonly ok: boolean };
 */

/**
 * Motif d'une **référence de ligne** du flux « flight ».
 *
 * React sérialise une référence vers une autre ligne du flux sous la forme
 * `$` + identifiant hexadécimal ; la variante `$L` désigne une valeur
 * paresseuse, la variante `$@` une *thenable* (résolution d'une promesse).
 */
const FLIGHT_REFERENCE_PATTERN = /^\$(?:@|L)?([0-9a-f]+)$/;

/**
 * Étiquettes des lignes du flux « flight ».
 *
 * Une ligne de modèle JSON s'écrit `<id>:<json>` : elle ne porte **pas**
 * d'étiquette. Les lignes **spéciales** en portent une — `E` (erreur), `T`
 * (texte), `I` (import), `H` (indication), `D` (débogage), `C` (fin) — ou
 * l'une des étiquettes de tableau typé.
 *
 * Aucune de ces étiquettes ne peut être le premier caractère d'un modèle
 * JSON : un modèle commence par `{`, `[`, `"`, un chiffre, `-`, `t`, `f` ou
 * `n`.
 */
const FLIGHT_TAGS: ReadonlySet<string> = new Set([
  "E",
  "T",
  "V",
  "A",
  "O",
  "o",
  "U",
  "S",
  "s",
  "L",
  "l",
  "G",
  "g",
  "M",
  "m",
  "I",
  "H",
  "D",
  "C",
]);

/**
 * Étiquettes des lignes dont le contenu est **préfixé par sa longueur** —
 * texte (`T`) et tableaux typés (`V`, `A`, `O`, `o`, `U`, `S`, `s`, `L`,
 * `l`, `G`, `g`, `M`, `m`).
 */
const LENGTH_PREFIXED_TAGS: ReadonlySet<string> = new Set([
  "T",
  "V",
  "A",
  "O",
  "o",
  "U",
  "S",
  "s",
  "L",
  "l",
  "G",
  "g",
  "M",
  "m",
]);

/**
 * Nombre maximal de sauts de référence suivis pour atteindre le résultat.
 *
 * Le garde-fou borne la lecture : un flux malveillant ne peut pas faire
 * boucler la preuve.
 */
const MAX_REFERENCE_HOPS = 16;

/**
 * Profondeur maximale de résolution des références **imbriquées** dans la
 * valeur de l'action.
 */
const MAX_RESOLUTION_DEPTH = 16;

/** Une ligne du flux « flight ». */
interface FlightRow {
  /** Étiquette de la ligne (`""` pour un modèle JSON). */
  readonly tag: string;

  /** Contenu de la ligne, étiquette retirée. */
  readonly content: string;
}

/**
 * Découpe un flux « flight » en lignes, indexées par identifiant.
 *
 * @param payload Corps brut de la réponse.
 * @returns Les lignes du flux, indexées par identifiant hexadécimal.
 */
function parseFlightRows(payload: string): Map<number, FlightRow> {
  const rows = new Map<number, FlightRow>();
  let index = 0;

  while (index < payload.length) {
    const colon = payload.indexOf(":", index);

    if (colon < 0) {
      break;
    }

    const id = Number.parseInt(payload.slice(index, colon), 16);

    if (Number.isNaN(id)) {
      index = colon + 1;

      continue;
    }

    const marker = payload.charAt(colon + 1);
    const tag = FLIGHT_TAGS.has(marker) ? marker : "";
    let cursor = colon + 1 + (tag === "" ? 0 : 1);
    let content = "";

    if (LENGTH_PREFIXED_TAGS.has(tag)) {
      const comma = payload.indexOf(",", cursor);
      const length = Number.parseInt(payload.slice(cursor, comma), 16);

      content = payload.slice(comma + 1, comma + 1 + length);
      cursor = comma + 1 + length;
    } else {
      const newline = payload.indexOf("\n", cursor);

      content = payload.slice(cursor, newline < 0 ? payload.length : newline);
      cursor = newline < 0 ? payload.length : newline + 1;
    }

    rows.set(id, { tag, content });
    index = cursor;
  }

  return rows;
}

/**
 * Résout les **références** `$<id>` d'une valeur du flux « flight ».
 *
 * @param value Valeur à résoudre.
 * @param rows Lignes du flux « flight ».
 * @param depth Profondeur de résolution atteinte.
 * @returns La valeur résolue.
 */
function resolveFlightValue(
  value: unknown,
  rows: ReadonlyMap<number, FlightRow>,
  depth: number,
): unknown {
  if (depth > MAX_RESOLUTION_DEPTH) {
    return value;
  }

  if (typeof value === "string") {
    const match = FLIGHT_REFERENCE_PATTERN.exec(value);

    if (match === null) {
      return value;
    }

    const row = rows.get(Number.parseInt(match[1] ?? "", 16));

    if (row === undefined) {
      return value;
    }

    /*
     * Une ligne **hors JSON** — texte (`T`) ou tableau typé — porte la
     * valeur elle-même : son contenu est rendu tel quel.
     */
    if (row.tag !== "") {
      return row.content;
    }

    const referenced = JSON.parse(row.content) as unknown;

    return resolveFlightValue(referenced, rows, depth + 1);
  }

  if (Array.isArray(value)) {
    const items = value as unknown[];

    return items.map((item) => resolveFlightValue(item, rows, depth + 1));
  }

  if (typeof value === "object" && value !== null) {
    const resolved: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      resolved[key] = resolveFlightValue(item, rows, depth + 1);
    }

    return resolved;
  }

  return value;
}

/**
 * Suit une **référence** du flux « flight » jusqu'à la valeur qu'elle
 * désigne.
 *
 * @param reference Référence à suivre (`$1`, `$L1`, `$@1`).
 * @param rows Lignes du flux « flight ».
 * @param hops Nombre de sauts déjà effectués.
 * @returns La valeur désignée par la référence.
 */
function resolveFlightReference(
  reference: string,
  rows: ReadonlyMap<number, FlightRow>,
  hops: number,
): unknown {
  if (hops >= MAX_REFERENCE_HOPS) {
    throw new Error("résultat d'action illisible : chaîne de références trop longue");
  }

  const match = FLIGHT_REFERENCE_PATTERN.exec(reference);

  if (match === null) {
    return reference;
  }

  const row = rows.get(Number.parseInt(match[1] ?? "", 16));

  if (row === undefined) {
    return reference;
  }

  if (row.tag === "E") {
    throw new Error(`l'action a échoué : ${row.content}`);
  }

  if (row.tag !== "") {
    return row.content;
  }

  const value = JSON.parse(row.content) as unknown;

  if (typeof value === "string") {
    return resolveFlightReference(value, rows, hops + 1);
  }

  return resolveFlightValue(value, rows, 0);
}

/**
 * Extrait le **résultat** d'une Server Action d'une réponse « flight ».
 *
 * ## Le chemin de lecture
 *
 * 1. la ligne `0` est l'**enveloppe** du flux : sa propriété `a` porte la
 *    **référence** du résultat de l'action ;
 * 2. la référence est suivie jusqu'à la ligne qui porte la valeur ;
 * 3. la valeur est désérialisée, puis ses **références imbriquées** sont
 *    résolues.
 *
 * @param payload Corps brut de la réponse.
 * @returns Le résultat de l'action.
 */
export function readActionResult(payload: string): Record<string, unknown> {
  const rows = parseFlightRows(payload);
  const root = rows.get(0);

  if (root === undefined || root.tag !== "") {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  const envelope = JSON.parse(root.content) as Record<string, unknown>;
  const reference = envelope["a"];

  if (typeof reference !== "string") {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  const result = resolveFlightReference(reference, rows, 0);

  if (
    typeof result !== "object" ||
    result === null ||
    Array.isArray(result)
  ) {
    throw new Error(`résultat d'action illisible : ${payload}`);
  }

  return result as Record<string, unknown>;
}
