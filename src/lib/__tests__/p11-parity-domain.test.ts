import { describe, expect, it } from "vitest";

import enCatalog from "../../../locales/en.json";
import frCatalog from "../../../locales/fr.json";
import {
  OFFLINE_SYNC_REASON_KEYS,
  resolveOfflineSyncReasonKey,
} from "@/components/offline/offline-sync-reasons";
import { POS_MATCH_MODE_LABEL_KEYS } from "@/components/pos/pos-match-mode";
import { resolveNetworkIndicator } from "@/lib/offline/network-indicator";
import { resolveOfflineSyncNotice } from "@/lib/offline/offline-sync";
import {
  acknowledgeOfflineSyncHistory,
  countUnacknowledgedSyncHistory,
  listOfflineSyncHistory,
  readOfflineSyncHistoryAcknowledgement,
} from "@/lib/offline/offline-sync-history";
import { createMemoryOfflineStore } from "@/lib/offline/memory-store";
import type { OfflinePendingSaleRow } from "@/lib/offline/offline-types";
import {
  OFFLINE_SERVICE_WORKER_FALLBACK_RETRY_AFTER,
  OFFLINE_SERVICE_WORKER_FALLBACK_STATUS,
  OFFLINE_SERVER_PROBE_PATH,
  probeServerReachability,
} from "@/lib/offline/server-reachability";

/**
 * Preuves de **domaine** de la parité hors-ligne / en ligne — phase 11,
 * sous-lot `P11.4` (`FCT-902`, `FCT-903`, `FCT-904`, `FCT-302`, `I18N-02`,
 * `I18N-03`, `NFR-05`, `D2`, `D5`, `D6`, `D15`, `E6`, `E7`).
 *
 * ## Ce que ces preuves **couvrent**
 *
 * Les corrections livrées par `p5-offline` et `p3-caisse` à la suite de
 * l'audit [`docs/PARITE_HORS_LIGNE.md`](../../../docs/PARITE_HORS_LIGNE.md)
 * ont porté sur des **règles** — et non sur des branchements d'écran :
 *
 * | Règle | Module vérifié |
 * | :--- | :--- |
 * | l'indicateur distingue le **réseau coupé** du **serveur muet**, et n'**masque plus** la file non vide | `src/lib/offline/network-indicator.ts` |
 * | la **sonde** de joignabilité est sans effet de bord et reconnaît le repli du Service Worker | `src/lib/offline/server-reachability.ts` |
 * | la fin de synchronisation est **annoncée** (toast), avec le bon nombre et la bonne priorité | `src/lib/offline/offline-sync.ts` |
 * | les refus **anciens** restent visibles dans le poste (historique local, acquittement daté) | `src/lib/offline/offline-sync-history.ts` |
 * | un motif de refus est toujours **traduit**, jamais affiché en code brut | `src/components/offline/offline-sync-reasons.ts` |
 * | la tuile KPI décrit le **mode de correspondance réellement appliqué** | `src/components/pos/pos-match-mode.ts` |
 *
 * Ces règles sont **pures** : elles sont donc vérifiées **sans navigateur**,
 * ce qui les rend opposables dans la chaîne de preuve automatisée.
 *
 * ## Ce qui **n'est pas** couvert ici
 *
 * Le **rendu** (squelette, état vide, toast, onglets désactivés, message du
 * PIN Manager, repli de l'encaissement) est vérifié par le **garde-fou de
 * code livré** (`p11-parity-guard.test.ts`) et, pour la **perception** et
 * les **durées**, par le **relevé terrain** décrit dans
 * `docs/PARITE_HORS_LIGNE.md` § 7.2 — le projet ne contient **aucun**
 * navigateur piloté.
 */

/**
 * Lit une clé **imbriquée** d'un catalogue de traduction.
 *
 * @param catalog Catalogue de traduction.
 * @param path Chemin de la clé, séparé par des points.
 * @returns La valeur, ou `undefined` si la clé n'existe pas.
 */
