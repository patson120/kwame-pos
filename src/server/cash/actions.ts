"use server";

import type { CashMovementType, ShiftActionResult } from "@/lib/pos-shift";

import { resolveCashActor } from "./actor";
import { writeLastRegisterCookie } from "./register-preference";
import {
  closeShiftBlind,
  openShift,
  recordCashMovement,
} from "./shift-service";

/**
 * Server Actions du module **caisse** — `FCT-201`, `FCT-202`, `FCT-203`,
 * `NFR-03`, `AD-09`, `AD-11`.
 *
 * ## Règles
 *
 * - **Toutes** les écritures passent par ces Server Actions (`NFR-03`) : aucun
 *   composant client n'accède à la base, aucun SQL n'est écrit à la main ;
 * - l'auteur de l'action est résolu **depuis la session** : il ne peut pas
 *   être choisi par l'appelant ;
 * - l'écriture exige la permission **`cashClose`** : c'est la même permission
 *   que celle qui protège la route `/pos/shift` (§16.11), appliquée ici en
 *   défense de profondeur — le middleware n'est jamais contourné ;
 * - chaque opération est **atomique** : tout ou rien (`AD-11`) ;
 * - aucune réponse ne contient de donnée sensible : uniquement un code
 *   d'erreur applicatif, traduit par l'interface.
 *
 * ## Le Blind Close ne transite pas par ces actions (`AD-10`, `RG-021`)
 *
 * L'action de clôture reçoit **uniquement** le montant compté et la note : ni
 * le montant attendu, ni l'écart ne sont acceptés, calculés ou renvoyés.
 */

/**
 * Lit une valeur textuelle d'un formulaire.
 *
 * @param formData Données du formulaire.
 * @param name Nom du champ.
 * @returns La valeur, ou une chaîne vide.
 */
function readField(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value : "";
}

/**
 * Ouvre un **shift** — `FCT-201`, `RG-020`.
 *
 * Après une ouverture **réussie**, le **dernier choix de caisse** est
 * mémorisé sur le poste (cookie `KWAME_LAST_REGISTER`) : il **pré-sélectionne**
 * le sélecteur de caisse au prochain écran d'ouverture. Cette mémorisation
 * est une **commodité** : elle ne conditionne **jamais** l'ouverture, et le
 * refus serveur ne dépend d'aucun état d'interface (`NFR-03`).
 *
 * @param formData Données du formulaire d'ouverture (caisse + fond de caisse).
 * @returns Le résultat de l'opération.
 */
export async function openShiftAction(
  formData: FormData,
): Promise<ShiftActionResult> {
  const resolution = await resolveCashActor("cashClose");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, shiftId: null };
  }

  const registerId = readField(formData, "registerId");
  const result = await openShift(resolution.actor, {
    registerId,
    startingCash: readField(formData, "startingCash"),
  });

  if (result.ok) {
    await writeLastRegisterCookie(registerId);
  }

  return result;
}

/**
 * Enregistre un **Pay-In / Pay-Out** — `FCT-202`, `RG-024`.
 *
 * @param formData Données du formulaire de mouvement.
 * @returns Le résultat de l'opération.
 */
export async function recordCashMovementAction(
  formData: FormData,
): Promise<ShiftActionResult> {
  const resolution = await resolveCashActor("cashClose");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, shiftId: null };
  }

  const rawType = readField(formData, "type");
  const type: CashMovementType = rawType === "PAY_OUT" ? "PAY_OUT" : "PAY_IN";

  return recordCashMovement(resolution.actor, {
    shiftId: readField(formData, "shiftId"),
    type,
    amount: readField(formData, "amount"),
    reason: readField(formData, "reason"),
  });
}

/**
 * Clôture **à l'aveugle** d'un shift — `FCT-203`, `RG-021`, `RG-023`,
 * `SEC-03`.
 *
 * @param formData Données du formulaire de clôture (montant compté + note).
 * @returns Le résultat de l'opération (sans donnée de clôture).
 */
export async function closeShiftBlindAction(
  formData: FormData,
): Promise<ShiftActionResult> {
  const resolution = await resolveCashActor("cashClose");

  if (!resolution.ok) {
    return { ok: false, code: resolution.code, shiftId: null };
  }

  return closeShiftBlind(resolution.actor, {
    shiftId: readField(formData, "shiftId"),
    counted: readField(formData, "counted"),
    note: readField(formData, "note"),
  });
}
