import { describe, expect, it } from "vitest";

import {
  aggregateCustomerDebtLevel,
  cameroonBusinessDate,
  computeCreditGauge,
  computeCustomerOutstandingCents,
  computeDebtDaysLate,
  computeDebtLevel,
  DEBT_DUE_SOON_DAYS,
  DEBT_URGENT_DAYS,
  isUrgentDebt,
  type OutstandingDebtSnapshot,
} from "@/lib/customers-debts";
import {
  convertDiscountToPoints,
  convertPointsToDiscount,
  DEFAULT_LOYALTY_POINT_VALUE,
} from "@/lib/customers-loyalty";
import {
  extractPhoneDigits,
  isCanonicalCameroonPhone,
  normalizeCameroonPhone,
} from "@/lib/customers-phone";
import {
  buildCustomersHref,
  parseCustomersQuery,
} from "@/lib/customers-query";
import {
  DEFAULT_CUSTOMER_DEBT_SORT,
  isCustomerDebtSortKey,
} from "@/lib/customers-types";
import {
  buildReceiptWhatsAppLink,
  normalizeReceiptPhone,
} from "@/lib/pos-receipt";
import {
  isMaskedShopPhone,
  validateShopPhone,
} from "@/lib/settings-phone";
import { validateShopSettings } from "@/lib/settings-validation";
import {
  canManageCustomers,
  canViewCustomers,
} from "@/server/customers/guards";
import { canEditSettings } from "@/server/settings/guards";
import { validateCustomerInput } from "@/server/customers/validation";

/**
 * Tests du **domaine pur** du sous-lot `P4.1` — `FCT-701`, `FCT-702`,
 * `FCT-703`, `RG-018`, `RG-029`, décisions `D2` à `D8`, `D12` de
 * l'architecte.
 *
 * ## Aucune dépendance à « aujourd'hui »
 *
 * Toutes les fonctions de calcul du carnet reçoivent une **date de
 * référence injectée** (`D7`, `D13`) : les tests sont donc **rejouables** et
 * ne deviennent pas caducs le lendemain.
 *
 * ## Aucun accès à la base
 *
 * Ce fichier n'ouvre **aucune** connexion : il vérifie les règles pures
 * (normalisation du téléphone, statuts calculés, encours, jauge, conversion
 * des points, validations, garde-fous).
 */

/** Date de référence injectée dans tous les tests du carnet. */
const TODAY = "2026-06-15";

describe("normalisation du téléphone (D3, FCT-701)", () => {
  it("accepte les formes courantes et les ramène au format canonique", () => {
    for (const raw of [
      "677122333",
      "6 77 12 23 33",
      "6-77-12-23-33",
      "6.77.12.23.33",
      "(6) 77 12 23 33",
      "+237 6 77 12 23 33",
      "+237677122333",
      "00237 6 77 12 23 33",
      "00237677122333",
      "237677122333",
    ]) {
      const result = normalizeCameroonPhone(raw);

      expect(result.ok).toBe(true);
      expect(result.ok ? result.value : "").toBe("677122333");
    }
  });

  it("accepte le fixe camerounais (9 chiffres commençant par 2)", () => {
    const result = normalizeCameroonPhone("233 42 01 23");

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value : "").toBe("233420123");
  });

  it("ramène deux saisies du même numéro à la même valeur", () => {
    // C'est ce qui rend l'unicité de `Customer.phone` **réelle** : deux
    // écritures du même numéro ne peuvent pas créer deux clients.
    const first = normalizeCameroonPhone("+237 6 77 12 23 33");
    const second = normalizeCameroonPhone("677122333");

    expect(first.ok && second.ok).toBe(true);
    expect(first.ok ? first.value : "").toBe(second.ok ? second.value : "");
  });

  it("ne confond pas un fixe commençant par 237 et l'indicatif pays", () => {
    const result = normalizeCameroonPhone("237420123");

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value : "").toBe("237420123");
  });

  it("refuse toute forme qui n'est pas un numéro camerounais", () => {
    for (const raw of [
      "",
      "67711223",
      "6771223334",
      "877112233",
      "077112233",
      "abcdefghi",
      "6 77 12 23",
    ]) {
      expect(normalizeCameroonPhone(raw).ok).toBe(false);
    }
  });

  it("reconnaît la forme canonique et extrait les chiffres d'une saisie", () => {
    expect(isCanonicalCameroonPhone("677122333")).toBe(true);
    expect(isCanonicalCameroonPhone("+237 6 77 12 23 33")).toBe(false);
    expect(extractPhoneDigits("+237 6 77 12 23 33")).toBe("237677122333");
  });
});

