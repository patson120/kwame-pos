import "dotenv/config";
import { PrismaClient, Prisma, Role, DebtStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const failures: string[] = [];
const checks: string[] = [];

function check(label: string, condition: boolean, detail = ""): void {
  if (condition) {
    checks.push(label);
    return;
  }
  failures.push(detail ? `${label} — ${detail}` : label);
}

function checkEqual(label: string, actual: unknown, expected: unknown): void {
  check(label, actual === expected, `attendu ${String(expected)}, obtenu ${String(actual)}`);
}

function daysUntil(date: Date): number {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((target - start) / DAY_IN_MS);
}

/**
 * Début de la journée **locale** d'une date.
 *
 * @param date Date à borner.
 * @returns Le minuit local de cette date.
 */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Nombre de **jours pleins** entre deux dates, à la journée locale près.
 *
 * ## Pourquoi ce calcul existe
 *
 * Le CDC ancre les péremptions des lots du jeu de démonstration sur le **jour
 * du seed** (`§14.5` : un lot à J-30, un lot à J+7). Comparer ces offsets à
 * la date du jour rendait le contrôle `db:verify` **faux** dès que la base
 * vieillissait d'un jour : l'écart mesuré ne valait plus l'offset prévu.
 *
 * L'ancre du lot est son `createdAt` — que le seed fixe au **minuit du jour du
 * seed** : l'écart entre l'ancre et la péremption est donc **exact**, quel que
 * soit l'âge de la base. Le contrôle reste ainsi **exact** au lieu de
 * dépendre du jour de l'exécution.
 *
 * @param from Ancre (date de référence).
 * @param to Date mesurée.
 * @returns L'écart en jours pleins (positif si `to` est postérieure).
 */
function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_IN_MS);
}