function readCatalogValue(
  catalog: Record<string, unknown>,
  path: string,
): unknown {
  let current: unknown = catalog;

  for (const segment of path.split(".")) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

/**
 * Construit une vente en attente **minimale** — `FCT-903`.
 *
 * @param overrides Champs à surcharger.
 * @returns La ligne.
 */
function pendingSaleFixture(
  overrides: Partial<OfflinePendingSaleRow> = {},
): OfflinePendingSaleRow {
  return {
    id: "local-1",
    payload: {
      shiftId: "shift-hors-ligne",
      sourceTicketId: null,
      customerId: null,
      lines: [],
      ticketDiscountCents: 0,
      entries: [],
      credit: null,
      managerAuthorizations: [],
      loyaltyPointsToRedeem: 0,
    },
    createdAt: "2026-12-21T08:00:00.000Z",
    status: "pending",
    cashierName: "Caissier",
    total: "1000.00",
    ...overrides,
  };
}

/**
 * Construit une réponse HTTP **simulée** — `FCT-904`.
 *
 * @param status Statut HTTP.
 * @param headers En-têtes de la réponse.
 * @returns La réponse.
 */
function httpResponse(
  status: number,
  headers: Record<string, string> = {},
): Response {
  return {
    status,
    headers: {
      get: (name: string): string | null => headers[name] ?? null,
    },
  } as unknown as Response;
}

describe("indicateur réseau — trois états, jamais un mensonge (FCT-904, D2)", () => {
  it("annonce le nombre de ventes en attente même en ligne, dès qu'il est non nul", () => {
    /*
     * Avant la correction, le compteur était **masqué** sous « En ligne » :
     * juste après une reconnexion, la file peut contenir des ventes qui
     * n'ont pas encore été poussées, et les masquer faisait croire qu'elles
     * étaient perdues (`FCT-904`).
     */
    const model = resolveNetworkIndicator({ isOnline: true, pendingCount: 3 });

    expect(model.tone).toBe("online");
    expect(model.showsPendingCount).toBe(true);
    expect(model.pendingCount).toBe(3);
  });

  it("reste discret en ligne quand la file est vide", () => {
    const model = resolveNetworkIndicator({ isOnline: true, pendingCount: 0 });

    expect(model.tone).toBe("online");
    expect(model.showsPendingCount).toBe(false);
  });

  it("distingue le serveur muet du réseau coupé", () => {
    const unreachable = resolveNetworkIndicator({
      isOnline: true,
      pendingCount: 2,
      isServerReachable: false,
    });

    expect(unreachable.tone).toBe("unreachable");
    expect(unreachable.showsPendingCount).toBe(true);
    expect(unreachable.pendingCount).toBe(2);

    const offline = resolveNetworkIndicator({
      isOnline: false,
      pendingCount: 2,
      isServerReachable: false,
    });

    expect(offline.tone).toBe("offline");
  });

  it("n'invente jamais un « 0 » : un compteur inconnu reste inconnu", () => {
    const model = resolveNetworkIndicator({
      isOnline: true,
      pendingCount: null,
      isServerReachable: false,
    });

    expect(model.tone).toBe("unreachable");
    expect(model.showsPendingCount).toBe(false);
    expect(model.pendingCount).toBeNull();
  });

  it("ne suppose pas une panne : sans constatation, le ton reste « en ligne »", () => {
    const model = resolveNetworkIndicator({ isOnline: true, pendingCount: 0 });

    expect(model.tone).toBe("online");
  });

  it("annonce le serveur injoignable en français et en anglais", () => {
    const fr = readCatalogValue(frCatalog, "offline.indicator.unreachable");
    const en = readCatalogValue(enCatalog, "offline.indicator.unreachable");

    expect(typeof fr).toBe("string");
    expect(typeof en).toBe("string");
    expect(String(fr)).toContain("Serveur injoignable");
    expect(String(en)).toContain("Server unreachable");
  });
});

describe("sonde de joignabilité — sans effet de bord, repli reconnu (FCT-904, D3)", () => {
  it("constate un serveur injoignable quand la requête échoue", async () => {
    const reachability = await probeServerReachability({
      fetchImpl: () => Promise.reject(new Error("fetch failed")),
    });

    expect(reachability).toBe("unreachable");
  });

  it("reconnaît le repli du Service Worker (503 + Retry-After)", async () => {
    const reachability = await probeServerReachability({
      fetchImpl: () =>
        Promise.resolve(
          httpResponse(OFFLINE_SERVICE_WORKER_FALLBACK_STATUS, {
            "Retry-After": OFFLINE_SERVICE_WORKER_FALLBACK_RETRY_AFTER,
          }),
        ),
    });

    expect(reachability).toBe("unreachable");
  });

  it("ne confond pas un 503 du serveur avec le repli du Service Worker", async () => {
    const reachability = await probeServerReachability({
      fetchImpl: () => Promise.resolve(httpResponse(503)),
    });

    expect(reachability).toBe("reachable");
  });

  it("constate un serveur qui répond, quel que soit le statut HTTP", async () => {
    for (const status of [200, 204, 404, 500]) {
      const reachability = await probeServerReachability({
        fetchImpl: () => Promise.resolve(httpResponse(status)),
      });

      expect(reachability).toBe("reachable");
    }
  });

  it("sonde par une requête HEAD, sans cache et sans écriture", async () => {
    let requestedPath = "";
    let requestedInit: RequestInit | undefined;

    await probeServerReachability({
      fetchImpl: (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        requestedPath =
          typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
        requestedInit = init;

        return Promise.resolve(httpResponse(200));
      },
    });

    expect(requestedPath).toBe(OFFLINE_SERVER_PROBE_PATH);
    expect(requestedInit?.method).toBe("HEAD");
    expect(requestedInit?.cache).toBe("no-store");
  });
});

describe("fin de synchronisation — une annonce, le bon nombre (FCT-903, D5)", () => {
  it("n'annonce rien quand aucune vente n'a été poussée", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 0,
        synced: 0,
        partial: 0,
        conflicts: 0,
        retryable: 0,
      }),
    ).toBeNull();
  });

  it("annonce la synchronisation propre avec son nombre", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 5,
        synced: 5,
        partial: 0,
        conflicts: 0,
        retryable: 0,
      }),
    ).toEqual({ kind: "synced", count: 5 });
  });

  it("annonce les refus du serveur", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 2,
        synced: 1,
        partial: 0,
        conflicts: 1,
        retryable: 0,
      }),
    ).toEqual({ kind: "conflicts", count: 1 });
  });

  it("annonce l'écart partiel", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 3,
        synced: 2,
        partial: 1,
        conflicts: 0,
        retryable: 0,
      }),
    ).toEqual({ kind: "partial", count: 1 });
  });

  it("annonce les ventes à rejouer en priorité — la file n'est pas vidée", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 4,
        synced: 1,
        partial: 1,
        conflicts: 1,
        retryable: 2,
      }),
    ).toEqual({ kind: "retryable", count: 2 });
  });

  it("n'annonce rien quand la poussée n'a produit aucun fait", () => {
    expect(
      resolveOfflineSyncNotice({
        pushed: 1,
        synced: 0,
        partial: 0,
        conflicts: 0,
        retryable: 0,
      }),
    ).toBeNull();
  });

  it("porte les quatre annonces en français et en anglais", () => {
    for (const kind of ["synced", "partial", "conflicts", "retryable"]) {
      expect(readCatalogValue(frCatalog, `offline.sync.toast.${kind}`)).toBeDefined();
      expect(readCatalogValue(enCatalog, `offline.sync.toast.${kind}`)).toBeDefined();
    }
  });
});

