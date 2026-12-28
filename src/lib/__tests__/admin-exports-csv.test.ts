import "dotenv/config";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import {
  CSV_BOM,
  CSV_LINE_ENDING,
  CSV_SEPARATOR,
  type CsvTranslator,
} from "@/lib/audit-csv";
import { prisma } from "@/lib/db";
import { messageCatalogs } from "@/i18n/messages";
import type { ManagedUser } from "@/lib/user-types";
import { CAPABILITIES } from "@/server/auth/capabilities";
import { APP_ROLES } from "@/server/auth/permissions";
import { listRoleCapabilityMatrix } from "@/server/auth/role-permissions";
import { buildRolePermissionMatrixCsv } from "@/server/auth/role-permissions-csv";
import { listManagedUsers } from "@/server/users/service";
import { buildManagedUsersCsv } from "@/server/users/users-csv";

/**
 * Preuve de l'**export CSV** des comptes et de la **matrice des
 * permissions** — `FCT-120`, `D4`, `D5`, `NFR-04`, `SEC-01`.
 *
 * ## Ce que ce fichier prouve
 *
 * | # | Preuve |
 * | :--- | :--- |
 * | (a) | L'export des comptes produit un document CSV dont l'**en-tête est stable** et **ordonné** (FR **et** EN) |
 * | (b) | Les valeurs sont **échappées** selon RFC 4180 (séparateur, guillemet) |
 * | (c) | **Aucun secret** n'apparaît dans le fichier : ni PIN, ni hachage de mot de passe |
 * | (d) | L'export est une **lecture** : il ne produit **aucune** trace d'audit (`SEC-01`) |
 * | (e) | L'export de la matrice produit **une ligne par case** (rôle × permission), dans un ordre **stable** |
 *
 * ## Méthode
 *
 * Les preuves s'appuient sur l'**exécution** des fonctions de domaine
 * (`buildManagedUsersCsv`, `buildRolePermissionMatrixCsv`), sur les
 * **catALOGues réels** (le traducteur est celui de l'application, dans les
 * deux langues) et sur des **lectures de la base** : les hachages lus en
 * base sont comparés au contenu produit, et le nombre d'entrées du journal
 * d'audit est comparé avant et après l'export.
 */

/** Date civile de référence des fichiers produits. */
const CIVIL_DATE = "2026-12-28";

/**
 * Crée un traducteur de catalogue, comme le fait `next-intl` pour
 * `useTranslations` / `getTranslations`.
 *
 * @param locale Locale du catalogue.
 * @param namespace Namespace des libellés.
 * @returns Le traducteur.
 */
function translatorFor(
  locale: "fr" | "en",
  namespace: "users" | "roles",
): CsvTranslator {
  const translator = createTranslator({
    locale,
    messages: messageCatalogs[locale],
    namespace,
  });

  return translator as unknown as CsvTranslator;
}

/**
 * Construit un compte de recette.
 *
 * @param overrides Champs à remplacer.
 * @returns Le compte.
 */