async function main(): Promise<void> {
  const [products, categories, suppliers, customers, users, batches, expenses, debts, registers, shifts, settings, logs] =
    await Promise.all([
      prisma.product.count(),
      prisma.category.count(),
      prisma.supplier.count(),
      prisma.customer.count(),
      prisma.user.count(),
      prisma.productBatch.count(),
      prisma.expense.count(),
      prisma.debt.count(),
      prisma.register.count(),
      prisma.shift.count(),
      prisma.shopSettings.count(),
      prisma.auditLog.count(),
    ]);

  const activeRegisters = await prisma.register.count({ where: { isActive: true } });

  checkEqual("§14.9 · 20 produits", products, 20);
  checkEqual("§14.3 · 5 catégories", categories, 5);
  checkEqual("§14.10 · aucun fournisseur amorcé", suppliers, 0);
  checkEqual("§14.6 · aucun client amorcé", customers, 0);
  checkEqual("§14.2 · 3 utilisateurs", users, 3);
  checkEqual("§14.5 · 7 lots de départ", batches, 7);
  checkEqual("§14.7 · 3 dépenses", expenses, 3);
  checkEqual("§14.6 · aucune dette client amorcée", debts, 0);
  check(
    "§14.2 · au moins une caisse, dont une active",
    registers >= 1 && activeRegisters >= 1,
    `caisses : ${String(registers)} · actives : ${String(activeRegisters)}`,
  );
  checkEqual("§14.2 · aucun shift ouvert au démarrage", shifts, 0);
  checkEqual("§12 · 1 ShopSettings", settings, 1);
  checkEqual("SEC-01 · AuditLog vide à l'amorçage", logs, 0);

  const register = await prisma.register.findFirstOrThrow({ where: { name: "Caisse 1" } });
  check(
    "§14.2 · caisse « Caisse 1 » fermée et active",
    !register.isOpen && register.isActive,
    `isOpen : ${String(register.isOpen)} · isActive : ${String(register.isActive)}`,
  );

  const carton = await prisma.product.findUniqueOrThrow({ where: { barcode: "6134001234504" } });
  const nido = await prisma.product.findUniqueOrThrow({ where: { barcode: "6134001234503" } });
  checkEqual("§14.5 · carton parent isParentPack", carton.isParentPack, true);
  checkEqual("§14.5 · carton → enfant Lait Nido", carton.childProductId, nido.id);
  checkEqual("§14.5 · packSize = 24", carton.packSize, 24);
  checkEqual("§14.5 · Lait Nido en rupture (stock 0)", nido.currentStock, 0);
  checkEqual("§14.5 · Lait Nido ne porte pas de lot propre", await prisma.productBatch.count({ where: { productId: nido.id } }), 0);

  const productsWithBatches = await prisma.product.findMany({
    where: { batches: { some: {} } },
    include: { batches: true },
  });
  for (const product of productsWithBatches) {
    const sum = product.batches.reduce((total, batch) => total + batch.quantity, 0);
    checkEqual(
      `§14.5 · invariant Σ lots = currentStock (${product.name})`,
      sum,
      product.currentStock,
    );
  }

  const lotNido = await prisma.productBatch.findFirstOrThrow({ where: { batchNumber: "LOT-NIDO-001" } });
  checkEqual("§14.5 · LOT-NIDO-001 sur Carton Nido", lotNido.productId, carton.id);
  checkEqual("§14.5 · LOT-NIDO-001 quantité 12", lotNido.quantity, 12);
  /*
   * `RG-007` : le lot témoin est **à J-30** de son ancre de seed, et il reste
   * **dans la fenêtre d'alerte** (`≤ 30 j`) à la date du jour — condition
   * nécessaire pour que l'alerte J-30 soit **visible** dans l'application.
   */
  const nidoOffset = daysBetween(lotNido.createdAt, lotNido.expirationDate);
  const nidoRemaining = daysUntil(lotNido.expirationDate);
  check(
    "RG-007 · LOT-NIDO-001 à J-30",
    nidoOffset === 30 && nidoRemaining <= 30,
    `offset ${String(nidoOffset)} j (attendu 30), reste ${String(nidoRemaining)} j — réamorcer si la base est datée`,
  );

  const lotTomate = await prisma.productBatch.findFirstOrThrow({ where: { batchNumber: "LOT-TOMATE-001" } });
  checkEqual(
    "RG-006 · lot FEFO le plus proche à J+7",
    daysBetween(lotTomate.createdAt, lotTomate.expirationDate),
    7,
  );

  /*
   * Le jeu de démonstration ne contient **ni client ni fournisseur**
   * (`§14.6`, `§14.10` amendés) : les données de tiers sont saisies par
   * l'utilisateur. Les contrôles de structure ci-dessous restent vérifiés
   * (schéma, agrégats, invariants du grand livre) — ils ne dépendent pas du
   * contenu du seed.
   */
  const orphanClientDebts = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
    SELECT COUNT(*)::bigint AS count
    FROM "Debt" d
    LEFT JOIN "Customer" c ON d."customerId" = c."id"
    WHERE c."id" IS NULL
  `);
  checkEqual(
    "§14.6 · aucune dette client sans client",
    Number(orphanClientDebts[0]?.count ?? 0),
    0,
  );

  const orphanSupplierDebts = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
    SELECT COUNT(*)::bigint AS count
    FROM "SupplierDebt" d
    LEFT JOIN "Supplier" s ON d."supplierId" = s."id"
    WHERE s."id" IS NULL
  `);
  checkEqual(
    "FCT-603 · aucune dette fournisseur sans fournisseur",
    Number(orphanSupplierDebts[0]?.count ?? 0),
    0,
  );

  // Grand livre des dettes fournisseurs (amendement CDC v2.7, schéma v2.5) —
  // FCT-603, RG-030. L'agrégat `Supplier.unpaidBalance` doit être réconcilié
  // avec la somme des dettes ouvertes du fournisseur.
  const supplierDebts = await prisma.supplierDebt.findMany({
    select: {
      id: true,
      label: true,
      purchaseOrderId: true,
      totalAmount: true,
      paidAmount: true,
      status: true,
      supplier: { select: { id: true, name: true, unpaidBalance: true } },
    },
  });

  check(
    "§12 v2.5 · modèle SupplierDebt présent",
    (await prisma.$queryRaw<Array<{ table_name: string }>>(Prisma.sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'SupplierDebt'
    `)).length === 1,
  );
  check(
    "§12 v2.5 · modèle SupplierDebtPayment présent",
    (await prisma.$queryRaw<Array<{ table_name: string }>>(Prisma.sql`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'SupplierDebtPayment'
    `)).length === 1,
  );
  check(
    "CDC v2.22 · DebtPayment.remainingAfter présent (solde restant dû figé)",
    (await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'DebtPayment'
        AND column_name = 'remainingAfter'
    `)).length === 1,
  );
  check(
    "CDC v2.22 · DebtPayment.userId présent (caissier figé sur le reçu)",
    (await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'DebtPayment'
        AND column_name = 'userId'
    `)).length === 1,
  );

  /*
   * `FCT-603` : l'agrégat `Supplier.unpaidBalance` est réconcilié avec la
   * somme des dettes **ouvertes** du fournisseur — invariant vérifié pour
   * **tout** fournisseur présent en base, indépendamment du seed.
   */
  for (const supplier of await prisma.supplier.findMany({
    select: { id: true, name: true, unpaidBalance: true },
  })) {
    const openTotal = supplierDebts
      .filter((debt) => debt.supplier.id === supplier.id)
      .map((debt) => Number(debt.totalAmount) - Number(debt.paidAmount))
      .filter((amount) => amount > 0)
      .reduce((total, amount) => total + amount, 0);

    checkEqual(
      `FCT-603 · grand livre réconcilié avec l'agrégat (${supplier.name})`,
      openTotal,
      Number(supplier.unpaidBalance),
    );
  }

  check(
    "FCT-603 · le solde d'ouverture est porté par une dette sans bon de commande",
    supplierDebts
      .filter((debt) => debt.purchaseOrderId === null)
      .every((debt) => debt.label.length > 0),
  );
  check(
    "FCT-603 · aucune dette fournisseur en PAID sans règlement intégral",
    supplierDebts.every(
      (debt) => debt.status !== "PAID" || Number(debt.paidAmount) >= Number(debt.totalAmount),
    ),
  );
  /*
   * `RG-030` : les dettes fournisseurs sont **distinctes** des dettes clients —
   * aucun enregistrement ne peut appartenir aux deux grands livres.
   */
  const mixedDebts = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
    SELECT COUNT(*)::bigint AS count
    FROM "Debt" d
    JOIN "Supplier" s ON d."customerId" = s."id"
    UNION ALL
    SELECT COUNT(*)::bigint AS count
    FROM "SupplierDebt" d
    JOIN "Customer" c ON d."supplierId" = c."id"
  `);
  checkEqual(
    "RG-030 · les dettes fournisseurs ne sont pas des dettes clients",
    mixedDebts.reduce((total, row) => total + Number(row.count), 0),
    0,
  );

  const expectedUsers = [
    { email: "admin@kwame.cm", pin: "1234", role: Role.ADMIN, password: "Admin@2026" },
    { email: "marie@kwame.cm", pin: "1111", role: Role.MANAGER, password: null },
    { email: "jean@kwame.cm", pin: "2222", role: Role.CASHIER, password: null },
  ];
  for (const expected of expectedUsers) {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: expected.email } });
    checkEqual(`§14.2 · rôle ${expected.email}`, user.role, expected.role);
    check(
      `FCT-106 · PIN hashé (bcrypt) pour ${expected.email}`,
      /^\$2[aby]\$\d{2}\$/.test(user.pinCode),
      `hash inattendu : ${user.pinCode.slice(0, 7)}…`,
    );
    check(
      `FCT-106 · PIN démo vérifiable pour ${expected.email}`,
      bcrypt.compareSync(expected.pin, user.pinCode),
    );
    // Amendement CDC v2.4 : `passwordHash` ne contient que le hachage bcrypt du
    // mot de passe (ADMIN/MANAGER) ; il ne doit jamais contenir de clair.
    if (expected.password === null) {
      checkEqual(`§12 v2.3 · aucun mot de passe pour ${expected.email}`, user.passwordHash, null);
    } else {
      check(
        `FCT-102 · mot de passe hashé (bcrypt) pour ${expected.email}`,
        user.passwordHash !== null && /^\$2[aby]\$\d{2}\$/.test(user.passwordHash),
        "passwordHash absent ou non bcrypt",
      );
      check(
        `FCT-102 · mot de passe démo vérifiable pour ${expected.email}`,
        user.passwordHash !== null && bcrypt.compareSync(expected.password, user.passwordHash),
      );
    }
  }

  // Matrice de permissions — CDC §14.4 (amendement v2.6) : l'état initial des
  // octrois doit correspondre à la matrice de référence du CDC.
  const expectedPermissions: ReadonlyArray<{ role: Role; capability: string }> = [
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
    { role: Role.MANAGER, capability: "checkout" },
    { role: Role.MANAGER, capability: "debts" },
    { role: Role.MANAGER, capability: "stock" },
    { role: Role.MANAGER, capability: "purchases" },
    { role: Role.MANAGER, capability: "discounts" },
    { role: Role.MANAGER, capability: "cashClose" },
    { role: Role.MANAGER, capability: "reports" },
    { role: Role.MANAGER, capability: "management" },
    { role: Role.CASHIER, capability: "checkout" },
    { role: Role.CASHIER, capability: "debts" },
  ];
  const grantedPermissions = await prisma.rolePermission.findMany();
  checkEqual(
    "§14.4 · matrice des permissions amorcée",
    grantedPermissions.length,
    expectedPermissions.length,
  );
  for (const expected of expectedPermissions) {
    const row = grantedPermissions.find(
      (candidate) =>
        candidate.role === expected.role && candidate.capability === expected.capability,
    );
    check(
      `§14.4 · ${expected.role} possède ${expected.capability}`,
      row !== undefined && row.granted,
      `permission absente ou refusée : ${expected.role}/${expected.capability}`,
    );
  }
  check(
    "FCT-112 · MANAGER sans la permission users (lecture seule)",
    !grantedPermissions.some(
      (candidate) => candidate.role === Role.MANAGER && candidate.capability === "users",
    ),
    "MANAGER ne doit pas disposer de la permission users",
  );

  const shop = await prisma.shopSettings.findFirstOrThrow();
  checkEqual("FCT-702 · règle de fidélité 1 000 FCFA = 1 point", shop.loyaltyPointValue, 1000);
  checkEqual("§12 · devise FCFA", shop.currency, "FCFA");

  const decimalColumns = await prisma.$queryRaw<Array<{ table_name: string; column_name: string; data_type: string; numeric_precision: number | null; numeric_scale: number | null }>>(Prisma.sql`
    SELECT table_name, column_name, data_type, numeric_precision, numeric_scale
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'numeric'
  `);
  const nonCompliantDecimals = decimalColumns.filter(
    (column) => column.numeric_precision !== 12 || column.numeric_scale !== 2,
  );
  checkEqual(
    "§12 v2.1 · tous les montants en Decimal(12,2)",
    nonCompliantDecimals.map((column) => `${column.table_name}.${column.column_name}`).join(", "),
    "",
  );

  const floatColumns = await prisma.$queryRaw<Array<{ table_name: string; column_name: string }>>(Prisma.sql`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type IN ('double precision', 'real')
  `);
  const expectedFloatColumns = [
    "Product.currentStock",
    "Product.alertThreshold",
    "Product.wholesaleMinQty",
    "Product.packSize",
    "ProductBatch.quantity",
    "StockMovement.quantity",
    "PurchaseOrderItem.quantity",
    "SaleItem.quantity",
  ].sort();
  const actualFloatColumns = floatColumns
    .map((column) => `${column.table_name}.${column.column_name}`)
    .sort();
  checkEqual("§12 v2.1 · Float réservé aux quantités", actualFloatColumns.join(", "), expectedFloatColumns.join(", "));

  const auditColumns = await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'AuditLog'
  `);
  const auditColumnNames = auditColumns.map((column) => column.column_name).sort();
  checkEqual(
    "SEC-01 · AuditLog append-only (pas de updatedAt)",
    auditColumnNames.join(", "),
    "action, createdAt, details, id, userId",
  );

  const saleColumns = await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Sale'
  `);
  const saleColumnNames = saleColumns.map((column) => column.column_name);
  check("§12 v2.2 · champ mort taxAmount supprimé", !saleColumnNames.includes("taxAmount"));
  check("FCT-702 · points gagnés stockés sur la vente", saleColumnNames.includes("loyaltyPointsEarned"));

  const shiftColumns = await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Shift'
  `);
  const shiftColumnNames = shiftColumns.map((column) => column.column_name);
  check("RG-025 · Float MoMo suivi séparément", shiftColumnNames.includes("momoFloat"));
  check("RG-025 · Float Orange Money suivi séparément", shiftColumnNames.includes("orangeFloat"));

  /*
   * `RG-018` : le statut d'une dette client est **cohérent** avec son
   * règlement — invariant vérifié pour toute dette présente en base,
   * indépendamment du contenu du seed.
   */
  const clientDebts = await prisma.debt.findMany({
    select: { status: true, totalAmount: true, paidAmount: true },
  });
  check(
    "RG-018 · une dette client intégralement payée n'est pas PENDING",
    clientDebts.every(
      (debt) =>
        debt.status !== DebtStatus.PENDING ||
        Number(debt.paidAmount) < Number(debt.totalAmount),
    ),
  );
  check(
    "RG-018 · une dette client en PAID est intégralement réglée",
    clientDebts.every(
      (debt) =>
        debt.status !== DebtStatus.PAID ||
        Number(debt.paidAmount) >= Number(debt.totalAmount),
    ),
  );

  // CDC v2.9 · `SaleItem.note` (FCT-305) et `Sale.paymentMethod` nullable
  // (ticket suspendu non encaisse).
  const saleItemColumns = await prisma.$queryRaw<Array<{ column_name: string }>>(Prisma.sql`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'SaleItem'
  `);
  const saleItemColumnNames = saleItemColumns.map((column) => column.column_name);
  check("FCT-305 · note de ligne portée par SaleItem", saleItemColumnNames.includes("note"));

  const salesWithoutMethod = await prisma.sale.count({
    where: { status: "PAID", paymentMethod: null },
  });
  checkEqual("CDC v2.9 · une vente PAID porte toujours un mode de paiement", salesWithoutMethod, 0);

  const openSalesWithMethod = await prisma.sale.count({
    where: { status: "OPEN", paymentMethod: { not: null } },
  });
  checkEqual("CDC v2.9 · un ticket suspendu n'a aucun mode de paiement", openSalesWithMethod, 0);

  // CDC v2.10 · `SaleItem.isWholesale` : l'indicateur « prix de gros » est
  // fige a la suspension (RG-008, FCT-309) — il ne doit jamais contredire le
  // prix applique.
  //
  // Le controle porte sur les tickets **suspendus** (`OPEN`) uniquement : une
  // ligne `PAID` est un **fait historique**, et son indicateur reste vrai meme
  // si le catalogue a renegocie depuis. Verifier l'indicateur d'une vente
  // encaissee contre le tarif **courant** la declarerait a tort non
  // coherente.
  const wholesaleItems = await prisma.saleItem.findMany({
    where: { sale: { status: "OPEN" } },
    select: {
      isWholesale: true,
      unitPrice: true,
      product: { select: { wholesalePrice: true } },
    },
  });
  const inconsistentWholesale = wholesaleItems.filter(
    (item) =>
      item.isWholesale &&
      item.product.wholesalePrice !== null &&
      item.unitPrice.toString() !== item.product.wholesalePrice.toString(),
  );
  checkEqual(
    "CDC v2.10 · un indicateur « prix de gros » est coherent avec le prix applique",
    inconsistentWholesale.length,
    0,
  );

  // CDC v2.11 · un ticket **suspendu** (`OPEN`) porte un numero `SUSP-...` :
  // il n'immobilise pas un numero de **recu** (`REC-...`), qui reste reserve
  // aux ventes validees (`P3.8`) — la sequence des recus reste contigue.
  const openTickets = await prisma.sale.findMany({
    where: { status: "OPEN" },
    select: { invoiceNo: true, soldAt: true },
  });
  checkEqual(
    "CDC v2.11 · un ticket suspendu porte un numero SUSP- (jamais REC-)",
    openTickets.filter((sale) => !sale.invoiceNo.startsWith("SUSP-")).length,
    0,
  );
  checkEqual(
    "CDC v2.11 · un ticket suspendu ne porte aucune date de vente (soldAt)",
    openTickets.filter((sale) => sale.soldAt !== null).length,
    0,
  );

  // CDC v2.13 · une ligne au prix detail **derogue** (RG-008) est marquee
  // et ne peut pas porter l'indicateur « prix de gros » : les deux statuts
  // sont exclusifs, et figes a la suspension.
  const derogatedItems = await prisma.saleItem.findMany({
    where: { detailPriceAuthorized: true },
    select: { isWholesale: true, sale: { select: { status: true } } },
  });
  checkEqual(
    "CDC v2.13 · une ligne deroguee ne porte jamais l'indicateur « prix de gros »",
    derogatedItems.filter((item) => item.isWholesale).length,
    0,
  );
  checkEqual(
    "CDC v2.13 · une ligne deroguee appartient a un ticket suspendu ou encaisse",
    derogatedItems.filter((item) => item.sale.status === "OPEN" || item.sale.status === "PAID").length,
    derogatedItems.length,
  );

  // CDC v2.16 · `MovementType.SALE_CANCEL` : le remboursement d'une vente
  // (FCT-408) reintegre le stock par un mouvement dedie, signe positif.
  const movementTypeValues = await prisma.$queryRaw<Array<{ enumlabel: string }>>(Prisma.sql`
    SELECT enumlabel
    FROM pg_enum
    JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
    WHERE typname = 'MovementType'
  `);
  const movementTypeLabels = movementTypeValues.map((value) => value.enumlabel);
  check(
    "FCT-408 · un type de mouvement SALE_CANCEL existe (remboursement)",
    movementTypeLabels.includes("SALE_CANCEL"),
  );

  const negativeCancelMovements = await prisma.stockMovement.count({
    where: { type: "SALE_CANCEL", quantity: { lt: 0 } },
  });
  checkEqual(
    "FCT-408 · un mouvement SALE_CANCEL reintegre le stock (quantite positive)",
    negativeCancelMovements,
    0,
  );

  const refundedSalesWithoutCancel = await prisma.sale.count({
    where: { status: "REFUNDED", stockMovements: { none: { type: "SALE_CANCEL" } } },
  });
  checkEqual(
    "FCT-408 · toute vente REFUNDED porte au moins un mouvement SALE_CANCEL",
    refundedSalesWithoutCancel,
    0,
  );

  // CDC v2.18 · le solde de fidelite affiche sur le recu est **fige** sur la
  // vente : une reimpression doit afficher le meme solde que le recu du jour
  // de la vente (FCT-407, FCT-702).
  const salesWithPoints = await prisma.sale.findMany({
    where: { loyaltyPointsEarned: { gt: 0 } },
    select: { loyaltyPointsEarned: true, loyaltyPointsBalanceAfter: true },
  });
  checkEqual(
    "CDC v2.18 · toute vente ayant gagne des points porte un solde de fidelite fige",
    salesWithPoints.filter((sale) => sale.loyaltyPointsBalanceAfter === null).length,
    0,
  );
  checkEqual(
    "CDC v2.18 · le solde de fidelite fige couvre les points gagnes par la vente",
    salesWithPoints.filter(
      (sale) =>
        sale.loyaltyPointsBalanceAfter !== null &&
        sale.loyaltyPointsBalanceAfter < sale.loyaltyPointsEarned,
    ).length,
    0,
  );

  // CDC v2.21 · la conversion de fidelite est **figee** sur la vente : les
  // points consommes sont un fait constate, jamais reconstruit (FCT-702,
  // FCT-407, FCT-408).
  const salesWithRedeemedPoints = await prisma.sale.findMany({
    where: { loyaltyPointsRedeemed: { gt: 0 } },
    select: {
      customerId: true,
      loyaltyPointsRedeemed: true,
      loyaltyPointsBalanceAfter: true,
      discountAmount: true,
      subTotal: true,
      totalAmount: true,
    },
  });
  checkEqual(
    "CDC v2.21 · toute vente ayant converti des points porte un client",
    salesWithRedeemedPoints.filter((sale) => sale.customerId === null).length,
    0,
  );
  checkEqual(
    "CDC v2.21 · toute vente ayant converti des points porte un solde de fidelite fige",
    salesWithRedeemedPoints.filter(
      (sale) => sale.loyaltyPointsBalanceAfter === null,
    ).length,
    0,
  );
  checkEqual(
    "CDC v2.21 · toute vente ayant converti des points porte une remise et un total coherent",
    salesWithRedeemedPoints.filter(
      (sale) =>
        sale.discountAmount.lessThanOrEqualTo(0) ||
        !sale.subTotal.minus(sale.discountAmount).equals(sale.totalAmount),
    ).length,
    0,
  );

  console.log(`Contrôles réussis : ${String(checks.length)}`);
  for (const label of checks) {
    console.log(`  ✓ ${label}`);
  }
  if (failures.length > 0) {
    console.error(`\nContrôles en échec : ${String(failures.length)}`);
    for (const failure of failures) {
      console.error(`  ✗ ${failure}`);
    }
    process.exitCode = 1;
  }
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
