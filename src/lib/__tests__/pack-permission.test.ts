import "dotenv/config";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import type { UserActor } from "@/server/users/service";

/**
 * Contrôle de permission de la décomposition carton → détail — `FCT-503`,
 * `FCT-116`, `SEC-05`.
 *
 * ## Ce qui est prouvé
 *
 * La décomposition exige la permission **`stock`** — celle qui protège la
 * route `/inventory` (§16.11). Le contrôle est revérifié **côté serveur**, dans
 * la Server Action : il ne dépend pas de l'interface et ne contourne jamais
 * le middleware.
 *
 * | Session | Résultat attendu |
 * | :--- | :--- |
 * | aucune session | `unauthenticated` |
 * | `CASHIER` (permissions `checkout`, `debts` — **sans** `stock`) | `forbidden` |
 * | `ADMIN` / `MANAGER` (permission `stock`) | l'action va jusqu'au service |
 *
 * Une session `CASHIER` ne doit laisser **aucune** trace en base : ni stock
 * modifié, ni mouvement écrit.
 */

/** Résolveur d'auteur simulé — la session est la seule source de l'auteur. */
const { resolveActorMock } = vi.hoisted(() => ({
  resolveActorMock: vi.fn<() => Promise<UserActor | null>>(),
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: resolveActorMock,
}));

const { breakdownPackAction } = await import("@/server/stock/actions");
const { resolveStockActor } = await import("@/server/stock/stock-actor");

/** Auteur d'une session `CASHIER` : permissions `checkout` et `debts` seulement. */
const cashier: UserActor = {
  id: "utilisateur-caissier",
  name: "Caissier de recette",
  role: "CASHIER",
  capabilities: ["checkout", "debts"],
};

/** Auteur d'une session `ADMIN` : toutes les permissions. */
const admin: UserActor = {
  id: "utilisateur-admin",
  name: "Administrateur de recette",
  role: "ADMIN",
  capabilities: ["stock"],
};

/** Identifiant du carton parent du seed (§14) — jamais décomposé par ce test. */
const PARENT_BARCODE = "6134001234504";

/**
 * Lit l'identifiant du carton parent du seed.
 *
 * @returns L'identifiant du carton parent.
 */
async function readParentId(): Promise<string> {
  const parent = await prisma.product.findUniqueOrThrow({
    where: { barcode: PARENT_BARCODE },
    select: { id: true },
  });

  return parent.id;
}

/**
 * Construit un formulaire de décomposition.
 *
 * @param parentId Identifiant du carton parent.
 * @returns Les données du formulaire.
 */
function buildFormData(parentId: string): FormData {
  const formData = new FormData();
  formData.set("targetId", parentId);
  formData.set("packCount", "1");
  formData.set("reason", "Décomposition carton → détail");

  return formData;
}

beforeEach(() => {
  resolveActorMock.mockReset();
});

describe("permission de décomposition — FCT-116, SEC-05", () => {
  it("refuse une session anonyme", async () => {
    resolveActorMock.mockResolvedValue(null);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(false);

    if (resolution.ok) {
      throw new Error("la session anonyme aurait dû être refusée");
    }

    expect(resolution.code).toBe("unauthenticated");
  }, 15_000);

  it("refuse un caissier, qui ne porte pas la permission stock", async () => {
    resolveActorMock.mockResolvedValue(cashier);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(false);

    if (resolution.ok) {
      throw new Error("le caissier aurait dû être refusé");
    }

    expect(resolution.code).toBe("forbidden");
  }, 15_000);

  it("n'écrit rien en base lorsqu'un caissier tente la décomposition", async () => {
    const parentId = await readParentId();

    const parentBefore = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId: parentId },
    });

    resolveActorMock.mockResolvedValue(cashier);

    const result = await breakdownPackAction(buildFormData(parentId));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(result.outcome).toBeNull();

    const parentAfter = await prisma.product.findUniqueOrThrow({
      where: { id: parentId },
      select: { currentStock: true },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId: parentId },
    });

    expect(parentAfter.currentStock).toBe(parentBefore.currentStock);
    expect(movementsAfter).toBe(movementsBefore);
  }, 15_000);

  it("laisse passer un profil porteur de la permission stock", async () => {
    resolveActorMock.mockResolvedValue(admin);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(true);

    if (!resolution.ok) {
      throw new Error("l'administrateur aurait dû être accepté");
    }

    expect(resolution.actor.id).toBe(admin.id);

    // L'action va alors jusqu'au service : un carton inexistant est signalé
    // par le service lui-même, et non par le garde-fou de permission.
    const result = await breakdownPackAction(
      buildFormData("carton-inexistant-p2-2"),
    );

    expect(result.code).toBe("not-found");
  }, 15_000);
});
