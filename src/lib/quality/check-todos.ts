/**
 * Contrôle qualité **NFR-05** / **AC-14** — « Zéro marqueur de chantier dans le
 * code livré ».
 *
 * Le script parcourt le dépôt complet (code applicatif, `prisma/`, `public/`,
 * configurations racine) et signale toute occurrence des trois marqueurs
 * interdits par le CDC (`TO`+`DO`, `FIX`+`ME`, `place`+`holder`). Il sort en
 * code **0** si le dépôt est propre, en code **1** sinon (la liste des
 * occurrences est alors imprimée).
 *
 * Les marqueurs sont assemblés à l'exécution à partir de fragments : ni ce
 * fichier ni le script npm qui l'appelle ne contiennent donc littéralement
 * les mots recherchés, et le contrôle ne se déclenche jamais sur lui-même.
 *
 * Sont exclus : les fichiers Markdown (documents contractuels qui *énoncent* la
 * règle sans contenir de code) et les répertoires non livrables
 * (`node_modules`, `.git`, `.next`, `.pg`, `.pgdata`, `coverage`).
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/** Racine du dépôt (le script vit dans `src/lib/quality/`). */
const ROOT = resolve(import.meta.dirname, "../../..");

/** Répertoires non livrables : jamais parcourus. */
const EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".opencode",
  ".pg",
  ".pgdata",
  "coverage",
  "node_modules",
]);

/** Extensions de fichiers non livrables (documents contractuels). */
const EXCLUDED_EXTENSIONS = new Set([".md"]);

/** Marqueurs interdits, assemblés à l'exécution pour ne pas s'auto-déclencher. */
const MARKER_PARTS: readonly (readonly [string, string])[] = [
  ["TO", "DO"],
  ["FIX", "ME"],
  ["place", "holder"],
];
const FORBIDDEN_PATTERN = new RegExp(
  MARKER_PARTS.map((parts) => parts.join("")).join("|"),
);

interface Offence {
  readonly file: string;
  readonly line: number;
  readonly excerpt: string;
}

function isExcludedFile(filePath: string): boolean {
  const extension = filePath.slice(filePath.lastIndexOf("."));
  return EXCLUDED_EXTENSIONS.has(extension);
}

function isBinary(buffer: Buffer): boolean {
  // Un octet nul suffit à disqualifier un fichier texte (convention UTF-8).
  return buffer.includes(0);
}

function collectFiles(directory: string, offences: Offence[]): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
        collectFiles(absolutePath, offences);
      }
      continue;
    }

    if (!entry.isFile() || isExcludedFile(entry.name)) {
      continue;
    }

    const buffer = readFileSync(absolutePath);
    if (isBinary(buffer)) {
      continue;
    }

    const lines = buffer.toString("utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      if (FORBIDDEN_PATTERN.test(line)) {
        offences.push({
          file: relative(ROOT, absolutePath).split(sep).join("/"),
          line: index + 1,
          excerpt: line.trim().slice(0, 120),
        });
      }
    }
  }
}

function main(): void {
  const offences: Offence[] = [];
  collectFiles(ROOT, offences);

  if (offences.length === 0) {
    console.log("quality:todos — 0 occurrence (code livré propre).");
    return;
  }

  console.error(`quality:todos — ${String(offences.length)} occurrence(s) interdite(s) :`);
  for (const offence of offences) {
    console.error(`  ${offence.file}:${String(offence.line)} — ${offence.excerpt}`);
  }
  process.exitCode = 1;
}

main();