describe("statut calculé d'une dette (D7, FCT-703, RG-018)", () => {
  it("classe l'échéance du jour en « échéance proche », pas en retard", () => {
    expect(computeDebtLevel(TODAY, TODAY)).toBe("dueSoon");
    expect(computeDebtDaysLate(TODAY, TODAY)).toBe(0);
  });

  it("classe une échéance dépassée en « en retard » 🔴", () => {
    expect(computeDebtLevel("2026-06-14", TODAY)).toBe("overdue");
    expect(computeDebtDaysLate("2026-06-14", TODAY)).toBe(1);
    expect(computeDebtDaysLate("2026-06-01", TODAY)).toBe(14);
  });

  it("classe l'échéance proche jusqu'au 7e jour 🟡", () => {
    expect(DEBT_DUE_SOON_DAYS).toBe(7);
    expect(computeDebtLevel("2026-06-22", TODAY)).toBe("dueSoon");
    expect(computeDebtLevel("2026-06-23", TODAY)).toBe("onTrack");
  });

  it("classe une échéance lointaine en « en cours » 🟢", () => {
    expect(computeDebtLevel("2026-07-15", TODAY)).toBe("onTrack");
    expect(computeDebtDaysLate("2026-07-15", TODAY)).toBe(-30);
  });

  it("ne déclare urgente qu'une dette de plus de 30 jours de retard", () => {
    expect(DEBT_URGENT_DAYS).toBe(30);
    expect(isUrgentDebt(30)).toBe(false);
    expect(isUrgentDebt(31)).toBe(true);
  });

  it("agrège le statut d'un client : le plus défavorable l'emporte", () => {
    expect(aggregateCustomerDebtLevel([])).toBeNull();
    expect(aggregateCustomerDebtLevel(["onTrack", "onTrack"])).toBe("onTrack");
    expect(aggregateCustomerDebtLevel(["onTrack", "dueSoon"])).toBe("dueSoon");
    expect(aggregateCustomerDebtLevel(["dueSoon", "overdue"])).toBe("overdue");
    expect(aggregateCustomerDebtLevel(["overdue", "dueSoon", "onTrack"])).toBe(
      "overdue",
    );
  });

  it("calcule le jour d'affaires camerounais (UTC+01:00)", () => {
    // 23 h 30 UTC = 00 h 30 le lendemain à Yaoundé.
    expect(cameroonBusinessDate(new Date("2026-06-15T23:30:00.000Z"))).toBe(
      "2026-06-16",
    );
    // 22 h 30 UTC = 23 h 30 le jour même à Yaoundé.
    expect(cameroonBusinessDate(new Date("2026-06-15T22:30:00.000Z"))).toBe(
      "2026-06-15",
    );
  });
});

