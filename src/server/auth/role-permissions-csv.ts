import {
  buildCsvDocument,
  buildCsvFileName,
  type CsvFile,
  type CsvTranslator,
} from "@/lib/audit-csv";
import {
  ROLE_CAPABILITY_LABEL_KEYS,
  ROLE_LABEL_KEYS,
} from "@/lib/role-messages";
import { CAPABILITIES } from "@/server/auth/capabilities";
import { APP_ROLES } from "@/server/auth/permissions";

import type { RoleCapabilityMatrix } from "./role-permissions";

/**
 * Construction de l'**export CSV de la matrice des permissions** —
 * `FCT-120`, `RG-029`, décisions `D4` et `D5` de l'architecte.
 *
 * ## Le format est celui **du projet** (`D4`)
 *
 * Le fichier est produit par les helpers de `src/lib/audit-csv.ts`
 * (**lecture seule**) : séparateur `;`, **BOM UTF-8**, fins de ligne
 * **CRLF**, valeurs **échappées** (RFC 4180), nom de fichier **daté et
 * slugifié**. Aucun montant n'y figure : la matrice ne porte que des
 * **droits**, pas de somme.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Ce module ne produit **aucune** écriture : la matrice n'est **pas**
 * modifiée — elle reste configurable par l'`ADMIN` (`FCT-115`), et l'export
 * n'en est qu'une photographie.
 *
 * ## Une **ligne par case** de la matrice
 *
 * Le fichier décrit la matrice **entière** : un rôle × une permission ×
 * l'état de la case. L'ordre est **stable** — rôles dans l'ordre du
 * catalogue, permissions dans l'ordre du catalogue — et l'état de chaque
 * case est nommé (`Accordée` / `Retirée`), jamais laissé à l'interprétation.
 *
 * ## Les libellés sont **traduits** (`I18N-03`)
 *
 * Les en-têtes, les libellés de rôle, de permission et d'état passent par un
 * **traducteur** injecté : la construction reste **pure** (testable sans
 * contexte de requête) et le fichier parle la langue de l'interface.
 */

/** Slug du rapport, utilisé dans le nom du fichier (`D4`). */
const ROLE_MATRIX_CSV_SLUG = "matrice-permissions";

/**
 * Compose le **CSV de la matrice des permissions** — `FCT-120`, `D4`.
 *
 * ## Les colonnes
 *
 * `rôle` · `permission` · `état` — une ligne par case de la matrice.
 *
 * @param params Matrice lue en base, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildRolePermissionMatrixCsv(params: {
  /** Matrice lue en base (rôle → permissions accordées). */
  readonly matrix: RoleCapabilityMatrix;
  /** Traducteur des libellés (namespace `roles`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const { matrix, t } = params;

  const headers = [
    t("csv.headers.role"),
    t("csv.headers.permission"),
    t("csv.headers.state"),
  ];

  const rows: string[][] = [];

  for (const role of APP_ROLES) {
    for (const capability of CAPABILITIES) {
      const granted = matrix[role].includes(capability);

      rows.push([
        t(ROLE_LABEL_KEYS[role]),
        t(ROLE_CAPABILITY_LABEL_KEYS[capability]),
        t(granted ? "states.granted" : "states.revoked"),
      ]);
    }
  }

  return {
    filename: buildCsvFileName(ROLE_MATRIX_CSV_SLUG, params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}
