import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { addDaysToCivilDate } from "@/lib/customers-debts";
import { civilDateToInstant } from "@/lib/analytics-periods";
import { paginateAuditJournal } from "@/lib/audit-query";
import {
  AUDIT_PAGE_SIZE,
  type AuditEntryView,
  type AuditFilters,
  type AuditPage,
  type AuditUserOption,
} from "@/lib/audit-types";

/**
 * Service de **lecture** du journal d'audit — `FCT-805`, `SEC-01`, `SEC-04`,
 * `RG-029`, décisions `D4`, `D5`, `D6` et `D7` de l'architecte (sous-lot
 * `P4.4`).
 *
 * ## Le journal est **en lecture seule** (`D5`)
 *
 * Ce module n'expose **aucune écriture** : ni Server Action d'écriture, ni
 * `update`, ni `delete`, ni `upsert` sur `AuditLog`. Le journal d'audit est
 * **append-only** (`SEC-01`) : une consultation ne peut ni le modifier ni le
 * supprimer. Un test le prouve (`src/lib/__tests__/p44-service.test.ts`).
 *
 * ## Les filtres sont **appliqués côté serveur** (`D6`)
 *
 * Les trois filtres — **utilisateur**, **action**, **période** — sont
 * cumulables et traduits en une clause `where` : la base ne renvoie que la
 * **page** demandée, jamais la liste complète.
 *
 * ## L'**utilisateur** se lit par la **relation** (`D6`)
 *
 * Le filtre porte sur l'**identifiant** (`AuditLog.userId`) ; le nom
 * affiché est lu par la **relation** `user` — jamais par un champ stocké
 * dans le journal.
 *
 * ## L'**action** se filtre sur sa **valeur exacte** (`D6`)
 *
 * `AuditLog.action` est une chaîne libre : le filtre compare la valeur
 * **exacte**, sansinterpretation ni recherche partielle.
 */

/**
 * Construit la clause `where` correspondant aux filtres — `D6`.
 *
 * Les bornes de période sont **civiles** et **inclusives** : la borne de fin
 * couvre l'instant entier de la journée (`[00 h 00, 24 h 00[` heure
 * camerounaise).
 *
 * @param filters Filtres actifs.
 * @returns La clause de filtrage.
 */
function buildAuditWhere(filters: AuditFilters): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};

  if (filters.userId !== null && filters.userId.length > 0) {
    where.userId = filters.userId;
  }

  if ( filters.action !== null && filters.action.length > 0) {
    where.action = filters.action;
  }

  if (filters.from !== null || filters.to !== null) {
    const createdAt: Prisma.DateTimeFilter = {};

    if (filters.from !== null) {
      createdAt.gte = civilDateToInstant(filters.from);
    }

    if (filters.to !== null) {
      createdAt.lt = civilDateToInstant(addDaysToCivilDate(filters.to, 1));
    }

    where.createdAt = createdAt;
  }

  return where;
}

/**
 * Lit une **page** du journal d'audit — `FCT-805`, `D6`, `D7`.
 *
 * @param params Filtres actifs et page demandée.
 * @returns La page du journal.
 */
export async function listAuditEntries(params: {
  /** Filtres actifs (`D6`). */
  readonly filters: AuditFilters;
  /** Page demandée (1-based). */
  readonly page: number;
  /** Taille de page (20 par défaut — `D7`). */
  readonly pageSize?: number;
}): Promise<AuditPage> {
  const where = buildAuditWhere(params.filters);
  const pageSize = params.pageSize ?? AUDIT_PAGE_SIZE;

  const total = await prisma.auditLog.count({ where });
  const bounds = paginateAuditJournal(total, params.page, pageSize);

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: bounds.offset,
    take: bounds.limit,
    select: {
      id: true,
      action: true,
      details: true,
      createdAt: true,
      userId: true,
      user: { select: { name: true } },
    },
  });

  const items: AuditEntryView[] = rows.map((row) => ({
    id: row.id,
    action: row.action,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
    userId: row.userId,
    userName: row.user.name,
  }));

  return {
    items,
    total,
    page: bounds.page,
    pageSize: bounds.limit,
    pageCount: bounds.pageCount,
  };
}

/**
 * Nombre maximal d'entités exportées — garde-fou mémoire.
 *
 * Un rapport CSV est chargé **en mémoire** (il est ensuite téléchargé par le
 * client) : la lecture est donc bornée. La borne est très largement
 * supérieure au volume d'un journal de boutique sur une semaine.
 */
export const AUDIT_EXPORT_LIMIT = 10_000;

/**
 * Liste les entrées du journal **pour l'export** — `D9`.
 *
 * ## L'export porte le **journal filtré complet**
 *
 * Et non la seule page affichée : le fichier téléchargé doit contenir
 * **tout** ce que les filtres actifs désignent, sinon l'export serait
 * trompeur.
 *
 * @param params Filtres actifs et borne de lecture.
 * @returns Les entrées correspondantes aux filtres.
 */
export async function listAuditEntriesForExport(params: {
  /** Filtres actifs (`D6`). */
  readonly filters: AuditFilters;
  /** Borne de lecture (10 000 par défaut). */
  readonly limit?: number;
}): Promise<AuditEntryView[]> {
  const where = buildAuditWhere(params.filters);
  const limit = Math.max(1, Math.trunc(params.limit ?? AUDIT_EXPORT_LIMIT));

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      action: true,
      details: true,
      createdAt: true,
      userId: true,
      user: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
    userId: row.userId,
    userName: row.user.name,
  }));
}

/**
 * Liste les **utilisateurs** proposés par le filtre « utilisateur » — `D6`.
 *
 * La liste est **complète** (et non paginée) : c'est une liste de choix,
 * pas un registre.
 *
 * @returns Les utilisateurs, triés par nom.
 */
export async function listAuditUserOptions(): Promise<AuditUserOption[]> {
  const users = await prisma.user.findMany({
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return users.map((user) => ({ id: user.id, name: user.name }));
}

/**
 * Liste les **actions** proposées par le filtre « action » — `D6`.
 *
 * Les actions **présentes** dans le journal sont listées : le vocabulaire
 * est **ouvert** (CDC v2.12), et une action jamais écrite n'a pas à être
 * proposée.
 *
 * @returns Les actions, triées.
 */
export async function listAuditActionOptions(): Promise<string[]> {
  const rows = await prisma.auditLog.findMany({
    select: { action: true },
    distinct: ["action"],
    orderBy: { action: "asc" },
  });

  return rows.map((row) => row.action);
}
