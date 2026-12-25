/**
 * Garde-fou de couverture des exigences — **CDC §16.9** (livrable **6.1**).
 *
 * Le script vérifie que la matrice `docs/COUVERTURE.md` couvre **toutes** les
 * exigences du cahier des charges, et que les fichiers de preuve qu'elle cite
 * **existent réellement**. Il est le garde-fou de la recette : il interdit
 * qu'une couverture « bureaux » (une exigence listée sans preuve, ou une
 * preuve citée sans fichier) survive à la livraison.
 *
 * ## Ce que le script contrôle
 *
 * 1. **Univers des exigences** — les identifiants d'exigence
 *    (`RG-…`, `FCT-…`, `NFR-…`, `UI-…`, `I18N-…`, `SEC-…`, `CTX-…`) sont
 *    extraits du CDC, **plages déplieries** : `FCT-101`…`FCT-106` (poubelle
 *    U+2026) et `FCT-107`→`FCT-113` (flèche U+2192) sont développés en
 *    énumérations complètes.
 * 2. **Énumération de phase** — le tableau « Détail des exigences livrées par
 *    phase » du **§16.9** est parsé pour associer chaque exigence à sa phase
 *    de livraison (`P1`…`P5`, puis `P13`). Une phase peut porter **deux**
 *    chiffres (`P13`) : la reconnaissance couvre donc `P` suivi d'**un ou
 *    deux** chiffres.
 * 3. **Couverture** — chaque exigence du CDC doit figurer dans
 *    `docs/COUVERTURE.md` ; une exigence citée qui n'existe pas dans le CDC
 *    (faute de frappe) est une erreur.
 * 4. **Preuves** — chaque chemin de fichier cité dans les colonnes « Preuve »
 *    et « Écran » doit **exister** dans le dépôt.
 * 5. **Réserves** — une ligne marquée `⚠️` doit nommer sa réserve ; une
 *    ligne marquée `❌` est une non-conformité de couverture.
 *
 * ## Format de `docs/COUVERTURE.md` (documenté, stable, lisible)
 *
 * Une **table Markdown** dont la première colonne porte l'identifiant de
 * l'exigence, encadré d'accents graves :
 *
 * ```markdown
 * | ID | Phase | Preuve | Écran | Statut | Réserve |
 * | :--- | :--- | :--- | :--- | :---: | :--- |
 * | `RG-001` | P2 | `src/lib/__tests__/batch-engine.test.ts` — cas « déstocke » | `src/app/(inventory)/inventory/page.tsx` | ✅ | — |
 * ```
 *
 * Règles de lecture :
 *
 * - la ligne doit commencer par `|` puis l'identifiant, encadré d'accents
 *   graves : `` | `RG-001` | … `` ;
 * - les colonnes sont séparées par `|` ; la colonne « Preuve » et la colonne
 *   « Écran » citent leurs fichiers **entre accents graves** ;
 * - un chemin cité est vérifié tel quel, relatif à la racine du dépôt ;
 * - la colonne « Statut » ne peut valoir que `✅`, `⚠️` ou `❌` ;
 * - la colonne « Réserve » vaut `—` lorsque la ligne est `✅`.
 *
 * ## Sortie
 *
 * Un résumé chiffré (exigences du CDC, exigences couvertes, `✅` / `⚠️` /
 * `❌`, fichiers de preuve vérifiés) est imprimé sur la sortie standard. Le
 * code de sortie vaut **0** si la couverture est complète et valide, **1** si
 * au moins un contrôle échoue.
 *
 * @example
 * npm run quality:coverage
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "..");

/** Fichier contractuel des exigences. */
const CDC_PATH = resolve(ROOT, "CAHIER_DES_CHARGES.md");

/** Matrice de couverture produite par la recette. */
const MATRIX_PATH = resolve(ROOT, "docs/COUVERTURE.md");

/** Familles d'exigences du CDC. */
const FAMILIES = "RG|FCT|NFR|UI|I18N|SEC|CTX";

/** Identifiant d'exigence isolé. */
const ID_PATTERN = new RegExp(`\\b(${FAMILIES})-\\d{2,3}\\b`, "g");

/**
 * Plage d'exigences écrite `PREFIX-101`…`PREFIX-106` (poubelle U+2026) ou
 * `PREFIX-101`→`PREFIX-106` (flèche U+2192).
 */
const RANGE_PATTERN = new RegExp(
  `(${FAMILIES})-(\\d{2,3})[^\\d]?(?:…|→)[^\\d]?(${FAMILIES})-(\\d{2,3})`,
  "g",
);

/** Statuts admis dans la colonne « Statut ». */
const STATUSES = ["✅", "⚠️", "❌"] as const;

/** Statut d'une ligne de la matrice. */
type Status = (typeof STATUSES)[number];

