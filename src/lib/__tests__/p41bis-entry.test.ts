import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PosCreditCustomer } from "@/lib/pos-credit";

/**
 * Le projet compile le JSX en **mode classique** (`tsconfig.json` : `jsx:
 * "preserve"`, repris par Next.js) : le composant testé référence donc
 * `React` comme variable libre. Le test la publie donc dans l'environnement
 * global — aucun fichier de configuration n'est modifié.
 */
(globalThis as unknown as { React: typeof React }).React = React;

/**
 * Test de **rendu** de l'entrée de conversion de fidélité — sous-lot
 * `P4.1 bis` (`FCT-702`, `D1`, `D14`, `D15`).
 *
 * ## Ce que le test prouve
 *
 * L'entrée de conversion est **conditionnelle** (`D1`) : elle n'est rendue
 * que si **les trois** conditions sont réunies — un client sélectionné, un
 * solde de points **strictement positif**, une valeur du point **strictement
 * positive**.
 *
 * Ce qui n'est pas applicable **n'est pas rendu** : aucun bouton désactivé
 * hors opération en cours (`AD-08`).
 *
 * ## Comment le rendu est obtenu
 *
 * Le composant est rendu en **HTML statique** (`react-dom/server`) : aucun
 * navigateur n'est requis, et le rendu est donc celui du serveur de
 * production. Les dépendances du composant sont **remplacées** par des
 * doublures : le contexte de paiement (état client) et le traducteur.
 */

/**
 * Contexte de paiement **simulé** — l'état que le composant consomme.
 *
 * Le type est **déclaré** et non déduit : la valeur du point de fidélité est
 * **inconnue** (`null`) dans un cas de test, et l'initialiseur seul (`1000`)
 * la déduirait comme `number` — ce qui refuserait ensuite `null`.
 */
interface PaymentHarness {
  /** Client de la vente en cours (`null` si la vente n'est pas à crédit). */
  customer: PosCreditCustomer | null;
  /** Plan de crédit (`null` si la vente n'est pas à crédit). */
  planCredit: { readonly customer: PosCreditCustomer } | null;
  /** Valeur du point de fidélité (`null` si elle est **inconnue**). */
  loyaltyPointValue: number | null;
  /** La conversion en remise est-elle autorisée ? */
  loyaltyConversionAllowed: boolean;
  /** Points à convertir. */
  loyaltyPointsToRedeem: number;
  /** Remise obtenue, en centimes. */
  loyaltyDiscountCents: number;
  /** Points convertibles au maximum. */
  maxLoyaltyPoints: number;
  /** Total payable, en centimes. */
  payableTotalCents: number;
  /** Règle de fidélité (mise à jour). */
  setLoyaltySettings: () => void;
  /** Points à convertir (mise à jour). */
  setLoyaltyPointsToRedeem: () => void;
}

const harness: { payment: PaymentHarness } = vi.hoisted(() => {
  return {
    payment: {
      customer: null as PosCreditCustomer | null,
      planCredit: null as { readonly customer: PosCreditCustomer } | null,
      loyaltyPointValue: 1000,
      loyaltyConversionAllowed: true,
      loyaltyPointsToRedeem: 0,
      loyaltyDiscountCents: 0,
      maxLoyaltyPoints: 0,
      payableTotalCents: 0,
      setLoyaltySettings: (): void => undefined,
      setLoyaltyPointsToRedeem: (): void => undefined,
    },
  };
});

/**
 * Le traducteur est remplacé par un rendu **déterministe** : la clé servit
 * de texte, ce qui permet de vérifier **la présence** de l'entrée.
 */
vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string): string =>
    `${namespace}.${key}`,
}));

/**
 * La lecture de la valeur du point est une **Server Action** : elle est
 * remplacée par une doublure en lecture seule (`A9`).
 */
vi.mock("@/server/sales/loyalty-actions", () => ({
  readPosLoyaltySettingsAction: (): Promise<{
    readonly ok: true;
    readonly pointValue: number;
  }> => Promise.resolve({ ok: true, pointValue: 1000 }),
}));

/**
 * Le contexte de paiement est l'**état client** du terminal : il est
 * remplacé par la doublure du test.
 */
