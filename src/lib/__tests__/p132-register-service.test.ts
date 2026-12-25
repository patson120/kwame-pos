import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import type { CashActor } from "@/server/cash/actor";
import * as registerService from "@/server/cash/register-service";
import {
  createRegister,
  deactivateRegister,
  reactivateRegister,
  renameRegister,
} from "@/server/cash/register-service";
import { listActiveRegisters, listRegisters } from "@/server/cash/shifts";
import { openShift } from "@/server/cash/shift-service";

/**
 * Preuve du **domaine des caisses** — sous-lot `P13.2` (`FCT-206`,
 * `FCT-207`, `FCT-208`, `FCT-209`, `SEC-01`, `NFR-03`, `AD-11`).
 *
 * Le test s'exécute contre la base PostgreSQL locale amorcée par le seed du
 * §14 du CDC. Les caisses créées par cette preuve portent des **identifiants
 * dédiés** : nul autre test ne les utilise, et elles sont **supprimées** en
 * fin de preuve (la suppression est ici un nettoyage de fixture : le code
 * applicatif, lui, ne supprime **jamais** une caisse).
 *
 * ## Ce qui est prouvé, et comment
 *
 * | Cas | Preuve |
 * | :--- | :--- |
 * | création | caisse **active** et **fermée**, trace `REGISTER_CREATED` |
 * | unicité du nom | nom déjà pris ⇒ `register-name-taken` |
 * | nom vide | ⇒ `register-name-required` |
 * | atomicité | un refus ne laisse **ni** caisse **ni** trace |
 * | renommage | trace `REGISTER_RENAMED` portant l'**ancien** nom |
 * | désactivation | **motif obligatoire**, shift ouvert **refusé**, trace motivée |
 * | visibilité | la caisse désactivée **reste** dans `listRegisters()` et **disparaît** de `listActiveRegisters()` |
 * | réactivation | trace `REGISTER_REACTIVATED`, refus si déjà active |
 * | aucune suppression | le module de service n'exporte **aucune** suppression |
 * | garde-fou serveur | l'ouverture d'un shift sur une caisse désactivée est refusée `register-disabled` |
 * | poste mobile | l'ouverture d'un **second** shift pour le même caissier est refusée `cashier-shift-already-open` — l'état de la caisse reste prioritaire |
 */

/** Suffixe unique de la preuve : les noms de caisse sont uniques en base. */
const RUN = Date.now().toString(36);

/** Nom de la première caisse de la preuve. */
const NAME_A = `Caisse de preuve P13.2 A ${RUN}`;

/** Nom de la deuxième caisse de la preuve. */
const NAME_B = `Caisse de preuve P13.2 B ${RUN}`;

/** Nom de la troisième caisse de la preuve (poste mobile). */
const NAME_C = `Caisse de preuve P13.2 C ${RUN}`;

/** Nom renommé de la première caisse. */
const NAME_A_RENAMED = `Caisse de preuve P13.2 A renommee ${RUN}`;

/** Motif de désactivation de la preuve. */
const REASON = "Caisse de demonstration retiree du poste";

/** Racine du dépôt. */
const ROOT = resolve(import.meta.dirname, "../../../");

/**
 * Lit un fichier du code livré.
 *
 * @param relativePath Chemin relatif à la racine du dépôt.
 * @returns Le contenu du fichier.
 */
function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

/** Auteur des opérations de la preuve — l'`ADMIN` du seed. */
let actor: CashActor;

/** Identifiant de la première caisse de la preuve. */
let registerAId = "";

/** Identifiant de la deuxième caisse de la preuve. */
let registerBId = "";

/** Nombre de traces `REGISTER_CREATED` attendu à un instant donné. */
let createdTraceCount = 0;