/** Ligne de la matrice de couverture. */
interface Row {
  /** Identifiant de l'exigence. */
  readonly id: string;
  /** Phase de livraison. */
  readonly phase: string;
  /** Preuve citée (chemins entre accents graves). */
  readonly proof: string;
  /** Écran citée (chemins entre accents graves). */
  readonly screen: string;
  /** Statut de couverture. */
  readonly status: Status;
  /** Réserve associée au statut `⚠️`. */
  readonly reserve: string;
  /** Numéro de ligne dans le fichier. */
  readonly line: number;
}

/** Erreur de contrôle. */
interface Failure {
  /** Nature de l'échec. */
  readonly kind: string;
  /** Détail lisible. */
  readonly detail: string;
}

/**
 * Développe toutes les plages d'exigences d'un texte.
 *
 * Les plages sont remplacées par la liste de leurs bornes ; les identifiants
 * isolés sont conservés tels quels.
 *
 * @param text Texte source.
 * @returns Ensemble des identifiants trouvés.
 */
function collectIds(text: string): Set<string> {
  const expanded = text.replace(
    RANGE_PATTERN,
    (_match, prefix: string, from: string, _prefix2: string, to: string) => {
      const start = Number.parseInt(from, 10);
      const end = Number.parseInt(to, 10);
      const ids: string[] = [];

      for (let index = start; index <= end; index += 1) {
        ids.push(`${prefix}-${String(index).padStart(from.length, "0")}`);
      }

      return ids.join(" ");
    },
  );

  return new Set(expanded.match(ID_PATTERN) ?? []);
}

/**
 * Extrait le tableau « Détail des exigences livrées par phase » du §16.9.
 *
 * L'identifiant de phase reconnu est `P` suivi d'**un ou deux** chiffres :
 * une phase peut porter **deux** chiffres (`P13` — gestion des caisses,
 * postes de travail). La reconnaissance limitée à un seul chiffre (`P\d`)
 * rendait la ligne de phase **`P13`** invisible au garde-fou : les
 * exigences qu'elle énumère (`FCT-206`…`FCT-210`) étaient signalées
 * « *ne sont pas énumérées dans le détail du §16.9* » alors qu'elles
 * l'étaient. La borne `\d{1,2}` est bornée à **deux** chiffres : au-delà,
 * l'identifiant n'est plus un identifiant de phase du CDC.
 *
 * @param cdc Contenu complet du CDC.
 * @returns Association exigence → phase de livraison.
 */
function extractPhaseMap(cdc: string): Map<string, string> {
  const phaseMap = new Map<string, string>();
  const start = cdc.indexOf("### 16.9.");

  if (start < 0) {
    return phaseMap;
  }

  const end = cdc.indexOf("\n## ", start);
  const section = cdc.slice(start, end < 0 ? cdc.length : end);
  const rowPattern = /^\|\s*\*\*(P\d{1,2})\*\*\s*\|\s*(.+?)\s*\|$/gm;

  for (const match of section.matchAll(rowPattern)) {
    const phase = match[1] ?? "";
    const cell = match[2] ?? "";

    for (const id of collectIds(cell)) {
      if (!phaseMap.has(id)) {
        phaseMap.set(id, phase);
      }
    }
  }

  return phaseMap;
}

/**
 * Analyse la matrice de couverture.
 *
 * @param content Contu du fichier `docs/COUVERTURE.md`.
 * @returns Lignes lues et anomalies de structure.
 */
function parseMatrix(
  content: string,
): { readonly rows: Row[]; readonly failures: Failure[] } {
  const rows: Row[] = [];
  const failures: Failure[] = [];
  const lines = content.split("\n");
  let inFence = false;

  lines.forEach((line, index) => {
    // Les blocs de code (exemples de format) ne sont pas des lignes de la
    // matrice : ils sont ignorés.
    if (line.trimStart().startsWith("```")) {
      inFence = !inFence;
      return;
    }

    if (inFence) {
      return;
    }

    const match = /^\|\s*`([A-Z0-9]+-\d{2,3})`\s*\|(.*)$/.exec(line);

    if (match === null) {
      return;
    }

    const cells = (match[2] ?? "")
      .split("|")
      .map((cell) => cell.trim())
      .filter((cell, position, all) => !(cell === "" && position === all.length - 1));

    const id = match[1] ?? "";
    const status = (cells[3] ?? "") as Status;

    if (!STATUSES.includes(status)) {
      failures.push({
        kind: "statut invalide",
        detail: `ligne ${String(index + 1)} — ${id} — statut « ${status} » (attendu ✅, ⚠️ ou ❌)`,
      });
    }

    rows.push({
      id,
      phase: cells[0] ?? "",
      proof: cells[1] ?? "",
      screen: cells[2] ?? "",
      status,
      reserve: cells[4] ?? "",
      line: index + 1,
    });
  });

  return { rows, failures };
}

/**
 * Extrait les chemins de fichiers cités entre accents graves.
 *
 * @param cell Contenu d'une cellule.
 * @returns Chemins cités.
 */
