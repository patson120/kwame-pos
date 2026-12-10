import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Garde-fou du **nettoyage de la trace d'audit** des preuves — sous-lot
 * `P8.2 bis`.
 *
 * ## La classe de défaut
 *
 * Une preuve qui écrit dans la base doit **restituer** l'état qu'elle a
 * trouvé : le protocole de recette terrain (`P8.1`, `docs/RECETTE_TERRAIN.md`)
 * exige que `npm run db:verify` reste à **137/137** après **chaque** preuve.
 *
 * Deux défauts s'y opposent, et ils sont **opposés** :
 *
 * | Défaut | Symptôme | Piège |
 * | :--- | :--- | :--- |
 * | **aucun nettoyage** | la preuve laisse une trace (`AuditLog` non vide) → **136/137** | une fausse alerte dans le protocole du gérant |
 * | **nettoyage large** | la preuve efface les traces d'une **autre** preuve → **137/137** trompeur | un défaut **masqué**, invisible |
 *
 * Le second défaut est le plus grave : il ne se voit pas. `db:verify` ne le
 * voit pas non plus — la base est « propre ». Seul un **témoin** (une
 * sentinelle) permet de le détecter : une entrée de **même action** et de
 * **même produit**, mais d'un **autre** lot, qui doit **survivre** au
 * nettoyage.
 *
 * ## Ce que ce contrôle interdit
 *
 * Dans `src/lib/__tests__/batch-http-proof.test.ts` (la preuve qui reçoit un
 * lot par HTTP et écrit donc une entrée `STOCK_IN`) :
 *
 * | # | Règle | Ce qui la fait échouer |
 * | :--- | :--- | :--- |
 * | `G1` | le nettoyage est **borné au lot de la preuve** | un `deleteMany` sur le journal sans condition `details` portant le numéro de lot de la preuve |
 * | `G2` | le nettoyage n'est **pas borné à l'auteur** | un `deleteMany` sur le journal filtré sur `userId` : il effacerait les traces d'une autre preuve du même auteur |
 * | `G3` | la trace propre est **mesurée avant** le nettoyage | l'absence de mesure préalable : le nettoyage pourrait ne rien supprimer, et la preuve ne prouverait plus rien |
 * | `G4` | une **sentinelle** d'un **autre** lot est créée | l'absence de sentinelle, ou une sentinelle portant le numéro de lot de la preuve |
 * | `G5` | la **survie** de la sentinelle est **assertée** | l'absence d'assertion de survie : le caractère borné du nettoyage ne serait plus démontré |
 *
 * ## Ce que ce contrôle ne fait **pas**
 *
 * Il ne **joue** pas la preuve HTTP : il n'exige ni serveur, ni base
 * réamorcée. Il vérifie que le **mécanisme** de nettoyage borné est présent
 * dans le fichier — le **constat** que ce mécanisme est réellement sur est
 * fait, lui, par la preuve elle-même (et par la **dente** : un nettoyage
 * élargi fait rougir la preuve).
 *
 * ## Périmètre
 *
 * Un seul fichier : celui de la preuve qui écrit une entrée de journal
 * `STOCK_IN`. Le contrôle est **spécifique** : il ne hurle pas sur les
 * autres preuves, dont le nettoyage est vérifié par leur propre verdicts.
 *
 * Le garde-fou est exécutable par la commande :
 *
 * ```bash
 * npx vitest run src/lib/__tests__/p82-bis-audit-cleanup-guard.test.ts
 * ```
 *
 * et il est intégré à la suite complète (`npm test`).
 */

/** Répertoire des fichiers de test du dépôt. */
const TEST_DIRECTORY = join(process.cwd(), "src", "lib", "__tests__");

/** Fichier de preuve dont le nettoyage de la trace d'audit est contrôlé. */
const PROOF_FILE_NAME = "batch-http-proof.test.ts";

/** Numéro de lot **reçu** par la preuve — le marqueur de son nettoyage. */
const PROOF_BATCH_NUMBER = "LOT-PREUVE-HTTP-OUVERTURE";

/** Numéro de lot du **lot d'ouverture** — celui de la sentinelle. */
const OPENING_BATCH_NUMBER = "OUVERTURE-6134001234510";

/** Appel de nettoyage du journal visé par le garde-fou. */
const AUDIT_DELETE_CALL = "prisma.auditLog.deleteMany";

/** Appel de création de la sentinelle. */
const AUDIT_CREATE_CALL = "prisma.auditLog.create";

/** Appel de comptage du journal. */
const AUDIT_COUNT_CALL = "prisma.auditLog.count";

/**
 * Une entorse au garde-fou.
 */
interface Violation {
  /** Règle enfreinte. */
  readonly rule: string;
  /** Explication lisible. */
  readonly message: string;
}

/**
 * Indique si un caractère peut faire partie d'un identifiant.
 *
 * @param character Caractère examiné.
 * @returns `true` si le caractère identifie un symbole.
 */
