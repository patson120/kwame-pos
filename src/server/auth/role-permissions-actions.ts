"use server";

import { redirect } from "next/navigation";

import type { RolePermissionActionResult } from "@/lib/role-messages";

import { resolveActor } from "@/server/users/actor";

import { isCapability } from "./capabilities";
import { isAppRole } from "./roles";
import { applyRoleCapabilityChange } from "./role-permissions";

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
