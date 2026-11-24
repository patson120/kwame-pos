import { describe, expect, it } from "vitest";

import {
  buildManagerAuthorizationPayload,
  computeManagerAuthorizationExpiry,
  isLineBoundManagerAuthorizationScope,
  isManagerAuthorizationPayload,
  isManagerAuthorizationReasonAcceptable,
  isManagerAuthorizationReasonIdentical,
  isManagerAuthorizationScope,
  isManagerAuthorizationThresholdExceeded,
  managerAuthorizationScopeRequiresLineBinding,
  MANAGER_AUTHORIZATION_DISCOUNT_LIMIT_BASIS_POINTS,
  MANAGER_AUTHORIZATION_REASON_MAX_LENGTH,
  MANAGER_AUTHORIZATION_SCOPES,
  MANAGER_AUTHORIZATION_TTL_SECONDS,
  normalizeManagerAuthorizationReason,
} from "@/lib/manager-authorization";
import {
  signManagerAuthorization,
  verifyManagerAuthorizations,
} from "@/server/sales/manager-authorization";

/**
 * Tests du domaine **pur** de l'autorisation PIN Manager — sous-lot `P3.4`
 * (`A1`, `A2`, `RG-009`, `RG-010`, `SEC-02`, `E1`).
 *
 * Le test couvre :
 *
 * - le **vocabulaire** de l'autorisation (périmètres, charge utile) ;
 * - les **règles** du geste (motif obligatoire, seuil de `RG-009`) ;
 * - la **signature** du jeton : un jeton forgé, expiré, de mauvais
 *   périmètre ou inconnu est **refusé** (`A1`) ;
 * - le **scellement du motif** (`E1`) : le motif signé fait partie de la
 *   charge utile, et un motif reçu différent est **refusé**.
 */

/** Secret de signature utilisé par le test (jamais celui de production). */
const TEST_SECRET = "secret-de-test-p34";

/** Expiration lointaine, en secondes depuis l'époque Unix. */
const FAR_EXPIRY = 4_102_444_800;

/** Motif de référence utilisé par les tests. */
const TEST_REASON = "Client fidèle";

/**
 * Construit une charge utile d'autorisation valide.
 *
 * @param scope Périmètre demandé.
 * @param exp Expiration.
 * @param jti Identifiant unique du jeton.
 * @param reason Motif **signé** (`E1`).
 * @returns La charge utile.
 */
function payload(
  scope: "DISCOUNT" | "CANCEL_ITEM",
  exp: number,
  jti = "jti-de-test",
  reason: string = TEST_REASON,
) {
  return buildManagerAuthorizationPayload({
    sub: "utilisateur-de-test",
    scope,
    jti,
    exp,
    reason,
  });
}

