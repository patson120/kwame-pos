/**
 * **Lecture des références de chunks client** dans le HTML servi par
 * l'application — sous-lot `P9.7 bis` (sondes `P5.1` et `P5.2`).
 *
 * ## Le problème que ce module résout
 *
 * Les preuves `P5.1` (c) et `P5.2` (a) vérifient que la **couche
 * hors-ligne** est **livrée au navigateur** : elles collecting les
 * **bundles clients** que la page `/pos` référence, puis en exigent le
 * contenu (`kwame-offline`, `pendingSales`, `offlineLocalId`,
 * `already-synced`).
 *
 * Or la collecte reposait sur la **seule** forme de référence « attribut
 * `src` » :
 *
 * ```html
 * <script src="/_next/static/chunks/webpack-17df182198bdda2a.js"></script>
 * ```
 *
 * Sous `next@16.4.6`, cette forme ne porte **plus aucun chunk
 * applicatif** : elle ne désigne que les **5** chunks du *framework*
 * (`4bd1b696`, `9044`, `main-app`, `polyfills`, `webpack`). Les chunks
 * **d'application** — le *layout* comme la **page** — sont référencés par
 * la **charge utile RSC**, c'est-à-dire dans un **script inline** :
 *
 * ```html
 * <script>self.__next_f.push([1,"…\"22:\"static/chunks/app/(pos)/pos/page-93bfcdcc7696b2d2.js\"…"])</script>
 * ```
 *
 * ## Ce que le module fait
 *
 * Il **conserve** la lecture de la forme « attribut `src` » — elle existe
 * toujours, et ses chunks sont bien servis — et lui **ajoute** la lecture de
 * la forme « charge utile RSC ». Les deux listes sont **fusionnées**, sans
 * doublon, et l'ordre du document est respecté.
 *
 * ## La forme « charge utile RSC », en détail
 *
 * Le payload « flight » est poussé par `self.__next_f.push([1, "<littéral>"])`.
 * Le littéral est un **JSON** : ses guillemets internes sont **échappés**
 * (`\"`). Il porte une **table de correspondance** entre un identifiant de
 * chunk et son fichier :
 *
 * ```text
 * 1b:"static/chunks/app/layout-5ebe13b4de2bdbf2.js"
 * 22:"static/chunks/app/(pos)/pos/page-93bfcdcc7696b2d2.js"
 * ```
 *
 * Les chemins y sont **relatifs** à `/_next/` : la lecture les rend
 * absolus (`/_next/static/chunks/…`) pour qu'ils soient directement
 * *interrogeables*.
 *
 * ## Pourquoi la lecture est **strictement délimitée**
 *
 * La charge utile RSC est délimitée **au litteral** du `push([1, …])` :
 * la lecture ne parcourt **jamais** le HTML entier. Un chemin de chunk
 * cité ailleurs dans la page — un commentaire, un attribut `data-*` — ne
 * serait donc **pas** collecté, et ne pourrait pas satisfaire une preuve.
 *
 * @example
 * const sources = listScriptSources(html);
 * const body = await fetch(`${baseUrl}${sources[0]}`).then((r) => r.text());
 */

/** Préfixe public des ressources statiques servies par Next.js. */
const STATIC_PREFIX = "/_next/";

/**
 * Motif de l'attribut `src` d'un `<script>` — la forme « HTML ».
 *
 * La forme est **conservée telle quelle** : elle désigne toujours des
 * chunks servis.
 */
const SCRIPT_SRC_PATTERN = /<script[^>]+src="([^"]+)"/g;

/**
 * Motif d'un appel de la **charge utile RSC** — la forme « inline ».
 *
 * Next.js pousse le payload « flight » par `self.__next_f.push([1, …])` :
 * le second argument est le littéral qui porte les références de chunks.
 */
