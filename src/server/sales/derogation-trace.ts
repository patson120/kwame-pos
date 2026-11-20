import { prisma } from "@/lib/db";
import { TICKET_AUDIT_ACTIONS } from "@/lib/pos-ticket";

/**
 * Lecture des **traces de dérogation** « prix détail autorisé » — `RG-008`,
 * `SEC-01`, `CDC v2.13`.
 *
 * ## Pourquoi une lecture dédiée
 *
 * L'amendement `CDC v2.13` fige, dans `SaleItem.detailPriceAuthorized`, le
 * **fait** qu'une ligne a été dérogée. Le **responsable** qui a validé la
 * dérogation, et le **motif** signé qu'il a saisi, ne sont, eux, consignés
 * que dans le journal d'audit — `AuditLog` est **append-only** (`SEC-01`).
 *
 * La ligne est donc **reconstituée** à partir de deux sources :
 *
 * - `SaleItem.detailPriceAuthorized` — le **fait** figé ;
 * - `AuditLog` (`LINE_DETAIL_PRICE_AUTHORIZED`) — le **qui** et le **pourquoi**.
 *
 * ## Ce que ce module ne fait pas
 *
 * Il ne **modifie** rien : la lecture est seule, et le journal d'audit n'est
 * jamais modifié ni supprimé (`SEC-01`).
 */

/**
 * Trace d'une dérogation « prix détail autorisé » — `RG-008`.
 */
export interface DerogationTrace {
  /** Nom du **responsable** qui a validé la dérogation. */
  readonly managerName: string;
  /** Motif **signé** de la validation (`E1`). */
  readonly reason: string;
  /** Quantité autorisée, en **milli-unités entières** (`AD-19`). */
  readonly quantityMilli: number;
}

/**
 * Traces de dérogation, indexées par ticket puis par produit.
 *
 * La clé extérieure est l'identifiant du ticket (`Sale.id`), l'intérieure
 * l'identifiant du produit : une ligne dérogée est ainsi restituée avec son
 * responsable et son motif.
 */
export type DerogationTraceIndex = ReadonlyMap<
  string,
  ReadonlyMap<string, DerogationTrace>
>;

/**
 * Analyse une entrée de journal et en extrait la trace de dérogation.
 *
 * L'entrée est un **JSON** produit par la liste blanche du module tickets
 * (`buildTicketAuditDetails`) : elle ne peut donc pas contenir de donnée
 * sensible. Une entrée illisible est **ignorée** : elle ne doit jamais faire
 * échouer une lecture.
 *
 * @param details Contenu textuel de l'entrée de journal.
 * @returns La trace, ou `null` si l'entrée n'est pas une trace exploitable.
 */
function parseDerogationTrace(details: string): {
  readonly ticketId: string;
  readonly productId: string;
  readonly trace: DerogationTrace;
} | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(details);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const ticketId = record["ticketId"];
  const productId = record["productId"];
  const managerName = record["managerName"];
  const reason = record["reason"];
  const quantity = record["quantity"];

  if (
    typeof ticketId !== "string" ||
    ticketId.length === 0 ||
    typeof productId !== "string" ||
    productId.length === 0 ||
    typeof managerName !== "string" ||
    managerName.length === 0 ||
    typeof reason !== "string" ||
    reason.length === 0 ||
    typeof quantity !== "string"
  ) {
    return null;
  }

  const quantityNumber = Number(quantity);

  if (!Number.isFinite(quantityNumber) || quantityNumber <= 0) {
    return null;
  }

  return {
    ticketId,
    productId,
    trace: {
      managerName,
      reason,
      quantityMilli: Math.round(quantityNumber * 1000),
    },
  };
}

/**
 * Lit les **traces de dérogation** des tickets indiqués — `RG-008`.
 *
 * ## La lecture est **bornée** aux tickets demandés
 *
 * Seules les entrées `LINE_DETAIL_PRICE_AUTHORIZED` **concernant** les tickets
 * demandés sont lues : le journal d'audit reste donc hors de portée d'un
 * ticket foreign.
 *
 * ## La trace la plus **récente** l'emporte
 *
 * Un ticket réécrit (reprise puis nouvelle suspension) porte plusieurs
 * traces pour la même ligne : c'est la **plus récente** qui fait foi, car
 * elle décrit l'état courant de la ligne.
 *
 * @param saleIds Identifiants des tickets concernés.
 * @returns Les traces, indexées par ticket puis par produit.
 */
export async function readDerogationTraces(
  saleIds: readonly string[],
): Promise<DerogationTraceIndex> {
  const index = new Map<string, Map<string, DerogationTrace>>();

  if (saleIds.length === 0) {
    return index;
  }

  const entries = await prisma.auditLog.findMany({
    where: {
      action: TICKET_AUDIT_ACTIONS.LINE_DETAIL_PRICE_AUTHORIZED,
      OR: saleIds.map((saleId) => ({ details: { contains: saleId } })),
    },
    orderBy: { createdAt: "asc" },
    select: { details: true },
  });

  for (const entry of entries) {
    const parsed = parseDerogationTrace(entry.details);

    if (parsed === null) {
      continue;
    }

    /*
     * L'appartenance au ticket demandé est **vérifiée** sur l'identifiant
     * lui-même : la recherche par fragment de texte ne suffit pas.
     */
    if (!saleIds.includes(parsed.ticketId)) {
      continue;
    }

    const forTicket = index.get(parsed.ticketId) ?? new Map<string, DerogationTrace>();

    forTicket.set(parsed.productId, parsed.trace);
    index.set(parsed.ticketId, forTicket);
  }

  return index;
}