describe("historique local des refus — le poste n'oublie pas (FCT-903, D5, D6)", () => {
  it("ne liste que les ventes partielles ou refusées", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.putMany([
      pendingSaleFixture({ id: "a", status: "pending" }),
      pendingSaleFixture({
        id: "b",
        status: "partial",
        failureReason: "stock-conflict",
        updatedAt: "2026-12-21T09:00:00.000Z",
      }),
      pendingSaleFixture({
        id: "c",
        status: "conflict",
        failureReason: "shift-closed",
        updatedAt: "2026-12-21T10:00:00.000Z",
      }),
      pendingSaleFixture({ id: "d", status: "sent" }),
    ]);

    const entries = await listOfflineSyncHistory(store);

    expect(entries.map((entry) => entry.localId)).toEqual(["c", "b"]);
    expect(entries[0]?.kind).toBe("conflict");
    expect(entries[0]?.reason).toBe("shift-closed");
    expect(entries[1]?.kind).toBe("partial");
    expect(entries[1]?.reason).toBe("stock-conflict");
  });

  it("liste le refus le plus récent en premier", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.putMany([
      pendingSaleFixture({
        id: "ancien",
        status: "conflict",
        createdAt: "2026-12-20T08:00:00.000Z",
        updatedAt: "2026-12-20T08:00:00.000Z",
      }),
      pendingSaleFixture({
        id: "recent",
        status: "conflict",
        createdAt: "2026-12-21T08:00:00.000Z",
        updatedAt: "2026-12-21T09:00:00.000Z",
      }),
    ]);

    const entries = await listOfflineSyncHistory(store);

    expect(entries.map((entry) => entry.localId)).toEqual(["recent", "ancien"]);
    expect(entries[0]?.occurredAt).toBe("2026-12-21T09:00:00.000Z");
  });

  it("compte les refus non acquittés, et ne ressert pas les acquittés", async () => {
    const store = createMemoryOfflineStore();

    await store.pendingSales.putMany([
      pendingSaleFixture({
        id: "vu",
        status: "conflict",
        createdAt: "2026-12-20T08:00:00.000Z",
        updatedAt: "2026-12-20T08:00:00.000Z",
      }),
      pendingSaleFixture({
        id: "inconnu",
        status: "conflict",
        createdAt: "2026-12-21T08:00:00.000Z",
        updatedAt: "2026-12-21T08:00:00.000Z",
      }),
    ]);

    const entries = await listOfflineSyncHistory(store);

    expect(countUnacknowledgedSyncHistory(entries, null)).toBe(2);

    await acknowledgeOfflineSyncHistory(store, "2026-12-20T12:00:00.000Z");

    const acknowledgedAt = await readOfflineSyncHistoryAcknowledgement(store);

    expect(acknowledgedAt).toBe("2026-12-20T12:00:00.000Z");
    expect(countUnacknowledgedSyncHistory(entries, acknowledgedAt)).toBe(1);
  });

  it("conserve l'acquittement dans la base locale — il survit au redémarrage", async () => {
    const store = createMemoryOfflineStore();

    await acknowledgeOfflineSyncHistory(store, "2026-12-21T10:00:00.000Z");

    const relu = await readOfflineSyncHistoryAcknowledgement(store);

    expect(relu).toBe("2026-12-21T10:00:00.000Z");
  });
});

