import { Prisma } from "@prisma/client";

import { REGISTER_AUDIT_ACTIONS, type ShiftErrorCode } from "@/lib/pos-shift";
import { prisma } from "@/lib/db";

import { appendRegisterAuditEntry } from "./audit";
import type { CashActor } from "./actor";
import {
  checkRegisterActivation,
  checkRegisterDeactivation,
  checkRegisterName,
  checkRegisterReason,
} from "./register-guards";

/**
 * Écritures du **référentiel des caisses** — `FCT-206`, `FCT-207`,
 * `FCT-208`, `FCT-209`, `SEC-01`, `AD-11`, `NFR-03`.
 *
 * ## Une transaction par opération (`AD-11`)
 *
 * Chaque opération écrit **en une seule transaction**
 * (`prisma.$transaction`, isolement `Serializable`) :
 *
 * | Opération | Écritures dans la transaction |
 * | :--- | :--- |
 * | création | `Register` + `AuditLog` (`REGISTER_CREATED`) |
 * | renommage | `Register` + `AuditLog` (`REGISTER_RENAMED`) |
 * | désactivation | `Register` + `AuditLog` (`REGISTER_DEACTIVATED`) |
 * | réactivation | `Register` + `AuditLog` (`REGISTER_REACTIVATED`) |
 *
 * Une opération dont l'entrée de journal échouerait serait **annulée** : la
 * trace et l'écriture métier sont indissociables (`SEC-01`).
 *
 * ## L'unicité du nom est vérifiée **dans** la transaction (`R11`)
 *
 * Le nom est **unique** dans la boutique : la vérification est faite **en
 * base**, dans la transaction d'écriture, sur l'index unique du schéma. Une
 * vérification faite avant la transaction laisserait passer deux créations
 * concurrentes portant le même nom.
 *
 * ## Une caisse se **désactive**, elle ne se **supprime** jamais (`FCT-207`)
 *
 * Ce module n'expose **aucune** fonction de suppression, et ne contient
 * **aucun** `delete` sur `Register` : une caisse qui a servi reste visible
 * dans l'historique des shifts et dans le Rapport Z.
 *
 * ## L'auteur n'est **jamais** choisi par l'appelant (`FCT-105`)
 *
 * L'acteur est résolu **depuis la session** par les Server Actions
 * (`src/server/cash/register-actions.ts`) : il est transmis ici, il n'est
 * jamais reçu d'un formulaire.
 */

/**
 * Résultat d'une opération du référentiel des caisses — **miroir** de
 * `ShiftActionResult` (`src/lib/pos-shift.ts`).
 *
 * La réponse ne porte **qu'un code** : aucune donnée sensible, aucun détail
 * de la base (`SEC-05`).
 */
export type RegisterActionResult =
  | { readonly ok: true; readonly code: null; readonly registerId: string }
  | { readonly ok: false; readonly code: ShiftErrorCode; readonly registerId: null };

/**
 * Erreur métier du référentiel des caisses, porteuse d'un code applicatif.
 */
class RegisterOperationError extends Error {
  /**
   * @param code Code applicatif renvoyé à l'interface.
   */
  constructor(readonly code: ShiftErrorCode) {
    super(code);
    this.name = "RegisterOperationError";
  }
}

/**
 * Traduit une exception technique en code applicatif.
 *
 * @param error Exception capturée.
 * @returns Le code applicatif correspondant.
 */
function mapRegisterError(error: unknown): ShiftErrorCode {
  if (error instanceof RegisterOperationError) {
    return error.code;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    /*
     * `P2002` — violation de la contrainte d'unicité du nom : deux
     * créations concurrentes portant le même nom. Le refus est donc
     * « nom déjà pris », jamais une erreur technique.
     */
    if (error.code === "P2002") {
      return "register-name-taken";
    }
  }

  return "unknown";
}

