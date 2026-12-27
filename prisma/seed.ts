import "dotenv/config";
import { PrismaClient, Role, Language } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const today = new Date();
const atMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
const inDays = (days: number) => new Date(atMidnight.getTime() + days * DAY_IN_MS);

type CategorySeed = {
  nameFr: string;
  nameEn: string;
  emoji: string;
  color: string;
};

const categories: CategorySeed[] = [
  { nameFr: "Boulangerie", nameEn: "Bakery", emoji: "🥖", color: "#F59E0B" },
  { nameFr: "Frais", nameEn: "Fresh Dairy", emoji: "🥛", color: "#10B981" },
  { nameFr: "Épicerie", nameEn: "Grocery", emoji: "🌾", color: "#059669" },
  { nameFr: "Boissons", nameEn: "Beverages", emoji: "🍾", color: "#FBBF24" },
  { nameFr: "Ménage", nameEn: "Household", emoji: "🧴", color: "#1E293B" },
];

type ProductSeed = {
  name: string;
  barcode: string;
  categoryFr: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  wholesalePrice: number | null;
  wholesaleMinQty: number;
  currentStock: number;
  alertThreshold: number;
};

const products: ProductSeed[] = [
  { name: "Riz Dinor 5kg", barcode: "6134001234501", categoryFr: "Épicerie", unit: "sac", costPrice: 3200, sellPrice: 3800, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 40, alertThreshold: 5 },
  { name: "Huile Palme 1L", barcode: "6134001234502", categoryFr: "Épicerie", unit: "L", costPrice: 950, sellPrice: 1100, wholesalePrice: 1050, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 8 },
  { name: "Lait Nido (boîte)", barcode: "6134001234503", categoryFr: "Frais", unit: "boîte", costPrice: 290, sellPrice: 350, wholesalePrice: 320, wholesaleMinQty: 10, currentStock: 0, alertThreshold: 6 },
  { name: "Carton Nido (24 boîtes)", barcode: "6134001234504", categoryFr: "Frais", unit: "carton", costPrice: 6500, sellPrice: 7200, wholesalePrice: 6900, wholesaleMinQty: 4, currentStock: 12, alertThreshold: 3 },
  { name: "Maggi Cube x100", barcode: "6134001234505", categoryFr: "Épicerie", unit: "paquet", costPrice: 1800, sellPrice: 2100, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 25, alertThreshold: 4 },
  { name: "Sucre 1kg", barcode: "6134001234506", categoryFr: "Épicerie", unit: "kg", costPrice: 620, sellPrice: 750, wholesalePrice: 700, wholesaleMinQty: 10, currentStock: 35, alertThreshold: 6 },
  { name: "Sel de Guérewol 1kg", barcode: "6134001234507", categoryFr: "Épicerie", unit: "kg", costPrice: 280, sellPrice: 400, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 45, alertThreshold: 8 },
  { name: "Riz parfumé 25kg", barcode: "6134001234508", categoryFr: "Épicerie", unit: "sac", costPrice: 14000, sellPrice: 16500, wholesalePrice: 15500, wholesaleMinQty: 4, currentStock: 8, alertThreshold: 2 },
  { name: "Huile 5L", barcode: "6134001234509", categoryFr: "Épicerie", unit: "bidon", costPrice: 4500, sellPrice: 5400, wholesalePrice: 5100, wholesaleMinQty: 6, currentStock: 18, alertThreshold: 3 },
  { name: "Baguette de pain", barcode: "6134001234510", categoryFr: "Boulangerie", unit: "pièce", costPrice: 100, sellPrice: 150, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 15 },
  { name: "Pain de mie 500g", barcode: "6134001234511", categoryFr: "Boulangerie", unit: "paquet", costPrice: 1250, sellPrice: 1600, wholesalePrice: 1500, wholesaleMinQty: 6, currentStock: 14, alertThreshold: 4 },
  { name: "Croissant", barcode: "6134001234512", categoryFr: "Boulangerie", unit: "pièce", costPrice: 180, sellPrice: 250, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 30, alertThreshold: 8 },
  { name: "Yaourt 500ml", barcode: "6134001234513", categoryFr: "Frais", unit: "pot", costPrice: 300, sellPrice: 400, wholesalePrice: 370, wholesaleMinQty: 10, currentStock: 22, alertThreshold: 6 },
  { name: "Fromage râpé 200g", barcode: "6134001234514", categoryFr: "Frais", unit: "sachet", costPrice: 1100, sellPrice: 1400, wholesalePrice: null, wholesaleMinQty: 8, currentStock: 9, alertThreshold: 3 },
  { name: "Tomates fraîches", barcode: "6134001234515", categoryFr: "Frais", unit: "kg", costPrice: 250, sellPrice: 400, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 18, alertThreshold: 5 },
  { name: "Pommes de terre", barcode: "6134001234516", categoryFr: "Frais", unit: "kg", costPrice: 200, sellPrice: 320, wholesalePrice: null, wholesaleMinQty: 10, currentStock: 50, alertThreshold: 10 },
  { name: "Bière Flag 33cl", barcode: "6134001234517", categoryFr: "Boissons", unit: "bouteille", costPrice: 350, sellPrice: 500, wholesalePrice: 450, wholesaleMinQty: 12, currentStock: 48, alertThreshold: 12 },
  { name: "Sucrerie 33cl", barcode: "6134001234518", categoryFr: "Boissons", unit: "bouteille", costPrice: 150, sellPrice: 250, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 60, alertThreshold: 15 },
  { name: "Eau 1,5L", barcode: "6134001234519", categoryFr: "Boissons", unit: "bouteille", costPrice: 200, sellPrice: 300, wholesalePrice: null, wholesaleMinQty: 12, currentStock: 72, alertThreshold: 18 },
  { name: "Gaz 12kg", barcode: "6134001234520", categoryFr: "Épicerie", unit: "bouteille", costPrice: 5200, sellPrice: 6500, wholesalePrice: 6200, wholesaleMinQty: 4, currentStock: 6, alertThreshold: 2 },
];