describe("motifs de refus — toujours une phrase, jamais un code (FCT-903, D15)", () => {
  it("donne une clé dédiée à un motif connu", () => {
    expect(resolveOfflineSyncReasonKey("stock-conflict")).toBe(
      "sync.reasons.stock-conflict",
    );
    expect(resolveOfflineSyncReasonKey("shift-closed")).toBe(
      "sync.reasons.shift-closed",
    );
  });

  it("retombe sur le motif générique pour un motif inconnu", () => {
    expect(resolveOfflineSyncReasonKey("motif-inconnu-du-futur")).toBe(
      OFFLINE_SYNC_REASON_KEYS.unknown,
    );
  });

  it("traduit tous les motifs connus, en français et en anglais", () => {
    for (const key of Object.values(OFFLINE_SYNC_REASON_KEYS)) {
      expect(readCatalogValue(frCatalog, `offline.${key}`)).toBeDefined();
      expect(readCatalogValue(enCatalog, `offline.${key}`)).toBeDefined();
    }
  });
});

describe("tuile KPI — le mode de correspondance affiché est le mode appliqué (FCT-302, E7)", () => {
  it("couvre les quatre modes de correspondance", () => {
    expect(Object.keys(POS_MATCH_MODE_LABEL_KEYS).sort()).toEqual([
      "all",
      "barcode",
      "contains",
      "prefix",
    ]);
  });

  it("pointe sur des clés traduites dans les deux langues", () => {
    for (const key of Object.values(POS_MATCH_MODE_LABEL_KEYS)) {
      expect(readCatalogValue(frCatalog, `pos.${key}`)).toBeDefined();
      expect(readCatalogValue(enCatalog, `pos.${key}`)).toBeDefined();
    }
  });
});