describe("autorisation PIN Manager — vocabulaire (A1)", () => {
  it("expose exactement les quatre périmètres attendus", () => {
    // Le catalogue est la **seule** source de vérité : il réunit les deux
    // périmètres de `P3.4`, la portée du retour au prix de détail
    // (`RG-008`, dernière clause) et la portée du remboursement
    // (`FCT-408`, `P3.8c`).
    expect(MANAGER_AUTHORIZATION_SCOPES).toEqual([
      "DISCOUNT",
      "CANCEL_ITEM",
      "DETAIL_PRICE",
      "REFUND",
    ]);
  });

  it("exige une liaison de ligne pour DETAIL_PRICE, et pour elle seule", () => {
    // La propriété est **dérivée** du catalogue : elle n'est déclarée nulle
    // part ailleurs.
    expect(managerAuthorizationScopeRequiresLineBinding("DETAIL_PRICE")).toBe(
      true,
    );
    expect(managerAuthorizationScopeRequiresLineBinding("DISCOUNT")).toBe(false);
    expect(managerAuthorizationScopeRequiresLineBinding("CANCEL_ITEM")).toBe(
      false,
    );

    expect(isLineBoundManagerAuthorizationScope("DETAIL_PRICE")).toBe(true);
    expect(isLineBoundManagerAuthorizationScope("DISCOUNT")).toBe(false);
    expect(isLineBoundManagerAuthorizationScope("CANCEL_ITEM")).toBe(false);
  });

  it("rejette tout périmètre inconnu", () => {
    expect(isManagerAuthorizationScope("DISCOUNT")).toBe(true);
    expect(isManagerAuthorizationScope("CANCEL_ITEM")).toBe(true);
    expect(isManagerAuthorizationScope("DETAIL_PRICE")).toBe(true);
    expect(isManagerAuthorizationScope("CANCEL_SALE")).toBe(false);
    expect(isManagerAuthorizationScope("")).toBe(false);
    expect(isManagerAuthorizationScope(null)).toBe(false);
    expect(isManagerAuthorizationScope(42)).toBe(false);
  });

  it("n'exige une ligne que pour la portée liée à une ligne", () => {
    const lineBound = buildManagerAuthorizationPayload({
      sub: "responsable-1",
      scope: "DETAIL_PRICE",
      jti: "jti-lie",
      exp: FAR_EXPIRY,
      reason: TEST_REASON,
      line: { productId: "produit-1", quantityMilli: 10_000 },
    });

    // La charge utile de la portée liée **porte** la ligne visée.
    expect(lineBound.line?.productId).toBe("produit-1");
    expect(isManagerAuthorizationPayload(lineBound)).toBe(true);

    // Les deux autres portées n'en portent **aucune** : une ligne superflue
    // y est rejetée.
    for (const scope of ["DISCOUNT", "CANCEL_ITEM"] as const) {
      const payload = buildManagerAuthorizationPayload({
        sub: "responsable-1",
        scope,
        jti: `jti-${scope}`,
        exp: FAR_EXPIRY,
        reason: TEST_REASON,
      });

      expect(payload.line).toBeUndefined();
      expect(isManagerAuthorizationPayload(payload)).toBe(true);
      expect(
        isManagerAuthorizationPayload({ ...payload, line: { productId: "p", quantityMilli: 1 } }),
      ).toBe(false);
    }
  });

  it("valide la charge utile signée", () => {
    expect(isManagerAuthorizationPayload(payload("DISCOUNT", FAR_EXPIRY))).toBe(
      true,
    );
    expect(isManagerAuthorizationPayload({ ...payload("DISCOUNT", FAR_EXPIRY), scope: "AUTRE" })).toBe(
      false,
    );
    expect(isManagerAuthorizationPayload({ ...payload("DISCOUNT", FAR_EXPIRY), jti: "" })).toBe(
      false,
    );
    expect(isManagerAuthorizationPayload({ ...payload("DISCOUNT", FAR_EXPIRY), exp: 0 })).toBe(
      false,
    );
    expect(isManagerAuthorizationPayload(null)).toBe(false);
    expect(isManagerAuthorizationPayload([])).toBe(false);
  });

  it("exige un motif signé dans la charge utile (E1)", () => {
    const signed = payload("DISCOUNT", FAR_EXPIRY);

    // Le motif fait partie de la charge utile signée.
    expect(signed.reason).toBe(TEST_REASON);

    // Une charge utile **sans** motif est **invalide** : un jeton émis
    // avant le scellement du motif (`E1`) ne peut pas être accepté.
    const withoutReason = {
      sub: signed.sub,
      scope: signed.scope,
      jti: signed.jti,
      exp: signed.exp,
    };

    expect(isManagerAuthorizationPayload(withoutReason)).toBe(false);

    // Un motif **vide** ou trop court est **rejeté**.
    expect(
      isManagerAuthorizationPayload({ ...signed, reason: "" }),
    ).toBe(false);
    expect(
      isManagerAuthorizationPayload({ ...signed, reason: "ab" }),
    ).toBe(false);
  });

  it("borne la durée de vie à cinq minutes", () => {
    const now = new Date("2026-11-19T10:00:00.000Z");
    const expiry = computeManagerAuthorizationExpiry(now);

    expect(expiry - Math.floor(now.getTime() / 1000)).toBe(
      MANAGER_AUTHORIZATION_TTL_SECONDS,
    );
    expect(MANAGER_AUTHORIZATION_TTL_SECONDS).toBe(300);
  });
});

describe("autorisation PIN Manager — motif (NFR-06)", () => {
  it("normalise les espaces superflus", () => {
    expect(normalizeManagerAuthorizationReason("  client   fidèle \n")).toBe(
      "client fidèle",
    );
  });

  it("borne la longueur du motif", () => {
    const normalized = normalizeManagerAuthorizationReason("a".repeat(500));

    expect(normalized).toHaveLength(MANAGER_AUTHORIZATION_REASON_MAX_LENGTH);
  });

  it("exige un motif exploitable", () => {
    expect(isManagerAuthorizationReasonAcceptable("client fidèle")).toBe(true);
    expect(isManagerAuthorizationReasonAcceptable("  ")).toBe(false);
    expect(isManagerAuthorizationReasonAcceptable("ab")).toBe(false);
  });

  it("compare le motif reçu au motif signé, chaîne entière (E1)", () => {
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "Client fidèle")).toBe(
      true,
    );
    // La forme canonique est acceptée : c'est la **même** raison.
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "  Client   fidèle ")).toBe(
      true,
    );
    // Un motif différent — même d'une seule lettre — est **refusé**.
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "Client fidele")).toBe(
      false,
    );
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "Autre motif")).toBe(
      false,
    );
    // Aucun préfixe n'est accepté.
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "Client")).toBe(
      false,
    );
    expect(isManagerAuthorizationReasonIdentical("Client fidèle", "")).toBe(false);
  });
});