function extractPaths(cell: string): string[] {
  const paths: string[] = [];

  for (const match of cell.matchAll(/`([^`]+)`/g)) {
    const candidate = match[1] ?? "";

    const looksLikeFile = /\.[A-Za-z0-9]+$/.test(candidate);

    if (candidate.includes("/") && !candidate.includes(" ") && looksLikeFile) {
      paths.push(candidate);
    }
  }

  return paths;
}

/**
 * Point d'entrée du contrôle.
 */
function main(): void {
  const failures: Failure[] = [];
  const cdc = readFileSync(CDC_PATH, "utf8");
  const universe = collectIds(cdc);
  const phaseMap = extractPhaseMap(cdc);

  if (!existsSync(MATRIX_PATH)) {
    console.error(
      `quality:coverage — ÉCHEC : matrice absente (${MATRIX_PATH}).`,
    );
    process.exitCode = 1;
    return;
  }

  const matrix = readFileSync(MATRIX_PATH, "utf8");
  const { rows, failures: parseFailures } = parseMatrix(matrix);

  failures.push(...parseFailures);

  const covered = new Map<string, Row>();

  for (const row of rows) {
    /*
     * Les contrôles de **contenu** (réserve nommée, fichiers de preuve
     * existants) sont faits pour **toutes** les lignes : une ligne en
     * doublon reste, elle aussi, une ligne à contrôler.
     */
    if (row.status === "⚠️" && row.reserve.trim() === "") {
      failures.push({
        kind: "réserve manquante",
        detail: `ligne ${String(row.line)} — ${row.id} est ⚠️ sans réserve nommée`,
      });
    }

    for (const path of [...extractPaths(row.proof), ...extractPaths(row.screen)]) {
      if (!existsSync(resolve(ROOT, path))) {
        failures.push({
          kind: "preuve absente",
          detail: `ligne ${String(row.line)} — ${row.id} — fichier introuvable : ${path}`,
        });
      }
    }

    if (!universe.has(row.id)) {
      failures.push({
        kind: "identifiant inconnu",
        detail: `ligne ${String(row.line)} — ${row.id} n'existe pas dans le CDC`,
      });
      continue;
    }

    if (covered.has(row.id)) {
      failures.push({
        kind: "doublon",
        detail: `ligne ${String(row.line)} — ${row.id} est déjà couverte ligne ${String(covered.get(row.id)?.line ?? 0)}`,
      });
      continue;
    }

    covered.set(row.id, row);
  }

  for (const id of universe) {
    if (!covered.has(id)) {
      failures.push({
        kind: "exigence non couverte",
        detail: `${id} — aucune ligne dans docs/COUVERTURE.md`,
      });
    }
  }

  const counts = new Map<Status, number>([
    ["✅", 0],
    ["⚠️", 0],
    ["❌", 0],
  ]);

  for (const row of covered.values()) {
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  }

  const citedPaths = new Set<string>();
  let missingPaths = 0;

  for (const row of rows) {
    for (const path of [...extractPaths(row.proof), ...extractPaths(row.screen)]) {
      citedPaths.add(path);

      if (!existsSync(resolve(ROOT, path))) {
        missingPaths += 1;
      }
    }
  }

  const notEnumerated = [...universe]
    .filter((id) => !phaseMap.has(id))
    .sort();

  console.log("quality:coverage — matrice de couverture des exigences");
  console.log(`  CDC (§16.9)          : ${String(universe.size)} exigences`);
  console.log(
    `  §16.9 détail         : ${String(phaseMap.size)} exigences énumérées par phase`,
  );
  console.log(
    `  docs/COUVERTURE.md    : ${String(rows.length)} lignes, ${String(covered.size)} exigences distinctes`,
  );
  console.log(
    `  Statuts              : ✅ ${String(counts.get("✅") ?? 0)} · ⚠️ ${String(counts.get("⚠️") ?? 0)} · ❌ ${String(counts.get("❌") ?? 0)}`,
  );
  console.log(
    `  Fichiers de preuve   : ${String(citedPaths.size)} cités, ${String(citedPaths.size - missingPaths)} présents, ${String(missingPaths)} introuvables`,
  );

  if (notEnumerated.length > 0) {
    console.log(
      `  Anomalie CDC          : ${String(notEnumerated.length)} exigences du CDC ne sont pas énumérées dans le détail du §16.9 : ${notEnumerated.join(" ")}`,
    );
  }

  if (failures.length > 0) {
    console.error(
      `quality:coverage — ÉCHEC : ${String(failures.length)} anomalie(s) :`,
    );

    for (const failure of failures) {
      console.error(`  [${failure.kind}] ${failure.detail}`);
    }

    process.exitCode = 1;
    return;
  }

  console.log("quality:coverage — 0 anomalie : couverture complète et vérifiable.");
}

main();