describe("encours d'un client (D6)", () => {
  const debts: readonly OutstandingDebtSnapshot[] = [
    { totalAmountCents: 2_000_000, paidAmountCents: 0, status: "PENDING" },
    {
      totalAmountCents: 3_000_000,
      paidAmountCents: 1_000_000,
      status: "PARTIAL",
    },
    {
      totalAmountCents: 5_000_000,
      paidAmountCents: 5_000_000,
      status: "PAID",
    },
    { totalAmountCents: 1_500_000, paidAmountCents: 0, status: "OVERDUE" },
  ];

  it("additionne les dettes non soldées et exclut les dettes soldées", () => {
    // 20 000 (PENDING) + 20 000 (PARTIAL restant) + 15 000 (OVERDUE).
    expect(computeCustomerOutstandingCents(debts)).toBe(5_500_000);
  });

  it("vaut zéro pour un client sans dette", () => {
    expect(computeCustomerOutstandingCents([])).toBe(0);
  });

  it("ne laisse pas une dette surpayée compenser les autres dettes", () => {
    expect(
      computeCustomerOutstandingCents([
        { totalAmountCents: 1_000_000, paidAmountCents: 1_500_000, status: "PARTIAL" },
        { totalAmountCents: 2_000_000, paidAmountCents: 0, status: "PENDING" },
      ]),
    ).toBe(2_000_000);
  });
});

describe("jauge du plafond consommé (D8)", () => {
  it("affiche trois états distincts", () => {
    expect(computeCreditGauge({ consumedCents: 0, limitCents: 10_000_000 }).level).toBe(
      "low",
    );
    expect(
      computeCreditGauge({ consumedCents: 7_499_999, limitCents: 10_000_000 })
        .level,
    ).toBe("low");
    expect(
      computeCreditGauge({ consumedCents: 7_500_000, limitCents: 10_000_000 })
        .level,
    ).toBe("medium");
    expect(
      computeCreditGauge({ consumedCents: 9_999_999, limitCents: 10_000_000 })
        .level,
    ).toBe("medium");
    expect(
      computeCreditGauge({ consumedCents: 10_000_000, limitCents: 10_000_000 })
        .level,
    ).toBe("high");
    expect(
      computeCreditGauge({ consumedCents: 12_000_000, limitCents: 10_000_000 })
        .level,
    ).toBe("high");
  });

  it("exprime la part consommée en pourcentage entier", () => {
    const gauge = computeCreditGauge({
      consumedCents: 2_500_000,
      limitCents: 10_000_000,
    });

    expect(gauge.percent).toBe(25);
    expect(gauge.consumedCents).toBe(2_500_000);
    expect(gauge.limitCents).toBe(10_000_000);
    expect(gauge.remainingCents).toBe(7_500_000);
    expect(gauge.hasLimit).toBe(true);
    expect(gauge.isExceeded).toBe(false);
  });

  it("ne divise jamais par zéro quand le plafond est nul", () => {
    const empty = computeCreditGauge({ consumedCents: 0, limitCents: 0 });

    expect(empty.hasLimit).toBe(false);
    expect(empty.level).toBe("low");
    expect(empty.percent).toBe(0);
    expect(empty.isExceeded).toBe(false);
    expect(empty.remainingCents).toBe(0);

    // Un encours sur un plafond nul est un crédit **dépassé** : le crédit est
    // bloqué (`RG-015`).
    const exceeded = computeCreditGauge({ consumedCents: 5_000, limitCents: 0 });

    expect(exceeded.hasLimit).toBe(false);
    expect(exceeded.level).toBe("high");
    expect(exceeded.isExceeded).toBe(true);
  });

  it("cohérence encours / plafond : le crédit est bloqué à partir de 100 %", () => {
    const gauge = computeCreditGauge({
      consumedCents: 10_000_000,
      limitCents: 10_000_000,
    });

    expect(gauge.isExceeded).toBe(true);
    expect(gauge.remainingCents).toBe(0);
  });

  it("reste exact sur des montants qui dépassent l'entier sûr", () => {
    // `Decimal(12, 2)` admet 10^12 FCFA : 10^14 centimes. Le ratio est
    // calculé en arithmétique entière, jamais en flottant (`RG-014`).
    const gauge = computeCreditGauge({
      consumedCents: 1_000_000_000_000,
      limitCents: 10_000_000_000_000,
    });

    expect(gauge.percent).toBe(10);
    expect(gauge.level).toBe("low");
    expect(gauge.remainingCents).toBe(9_000_000_000_000);
  });
});