function isIdentifierCharacter(character: string): boolean {
  return /[A-Za-z0-9_$]/.test(character);
}

/**
 * Extrait le texte d'un appel, de son nom jusqu'à la parenthèse fermante
 * correspondante — les littéraux de chaîne sont respectés.
 *
 * @param source Texte source.
 * @param callee Nom de l'appel recherché.
 * @returns Le texte de l'appel, ou `null` si l'appel est absent.
 */
function extractCall(source: string, callee: string): string | null {
  const index = source.indexOf(callee);

  if (index === -1) {
    return null;
  }

  const open = source.indexOf("(", index + callee.length);

  if (open === -1) {
    return null;
  }

  let depth = 0;
  let quote: string | null = null;

  for (let cursor = open; cursor < source.length; cursor += 1) {
    const character = source[cursor] ?? "";

    if (quote !== null) {
      if (character === "\\") {
        cursor += 1;
        continue;
      }

      if (character === quote) {
        quote = null;
      }

      continue;
    }

    if (character === '"' || character === "'" || character === "`") {
      quote = character;
      continue;
    }

    if (character === "(") {
      depth += 1;
      continue;
    }

    if (character === ")") {
      depth -= 1;

      if (depth === 0) {
        return source.slice(index, cursor + 1);
      }
    }
  }

  return null;
}

/**
 * Repère tous les appels à une fonction dans un texte.
 *
 * @param source Texte à analyser.
 * @param callee Nom de la fonction appelée.
 * @returns Les textes des appels repérés.
 */
function callTexts(source: string, callee: string): string[] {
  const calls: string[] = [];
  let index = source.indexOf(callee);

  while (index !== -1) {
    const before = source[index - 1] ?? " ";
    const after = source[index + callee.length] ?? " ";
    const isCall =
      !isIdentifierCharacter(before) && !isIdentifierCharacter(after);

    if (isCall) {
      const call = extractCall(source.slice(index), callee);

      if (call !== null) {
        calls.push(call);
      }
    }

    index = source.indexOf(callee, index + callee.length);
  }

  return calls;
}

/**
 * Lit le fichier de preuve contrôlé.
 *
 * @returns Le contenu du fichier.
 */
function readProof(): string {
  return readFileSync(join(TEST_DIRECTORY, PROOF_FILE_NAME), "utf8");
}

/**
 * Relit la valeur d'une constante de chaîne du fichier de preuve.
 *
 * @param source Texte du fichier de preuve.
 * @param name Nom de la constante.
 * @returns La valeur de la constante, ou `null` si elle est absente.
 */
function constantValue(source: string, name: string): string | null {
  const declaration = new RegExp(
    `const\\s+${name}\\s*=\\s*"([^"]*)"`,
  ).exec(source);

  return declaration === null ? null : (declaration[1] ?? null);
}