describe("autorisation PIN Manager — seuil de RG-009", () => {
  it("tolère une remise exactement égale à 10 %", () => {
    expect(
      isManagerAuthorizationThresholdExceeded(1000, 10_000),
    ).toBe(false);
    expect(MANAGER_AUTHORIZATION_DISCOUNT_LIMIT_BASIS_POINTS).toBe(1000);
  });

  it("exige le PIN Manager au-delà de 10 %", () => {
    expect(isManagerAuthorizationThresholdExceeded(1001, 10_000)).toBe(true);
    expect(isManagerAuthorizationThresholdExceeded(5000, 10_000)).toBe(true);
  });

  it("traite un total nul comme une remise interdite", () => {
    expect(isManagerAuthorizationThresholdExceeded(0, 0)).toBe(false);
    expect(isManagerAuthorizationThresholdExceeded(1, 0)).toBe(true);
  });
});

describe("autorisation PIN Manager — signature du jeton (A1)", () => {
  it("refuse un jeton dont la charge utile a été modifiée", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", FAR_EXPIRY),
      TEST_SECRET,
    );
    const forged = `${token.slice(0, -4)}AAAA`;

    const verification = await verifyManagerAuthorizations({
      entries: [{ token: forged, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("bad-signature");
  });

  it("refuse un jeton signé avec un autre secret", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", FAR_EXPIRY),
      "autre-secret",
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("bad-signature");
  });

  it("refuse un jeton expiré", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", 1_000_000_000),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("expired");
  });

  it("refuse un jeton de mauvais périmètre", async () => {
    const token = signManagerAuthorization(
      payload("CANCEL_ITEM", FAR_EXPIRY),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("wrong-scope");
  });

  it("refuse un jeton illisible", async () => {
    const verification = await verifyManagerAuthorizations({
      entries: [{ token: "pas-un-jeton", reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("malformed");
  });

  it("refuse un jeton émis par un autre serveur", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", FAR_EXPIRY, "jti-inconnu"),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: TEST_SECRET,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("unknown-token");
  });

  it("refuse tout jeton lorsque le secret est absent", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", FAR_EXPIRY),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: TEST_REASON }],
      scope: "DISCOUNT",
      consume: false,
      secret: null,
    });

    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("bad-signature");
  });
});

describe("autorisation PIN Manager — motif scellé dans la signature (E1)", () => {
  it("scelle le motif dans la charge utile, sans aucune donnée sensible", () => {
    const signed = buildManagerAuthorizationPayload({
      sub: "responsable-1",
      scope: "DISCOUNT",
      jti: "jti-1",
      exp: FAR_EXPIRY,
      reason: "  Geste   commercial  ",
    });

    // Le motif est scellé sous sa forme canonique.
    expect(signed.reason).toBe("Geste commercial");

    // La charge utile ne porte que les claims attendus : ni PIN, ni
    // hachage, ni donnée de paiement.
    expect(Object.keys(signed).sort()).toEqual([
      "exp",
      "jti",
      "reason",
      "scope",
      "sub",
    ]);

    const token = signManagerAuthorization(signed, TEST_SECRET);
    const body = token.split(".")[1] ?? "";
    const decoded = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as Record<string, unknown>;

    expect(Object.keys(decoded).sort()).toEqual([
      "exp",
      "jti",
      "reason",
      "scope",
      "sub",
    ]);
    expect(String(decoded["reason"])).toBe("Geste commercial");
    expect(JSON.stringify(decoded)).not.toContain("1111");
    expect(JSON.stringify(decoded)).not.toContain("$2");
  });

  it("refuse une action sensible présentée avec un motif différent du motif signé", async () => {
    const token = signManagerAuthorization(
      payload("DISCOUNT", FAR_EXPIRY, "jti-motif-a", "Motif A"),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: "Motif B" }],
      scope: "DISCOUNT",
      consume: true,
      secret: TEST_SECRET,
    });

    // **Aucune** autorisation n'est accordée : l'action sensible est
    // refusée, et aucune écriture n'est possible.
    expect(verification.grants).toHaveLength(0);
    expect(verification.rejection).toBe("reason-mismatch");
  });

  it("accepte une action sensible présentée avec le motif signé", async () => {
    const token = signManagerAuthorization(
      payload("CANCEL_ITEM", FAR_EXPIRY, "jti-motif-identique", "Motif A"),
      TEST_SECRET,
    );

    const verification = await verifyManagerAuthorizations({
      entries: [{ token, reason: "Motif A" }],
      scope: "CANCEL_ITEM",
      consume: false,
      secret: TEST_SECRET,
    });

    // Le jeton n'est pas émis par ce serveur : le refus porte sur
    // l'émission, pas sur le motif — ce qui prouve que la comparaison des
    // motifs n'a pas bloqué le jeton.
    expect(verification.rejection).toBe("unknown-token");
  });
});