type BatchSeed = {
  productBarcode: string;
  batchNumber: string;
  quantity: number;
  expirationOffsetDays: number;
};

const batches: BatchSeed[] = [
  { productBarcode: "6134001234504", batchNumber: "LOT-NIDO-001", quantity: 12, expirationOffsetDays: 30 },
  { productBarcode: "6134001234501", batchNumber: "LOT-DINOR-001", quantity: 40, expirationOffsetDays: 180 },
  { productBarcode: "6134001234502", batchNumber: "LOT-HUILE-001", quantity: 60, expirationOffsetDays: 240 },
  { productBarcode: "6134001234513", batchNumber: "LOT-YAOURT-001", quantity: 22, expirationOffsetDays: 20 },
  { productBarcode: "6134001234514", batchNumber: "LOT-FROMAGE-001", quantity: 9, expirationOffsetDays: 12 },
  { productBarcode: "6134001234515", batchNumber: "LOT-TOMATE-001", quantity: 18, expirationOffsetDays: 7 },
  { productBarcode: "6134001234516", batchNumber: "LOT-POMME-001", quantity: 50, expirationOffsetDays: 45 },
];

/**
 * Matrice de permissions par défaut — CDC §14.4 (amendement v2.6).
 *
 * `FCT-115` : la matrice est **modifiable** par l'`ADMIN` ; le seed en fixe
 * l'**état initial**, conforme à `FCT-104` (rôles) et `FCT-105` (routes
 * protégées). Le catalogue des permissions vit dans le **code**
 * (`src/server/auth/permissions.ts`, `FCT-114`) ; la base ne porte que les
 * **octrois** (modèle `RolePermission`, §12 v2.4).
 *
 * La lecture des octrois est **idempotente** : le seed réinstalle la matrice
 * de référence, ce qui rend la base reproductible après un `db:reset`.
 */
const defaultRolePermissions: ReadonlyArray<{ role: Role; capability: string }> = [
  // `ADMIN` — tout (FCT-104)
  { role: Role.ADMIN, capability: "checkout" },
  { role: Role.ADMIN, capability: "debts" },
  { role: Role.ADMIN, capability: "stock" },
  { role: Role.ADMIN, capability: "purchases" },
  { role: Role.ADMIN, capability: "discounts" },
  { role: Role.ADMIN, capability: "cashClose" },
  { role: Role.ADMIN, capability: "reports" },
  { role: Role.ADMIN, capability: "management" },
  { role: Role.ADMIN, capability: "users" },
  { role: Role.ADMIN, capability: "settings" },
  { role: Role.ADMIN, capability: "cashRegisters" },
  // `MANAGER` — validations + rapports, caisse et dettes (FCT-104) ;
  // `users` volontairement absent : lecture seule de `/admin/users` (FCT-112).
  { role: Role.MANAGER, capability: "checkout" },
  { role: Role.MANAGER, capability: "debts" },
  { role: Role.MANAGER, capability: "stock" },
  { role: Role.MANAGER, capability: "purchases" },
  { role: Role.MANAGER, capability: "discounts" },
  { role: Role.MANAGER, capability: "cashClose" },
  { role: Role.MANAGER, capability: "reports" },
  { role: Role.MANAGER, capability: "management" },
  // `CASHIER` — caisse + dettes (FCT-104)
  { role: Role.CASHIER, capability: "checkout" },
  { role: Role.CASHIER, capability: "debts" },
];