vi.mock("@/components/pos/pos-payment-provider", () => ({
  usePosPayment: () => harness.payment,
}));

const { LoyaltyConversionEntry } = await import(
  "@/components/pos/loyalty-conversion"
);

/**
 * Construit une fiche client de test.
 *
 * @param loyaltyPoints Solde de points du client.
 * @returns La fiche client.
 */
function customer(loyaltyPoints: number): PosCreditCustomer {
  return {
    id: "client-1",
    name: "Client fidèle",
    phone: "690000071",
    outstandingCents: 0,
    creditLimitCents: 1_000_000,
    loyaltyPoints,
  };
}

/**
 * Rend l'entrée de conversion et renvoie le HTML produit.
 *
 * @returns Le HTML rendu.
 */
function render(): string {
  return renderToStaticMarkup(createElement(LoyaltyConversionEntry));
}

/**
 * Rétablit l'état de la doublure entre deux cas.
 */
function reset(): void {
  harness.payment.customer = null;
  harness.payment.planCredit = null;
  harness.payment.loyaltyPointValue = 1000;
  harness.payment.loyaltyConversionAllowed = true;
  harness.payment.loyaltyPointsToRedeem = 0;
  harness.payment.loyaltyDiscountCents = 0;
  harness.payment.maxLoyaltyPoints = 0;
  harness.payment.payableTotalCents = 0;
}

describe("entrée de conversion de fidélité — rendu conditionnel (D1, D14)", () => {
  it("est rendue pour un client qui a des points", () => {
    reset();
    harness.payment.customer = customer(12);
    harness.payment.maxLoyaltyPoints = 3;

    const html = render();

    // Le titre de l'entrée est présent.
    expect(html).toContain("pos.sale.loyaltyConversion.title");
    // Le champ de saisie des points est présent.
    expect(html).toContain("pos-loyalty-points");
    // Le solde du client est rappelé.
    expect(html).toContain("pos.sale.loyaltyConversion.balance");
  });

  it("n'est pas rendue pour un client qui n'a aucun point", () => {
    reset();
    harness.payment.customer = customer(0);

    const html = render();

    expect(html).not.toContain("pos.sale.loyaltyConversion.title");
    expect(html).not.toContain("pos-loyalty-points");
  });

  it("n'est pas rendue sans client", () => {
    reset();
    harness.payment.customer = null;

    const html = render();

    expect(html).not.toContain("pos.sale.loyaltyConversion.title");
    expect(html).not.toContain("pos-loyalty-points");
  });

  it("n'est pas rendue si la valeur du point n'est pas connue", () => {
    reset();
    harness.payment.customer = customer(12);
    harness.payment.loyaltyPointValue = null;

    const html = render();

    expect(html).not.toContain("pos.sale.loyaltyConversion.title");
    expect(html).not.toContain("pos-loyalty-points");
  });

  it("n'est pas rendue si la valeur du point est nulle", () => {
    reset();
    harness.payment.customer = customer(12);
    harness.payment.loyaltyPointValue = 0;

    const html = render();

    expect(html).not.toContain("pos.sale.loyaltyConversion.title");
    expect(html).not.toContain("pos-loyalty-points");
  });

  it("n'est pas rendue à un profil qui ne peut pas convertir (D12)", () => {
    reset();
    harness.payment.customer = customer(12);
    harness.payment.loyaltyConversionAllowed = false;

    const html = render();

    expect(html).not.toContain("pos.sale.loyaltyConversion.title");
    expect(html).not.toContain("pos-loyalty-points");
  });

  it("rappelle la conversion appliquée et le total à payer (D6, D14)", () => {
    reset();
    harness.payment.customer = customer(12);
    harness.payment.maxLoyaltyPoints = 3;
    harness.payment.loyaltyPointsToRedeem = 2;
    harness.payment.loyaltyDiscountCents = 200_000;
    harness.payment.payableTotalCents = 1_800_000;

    const html = render();

    expect(html).toContain("pos.sale.loyaltyConversion.applied");
    expect(html).toContain("pos.sale.loyaltyConversion.appliedOnTicket");
    expect(html).toContain("pos.sale.loyaltyConversion.removeButton");
  });
});