describe("conversion des points de fidélité (D5, FCT-702)", () => {
  it("convertit les points en remise, multiple exact de la valeur du point", () => {
    const result = convertPointsToDiscount(3, DEFAULT_LOYALTY_POINT_VALUE);

    expect(result.ok).toBe(true);
    expect(result.ok ? result.discountCents : 0).toBe(300_000);
    expect(result.ok ? result.discountAmount : "").toBe("3000.00");
  });

  it("arronde au multiple de la valeur du point, jamais au centime", () => {
    // 3 500 FCFA avec un point valant 1 000 FCFA : 3 points et 500 FCFA de
    // reste, donc 3 points → 3 000 FCFA exactement.
    const result = convertDiscountToPoints(350_000, 1_000);

    expect(result.ok).toBe(true);
    expect(result.ok ? result.points : 0).toBe(3);
    expect(result.ok ? result.discountCents : 0).toBe(300_000);
    expect(result.ok ? result.discountAmount : "").toBe("3000.00");
  });

  it("reste exact avec une valeur de point non múltiplier de 1 000", () => {
    const result = convertDiscountToPoints(350_000, 500);

    expect(result.ok).toBe(true);
    expect(result.ok ? result.points : 0).toBe(7);
    expect(result.ok ? result.discountAmount : "").toBe("3500.00");
  });

  it("accepte zéro point et refuse les saisies invalides", () => {
    const zero = convertPointsToDiscount(0, 1_000);

    expect(zero.ok).toBe(true);
    expect(zero.ok ? zero.discountCents : -1).toBe(0);

    expect(convertPointsToDiscount(-1, 1_000).ok).toBe(false);
    expect(convertPointsToDiscount(1.5, 1_000).ok).toBe(false);
    expect(convertPointsToDiscount(10, 0).ok).toBe(false);
    expect(convertPointsToDiscount(10, -100).ok).toBe(false);
    expect(convertPointsToDiscount(10, 1.5).ok).toBe(false);
  });
});

describe("validation de la saisie client (D2, D3, FCT-701)", () => {
  const valid = {
    name: "Marthe Ngo Bassong",
    phone: "+237 6 77 12 23 33",
    address: "Bamboushe",
    preferredLang: "FR",
    creditLimit: "50000",
  };

  it("normalise une saisie valide", () => {
    const result = validateCustomerInput(valid);

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value.phone : "").toBe("677122333");
    expect(result.ok ? result.value.creditLimit : "").toBe("50000.00");
    expect(result.ok ? result.value.preferredLang : "").toBe("FR");
  });

  it("refuse un nom trop court", () => {
    const result = validateCustomerInput({ ...valid, name: "A" });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-name");
  });

  it("refuse un quartier trop long avec un code distinct de celui du nom", () => {
    const result = validateCustomerInput({
      ...valid,
      address: "x".repeat(121),
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-address");
  });

  it("refuse un téléphone non camerounais", () => {
    const result = validateCustomerInput({ ...valid, phone: "12345" });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-phone");
  });

  it("refuse une langue préférée hors liste blanche", () => {
    const result = validateCustomerInput({ ...valid, preferredLang: "ES" });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-language");
  });

  it("refuse un plafond négatif ou trop précis", () => {
    expect(
      validateCustomerInput({ ...valid, creditLimit: "-100" }).ok,
    ).toBe(false);
    expect(
      validateCustomerInput({ ...valid, creditLimit: "100.123" }).ok,
    ).toBe(false);
  });

  it("traite un plafond vide comme un plafond nul (client sans crédit)", () => {
    const result = validateCustomerInput({ ...valid, creditLimit: "" });

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value.creditLimit : "").toBe("0.00");
  });
});