/**
 * Crée une **caisse** — `FCT-206`, `FCT-209`, `R11`.
 *
 * ## Ce que fait l'opération
 *
 * 1. le nom est **trimé** et ne peut pas être vide (`register-name-required`) ;
 * 2. l'unicité du nom est vérifiée **dans la transaction**
 *    (`register-name-taken`) ;
 * 3. la caisse est créée **active** (`isActive = true`) et **fermée**
 *    (`isOpen = false`) : une caisse neuve n'a pas de shift ouvert ;
 * 4. la création est **tracée** (`REGISTER_CREATED`), dans la **même**
 *    transaction (`SEC-01`).
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Nom de la caisse.
 * @returns Le résultat de l'opération.
 */
export async function createRegister(
  actor: CashActor,
  input: { readonly name: string },
): Promise<RegisterActionResult> {
  const guard = checkRegisterName(input.name);

  if (!guard.ok) {
    return { ok: false, code: guard.code, registerId: null };
  }

  const name = input.name.trim();

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        /*
         * Unicité vérifiée **dans** la transaction : le contrôle reposant sur
         * l'index unique du schéma, une création concurrente portant le même
         * nom est refusée par la base (`P2002`) ou par la relecture ci-dessous
         * (`R11`).
         */
        const existing = await tx.register.findUnique({
          where: { name },
          select: { id: true },
        });

        if (existing !== null) {
          throw new RegisterOperationError("register-name-taken");
        }

        const register = await tx.register.create({
          data: { name, isOpen: false, isActive: true },
          select: { id: true, name: true },
        });

        await appendRegisterAuditEntry(
          tx,
          actor.id,
          REGISTER_AUDIT_ACTIONS.REGISTER_CREATED,
          {
            registerId: register.id,
            registerName: register.name,
            actorId: actor.id,
          },
        );

        return register;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return { ok: true, code: null, registerId: created.id };
  } catch (error) {
    return { ok: false, code: mapRegisterError(error), registerId: null };
  }
}

/**
 * Renomme une **caisse** — `FCT-206`, `FCT-209`, `R11`.
 *
 * Le nom d'une caisse est une **donnée affichée** : une faute de frappe se
 * corrige, mais la trace conserve **l'ancien nom** (`REGISTER_RENAMED`), et
 * l'historique des shifts reste lisible.
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Caisse visée et nouveau nom.
 * @returns Le résultat de l'opération.
 */
