import { describe, expect, it } from "vitest";

import {
  computeOfflineDifferenceCents,
  createOfflineSyncLock,
  decideOfflineStockConflict,
  nextOfflineSyncStatus,
  orderOfflinePendingSales,
} from "@/lib/offline/offline-sync";
import { computeOfflineReservedQuantities } from "@/lib/offline/offline-stock";
import {
  OFFLINE_PENDING_SALE_STATUSES,
  type OfflinePendingSaleRow,
} from "@/lib/offline/offline-types";

/**
 * Tests de **domaine** de la synchronisation hors-ligne — sous-lot `P5.2`
 * (`FCT-903`, `NFR-02`, `RG-001`, `RG-003`, `D2`, `D4`, `D5`, `D6`, `D7`,
 * `D8`, `D15`).
 *
 * Le module testé est **pur** : il ne lit aucune base et n'écrit rien. Les
 * règles vérifiées ici sont donc celles qui s'appliquent sur le poste, dans
 * le service de synchronisation et dans le serveur.
 */

/**
 * Construit une vente locale de fixture.
 *
 * @param overrides Champs à surcharger.
 * @returns La vente locale.
 */
function pendingFixture(
  overrides: Partial<OfflinePendingSaleRow> = {},
): OfflinePendingSaleRow {
  return {
    id: "local-1",
    payload: {
      shiftId: "shift-1",
      sourceTicketId: null,
      customerId: null,
      lines: [
        {
          productId: "produit-1",
          quantityMilli: 1_000,
          discountCents: 0,
          note: "",
        },
      ],
      ticketDiscountCents: 0,
      entries: [{ method: "CASH", amountCents: 380_000, reference: null }],
      credit: null,
      managerAuthorizations: [],
      loyaltyPointsToRedeem: 0,
    },
    createdAt: "2026-11-26T08:00:00.000Z",
    status: "pending",
    cashierName: "Caissier",
    total: "3800.00",
    ...overrides,
  };
}

describe("conflit de stock — le fait le plus récent l'emporte (D4, RG-003)", () => {
  it("refuse la ligne dont le stock a été modifié après la vente", () => {
    expect(
      decideOfflineStockConflict({
        soldAtMs: Date.parse("2026-11-26T08:00:00.000Z"),
        lastStockWriteAtMs: Date.parse("2026-11-26T08:00:00.001Z"),
      }),
    ).toBe("refuse");
  });

  it("applique la ligne dont le stock a été modifié avant la vente", () => {
    expect(
      decideOfflineStockConflict({
        soldAtMs: Date.parse("2026-11-26T08:00:00.000Z"),
        lastStockWriteAtMs: Date.parse("2026-11-26T07:59:59.999Z"),
      }),
    ).toBe("apply");
  });

  it("applique la ligne dont le stock a été modifié à l'instant exact de la vente", () => {
    expect(
      decideOfflineStockConflict({
        soldAtMs: Date.parse("2026-11-26T08:00:00.000Z"),
        lastStockWriteAtMs: Date.parse("2026-11-26T08:00:00.000Z"),
      }),
    ).toBe("apply");
  });

  it("applique la ligne d'un produit jamais mouvementé", () => {
    expect(
      decideOfflineStockConflict({
        soldAtMs: Date.parse("2026-11-26T08:00:00.000Z"),
        lastStockWriteAtMs: null,
      }),
    ).toBe("apply");
  });
});

describe("écart de synchronisation — montant encaissé moins montant enregistré (D5)", () => {
  it("calcule l'écart d'une vente partielle", () => {
    expect(
      computeOfflineDifferenceCents({
        offlineTotalCents: 380_000,
        recordedTotalCents: 265_000,
      }),
    ).toBe(115_000);
  });

  it("calcule un écart nul quand la vente est enregistrée en totalité", () => {
    expect(
      computeOfflineDifferenceCents({
        offlineTotalCents: 380_000,
        recordedTotalCents: 380_000,
      }),
    ).toBe(0);
  });

  it("porte un écart négatif quand le serveur a recalculé un prix supérieur", () => {
    expect(
      computeOfflineDifferenceCents({
        offlineTotalCents: 380_000,
        recordedTotalCents: 400_000,
      }),
    ).toBe(-20_000);
  });
});