const RSC_PUSH_PATTERN = /self\.__next_f\.push\(\[1,/g;

/**
 * Motif d'un **chemin de chunk** dans la charge utile RSC.
 *
 * Le chemin se termine par `.js` et ne contient ni guillemet, ni
 * antislash, ni espace : ce sont les seuls caractères qui ne peuvent pas
 * figurer dans un nom de fichier de chunk — et les seuls qui délimitent
 * donc la référence dans le littéral échappé.
 */
const RSC_CHUNK_PATTERN = /static\/chunks\/[^"'\\\s]+\.js/g;

/**
 * Localise la fin du **littéral de chaîne** qui suit un appel
 * `self.__next_f.push([1, …])`.
 *
 * Le littéral est un JSON : tous ses guillemets internes sont échappés
 * (`\"`). La fin est donc atteinte au premier guillemet **non** échappé.
 *
 * @param html HTML de la page.
 * @param start Index du guillemet **ouvrant** du littéral.
 * @returns L'index du guillemet fermant, ou `-1` si le littéral n'est pas
 *          terminé.
 */
function findStringLiteralEnd(html: string, start: number): number {
  let index = start + 1;

  while (index < html.length) {
    const character = html.charAt(index);

    if (character === "\\") {
      index += 2;
      continue;
    }

    if (character === '"') {
      return index;
    }

    index += 1;
  }

  return -1;
}

/**
 * Liste les chunks référencés par l'attribut `src` d'un `<script>` — la
 * forme « HTML », **conservée**.
 *
 * @param html Page HTML.
 * @returns Les URL des scripts, dans l'ordre du document.
 */
function listHtmlScriptSources(html: string): string[] {
  const sources: string[] = [];

  SCRIPT_SRC_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = SCRIPT_SRC_PATTERN.exec(html);

  while (match !== null) {
    const source = match[1];

    if (source !== undefined) {
      sources.push(source);
    }

    match = SCRIPT_SRC_PATTERN.exec(html);
  }

  return sources;
}

/**
 * Liste les chunks référencés par la **charge utile RSC** — la forme
 * « inline », **ajoutée**.
 *
 * Seuls les **littéraux** des appels `self.__next_f.push([1, …])` sont
 * parcourus : la lecture est donc strictement délimitée à la charge utile.
 *
 * @param html Page HTML.
 * @returns Les URL des chunks référencés par la charge utile RSC.
 */
function listRscChunkSources(html: string): string[] {
  const sources: string[] = [];

  RSC_PUSH_PATTERN.lastIndex = 0;

  let push: RegExpExecArray | null = RSC_PUSH_PATTERN.exec(html);

  while (push !== null) {
    let literalStart = push.index + push[0].length;

    /* Le littéral commence par un guillemet, précédé d'au plus d'espaces. */
    while (
      literalStart < html.length &&
      /\s/.test(html.charAt(literalStart))
    ) {
      literalStart += 1;
    }

    if (html.charAt(literalStart) !== '"') {
      push = RSC_PUSH_PATTERN.exec(html);
      continue;
    }

    const literalEnd = findStringLiteralEnd(html, literalStart);

    if (literalEnd > 0) {
      const literal = html.slice(literalStart, literalEnd + 1);

      RSC_CHUNK_PATTERN.lastIndex = 0;

      let chunk: RegExpExecArray | null = RSC_CHUNK_PATTERN.exec(literal);

      while (chunk !== null) {
        sources.push(`${STATIC_PREFIX}${chunk[0]}`);

        chunk = RSC_CHUNK_PATTERN.exec(literal);
      }
    }

    push = RSC_PUSH_PATTERN.exec(html);
  }

  return sources;
}

/**
 * Liste les **bundles clients** que la page référence.
 *
 * Les deux formes de référence sont **fusionnées** — l'attribut `src` puis
 * la charge utile RSC — sans doublon : l'ordre du document est respecté
 * pour la première forme, et l'ordre de la charge utile pour la seconde.
 *
 * @param html Page HTML.
 * @returns Les URL des bundles clients référencés par la page.
 */
export function listScriptSources(html: string): string[] {
  const sources: string[] = [];
  const seen = new Set<string>();

  const candidates = [
    ...listHtmlScriptSources(html),
    ...listRscChunkSources(html),
  ];

  for (const candidate of candidates) {
    if (seen.has(candidate)) {
      continue;
    }

    seen.add(candidate);
    sources.push(candidate);
  }

  return sources;
}