export async function renameRegister(
  actor: CashActor,
  input: { readonly registerId: string; readonly name: string },
): Promise<RegisterActionResult> {
  const guard = checkRegisterName(input.name);

  if (!guard.ok) {
    return { ok: false, code: guard.code, registerId: null };
  }

  const name = input.name.trim();

  try {
    const renamed = await prisma.$transaction(
      async (tx) => {
        const register = await tx.register.findUnique({
          where: { id: input.registerId },
          select: { id: true, name: true },
        });

        if (register === null) {
          throw new RegisterOperationError("register-not-found");
        }

        /*
         * L'unicité est vérifiée **hors de la caisse elle-même** : garder
         * son propre nom n'est pas une collision (`R11`).
         */
        const clash = await tx.register.findUnique({
          where: { name },
          select: { id: true },
        });

        if (clash !== null && clash.id !== register.id) {
          throw new RegisterOperationError("register-name-taken");
        }

        const updated = await tx.register.update({
          where: { id: register.id },
          data: { name },
          select: { id: true, name: true },
        });

        await appendRegisterAuditEntry(
          tx,
          actor.id,
          REGISTER_AUDIT_ACTIONS.REGISTER_RENAMED,
          {
            registerId: updated.id,
            registerName: updated.name,
            previousName: register.name,
            actorId: actor.id,
          },
        );

        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return { ok: true, code: null, registerId: renamed.id };
  } catch (error) {
    return { ok: false, code: mapRegisterError(error), registerId: null };
  }
}

/**
 * **Désactive** une caisse — `FCT-207`, `FCT-208`, `FCT-209`.
 *
 * ## Ce que refuse l'opération
 *
 * - une caisse **inexistante** (`register-not-found`) ;
 * - une caisse **déjà désactivée** (`register-state-unchanged`) ;
 * - une caisse portant un **shift ouvert** (`register-has-open-shift`) ;
 * - une désactivation **sans motif** (`reason-required`).
 *
 * ## Ce que fait l'opération
 *
 * La caisse est marquée **inactive** : elle disparaît du sélecteur de caisse
 * de l'écran d'ouverture, mais elle **reste visible** dans l'historique des
 * shifts et dans le Rapport Z (`R5`, `FCT-207`).
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Caisse visée et motif de la désactivation.
 * @returns Le résultat de l'opération.
 */
export async function deactivateRegister(
  actor: CashActor,
  input: { readonly registerId: string; readonly reason: string },
): Promise<RegisterActionResult> {
  const reasonGuard = checkRegisterReason(input.reason);

  if (!reasonGuard.ok) {
    return { ok: false, code: reasonGuard.code, registerId: null };
  }

  const reason = input.reason.trim();

  try {
    const deactivated = await prisma.$transaction(
      async (tx) => {
        const register = await tx.register.findUnique({
          where: { id: input.registerId },
          select: { id: true, name: true, isActive: true },
        });

        if (register === null) {
          throw new RegisterOperationError("register-not-found");
        }

        const openShift = await tx.shift.findFirst({
          where: { registerId: register.id, closedAt: null },
          select: { id: true },
        });

        const guard = checkRegisterDeactivation({
          isActive: register.isActive,
          hasOpenShift: openShift !== null,
        });

        if (!guard.ok) {
          throw new RegisterOperationError(guard.code);
        }

        const updated = await tx.register.update({
          where: { id: register.id },
          data: { isActive: false },
          select: { id: true, name: true },
        });

        await appendRegisterAuditEntry(
          tx,
          actor.id,
          REGISTER_AUDIT_ACTIONS.REGISTER_DEACTIVATED,
          {
            registerId: updated.id,
            registerName: updated.name,
            reason,
            actorId: actor.id,
          },
        );

        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return { ok: true, code: null, registerId: deactivated.id };
  } catch (error) {
    return { ok: false, code: mapRegisterError(error), registerId: null };
  }
}

/**
 * **Réactive** une caisse — `FCT-207`, `FCT-209`.
 *
 * La réactivation est **tracée** comme la désactivation : l'historique du
 * référentiel des caisses retrace alors la totalité de sa vie (`SEC-01`,
 * `R6`).
 *
 * @param actor Auteur de l'opération (résolu depuis la session).
 * @param input Caisse visée.
 * @returns Le résultat de l'opération.
 */
export async function reactivateRegister(
  actor: CashActor,
  input: { readonly registerId: string },
): Promise<RegisterActionResult> {
  try {
    const reactivated = await prisma.$transaction(
      async (tx) => {
        const register = await tx.register.findUnique({
          where: { id: input.registerId },
          select: { id: true, name: true, isActive: true },
        });

        if (register === null) {
          throw new RegisterOperationError("register-not-found");
        }

        const guard = checkRegisterActivation({ isActive: register.isActive });

        if (!guard.ok) {
          throw new RegisterOperationError(guard.code);
        }

        const updated = await tx.register.update({
          where: { id: register.id },
          data: { isActive: true },
          select: { id: true, name: true },
        });

        await appendRegisterAuditEntry(
          tx,
          actor.id,
          REGISTER_AUDIT_ACTIONS.REGISTER_REACTIVATED,
          {
            registerId: updated.id,
            registerName: updated.name,
            actorId: actor.id,
          },
        );

        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return { ok: true, code: null, registerId: reactivated.id };
  } catch (error) {
    return { ok: false, code: mapRegisterError(error), registerId: null };
  }
}
