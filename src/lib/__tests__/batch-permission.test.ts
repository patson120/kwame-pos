import "dotenv/config";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db";
import type { UserActor } from "@/server/users/service";

/**
 * Contrôle de permission des opérations sur les lots — `FCT-504`,
 * `FCT-505`, `FCT-116`, `SEC-05`.
 *
 * ## Ce qui est prouvé
 *
 * La réception d'un lot et la sortie par perte exigent la permission
 * **`stock`** — celle qui protège la route `/inventory` (§16.11). Le contrôle
 * est revérifié **côté serveur**, dans la Server Action : il ne dépend pas de
 * l'interface et ne contourne jamais le middleware.
 *
 * | Session | Résultat attendu |
 * | :--- | :--- |
 * | aucune session | `unauthenticated` |
 * | `CASHIER` (permissions `checkout`, `debts` — **sans** `stock`) | `forbidden` |
 * | `ADMIN` / `MANAGER` (permission `stock`) | l'action va jusqu'au service |
 *
 * Une session `CASHIER` ne doit laisser **aucune** trace en base : ni stock
 * modifié, ni lot créé, ni mouvement écrit, ni entrée de journal.
 */

/** Résolveur d'auteur simulé — la session est la seule source de l'auteur. */
const { resolveActorMock } = vi.hoisted(() => ({
  resolveActorMock: vi.fn<() => Promise<UserActor | null>>(),
}));

vi.mock("@/server/users/actor", () => ({
  resolveActor: resolveActorMock,
}));

const { receiveBatchAction, recordLossAction } = await import(
  "@/server/stock/actions"
);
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

/** Code-barres du produit du seed visé par les tentatives (yaourt). */
const TARGET_BARCODE = "6134001234513";

/**
 * Lit l'identifiant du produit visé.
 *
 * @returns L'identifiant du produit.
 */
async function readTargetId(): Promise<string> {
  const product = await prisma.product.findUniqueOrThrow({
    where: { barcode: TARGET_BARCODE },
    select: { id: true },
  });

  return product.id;
}

/**
 * Construit un formulaire de réception de lot.
 *
 * @param productId Identifiant du produit.
 * @returns Les données du formulaire.
 */
function buildReceiptForm(productId: string): FormData {
  const formData = new FormData();
  formData.set("productId", productId);
  formData.set("quantity", "3");
  formData.set("batchNumber", "LOT-TENTATIVE-001");
  formData.set("expirationDate", "2099-01-01");
  formData.set("reason", "Tentative de reception");

  return formData;
}

/**
 * Construit un formulaire de sortie par perte.
 *
 * @param productId Identifiant du produit.
 * @returns Les données du formulaire.
 */
function buildLossForm(productId: string): FormData {
  const formData = new FormData();
  formData.set("productId", productId);
  formData.set("type", "LOSS_STOLEN");
  formData.set("quantity", "2");
  formData.set("reason", "Tentative de sortie par perte");

  return formData;
}

beforeEach(() => {
  resolveActorMock.mockReset();
});

describe("permission des operations sur les lots — FCT-116, SEC-05", () => {
  it("refuse une session anonyme", async () => {
    resolveActorMock.mockResolvedValue(null);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(false);

    if (resolution.ok) {
      throw new Error("la session anonyme aurait du etre refusee");
    }

    expect(resolution.code).toBe("unauthenticated");
  }, 15_000);

  it("refuse un caissier, qui ne porte pas la permission stock", async () => {
    resolveActorMock.mockResolvedValue(cashier);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(false);

    if (resolution.ok) {
      throw new Error("le caissier aurait du etre refuse");
    }

    expect(resolution.code).toBe("forbidden");
  }, 15_000);

  it("n'ecrit rien en base lorsqu'un caissier tente une reception de lot", async () => {
    const productId = await readTargetId();

    const before = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    const batchesBefore = await prisma.productBatch.count({
      where: { productId },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { details: { contains: productId } },
    });

    resolveActorMock.mockResolvedValue(cashier);

    const result = await receiveBatchAction(buildReceiptForm(productId));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(result.outcome).toBeNull();

    const after = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    const batchesAfter = await prisma.productBatch.count({
      where: { productId },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId },
    });

    const auditsAfter = await prisma.auditLog.count({
      where: { details: { contains: productId } },
    });

    expect(after.currentStock).toBe(before.currentStock);
    expect(batchesAfter).toBe(batchesBefore);
    expect(movementsAfter).toBe(movementsBefore);
    expect(auditsAfter).toBe(auditsBefore);
  }, 15_000);

  it("n'ecrit rien en base lorsqu'un caissier tente une sortie par perte", async () => {
    const productId = await readTargetId();

    const before = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    const batchesBefore = await prisma.productBatch.count({
      where: { productId },
    });

    const movementsBefore = await prisma.stockMovement.count({
      where: { productId },
    });

    const auditsBefore = await prisma.auditLog.count({
      where: { details: { contains: productId } },
    });

    resolveActorMock.mockResolvedValue(cashier);

    const result = await recordLossAction(buildLossForm(productId));

    expect(result.ok).toBe(false);
    expect(result.code).toBe("forbidden");
    expect(result.outcome).toBeNull();

    const after = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });

    const batchesAfter = await prisma.productBatch.count({
      where: { productId },
    });

    const movementsAfter = await prisma.stockMovement.count({
      where: { productId },
    });

    const auditsAfter = await prisma.auditLog.count({
      where: { details: { contains: productId } },
    });

    expect(after.currentStock).toBe(before.currentStock);
    expect(batchesAfter).toBe(batchesBefore);
    expect(movementsAfter).toBe(movementsBefore);
    expect(auditsAfter).toBe(auditsBefore);
  }, 15_000);

  it("laisse passer un profil porteur de la permission stock", async () => {
    resolveActorMock.mockResolvedValue(admin);

    const resolution = await resolveStockActor();

    expect(resolution.ok).toBe(true);

    if (!resolution.ok) {
      throw new Error("l'administrateur aurait du etre accepte");
    }

    expect(resolution.actor.id).toBe(admin.id);

    // L'action va alors jusqu'au service : un produit inexistant est signale
    // par le service lui-meme, et non par le garde-fou de permission.
    const result = await receiveBatchAction(
      buildReceiptForm("produit-inexistant-p2-3"),
    );

    expect(result.code).toBe("not-found");
  }, 15_000);
});