/**
 * Installe la matrice de permissions de référence — idempotent.
 *
 * @returns Le nombre de lignes installées.
 */
async function upsertRolePermissions(): Promise<number> {
  for (const permission of defaultRolePermissions) {
    await prisma.rolePermission.upsert({
      where: {
        role_capability: {
          role: permission.role,
          capability: permission.capability,
        },
      },
      create: { ...permission, granted: true },
      update: { granted: true },
    });
  }

  return defaultRolePermissions.length;
}

type UserSeed = {
  name: string;
  email: string;
  phone: string;
  pin: string;
  /**
   * Mot de passe de connexion par email (rôle `ADMIN`) — `FCT-102`.
   *
   * Stocké **hashé en bcrypt** dans `User.passwordHash` (amendement CDC v2.4).
   * `null` = l'utilisateur n'a pas de connexion par mot de passe : il se
   * connecte par PIN (`FCT-101`) ou n'a pas accès à l'application par ce canal.
   */
  password: string | null;
  role: Role;
  language: Language;
};

const users: UserSeed[] = [
  // Mot de passe de démonstration `Admin@2026` — à changer avant production (§14.2).
  { name: "Admin Kwamé", email: "admin@kwame.cm", phone: "699000001", pin: "1234", password: "Admin@2026", role: Role.ADMIN, language: Language.FR },
  { name: "Marie Fotso", email: "marie@kwame.cm", phone: "699000002", pin: "1111", password: null, role: Role.MANAGER, language: Language.FR },
  { name: "Jean Bikoi", email: "jean@kwame.cm", phone: "699000003", pin: "2222", password: null, role: Role.CASHIER, language: Language.FR },
];

type ExpenseSeed = {
  title: string;
  category: string;
  amount: number;
  dayOfMonth: number;
};

const expenses: ExpenseSeed[] = [
  { title: "Loyer du shop", category: "Loyer", amount: 25000, dayOfMonth: 1 },
  { title: "Facture ENEO", category: "ENEO", amount: 12500, dayOfMonth: 5 },
  { title: "Facture Camwater", category: "Camwater", amount: 3000, dayOfMonth: 5 },
];

const PACK_PARENT_BARCODE = "6134001234504";
const PACK_CHILD_BARCODE = "6134001234503";
const PACK_SIZE = 24;

async function upsertCategory(seed: CategorySeed): Promise<string> {
  const existing = await prisma.category.findFirst({ where: { nameFr: seed.nameFr } });
  if (existing) {
    const updated = await prisma.category.update({
      where: { id: existing.id },
      data: { nameEn: seed.nameEn, color: seed.color },
    });
    return updated.id;
  }
  const created = await prisma.category.create({
    data: { nameFr: seed.nameFr, nameEn: seed.nameEn, color: seed.color },
  });
  return created.id;
}

async function upsertUser(seed: UserSeed): Promise<string> {
  const pinCode = bcrypt.hashSync(seed.pin, 10);
  // Mot de passe haché en bcrypt — `null` si l'utilisateur n'a pas de
  // connexion par email (amendement CDC v2.4, `FCT-102` / `NFR-04`).
  const passwordHash = seed.password === null ? null : bcrypt.hashSync(seed.password, 10);
  const data = {
    name: seed.name,
    phone: seed.phone,
    pinCode,
    passwordHash,
    role: seed.role,
    language: seed.language,
    active: true,
  };
  const existing = await prisma.user.findUnique({ where: { email: seed.email } });
  if (existing) {
    const updated = await prisma.user.update({ where: { id: existing.id }, data });
    return updated.id;
  }
  const created = await prisma.user.create({ data: { ...data, email: seed.email } });
  return created.id;
}

async function upsertExpense(seed: ExpenseSeed): Promise<void> {
  const date = new Date(today.getFullYear(), today.getMonth(), seed.dayOfMonth);
  const existing = await prisma.expense.findFirst({ where: { title: seed.title } });
  if (existing) {
    await prisma.expense.update({
      where: { id: existing.id },
      data: { category: seed.category, amount: seed.amount, date },
    });
    return;
  }
  await prisma.expense.create({
    data: { title: seed.title, category: seed.category, amount: seed.amount, date },
  });
}

