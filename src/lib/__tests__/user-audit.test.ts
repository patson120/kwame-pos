import { describe, expect, it } from "vitest";

import {
  USER_AUDIT_ACTION_LABEL_KEYS,
  USER_ERROR_MESSAGE_KEYS,
  USER_LANGUAGE_LABEL_KEYS,
  USER_ROLE_LABEL_KEYS,
} from "@/lib/user-messages";
import {
  isUserAuditAction,
  USER_AUDIT_ACTION_LIST,
  USER_AUDIT_ACTIONS,
} from "@/lib/user-types";
import {
  buildAuditDetails,
  extractAuditTargetName,
} from "@/server/users/audit";

/**
 * Tests du journal d'audit de la gestion des comptes — `FCT-111`, `SEC-01`.
 *
 * ## Ce qui est vérifié
 *
 * 1. les actions du journal sont **constantes** et documentées ;
 * 2. le contenu d'une entrée est construit par **liste blanche** : il ne peut
 *    contenir ni PIN, ni mot de passe, ni hachage (`FCT-108`, `FCT-109`) ;
 * 3. chaque code d'erreur et chaque libellé de rôle dispose d'une clé de
 *    traduction (parité FR/EN garantie par le typage des catalogues).
 */
describe("journal d'audit — actions (FCT-111)", () => {
  it("expose les six actions de gestion des comptes", () => {
    expect(USER_AUDIT_ACTION_LIST).toEqual([
      "USER_CREATE",
      "USER_UPDATE",
      "USER_DEACTIVATE",
      "USER_REACTIVATE",
      "USER_PIN_RESET",
      "USER_PASSWORD_RESET",
    ]);
  });

  it("reconnaît une action connue et rejette une action inconnue", () => {
    expect(isUserAuditAction(USER_AUDIT_ACTIONS.PIN_RESET)).toBe(true);
    expect(isUserAuditAction("USER_DELETE")).toBe(false);
  });

  it("associe un libellé traduit à chaque action", () => {
    for (const action of USER_AUDIT_ACTION_LIST) {
      expect(USER_AUDIT_ACTION_LABEL_KEYS[action]).toBe(
        `audit.actions.${action}`,
      );
    }
  });
});

describe("journal d'audit — contenu des entrées (FCT-111, SEC-01)", () => {
  it("consigne l'identité de la cible et les champs modifiés", () => {
    const details = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "MANAGER",
      language: "EN",
      changedFields: ["role", "language"],
      changes: {
        role: { from: "CASHIER", to: "MANAGER" },
        language: { from: "FR", to: "EN" },
      },
    });

    const parsed: unknown = JSON.parse(details);

    expect(parsed).toMatchObject({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "MANAGER",
      language: "EN",
      changedFields: ["language", "role"],
    });
  });

  it("ne contient jamais de PIN, de mot de passe ni de hachage", () => {
    const details = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "CASHIER",
    });

    const parsed: unknown = JSON.parse(details);

    expect(parsed).toMatchObject({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "CASHIER",
    });

    // La liste blanche est fermee : aucune cle ne mentionne un secret, hormis
    // le marqueur technique `passwordSet` (traite ci-dessous).
    const keys = Object.keys(parsed as Record<string, unknown>);
    const forbidden = keys.filter(
      (key) => /pin|password|hash/i.test(key) && key !== "passwordSet",
    );

    expect(forbidden).toEqual([]);
    expect(details).not.toContain("$2");
    expect(details).not.toContain("2222");
  });

  it("marque l'attribution d'un mot de passe par un indicateur non sensible", () => {
    const details = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "MANAGER",
      passwordSet: true,
    });

    const parsed = JSON.parse(details) as Record<string, unknown>;

    expect(parsed["passwordSet"]).toBe(true);
    expect(details).toContain('"passwordSet":true');
    // Le marqueur ne porte que la presence : ni valeur, ni longueur, ni
    // fragment de secret.
    expect(details).not.toContain("$2");
    expect(Object.keys(parsed).sort()).toEqual([
      "passwordSet",
      "role",
      "targetEmail",
      "targetId",
      "targetName",
    ]);
  });

  it("n'ecrit pas le marqueur lorsqu'aucun mot de passe n'a ete defini", () => {
    const withoutMarker = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "CASHIER",
    });

    const withFalseMarker = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: "jean@kwame.cm",
      role: "CASHIER",
      passwordSet: false,
    });

    expect(withoutMarker).not.toContain("passwordSet");
    expect(withFalseMarker).not.toContain("passwordSet");
  });

  it("ignore tout champ non prévu par la liste blanche", () => {
    const details = buildAuditDetails({
      targetId: "user-1",
      targetName: "Jean Bikoi",
      targetEmail: null,
      pin: "1234",
      password: "Secret@2026",
    } as unknown as Parameters<typeof buildAuditDetails>[0]);

    expect(details).not.toContain("1234");
    expect(details).not.toContain("Secret");
    expect(extractAuditTargetName(details)).toBe("Jean Bikoi");
  });

  it("tolère une entrée illisible sans faire échouer la lecture", () => {
    expect(extractAuditTargetName("pas du json")).toBeNull();
    expect(extractAuditTargetName("{}")).toBeNull();
  });
});

describe("messages — traductions disponibles (I18N-03)", () => {
  it("associe une clé de traduction à chaque code d'erreur", () => {
    for (const code of Object.keys(USER_ERROR_MESSAGE_KEYS)) {
      expect(USER_ERROR_MESSAGE_KEYS[code as keyof typeof USER_ERROR_MESSAGE_KEYS])
        .toMatch(/^errors\./);
    }
  });

  it("associe une clé de traduction à chaque rôle et à chaque langue", () => {
    expect(USER_ROLE_LABEL_KEYS.ADMIN).toBe("roles.ADMIN");
    expect(USER_ROLE_LABEL_KEYS.MANAGER).toBe("roles.MANAGER");
    expect(USER_ROLE_LABEL_KEYS.CASHIER).toBe("roles.CASHIER");
    expect(USER_LANGUAGE_LABEL_KEYS.FR).toBe("languages.FR");
    expect(USER_LANGUAGE_LABEL_KEYS.EN).toBe("languages.EN");
  });
});
