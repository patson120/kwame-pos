"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import type { CsvTranslator } from "@/lib/audit-csv";
import type { CsvExportResult } from "@/lib/audit-types";
import { cameroonBusinessDate } from "@/lib/customers-debts";
import type { RolePermissionActionResult } from "@/lib/role-messages";

import { resolveActor } from "@/server/users/actor";

import { isCapability } from "./capabilities";
import { isAppRole } from "./roles";
import { buildRolePermissionMatrixCsv } from "./role-permissions-csv";
import { applyRoleCapabilityChange, listRoleCapabilityMatrix } from "./role-permissions";

/**
 * Server Action de la matrice des permissions — `FCT-115`, `FCT-117`,
 * `FCT-118`, `FCT-119`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par cette Server Action (`NFR-03`) :
 *   aucun composant client n'accède à la base ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant, et ses permissions sont celles **portées par
 *   la session** (`FCT-116`) ;
 * - le rôle et la permission saisis sont **validés contre le catalogue**
 *   (`FCT-114`) : une valeur inconnue est refusée, elle n'est jamais
 *   interprétée comme un droit ;
 * - l'état demandé est celui de la **case à cocher** : cochée → permission
 *   accordée, décochée → permission retirée.
 *
 * ## Restitution du refus
 *
 * L'action est appelée par le **formulaire** de la matrice : elle ne peut
 * donc pas renvoyer de valeur à l'interface. Un refus est **redirigé** vers
 * `/admin/roles?error=…` : l'écran y affiche le message **traduit** du
 * motif (`last-admin-permission`, `forbidden`…). Le refus du garde-fou
 * d'auto-protection (`FCT-117`) est, de plus, **tracé** dans `AuditLog`.
 *
 * ## L'**export CSV** est une lecture à part entière
 *
 * `exportRolePermissionMatrixCsvAction` ne modifie **rien** : elle produit
 * le **fichier** de la matrice, que le client télécharge (`FCT-120`, `D5`).
 * Elle renvoie donc une valeur à l'interface — contrairement à l'action de
 * la case à cocher, qui redirige.
 */

/**
 * Lit une valeur textuelle dans les données du formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide si le champ est absent ou n'est pas
 *          textuel.
 */
function readFormValue(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Lit l'état demandé pour la case à cocher.
 *
 * La case porte la valeur `1` lorsqu'elle est cochée ; décochée, elle n'est
 * pas transmise du tout. L'absence de la case vaut donc « permission
 * retirée ».
 *
 * @param formData Données du formulaire.
 * @returns `true` si la permission doit être accordée.
 */
function readGranted(formData: FormData): boolean {
  const value = formData.get("granted");

  if (value === null) {
    return false;
  }

  return value === "1" || value === "true" || value === "on";
}

/**
 * Accorde ou retire une permission à un rôle — `FCT-115`, `FCT-117`,
 * `FCT-118`.
 *
 * @param formData Données du formulaire (`role`, `capability`, `granted`).
 */
export async function updateRolePermissionAction(
  formData: FormData,
): Promise<void> {
  const actor = await resolveActor();

  if (actor === null) {
    redirect("/login?callbackUrl=/admin/roles");
  }

  const role = readFormValue(formData, "role");
  const capability = readFormValue(formData, "capability");

  let result: RolePermissionActionResult;

  if (!isAppRole(role) || !isCapability(capability)) {
    result = { ok: false, code: "invalid-input" };
  } else {
    try {
      result = await applyRoleCapabilityChange(
        { id: actor.id, role: actor.role, capabilities: actor.capabilities },
        role,
        capability,
        readGranted(formData),
      );
    } catch {
      result = { ok: false, code: "unknown" };
    }
  }

  if (!result.ok && result.code !== null) {
    redirect(`/admin/roles?error=${result.code}`);
  }
}

/**
 * Exporte la **matrice des permissions** en CSV — `FCT-120`, `D4`, `D6`.
 *
 * ## Le fichier est produit **côté serveur** (`D6`)
 *
 * La matrice **dépasse une page** : elle est lue en base et mise en forme
 * **ici**, et le client ne fait que **télécharger** le résultat.
 *
 * ## L'export est une **lecture** (`D5`)
 *
 * L'action n'écrit **rien** : la matrice n'est **pas** modifiée — elle reste
 * configurable par l'`ADMIN` (`FCT-115`). Aucune trace d'audit n'est donc
 * produite (`SEC-01`).
 *
 * ## La permission est **revérifiée côté serveur** (`FCT-116`, `SEC-05`)
 *
 * Le middleware exige déjà la permission `users` sur `/admin/roles`
 * (`FCT-105`, `FCT-119`) : la revérification ci-dessous est une **défense
 * en profondeur**.
 *
 * @param _formData Données du formulaire (inutilisées : l'export porte sur
 *                  la matrice entière).
 * @returns Le fichier CSV produit.
 */
export async function exportRolePermissionMatrixCsvAction(
  _formData: FormData,
): Promise<CsvExportResult> {
  const actor = await resolveActor();

  if (!actor) {
    return { ok: false, code: "unauthenticated", filename: null, content: null };
  }

  if (!actor.capabilities.includes("users")) {
    return { ok: false, code: "forbidden", filename: null, content: null };
  }

  const matrix = await listRoleCapabilityMatrix();
  const t = await getTranslations("roles");

  const file = buildRolePermissionMatrixCsv({
    matrix,
    t: t as unknown as CsvTranslator,
    civilDate: cameroonBusinessDate(),
  });

  return { ok: true, code: null, filename: file.filename, content: file.content };
}