function buildUser(
  overrides: Partial<ManagedUser> = {},
): ManagedUser {
  return {
    id: "user-recette",
    name: "Awa Ndiaye",
    email: "awa@example.cm",
    phone: "+237 6 99 88 77 66",
    role: "ADMIN",
    language: "FR",
    active: true,
    hasPassword: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("comptes — export CSV (FCT-120, D4)", () => {
  it("produit un en-tête stable et ordonné, en français comme en anglais", () => {
    const users = [buildUser()];

    const fr = buildManagedUsersCsv({
      users,
      t: translatorFor("fr", "users"),
      civilDate: CIVIL_DATE,
    });

    const en = buildManagedUsersCsv({
      users,
      t: translatorFor("en", "users"),
      civilDate: CIVIL_DATE,
    });

    /* Le nom du fichier est **daté** et **slugifié** (`D4`). */
    expect(fr.filename).toBe("kwame-comptes-2026-12-28.csv");
    expect(en.filename).toBe("kwame-comptes-2026-12-28.csv");

    const frLines = fr.content.split(CSV_LINE_ENDING);
    const enLines = en.content.split(CSV_LINE_ENDING);

    /* Le BOM UTF-8, le séparateur point-virgule et les fins de ligne CRLF. */
    expect(fr.content.startsWith(CSV_BOM)).toBe(true);
    expect(CSV_SEPARATOR).toBe(";");
    expect(frLines[0]).toBe(
      `${CSV_BOM}Nom;E-mail;Téléphone;Rôle;Langue préférée;Statut`,
    );
    expect(enLines[0]).toBe(
      `${CSV_BOM}Name;Email;Phone;Role;Preferred language;Status`,
    );

    /* L'ordre des colonnes est celui documenté, dans les deux langues. */
    expect(frLines[1]).toBe(
      "Awa Ndiaye;awa@example.cm;+237 6 99 88 77 66;Administrateur;Français;Actif",
    );
    expect(enLines[1]).toBe(
      "Awa Ndiaye;awa@example.cm;+237 6 99 88 77 66;Administrator;Français;Active",
    );

    /* Le document se termine par un CRLF (RFC 4180). */
    expect(fr.content.endsWith(CSV_LINE_ENDING)).toBe(true);
  });

  it("échappe les valeurs qui contiennent le séparateur ou un guillemet", () => {
    const users = [
      buildUser({
        name: 'Awa "Ndiaye"; Ndi',
        email: null,
        phone: null,
        language: "EN",
        active: false,
      }),
    ];

    const file = buildManagedUsersCsv({
      users,
      t: translatorFor("fr", "users"),
      civilDate: CIVIL_DATE,
    });

    const lines = file.content.split(CSV_LINE_ENDING);

    expect(lines[1]).toBe(
      '"Awa ""Ndiaye""; Ndi";;;Administrateur;English;Inactif',
    );
  });

  it("n'expose aucun secret et ne produit aucune trace d'audit", async () => {
    const accounts = await prisma.user.findMany({
      select: { pinCode: true, passwordHash: true },
    });

    expect(accounts.length).toBeGreaterThan(0);

    const users = await listManagedUsers();
    const auditBefore = await prisma.auditLog.count();

    const file = buildManagedUsersCsv({
      users,
      t: translatorFor("fr", "users"),
      civilDate: CIVIL_DATE,
    });

    const auditAfter = await prisma.auditLog.count();

    /* Le hachage du PIN et celui du mot de passe sont absents du fichier. */
    for (const account of accounts) {
      expect(file.content).not.toContain(account.pinCode);

      if (account.passwordHash !== null) {
        expect(file.content).not.toContain(account.passwordHash);
      }
    }

    /* Aucune ligne ne mentionne un secret, ni par son nom. */
    expect(file.content).not.toContain("pinCode");
    expect(file.content).not.toContain("passwordHash");

    /* Le fichier ne porte que les six colonnes documentées. */
    const lines = file.content.split(CSV_LINE_ENDING).filter((line) => line.length > 0);

    expect(lines).toHaveLength(users.length + 1);

    for (const line of lines) {
      expect(line.split(CSV_SEPARATOR)).toHaveLength(6);
    }

    /* L'export est une **lecture** : aucune trace n'est produite (`SEC-01`). */
    expect(auditAfter).toBe(auditBefore);
  });
});

describe("matrice des permissions — export CSV (FCT-120, D4)", () => {
  it("produit une ligne par case, dans un ordre stable", async () => {
    const matrix = await listRoleCapabilityMatrix();

    const file = buildRolePermissionMatrixCsv({
      matrix,
      t: translatorFor("fr", "roles"),
      civilDate: CIVIL_DATE,
    });

    expect(file.filename).toBe("kwame-matrice-permissions-2026-12-28.csv");

    const lines = file.content.split(CSV_LINE_ENDING);

    expect(file.content.startsWith(CSV_BOM)).toBe(true);
    expect(lines[0]).toBe(`${CSV_BOM}Rôle;Permission;État`);

    /* Une ligne par case : trois rôles × onze permissions. */
    expect(lines).toHaveLength(APP_ROLES.length * CAPABILITIES.length + 2);

    /* L'état de chaque ligne est celui de la case, dans l'ordre du
     * catalogue des rôles puis des permissions. */
    let index = 1;

    for (const role of APP_ROLES) {
      for (const capability of CAPABILITIES) {
        const line = lines[index] ?? "";
        const granted = matrix[role].includes(capability);

        expect(line.split(CSV_SEPARATOR)).toHaveLength(3);
        expect(line.endsWith(granted ? "Accordée" : "Retirée")).toBe(true);

        index += 1;
      }
    }
  });

  it("produit le même en-tête en français et en anglais", async () => {
    const matrix = await listRoleCapabilityMatrix();

    const fr = buildRolePermissionMatrixCsv({
      matrix,
      t: translatorFor("fr", "roles"),
      civilDate: CIVIL_DATE,
    });

    const en = buildRolePermissionMatrixCsv({
      matrix,
      t: translatorFor("en", "roles"),
      civilDate: CIVIL_DATE,
    });

    const frLines = fr.content.split(CSV_LINE_ENDING);
    const enLines = en.content.split(CSV_LINE_ENDING);

    expect(frLines[0]).toBe(`${CSV_BOM}Rôle;Permission;État`);
    expect(enLines[0]).toBe(`${CSV_BOM}Role;Permission;State`);

    /* Les deux fichiers ont le même nombre de lignes : la parité FR/EN. */
    expect(enLines).toHaveLength(frLines.length);
  });
});