describe("validation des paramètres de la boutique (D4, FCT-702)", () => {
  it("normalise le téléphone de la boutique", () => {
    const result = validateShopSettings({
      shopName: "KWAME POS",
      shopArea: "Bonapriso",
      shopPhone: "+237 6 99 00 00 01",
      loyaltyPointValue: "1000",
    });

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value.shopPhone : null).toBe("699000001");
    expect(result.ok ? result.value.loyaltyPointValue : 0).toBe(1000);
  });

  it("accepte un téléphone vide", () => {
    const result = validateShopSettings({
      shopName: "KWAME POS",
      shopArea: "",
      shopPhone: "",
      loyaltyPointValue: "1000",
    });

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value.shopPhone : "x").toBeNull();
    expect(result.ok ? result.value.shopArea : "x").toBeNull();
  });

  it("refuse un téléphone de boutique non camerounais", () => {
    const result = validateShopSettings({
      shopName: "KWAME POS",
      shopArea: "Bonapriso",
      shopPhone: "12345",
      loyaltyPointValue: "1000",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-shop-phone");
  });

  it("refuse une valeur de point inférieure à 1 ou non entière", () => {
    const base = {
      shopName: "KWAME POS",
      shopArea: "Bonapriso",
      shopPhone: "",
    };

    expect(
      validateShopSettings({ ...base, loyaltyPointValue: "0" }).ok,
    ).toBe(false);
    expect(
      validateShopSettings({ ...base, loyaltyPointValue: "-10" }).ok,
    ).toBe(false);
    expect(
      validateShopSettings({ ...base, loyaltyPointValue: "12,5" }).ok,
    ).toBe(false);
    expect(
      validateShopSettings({ ...base, loyaltyPointValue: "500" }).ok,
    ).toBe(true);
  });

  it("refuse un nom de boutique trop court", () => {
    const result = validateShopSettings({
      shopName: "K",
      shopArea: "",
      shopPhone: "",
      loyaltyPointValue: "1000",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-shop-name");
  });

  it("accepte le repère du seed : les paramètres restent enregistrables", () => {
    /*
     * `C2` : le téléphone du seed (`6XX XXX XXX`) est le **repère
     * masqué** du CDC (`§14.4`). Il vaut « non configuré » : il est
     * **accepté** et **conservé tel quel**. Sans cela, l'écran des paramètres
     * serait inutilisable avec les données du seed — et la valeur du point
     * de fidélité serait impossible à modifier.
     */
    const result = validateShopSettings({
      shopName: "KWAMÉ POS SUPER-APP",
      shopArea: "Bamboushe",
      shopPhone: "6XX XXX XXX",
      loyaltyPointValue: "2000",
    });

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value.shopPhone : null).toBe("6XX XXX XXX");
    expect(result.ok ? result.value.loyaltyPointValue : 0).toBe(2000);
  });

  it("refuse un téléphone de boutique réellement invalide", () => {
    const result = validateShopSettings({
      shopName: "KWAMÉ POS SUPER-APP",
      shopArea: "Bamboushe",
      shopPhone: "12345",
      loyaltyPointValue: "2000",
    });

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.code).toBe("invalid-shop-phone");
  });
});

