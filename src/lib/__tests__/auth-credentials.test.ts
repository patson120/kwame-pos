import { describe, expect, it } from "vitest";

import {
  AUTH_ERROR_MESSAGE_KEYS,
  ROLE_LABEL_KEYS,
  toAuthErrorCode,
} from "@/lib/auth-messages";
import {
  isValidEmail,
  isValidPasswordShape,
  isValidPin,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  parseSignInFlow,
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
  sanitizeCallbackUrl,
} from "@/server/auth/credentials";

/**
 * Tests unitaires de la validation des identifiants — `FCT-101`, `FCT-102`.
 */
describe("auth — format du code PIN (FCT-101)", () => {
  it("accepte les codes de 4 à 6 chiffres", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("12345")).toBe(true);
    expect(isValidPin("123456")).toBe(true);
    expect(isValidPin("0000")).toBe(true);
  });

  it("refuse tout code qui n'est pas une suite de 4 à 6 chiffres", () => {
    for (const rejected of [
      "",
      "123",
      "1234567",
      "12a4",
      "12 4",
      "12-4",
      " 1234",
      "1234 ",
      "+1234",
    ]) {
      expect(isValidPin(rejected), `« ${rejected} » doit être refusé`).toBe(
        false,
      );
    }
  });

  it("borne la longueur du pavé entre 4 et 6 chiffres", () => {
    expect(PIN_MIN_LENGTH).toBe(4);
    expect(PIN_MAX_LENGTH).toBe(6);
  });
});

describe("auth — format de l'e-mail et du mot de passe (FCT-102)", () => {
  it("accepte une adresse e-mail bien formée", () => {
    expect(isValidEmail("admin@kwame.cm")).toBe(true);
    expect(isValidEmail("marie.fotso@boutique.cm")).toBe(true);
  });

  it("refuse une adresse e-mail mal formée", () => {
    for (const rejected of ["", "admin", "admin@", "@kwame.cm", "admin kwame.cm"]) {
      expect(isValidEmail(rejected), `« ${rejected} » doit être refusé`).toBe(
        false,
      );
    }
  });

  it("normalise l'adresse e-mail (casse et espaces)", () => {
    expect(normalizeEmail("  Admin@KWAME.cm ")).toBe("admin@kwame.cm");
  });

  it("applique la politique minimale de mot de passe (8 caractères)", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(isValidPasswordShape("Admin@2026")).toBe(true);
    expect(isValidPasswordShape("12345678")).toBe(true);
    expect(isValidPasswordShape("1234567")).toBe(false);
    expect(isValidPasswordShape("")).toBe(false);
  });
});

describe("auth — flux de connexion", () => {
  it("reconnaît les deux flux du fournisseur Credentials", () => {
    expect(parseSignInFlow("pin")).toBe("pin");
    expect(parseSignInFlow("email")).toBe("email");
  });

  it("refuse tout flux inconnu", () => {
    expect(parseSignInFlow("sms")).toBeNull();
    expect(parseSignInFlow("")).toBeNull();
    expect(parseSignInFlow(undefined)).toBeNull();
    expect(parseSignInFlow(42)).toBeNull();
  });
});

describe("auth — codes d'erreur et traduction (I18N-01)", () => {
  it("traduit chaque code d'Auth.js en code applicatif", () => {
    expect(toAuthErrorCode("invalid-input")).toBe("invalid-input");
    expect(toAuthErrorCode("invalid-pin")).toBe("invalid-pin");
    expect(toAuthErrorCode("invalid-credentials")).toBe("invalid-credentials");
    expect(toAuthErrorCode("rate-limited")).toBe("rate-limited");
    expect(toAuthErrorCode("inactive-account")).toBe("inactive-account");
    expect(toAuthErrorCode("credentials")).toBe("unknown");
    expect(toAuthErrorCode("")).toBe("unknown");
  });

  it("associe à chaque code un message utilisateur traduit", () => {
    expect(AUTH_ERROR_MESSAGE_KEYS["invalid-pin"]).toBe("auth.invalidPin");
    expect(AUTH_ERROR_MESSAGE_KEYS["invalid-credentials"]).toBe(
      "auth.invalidCredentials",
    );
    expect(AUTH_ERROR_MESSAGE_KEYS["inactive-account"]).toBe(
      "auth.accountLocked",
    );
    expect(AUTH_ERROR_MESSAGE_KEYS["unauthenticated"]).toBe(
      "errors.unauthorized",
    );
    expect(AUTH_ERROR_MESSAGE_KEYS.unknown).toBe("errors.generic");
  });

  it("associe à chaque rôle un libellé traduit", () => {
    expect(ROLE_LABEL_KEYS.ADMIN).toBe("common.role.admin");
    expect(ROLE_LABEL_KEYS.MANAGER).toBe("common.role.manager");
    expect(ROLE_LABEL_KEYS.CASHIER).toBe("common.role.cashier");
  });
});

describe("auth — assainissement de l'URL de retour", () => {
  it("accepte les chemins internes", () => {
    expect(sanitizeCallbackUrl("/pos")).toBe("/pos");
    expect(sanitizeCallbackUrl("/debts?client=1")).toBe("/debts?client=1");
  });

  it("refuse toute redirection vers un site tiers", () => {
    expect(sanitizeCallbackUrl("https://example.com/steal")).toBe("/");
    expect(sanitizeCallbackUrl("//example.com/steal")).toBe("/");
    expect(sanitizeCallbackUrl("javascript:alert(1)")).toBe("/");
    expect(sanitizeCallbackUrl("")).toBe("/");
    expect(sanitizeCallbackUrl(null)).toBe("/");
    expect(sanitizeCallbackUrl(undefined)).toBe("/");
  });
});