describe("garde-fou du nettoyage de la trace d'audit des preuves — P8.2 bis", () => {
  it("controle le nettoyage de la preuve HTTP du lot d'ouverture", () => {
    const source = readProof();
    const violations: Violation[] = [];

    /*
     * Le marqueur du nettoyage est **lu** dans le fichier : le garde-fou suit
     * ainsi la constante, au lieu d'en exiger une valeur copiée.
     */
    const proofBatch = constantValue(source, "PROOF_BATCH_NUMBER");
    const openingBatch = constantValue(source, "OPENING_BATCH_NUMBER");

    if (proofBatch !== PROOF_BATCH_NUMBER) {
      violations.push({
        rule: "G0",
        message: `le lot de la preuve n'est plus « ${PROOF_BATCH_NUMBER} »`,
      });
    }

    if (openingBatch !== OPENING_BATCH_NUMBER) {
      violations.push({
        rule: "G0",
        message: `le lot d'ouverture n'est plus « ${OPENING_BATCH_NUMBER} »`,
      });
    }

    if (proofBatch !== null && proofBatch === openingBatch) {
      violations.push({
        rule: "G4",
        message:
          "la sentinelle porte le meme numero de lot que la preuve : elle ne peut plus prouver que le nettoyage est borne",
      });
    }

    const deleteCall = extractCall(source, AUDIT_DELETE_CALL);

    if (deleteCall === null) {
      violations.push({
        rule: "G1",
        message: "la preuve ne nettoie pas la trace d'audit qu'elle ecrit",
      });
    } else {
      /* `G1` — le nettoyage doit etre borne au lot de la preuve. */
      const bounded =
        deleteCall.includes("details") &&
        deleteCall.includes("contains") &&
        deleteCall.includes("PROOF_BATCH_NUMBER");

      if (!bounded) {
        violations.push({
          rule: "G1",
          message:
            "le nettoyage n'est pas borne au numero de lot de la preuve : il risque d'effacer les traces d'autres preuves",
        });
      }

      /*
       * `G2` — le nettoyage ne doit **jamais** être borné à l'**auteur** :
       * toutes les écritures d'une preuve partagent le même auteur que le
       * seed (l'ADMIN), un filtre `userId` effacerait donc les traces d'une
       * autre preuve du même auteur. Le marqueur du lot (`G1`) est le seul
       *-borne acceptable.
       */
      if (deleteCall.includes("userId")) {
        violations.push({
          rule: "G2",
          message:
            "le nettoyage est borne a l'auteur : il effacerait les traces d'une autre preuve du meme auteur",
        });
      }

      /*
       * `G3` — la trace propre doit etre mesuree **avant** le nettoyage :
       * sans cette mesure, un nettoyage sans effet passerait le controle de
       * la sentinelle.
       */
      const deleteIndex = source.indexOf(AUDIT_DELETE_CALL);
      const measuredBefore = callTexts(source, AUDIT_COUNT_CALL).some(
        (call) => {
          const index = source.indexOf(call);

          return (
            index !== -1 &&
            index < deleteIndex &&
            call.includes("PROOF_BATCH_NUMBER")
          );
        },
      );

      if (!measuredBefore) {
        violations.push({
          rule: "G3",
          message:
            "la trace de la preuve n'est pas mesuree avant le nettoyage : le nettoyage pourrait ne rien supprimer",
        });
      }
    }

    /* `G4` — la sentinelle : meme action, meme produit, autre lot. */
    const createCall = extractCall(source, AUDIT_CREATE_CALL);

    if (createCall === null) {
      violations.push({
        rule: "G4",
        message: "la preuve ne cree aucune sentinelle",
      });
    } else {
      if (!createCall.includes("action")) {
        violations.push({
          rule: "G4",
          message: "la sentinelle ne porte pas l'action tracee",
        });
      }

      if (!createCall.includes("OPENING_BATCH_NUMBER")) {
        violations.push({
          rule: "G4",
          message:
            "la sentinelle ne porte pas le numero de lot de l'ouverture : elle ressemble a la trace de la preuve",
        });
      }
    }

    /*
     * `G5` — la survie de la sentinelle doit être assertee **après** le
     * nettoyage.
     *
     * La position est **essentielle** : la preuve compte la sentinelle
     * **deux** fois — une fois **avant** le nettoyage (la coexistence, qui
     * prouve que le témoin est bien à côté de la trace) et une fois
     * **après** (la survie, qui prouve que le nettoyage n'a pas débordé).
     * Une assertion située **avant** le nettoyage ne prouverait **rien** du
     * caractère borné du nettoyage : c'est l'occurrence **postérieure** qui
     * est exigée ici.
     */
    const deletePosition = source.indexOf(AUDIT_DELETE_CALL);
    const survivalAsserted = callTexts(source, AUDIT_COUNT_CALL).some((call) => {
      if (!call.includes("id: sentinel.id")) {
        return false;
      }

      /*
       * Le comptage de la sentinelle figure **deux fois** dans la preuve
       * (avant et après le nettoyage) : **toutes** les occurrences sont
       * donc examinées, et seule une occurrence **postérieure** au
       * nettoyage compte.
       */
      let index = source.indexOf(call);

      while (index !== -1) {
        if (index >= deletePosition) {
          const after = source.slice(
            index + call.length,
            index + call.length + 120,
          );

          if (/\.toBe\(1\)/.test(after)) {
            return true;
          }
        }

        index = source.indexOf(call, index + call.length);
      }

      return false;
    });

    if (!survivalAsserted) {
      violations.push({
        rule: "G5",
        message:
          "la survie de la sentinelle n'est pas assertee apres le nettoyage : le caractere borne du nettoyage n'est pas demontre",
      });
    }

    expect(
      violations.map(
        (violation) =>
          `${violation.rule} — ${violation.message}`,
      ),
    ).toEqual([]);
  });

  it("demontre que la sentinelle et la trace de la preuve coexistent", () => {
    const source = readProof();

    /*
     * La sentinelle doit etre **creee avant** le nettoyage : c'est elle qui
     * se trouve a cote de la trace de la preuve au moment ou le nettoyage
     * s'execute. Sans cela, la sentinelle ne prouverait rien.
     */
    const createIndex = source.indexOf(AUDIT_CREATE_CALL);
    const deleteIndex = source.indexOf(AUDIT_DELETE_CALL);

    expect(createIndex).toBeGreaterThan(-1);
    expect(deleteIndex).toBeGreaterThan(-1);
    expect(createIndex).toBeLessThan(deleteIndex);

    // Et la trace de la preuve doit etre mesuree **avant** la creation de la
    // sentinelle : le temoin s'ajoute a une trace deja etablie.
    const measureIndex = source.indexOf("ownTraceBefore");

    expect(measureIndex).toBeGreaterThan(-1);
    expect(measureIndex).toBeLessThan(createIndex);
  });
});