describe("téléphone de la boutique (C2)", () => {
  it("accepte le repère masqué du CDC et le conserve tel quel", () => {
    for (const masked of [
      "6XX XXX XXX",
      "6xx xxx xxx",
      "6XXXXXXXX",
      // La notation du modèle de reçu (§13.1).
      "[6XX XXX XXX]",
    ]) {
      expect(isMaskedShopPhone(masked)).toBe(true);

      const result = validateShopPhone(masked);

      expect(result.ok).toBe(true);
      // Conservé tel quel : jamais normalisé, jamais amputé.
      expect(result.ok ? result.value : null).toBe(masked);
    }
  });

  it("accepte un numéro camerounais et le ramène à la forme canonique", () => {
    const result = validateShopPhone("+237 6 99 00 00 01");

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value : null).toBe("699000001");
  });

  it("accepte un téléphone vide : la boutique n'en a pas", () => {
    const result = validateShopPhone("   ");

    expect(result.ok).toBe(true);
    expect(result.ok ? result.value : "x").toBeNull();
  });

  it("refuse toute autre forme", () => {
    for (const raw of [
      "12345",
      "6 77 12 23",
      "877112233",
      "077112233",
      // Le CDC ne masque que le mobile : la forme « fixe » n'est pas admise.
      "2XX XXX XXX",
    ]) {
      const result = validateShopPhone(raw);

      expect(result.ok).toBe(false);
      expect(result.ok ? "" : result.code).toBe("invalid-shop-phone");
    }
  });

  it("conserve la normalisation déjà en vigueur pour les numéros réels", () => {
    for (const raw of [
      "677122333",
      "6 77 12 23 33",
      "+237 6 77 12 23 33",
      "00237677122333",
      "237420123",
      "233 42 01 23",
    ]) {
      const shop = validateShopPhone(raw);
      const client = normalizeCameroonPhone(raw);

      expect(shop.ok).toBe(client.ok);
      expect(shop.ok ? shop.value : null).toBe(
        client.ok ? client.value : null,
      );
    }
  });

  it("ne produit aucun lien de partage à partir d'un repère", () => {
    /*
     * `normalizeReceiptPhone()` et `buildReceiptWhatsAppLink()` (dépôt
     * `p3-caisse`) ne sont **pas** modifiés : le repère n'y est pas un
     * numéro, il ne produit donc **aucun** lien `wa.me`.
     */
    expect(normalizeReceiptPhone("6XX XXX XXX")).toBeNull();
    expect(normalizeReceiptPhone("6xx xxx xxx")).toBeNull();
    expect(normalizeReceiptPhone("[6XX XXX XXX]")).toBeNull();
    expect(buildReceiptWhatsAppLink("6XX XXX XXX", "Merci !")).toBeNull();
    expect(buildReceiptWhatsAppLink("[6XX XXX XXX]", "Merci !")).toBeNull();
  });
});

describe("garde-fous d'accès (D9)", () => {
  it("exige `debts` pour consulter et `debts` + `management` pour écrire", () => {
    expect(canViewCustomers(["debts"])).toBe(true);
    expect(canViewCustomers(["checkout"])).toBe(false);
    expect(canManageCustomers(["debts"])).toBe(false);
    expect(canManageCustomers(["management"])).toBe(false);
    expect(canManageCustomers(["debts", "management"])).toBe(true);
  });

  it("exige `settings` pour modifier les paramètres", () => {
    expect(canEditSettings(["settings"])).toBe(true);
    expect(canEditSettings(["management"])).toBe(false);
    expect(canEditSettings([])).toBe(false);
  });
});

describe("état de recherche de l'écran clients (D12)", () => {
  it("interprète les paramètres d'URL", () => {
    expect(
      parseCustomersQuery({ q: "  marthe  ", sort: "amount", page: "3" }),
    ).toEqual({ search: "marthe", sort: "amount", page: 3 });
  });

  it("retombe sur le tri par défaut et la première page", () => {
    expect(parseCustomersQuery({ sort: "inconnu", page: "0" })).toEqual({
      search: "",
      sort: DEFAULT_CUSTOMER_DEBT_SORT,
      page: 1,
    });
    expect(parseCustomersQuery({ page: "abc" }).page).toBe(1);
  });

  it("reconstruit l'URL sans les paramètres par défaut", () => {
    expect(buildCustomersHref({ search: "", sort: DEFAULT_CUSTOMER_DEBT_SORT, page: 1 })).toBe(
      "/customers",
    );
    expect(
      buildCustomersHref({ search: "marthe", sort: "amount", page: 2 }),
    ).toBe("/customers?q=marthe&sort=amount&page=2");
  });

  it("ne connaît que les clés de tri de la liste blanche", () => {
    expect(isCustomerDebtSortKey("default")).toBe(true);
    expect(isCustomerDebtSortKey("status")).toBe(true);
    expect(isCustomerDebtSortKey("amount")).toBe(true);
    expect(isCustomerDebtSortKey("dueDate")).toBe(true);
    expect(isCustomerDebtSortKey("name")).toBe(true);
    expect(isCustomerDebtSortKey("drop-table")).toBe(false);
  });
});