async function main(): Promise<void> {
  const categoryIds = new Map<string, string>();
  for (const category of categories) {
    categoryIds.set(category.nameFr, await upsertCategory(category));
  }

  const productIds = new Map<string, string>();
  for (const product of products) {
    const categoryId = categoryIds.get(product.categoryFr);
    if (!categoryId) {
      throw new Error(`Référence manquante pour le produit ${product.name}`);
    }
    const data = {
      name: product.name,
      categoryId,
      /*
       * Les produits amorcés sont **sans fournisseur** (`§14.10`) : le champ
       * est posé explicitement à `null` — le seed **détache** ainsi un
       * produit qui aurait reçu un fournisseur depuis, et converge vers l'état
       * de référence quel que soit l'historique de la base.
       */
      supplierId: null,
      unit: product.unit,
      costPrice: product.costPrice,
      sellPrice: product.sellPrice,
      wholesalePrice: product.wholesalePrice,
      wholesaleMinQty: product.wholesaleMinQty,
      currentStock: product.currentStock,
      alertThreshold: product.alertThreshold,
      trackStock: true,
    };
    const existing = await prisma.product.findUnique({ where: { barcode: product.barcode } });
    if (existing) {
      const updated = await prisma.product.update({ where: { id: existing.id }, data });
      productIds.set(product.barcode, updated.id);
      continue;
    }
    const created = await prisma.product.create({
      data: { ...data, barcode: product.barcode },
    });
    productIds.set(product.barcode, created.id);
  }

  const packParentId = productIds.get(PACK_PARENT_BARCODE);
  const packChildId = productIds.get(PACK_CHILD_BARCODE);
  if (!packParentId || !packChildId) {
    throw new Error("Relation carton → détail introuvable");
  }
  await prisma.product.update({
    where: { id: packParentId },
    data: {
      isParentPack: true,
      childProductId: packChildId,
      packSize: PACK_SIZE,
    },
  });

  for (const batch of batches) {
    const productId = productIds.get(batch.productBarcode);
    if (!productId) {
      throw new Error(`Produit introuvable pour le lot ${batch.batchNumber}`);
    }
    const expirationDate = inDays(batch.expirationOffsetDays);
    /*
     * `createdAt` vaut le **minuit du jour du seed** : il est ainsi
     * l'**ancre** du lot, et non l'instant de l'écriture. L'écart entre
     * l'ancre et la péremption est donc **exactement** l'offset prévu par le
     * CDC (§14.5), et il **ne dépend pas** de l'âge de la base : le contrôle
     * `db:verify` (`RG-006`, `RG-007`) reste exact même après plusieurs
     * jours. Le ré-amorçage réactualise l'ancre **et** la péremption.
     */
    const anchor = atMidnight;
    const existing = await prisma.productBatch.findFirst({
      where: { productId, batchNumber: batch.batchNumber },
    });
    if (existing) {
      await prisma.productBatch.update({
        where: { id: existing.id },
        data: { quantity: batch.quantity, expirationDate, createdAt: anchor },
      });
      continue;
    }
    await prisma.productBatch.create({
      data: {
        productId,
        batchNumber: batch.batchNumber,
        quantity: batch.quantity,
        expirationDate,
        createdAt: anchor,
      },
    });
  }

  for (const user of users) {
    await upsertUser(user);
  }

  const permissionCount = await upsertRolePermissions();

  const existingRegister = await prisma.register.findFirst({ where: { name: "Caisse 1" } });
  if (!existingRegister) {
    await prisma.register.create({
      data: { name: "Caisse 1", isOpen: false, isActive: true },
    });
  }

  for (const expense of expenses) {
    await upsertExpense(expense);
  }

  await prisma.shopSettings.upsert({
    where: { id: "shop-default" },
    update: {
      shopName: "KWAMÉ POS SUPER-APP",
      shopArea: "Logbessou",
      shopPhone: "652310829",
      loyaltyPointValue: 1000,
      currency: "FCFA",
    },
    create: {
      id: "shop-default",
      shopName: "KWAMÉ POS SUPER-APP",
      shopArea: "Logbessou",
      shopPhone: "652310829",
      loyaltyPointValue: 1000,
      currency: "FCFA",
    },
  });

  const [productCount, categoryCount, supplierCount, customerCount, userCount, batchCount, expenseCount, debtCount] =
    await Promise.all([
      prisma.product.count(),
      prisma.category.count(),
      prisma.supplier.count(),
      prisma.customer.count(),
      prisma.user.count(),
      prisma.productBatch.count(),
      prisma.expense.count(),
      prisma.debt.count(),
    ]);

  console.log("Seed terminé — amorçage §14 du CDC");
  console.log(`  produits=${String(productCount)} categories=${String(categoryCount)} fournisseurs=${String(supplierCount)}`);
  console.log(`  clients=${String(customerCount)} utilisateurs=${String(userCount)} lots=${String(batchCount)} depenses=${String(expenseCount)} dettes=${String(debtCount)}`);
  console.log(`  permissions=${String(permissionCount)} (matrice §14.4)`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