describe("état d'une vente locale et ses transitions (D15, D6)", () => {
  it("verrouille le vocabulaire des états", () => {
    expect([...OFFLINE_PENDING_SALE_STATUSES]).toEqual([
      "pending",
      "sending",
      "sent",
      "partial",
      "conflict",
    ]);
  });

  it("passe une vente synchronisée à l'état terminal « sent »", () => {
    expect(nextOfflineSyncStatus("synced")).toBe("sent");
  });

  it("passe une vente déjà synchronisée à l'état terminal « sent »", () => {
    expect(nextOfflineSyncStatus("already-synced")).toBe("sent");
  });

  it("passe une vente partielle à l'état terminal « partial »", () => {
    expect(nextOfflineSyncStatus("partial")).toBe("partial");
  });

  it("passe une vente refusée à l'état terminal « conflict »", () => {
    expect(nextOfflineSyncStatus("conflict")).toBe("conflict");
  });

  it("ramène une vente en échec technique à l'état rejouable « pending »", () => {
    expect(nextOfflineSyncStatus("retry")).toBe("pending");
  });
});

describe("ordre chronologique de la file de synchronisation (D7)", () => {
  it("ordonne les ventes par instant croissant", () => {
    const rows = [
      pendingFixture({ id: "local-3", createdAt: "2026-11-26T10:00:00.000Z" }),
      pendingFixture({ id: "local-1", createdAt: "2026-11-26T08:00:00.000Z" }),
      pendingFixture({ id: "local-2", createdAt: "2026-11-26T09:00:00.000Z" }),
    ];

    expect(orderOfflinePendingSales(rows).map((row) => row.id)).toEqual([
      "local-1",
      "local-2",
      "local-3",
    ]);
  });

  it("départage les ventes de même instant par identifiant", () => {
    const rows = [
      pendingFixture({ id: "local-b", createdAt: "2026-11-26T08:00:00.000Z" }),
      pendingFixture({ id: "local-a", createdAt: "2026-11-26T08:00:00.000Z" }),
    ];

    expect(orderOfflinePendingSales(rows).map((row) => row.id)).toEqual([
      "local-a",
      "local-b",
    ]);
  });

  it("ne modifie pas le tableau reçu", () => {
    const rows = [
      pendingFixture({ id: "local-2", createdAt: "2026-11-26T10:00:00.000Z" }),
      pendingFixture({ id: "local-1", createdAt: "2026-11-26T08:00:00.000Z" }),
    ];

    orderOfflinePendingSales(rows);

    expect(rows.map((row) => row.id)).toEqual(["local-2", "local-1"]);
  });
});

describe("verrou de poussée concurrente (D8)", () => {
  it("refuse une seconde poussée tant que la première est en cours", async () => {
    const lock = createOfflineSyncLock();
    const releases: Array<() => void> = [];

    const first = lock.run(
      async (): Promise<string> =>
        new Promise<string>((resolve) => {
          releases.push((): void => {
            resolve("première");
          });
        }),
    );

    expect(lock.isLocked()).toBe(true);

    const second = await lock.run((): Promise<string> =>
      Promise.resolve("seconde"),
    );

    expect(second).toBeNull();

    releases[0]?.();

    expect(await first).toBe("première");
  });

  it("libère le verrou une fois la poussée terminée", async () => {
    const lock = createOfflineSyncLock();

    await lock.run((): Promise<string> => Promise.resolve("poussée"));

    expect(lock.isLocked()).toBe(false);
    expect(
      await lock.run((): Promise<string> => Promise.resolve("poussée")),
    ).toBe("poussée");
  });

  it("libère le verrou même quand la poussée échoue", async () => {
    const lock = createOfflineSyncLock();

    await expect(
      lock.run((): Promise<string> =>
        Promise.reject(new Error("réseau coupé")),
      ),
    ).rejects.toThrow("réseau coupé");

    expect(lock.isLocked()).toBe(false);
  });
});

describe("stock local — seules les ventes à pousser réservent du stock (D11, D15)", () => {
  it("réserve le stock des ventes en attente et en cours de poussée", () => {
    const reserved = computeOfflineReservedQuantities([
      pendingFixture({ id: "local-1", status: "pending" }),
      pendingFixture({ id: "local-2", status: "sending" }),
    ]);

    expect(reserved.get("produit-1")).toBe(2_000);
  });

  it("ne réserve plus le stock d'une vente terminale", () => {
    const reserved = computeOfflineReservedQuantities([
      pendingFixture({ id: "local-1", status: "sent" }),
      pendingFixture({ id: "local-2", status: "partial" }),
      pendingFixture({ id: "local-3", status: "conflict" }),
    ]);

    expect(reserved.size).toBe(0);
  });
});
