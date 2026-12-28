/**
 * Seed d'amorçage — **état de production** d'une boutique.
 *
 * ## Ce que le seed installe
 *
 * | Élément | Quantité | Rôle |
 * | :--- | :---: | :--- |
 * | Catégories | 5 | la grille du catalogue (`§14.3`) |
 * | Utilisateurs | 3 | un `ADMIN`, un `MANAGER`, un `CASHIER` (`§14.2`) |
 * | Permissions | 21 | la matrice de référence rôle → permission (`§14.4`) |
 * | Caisse | 1 | « Caisse 1 », active, fermée, sans shift (`§14.2`) |
 * | Réglages de boutique | 1 | nom, devise, règle de fidélité (`§14.1`) |
 * | Charges | 3 | loyer, ENEO, Camwater (`§14.7`) |
 *
 * ## Ce que le seed n'installe **pas** — et pourquoi
 *
 * - **aucun produit** : le catalogue de la boutique réelle est **saisi par le
 *   gérant** dans l'application (écran `/inventory`). L'amorçage ne doit pas
 *   y laisser de marchandise fictive ;
 * - **aucun client, aucune dette client** (`§14.6`), **aucun fournisseur,
 *   aucune dette fournisseur** (`§14.10`) : ce sont des **données financières**
 *   fictives, sans place dans une base de production ;
 * - **aucune vente, aucun mouvement de stock, aucune trace d'audit** : une base
 *   amorcée est une base **vierge** de toute écriture métier.
 *
 * ## Le catalogue de démonstration
 *
 * Les **20 produits** et les **7 lots** du § 14.5 ne sont pas perdus : ils
 * sont le **référentiel de la recette** (scénario du reçu de référence,
 * `TEMPLATE_RECU.md`, § 14.8) et vivent dans un module **pur**
 * (`prisma/data/demo-catalogue.ts`), chargé **à la demande** :
 *
 * ```bash
 * npm run db:seed:demo     # charge le catalogue de démonstration
 * npm run db:purge-demo    # le repurge (retour à l'état de production)
 * ```
 *
 * ## Idempotence
 *
 * Le seed est **idempotent** : catégories et utilisateurs sont upsertés (par
 * nom, par e-mail), la caisse et les réglages par identifiant, les permissions
 * par couple rôle → permission. Rejouer le seed ne crée **aucun** doublon.
 */

import "dotenv/config";
import { PrismaClient, Role, Language } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const today = new Date();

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

  console.log("Seed terminé — amorçage §14 du CDC (état de production)");
  console.log(
    `  produits=${String(productCount)} (le catalogue est saisi par le gérant) categories=${String(categoryCount)} fournisseurs=${String(supplierCount)}`,
  );
  console.log(
    `  clients=${String(customerCount)} utilisateurs=${String(userCount)} lots=${String(batchCount)} depenses=${String(expenseCount)} dettes=${String(debtCount)}`,
  );
  console.log(`  permissions=${String(permissionCount)} (matrice §14.4)`);
  console.log(
    "  catalogue de démonstration : « npm run db:seed:demo » (recette) — « npm run db:purge-demo » (retour)",
  );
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
