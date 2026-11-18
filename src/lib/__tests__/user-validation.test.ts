import { describe, expect, it } from "vitest";

import {
  isUserLanguage,
  isUserRole,
  isValidUserPassword,
  isValidUserPin,
  resolvePasswordUpdate,
  roleAcceptsPassword,
  validateUserProfile,
  type RawUserInput,
} from "@/server/users/validation";

/**
 * Tests de validation des comptes — `FCT-107`, `FCT-108`, `FCT-109`.
 *
 * Module **pur** : ces tests ne touchent ni la base ni le réseau.
 */

/** Saisie valide de référence. */
const BASE_INPUT: RawUserInput = {
  name: "Jean Bikoi",
  email: "jean@kwame.cm",
  phone: "699000003",
  role: "CASHIER",
  language: "FR",
  pin: "2222",
  password: "",
};

/**
 * Construit une saisie à partir de la saisie de référence.
 *
 * @param overrides Champs à remplacer.
 * @returns La saisie complète.
 */
function input(overrides: Partial<RawUserInput> = {}): RawUserInput {
  return { ...BASE_INPUT, ...overrides };
}

describe("validation — profil d'un compte (FCT-107)", () => {
  it("accepte une saisie valide et la normalise", () => {
    const result = validateUserProfile(
      input({ name: "  Jean Bikoi  ", email: " Jean.Bikoi@Kwame.CM " }),
    );

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.name).toBe("Jean Bikoi");
    expect(result.value.email).toBe("jean.bikoi@kwame.cm");
    expect(result.value.phone).toBe("699000003");
    expect(result.value.role).toBe("CASHIER");
    expect(result.value.language).toBe("FR");
  });

  it("enregistre un compte sans e-mail avec la valeur null, jamais une chaîne vide", () => {
    const result = validateUserProfile(input({ email: "   " }));

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.value.email).toBeNull();
  });

  it("refuse un nom trop court, trop long ou sans lettre", () => {
    expect(validateUserProfile(input({ name: "J" })).ok).toBe(false);
    expect(validateUserProfile(input({ name: "J".repeat(81) })).ok).toBe(false);
    expect(validateUserProfile(input({ name: "12 34" })).ok).toBe(false);
  });

  it("refuse une adresse e-mail mal formée", () => {
    const result = validateUserProfile(input({ email: "jean.kwame" }));

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-email");
  });

  it("refuse un numéro de téléphone mal formé", () => {
    const result = validateUserProfile(input({ phone: "abc" }));

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-phone");
  });

  it("refuse un rôle ou une langue inconnus", () => {
    expect(validateUserProfile(input({ role: "SUPERUSER" })).ok).toBe(false);
    expect(validateUserProfile(input({ language: "DE" })).ok).toBe(false);
  });
});

describe("validation — PIN et mot de passe (FCT-108, FCT-109)", () => {
  it("accepte un PIN de 4 à 6 chiffres et refuse tout le reste", () => {
    expect(isValidUserPin("1234")).toBe(true);
    expect(isValidUserPin("123456")).toBe(true);
    expect(isValidUserPin("123")).toBe(false);
    expect(isValidUserPin("1234567")).toBe(false);
    expect(isValidUserPin("12a4")).toBe(false);
    expect(isValidUserPin("  ")).toBe(false);
  });

  it("exige un mot de passe d'au moins 8 caractères", () => {
    expect(isValidUserPassword("1234567")).toBe(false);
    expect(isValidUserPassword("12345678")).toBe(true);
  });

  it("réserve le mot de passe aux rôles ADMIN et MANAGER", () => {
    expect(roleAcceptsPassword("ADMIN")).toBe(true);
    expect(roleAcceptsPassword("MANAGER")).toBe(true);
    expect(roleAcceptsPassword("CASHIER")).toBe(false);
  });
});

describe("validation — mot de passe obligatoire (FCT-109)", () => {
  it("exige un mot de passe pour un role qui en accepte un", () => {
    const result = resolvePasswordUpdate({
      targetRole: "MANAGER",
      accountHasPassword: false,
      submittedPassword: "",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("password-required");
  });

  it("exige aussi un mot de passe pour le role ADMIN", () => {
    const result = resolvePasswordUpdate({
      targetRole: "ADMIN",
      accountHasPassword: false,
      submittedPassword: "",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("password-required");
  });

  it("accepte un mot de passe valide fourni dans la meme action", () => {
    const result = resolvePasswordUpdate({
      targetRole: "MANAGER",
      accountHasPassword: false,
      submittedPassword: "Promu@2026",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.passwordToSet).toBe("Promu@2026");
  });

  it("refuse un mot de passe trop court", () => {
    const result = resolvePasswordUpdate({
      targetRole: "MANAGER",
      accountHasPassword: false,
      submittedPassword: "court",
    });

    expect(result.ok).toBe(false);

    if (result.ok) {
      return;
    }

    expect(result.code).toBe("invalid-password");
  });

  it("ignore le mot de passe d'un compte qui en possede deja un", () => {
    const result = resolvePasswordUpdate({
      targetRole: "MANAGER",
      accountHasPassword: true,
      submittedPassword: "Autre@2026",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.passwordToSet).toBeNull();
  });

  it("n'exige aucun mot de passe pour le role CASHIER", () => {
    const result = resolvePasswordUpdate({
      targetRole: "CASHIER",
      accountHasPassword: false,
      submittedPassword: "",
    });

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(result.passwordToSet).toBeNull();
  });
});

describe("validation — types énumérés", () => {  it("reconnaît les rôles et les langues supportés", () => {
    expect(isUserRole("ADMIN")).toBe(true);
    expect(isUserRole("MANAGER")).toBe(true);
    expect(isUserRole("CASHIER")).toBe(true);
    expect(isUserRole("ROOT")).toBe(false);
    expect(isUserRole(42)).toBe(false);

    expect(isUserLanguage("FR")).toBe(true);
    expect(isUserLanguage("EN")).toBe(true);
    expect(isUserLanguage("ES")).toBe(false);
    expect(isUserLanguage(null)).toBe(false);
  });
});
