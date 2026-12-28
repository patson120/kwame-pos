import {
  buildCsvDocument,
  buildCsvFileName,
  type CsvFile,
  type CsvTranslator,
} from "@/lib/audit-csv";
import {
  USER_LANGUAGE_LABEL_KEYS,
  USER_ROLE_LABEL_KEYS,
} from "@/lib/user-messages";
import type { ManagedUser } from "@/lib/user-types";

/**
 * Construction de l'**export CSV des comptes** — `FCT-120`, `RG-029`,
 * décisions `D4` et `D5` de l'architecte.
 *
 * ## Le format est celui **du projet** (`D4`)
 *
 * Le fichier est produit par les helpers de `src/lib/audit-csv.ts`
 * (**lecture seule**) : séparateur `;`, **BOM UTF-8**, fins de ligne
 * **CRLF**, valeurs **échappées** (RFC 4180), nom de fichier **daté et
 * slugifié**. Aucun montant n'y figure : le compte n'a pas de prix, donc la
 * règle des montants sans décimales (`formatCsvAmount`) ne s'y applique pas.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * Ce module ne produit **aucune** écriture : ni compte modifié, ni trace
 * d'audit, ni log. Le fichier est le **miroir** de l'écran `/admin/users`.
 *
 * ## Aucun **secret** ne sort d'ici (`NFR-04`)
 *
 * Le compte exporté ne porte que six colonnes : nom, e-mail, téléphone,
 * rôle, langue préférée et statut. Le **code PIN** et le **hachage du mot de
 * passe** ne figurent ni dans le type exporté (`ManagedUser`) ni dans les
 * colonnes : le PIN est stocké haché (`FCT-108`) et le mot de passe aussi
 * (`FCT-109`) — ils n'ont donc rien à voir dans un fichier archivé.
 *
 * ## Les libellés sont **traduits** (`I18N-03`)
 *
 * Les en-têtes et les valeurs de rôle, de langue et de statut passent par un
 * **traducteur** injecté : la construction reste **pure** (testable sans
 * contexte de requête) et le fichier parle la langue de l'interface.
 */

/** Slug du rapport, utilisé dans le nom du fichier (`D4`). */
const USERS_CSV_SLUG = "comptes";

/**
 * Compose le **CSV des comptes** — `FCT-120`, `D4`.
 *
 * ## L'ordre des colonnes est **fixe**
 *
 * `nom` · `e-mail` · `téléphone` · `rôle` · `langue préférée` · `statut` —
 * l'ordre est celui du fichier produit, jamais celui d'un tri : le fichier
 * reste donc **stable** d'une exportation à l'autre.
 *
 * @param params Comptes exportés, traducteur et date de référence.
 * @returns Le fichier CSV.
 */
export function buildManagedUsersCsv(params: {
  /** Comptes exportés, **sans** PIN ni hachage (`ManagedUser`). */
  readonly users: readonly ManagedUser[];
  /** Traducteur des libellés (namespace `users`). */
  readonly t: CsvTranslator;
  /** Date civile de référence du nom de fichier (`AAAA-MM-JJ`). */
  readonly civilDate: string;
}): CsvFile {
  const { users, t } = params;

  const headers = [
    t("csv.headers.name"),
    t("csv.headers.email"),
    t("csv.headers.phone"),
    t("csv.headers.role"),
    t("csv.headers.language"),
    t("csv.headers.status"),
  ];

  const rows = users.map((user) => [
    user.name,
    user.email ?? "",
    user.phone ?? "",
    t(USER_ROLE_LABEL_KEYS[user.role]),
    t(USER_LANGUAGE_LABEL_KEYS[user.language]),
    t(user.active ? "statuses.active" : "statuses.inactive"),
  ]);

  return {
    filename: buildCsvFileName(USERS_CSV_SLUG, params.civilDate),
    content: buildCsvDocument(headers, rows),
  };
}