describe("domaine des caisses — référentiel (P13.2)", () => {
  beforeAll(async () => {
    const admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, name: true },
    });

    if (admin === null) {
      throw new Error("ADMIN du seed introuvable");
    }

    actor = {
      id: admin.id,
      name: admin.name,
      capabilities: ["cashRegisters", "cashClose"],
    };

    const created = await createRegister(actor, { name: NAME_A });

    if (!created.ok) {
      throw new Error("création de la caisse de preuve impossible");
    }

    registerAId = created.registerId;

    const second = await createRegister(actor, { name: NAME_B });

    if (!second.ok) {
      throw new Error("création de la deuxième caisse de preuve impossible");
    }

    registerBId = second.registerId;

    createdTraceCount = await prisma.auditLog.count({
      where: { action: "REGISTER_CREATED" },
    });
  });

  afterAll(async () => {
    const registerIds = [registerAId, registerBId].filter((id) => id !== "");

    await prisma.auditLog.deleteMany({
      where: { details: { contains: registerIds[0] ?? "" } },
    });

    if (registerIds[1] !== undefined) {
      await prisma.auditLog.deleteMany({
        where: { details: { contains: registerIds[1] } },
      });
    }

    await prisma.shift.deleteMany({ where: { registerId: { in: registerIds } } });
    await prisma.register.deleteMany({ where: { id: { in: registerIds } } });
    await prisma.$disconnect();
  });

  it("(a) crée une caisse active et fermée, et la trace (FCT-206, SEC-01)", async () => {
    const register = await prisma.register.findUnique({
      where: { id: registerAId },
      select: { name: true, isActive: true, isOpen: true },
    });

    expect(register?.name).toBe(NAME_A);
    // Une caisse neuve est **active** et **fermée** : elle n'a pas de shift.
    expect(register?.isActive).toBe(true);
    expect(register?.isOpen).toBe(false);

    const traces = await prisma.auditLog.findMany({
      where: { action: "REGISTER_CREATED", details: { contains: registerAId } },
      select: { userId: true, details: true },
    });

    expect(traces.length).toBe(1);
    expect(traces[0]?.userId).toBe(actor.id);
    expect(traces[0]?.details).toContain(`"registerName":"${NAME_A}"`);
  });

  it("(b) refuse un nom vide, sans créer ni caisse ni trace", async () => {
    const result = await createRegister(actor, { name: "   " });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("register-name-required");

    // Atomicité : aucun refus ne laisse de caisse, ni de trace.
    expect(
      await prisma.register.count({ where: { name: "   " } }),
    ).toBe(0);
    expect(
      await prisma.auditLog.count({ where: { action: "REGISTER_CREATED" } }),
    ).toBe(createdTraceCount);
  });

  it("(c) refuse un nom déjà pris : unicité vérifiée en transaction", async () => {
    const result = await createRegister(actor, { name: NAME_A });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("register-name-taken");

    // Une seule caisse porte ce nom, et aucune trace n'a été ajoutée.
    expect(await prisma.register.count({ where: { name: NAME_A } })).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: "REGISTER_CREATED" } }),
    ).toBe(createdTraceCount);
  });

  it("(d) renomme une caisse et trace l'ancien nom (FCT-209)", async () => {
    const result = await renameRegister(actor, {
      registerId: registerAId,
      name: NAME_A_RENAMED,
    });

    expect(result.ok).toBe(true);

    const register = await prisma.register.findUnique({
      where: { id: registerAId },
      select: { name: true },
    });

    expect(register?.name).toBe(NAME_A_RENAMED);

    const traces = await prisma.auditLog.findMany({
      where: { action: "REGISTER_RENAMED", details: { contains: registerAId } },
      select: { details: true },
    });

    expect(traces.length).toBe(1);
    expect(traces[0]?.details).toContain(`"previousName":"${NAME_A}"`);
    expect(traces[0]?.details).toContain(`"registerName":"${NAME_A_RENAMED}"`);
  });

  it("(e) refuse un renommage vers un nom déjà pris, ou un nom vide", async () => {
    const taken = await renameRegister(actor, {
      registerId: registerAId,
      name: NAME_B,
    });

    expect(taken.ok).toBe(false);

    if (!taken.ok) {
      expect(taken.code).toBe("register-name-taken");
    }

    const empty = await renameRegister(actor, {
      registerId: registerAId,
      name: "  ",
    });

    expect(empty.ok).toBe(false);

    if (!empty.ok) {
      expect(empty.code).toBe("register-name-required");
    }

    const unknown = await renameRegister(actor, {
      registerId: "caisse-inexistante-p13-2",
      name: "Caisse de preuve P13.2 C",
    });

    expect(unknown.ok).toBe(false);

    if (!unknown.ok) {
      expect(unknown.code).toBe("register-not-found");
    }

    // Aucun de ces refus n'a modifié le nom, ni écrit de trace.
    const register = await prisma.register.findUnique({
      where: { id: registerAId },
      select: { name: true },
    });

    expect(register?.name).toBe(NAME_A_RENAMED);
    expect(
      await prisma.auditLog.count({
        where: { action: "REGISTER_RENAMED", details: { contains: registerAId } },
      }),
    ).toBe(1);
  });

  it("(f) désactive une caisse : motif obligatoire, trace motivée (FCT-208)", async () => {
    const withoutReason = await deactivateRegister(actor, {
      registerId: registerBId,
      reason: "   ",
    });

    expect(withoutReason.ok).toBe(false);

    if (!withoutReason.ok) {
      expect(withoutReason.code).toBe("reason-required");
    }

    // Le refus n'a rien changé : la caisse est toujours active, sans trace.
    const untouched = await prisma.register.findUnique({
      where: { id: registerBId },
      select: { isActive: true },
    });

    expect(untouched?.isActive).toBe(true);
    expect(
      await prisma.auditLog.count({
        where: {
          action: "REGISTER_DEACTIVATED",
          details: { contains: registerBId },
        },
      }),
    ).toBe(0);

    const result = await deactivateRegister(actor, {
      registerId: registerBId,
      reason: REASON,
    });

    expect(result.ok).toBe(true);

    const register = await prisma.register.findUnique({
      where: { id: registerBId },
      select: { isActive: true },
    });

    expect(register?.isActive).toBe(false);

    const traces = await prisma.auditLog.findMany({
      where: {
        action: "REGISTER_DEACTIVATED",
        details: { contains: registerBId },
      },
      select: { details: true },
    });

    expect(traces.length).toBe(1);
    expect(traces[0]?.details).toContain(`"reason":"${REASON}"`);
  });

  it("(g) la caisse désactivée reste visible, mais quitte le sélecteur (FCT-207)", async () => {
    const all = await listRegisters();
    const active = await listActiveRegisters();

    // L'historique conserve **toutes** les caisses : une caisse qui a servi
    // ne disparaît jamais.
    const listed = all.find((register) => register.id === registerBId);

    expect(listed).toBeDefined();
    expect(listed?.isActive).toBe(false);

    // Le sélecteur d'ouverture, lui, ne propose que les caisses actives.
    expect(active.some((register) => register.id === registerBId)).toBe(false);
    expect(active.some((register) => register.id === registerAId)).toBe(true);
  });

  it("(h) refuse une désactivation déjà effectuée, sans nouvelle trace", async () => {
    const result = await deactivateRegister(actor, {
      registerId: registerBId,
      reason: REASON,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("register-state-unchanged");
    }

    expect(
      await prisma.auditLog.count({
        where: {
          action: "REGISTER_DEACTIVATED",
          details: { contains: registerBId },
        },
      }),
    ).toBe(1);
  });

  it("(i) refuse la désactivation d'une caisse portant un shift ouvert", async () => {
    const opened = await openShift(actor, {
      registerId: registerAId,
      startingCash: "10000.00",
    });

    expect(opened.ok).toBe(true);

    const result = await deactivateRegister(actor, {
      registerId: registerAId,
      reason: REASON,
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("register-has-open-shift");
    }

    // Atomicité : la caisse reste active, et aucune trace n'a été écrite.
    const register = await prisma.register.findUnique({
      where: { id: registerAId },
      select: { isActive: true },
    });

    expect(register?.isActive).toBe(true);
    expect(
      await prisma.auditLog.count({
        where: {
          action: "REGISTER_DEACTIVATED",
          details: { contains: registerAId },
        },
      }),
    ).toBe(0);
  });

  it("(j) réactive une caisse, et refuse une réactivation superflue", async () => {
    const result = await reactivateRegister(actor, { registerId: registerBId });

    expect(result.ok).toBe(true);

    const register = await prisma.register.findUnique({
      where: { id: registerBId },
      select: { isActive: true },
    });

    expect(register?.isActive).toBe(true);

    const traces = await prisma.auditLog.findMany({
      where: {
        action: "REGISTER_REACTIVATED",
        details: { contains: registerBId },
      },
      select: { details: true },
    });

    expect(traces.length).toBe(1);
    expect(traces[0]?.details).toContain(`"registerId":"${registerBId}"`);

    const again = await reactivateRegister(actor, { registerId: registerBId });

    expect(again.ok).toBe(false);

    if (!again.ok) {
      expect(again.code).toBe("register-state-unchanged");
    }

    expect(
      await prisma.auditLog.count({
        where: {
          action: "REGISTER_REACTIVATED",
          details: { contains: registerBId },
        },
      }),
    ).toBe(1);
  });

  it("(k) refuse l'ouverture d'un shift sur une caisse désactivée (FCT-208)", async () => {
    const deactivated = await deactivateRegister(actor, {
      registerId: registerBId,
      reason: REASON,
    });

    expect(deactivated.ok).toBe(true);

    /*
     * Le caissier de la preuve porte **déjà** un shift ouvert (cas (i)) :
     * l'ordre des refus est donc réellement exercé — l'état de la caisse
     * prime sur l'état du caissier, et `register-disabled` l'emporte sur
     * `cashier-shift-already-open`.
     */
    const ownShift = await prisma.shift.findFirst({
      where: { cashierId: actor.id, closedAt: null },
      select: { id: true },
    });

    expect(ownShift).not.toBeNull();

    const result = await openShift(actor, {
      registerId: registerBId,
      startingCash: "10000.00",
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.code).toBe("register-disabled");
    }

    // La transaction d'ouverture n'a créé **aucun** shift.
    expect(
      await prisma.shift.count({ where: { registerId: registerBId } }),
    ).toBe(0);
  });

  it("(l) n'expose aucune suppression de caisse (FCT-207)", () => {
    const exported = Object.keys(registerService);

    expect(
      exported.filter((name) => /delete|remove|supprim|drop/i.test(name)),
    ).toEqual([]);

    const source = readSource("src/server/cash/register-service.ts");

    // Aucune suppression, sur `Register` ni sur quoi que ce soit : le
    // service ne comporte **aucun** appel `delete` / `deleteMany`.
    expect(source).not.toMatch(/\.\s*delete(Many)?\s*\(/);
    expect(source).not.toMatch(/\.\s*updateMany\s*\(/);
  });

  it("(m) refuse un second shift pour le même caissier (poste mobile)", async () => {
    /*
     * Le caissier de la preuve porte **déjà** un shift ouvert sur la
     * première caisse (cas (i)) : il n'en ouvre pas un second sur une autre
     * caisse active. « Basculer de caisse » consiste à **clôturer** le shift
     * courant, puis à en ouvrir un autre.
     */
    const ownShift = await prisma.shift.findFirst({
      where: { cashierId: actor.id, closedAt: null },
      select: { id: true, registerId: true },
    });

    expect(ownShift).not.toBeNull();
    expect(ownShift?.registerId).toBe(registerAId);

    const third = await createRegister(actor, { name: NAME_C });

    expect(third.ok).toBe(true);

    if (!third.ok) {
      throw new Error("création de la troisième caisse impossible");
    }

    const thirdId = third.registerId;

    try {
      const result = await openShift(actor, {
        registerId: thirdId,
        startingCash: "10000.00",
      });

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.code).toBe("cashier-shift-already-open");
      }

      // Atomicité : **aucun** shift n'a été créé sur la troisième caisse.
      expect(
        await prisma.shift.count({ where: { registerId: thirdId } }),
      ).toBe(0);

      // La caisse n'a pas été marquée ouverte.
      const register = await prisma.register.findUnique({
        where: { id: thirdId },
        select: { isOpen: true },
      });

      expect(register?.isOpen).toBe(false);

      // Le refus n'a écrit **aucune** trace d'ouverture.
      const traces = await prisma.auditLog.findMany({
        where: { action: "SHIFT_OPEN", details: { contains: thirdId } },
        select: { id: true },
      });

      expect(traces).toHaveLength(0);
    } finally {
      await prisma.auditLog.deleteMany({
        where: { details: { contains: thirdId } },
      });
      await prisma.shift.deleteMany({ where: { registerId: thirdId } });
      await prisma.register.deleteMany({ where: { id: thirdId } });
    }
  });
});
