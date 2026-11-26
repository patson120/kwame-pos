import { prisma } from "@/lib/db";
import { OFFLINE_SALE_AUDIT_ACTIONS } from "@/server/sales/sale-audit";

/**
 * Lecture des **anomalies de synchronisation hors-ligne** — `FCT-903`, `D5`.
 *
 * ## Pourquoi cette lecture est **dans le dépôt `offline`**
 *
 * Le tableau de bord analytics est **purement lecteur** (`P4.3`) : il ne
 * reçoit que des données agrégées. La lecture des traces de synchronisation
 * n'a donc rien à y faire — elle vit ici, et le tableau de bord ne fait
 * qu'afficher le **badge** (aucune nouvelle carte, aucune nouvelle requête
 * dans le composant).
 *
 * ## La source est le **journal d'audit** (`SEC-01`)
 *
 * Les traces `OFFLINE_SALE_PARTIAL` sont **append-only** : elles sont donc
 * la preuve permanente des écarts constatés, et la seule source nécessaire.
 */

/**
 * Anomalie de synchronisation hors-ligne — `FCT-903`, `D5`.
 */
export interface OfflineSyncAnomaly {
  /** Numéro de reçu de la vente concernée. */
  readonly invoiceNo: string;
  /** Identifiant local de la vente hors-ligne (`D2`). */
  readonly localId: string;
  /** Montant **encaissé hors-ligne** — chaîne décimale exacte. */
  readonly tenderedAmount: string;
  /** Montant **réellement enregistré** — chaîne décimale exacte. */
  readonly recordedAmount: string;
  /** **Écart** — chaîne décimale exacte. */
  readonly differenceAmount: string;
  /** Nombre de lignes **refusées**. */
  readonly refusedLineCount: number;
  /** Instant de la vente hors-ligne (ISO 8601). */
  readonly occurredAt: string;
}

/**
 * Nombre maximal d'anomalies **remontées** au tableau de bord.
 *
 * Le badge porte un **compte** : la liste complète reste dans le journal
 * d'audit, qui est la source de vérité (`SEC-01`).
 */
export const OFFLINE_SYNC_ANOMALY_LIMIT = 20;

/**
 * Lit les **anomalies** de synchronisation hors-ligne — `FCT-903`, `D5`.
 *
 * @returns Les anomalies, de la plus récente à la plus ancienne.
 */
export async function readOfflineSyncAnomalies(): Promise<
  readonly OfflineSyncAnomaly[]
> {
  const entries = await prisma.auditLog.findMany({
    where: { action: OFFLINE_SALE_AUDIT_ACTIONS.PARTIAL },
    orderBy: { createdAt: "desc" },
    take: OFFLINE_SYNC_ANOMALY_LIMIT,
    select: { details: true, createdAt: true },
  });

  const anomalies: OfflineSyncAnomaly[] = [];

  for (const entry of entries) {
    const anomaly = parseOfflineSyncAnomaly(entry.details, entry.createdAt);

    if (anomaly !== null) {
      anomalies.push(anomaly);
    }
  }

  return anomalies;
}

/**
 * Extrait une anomalie d'une trace d'audit — `FCT-903`, `D5`.
 *
 * ## La trace est **append-only** et **filtrée**
 *
 * Une trace illisible est **ignorée** : elle ne doit ni faire échouer la
 * lecture du tableau de bord, ni produire un chiffre faux.
 *
 * @param details Contenu textuel de la trace.
 * @param createdAt Instant d'écriture de la trace.
 * @returns L'anomalie, ou `null` si la trace est illisible.
 */
function parseOfflineSyncAnomaly(
  details: string,
  createdAt: Date,
): OfflineSyncAnomaly | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(details) as unknown;
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const record = parsed as Record<string, unknown>;

  const invoiceNo = record["invoiceNo"];
  const localId = record["localId"];
  const tenderedAmount = record["tenderedAmount"];
  const recordedAmount = record["recordedAmount"];
  const differenceAmount = record["differenceAmount"];
  const refusedLines = record["refusedLines"];
  const occurredAt = record["occurredAt"];

  if (
    typeof invoiceNo !== "string" ||
    typeof localId !== "string" ||
    typeof tenderedAmount !== "string" ||
    typeof recordedAmount !== "string" ||
    typeof differenceAmount !== "string" ||
    !Array.isArray(refusedLines)
  ) {
    return null;
  }

  return {
    invoiceNo,
    localId,
    tenderedAmount,
    recordedAmount,
    differenceAmount,
    refusedLineCount: refusedLines.length,
    occurredAt: typeof occurredAt === "string" ? occurredAt : createdAt.toISOString(),
  };
}
