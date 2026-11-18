import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Garde-fous du design system — exigences `UI-01`, `UI-02`, `UI-03`, `UI-04`,
 * `NFR-05`, `NFR-07`.
 *
 * Ces tests vérifient mécaniquement ce qui est coûteux à relire à l'œil :
 * l'exactitude hexadécimale de la palette, l'échelle tactile de 48 px, la
 * présence des chiffres tabulaires, l'absence de moteur 3D et le format WebP
 * des visuels livrés.
 */

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function readProjectFile(relativePath: string): string {
  return readFileSync(`${ROOT}${relativePath}`, "utf8");
}

/** Extrait le corps d'un bloc de règles CSS (`selecteur { … }`). */
function extractCssBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `bloc CSS « ${selector} » introuvable`).toBeGreaterThanOrEqual(0);

  const end = css.indexOf("}", start);
  expect(end).toBeGreaterThan(start);

  return css.slice(start, end);
}

/** Lit un jeton numérique (`--brand-emerald: 5 150 105;`) et renvoie ses canaux. */
function readNumericToken(block: string, token: string): readonly [number, number, number] {
  const pattern = new RegExp(`${token}:\\s*([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\s*;`);
  const match = pattern.exec(block);
  expect(match, `jeton « ${token} » introuvable`).not.toBeNull();

  const [, red, green, blue] = match ?? [];
  return [Number(red), Number(green), Number(blue)];
}

function toHex(channels: readonly [number, number, number]): string {
  return `#${channels
    .map((channel) => Math.round(channel).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

describe("design system — palette UI-03", () => {
  const globals = readProjectFile("src/app/globals.css");
  const rootTokens = extractCssBlock(globals, ":root");

  it("définit le vert émeraude de marque à #059669", () => {
    expect(toHex(readNumericToken(rootTokens, "--brand-emerald"))).toBe("#059669");
  });

  it("définit l'ambre de marque à #F59E0B", () => {
    expect(toHex(readNumericToken(rootTokens, "--brand-amber"))).toBe("#F59E0B");
    expect(toHex(readNumericToken(rootTokens, "--accent"))).toBe("#F59E0B");
  });

  it("définit le noir OLED à #09090B", () => {
    expect(toHex(readNumericToken(rootTokens, "--brand-oled"))).toBe("#09090B");
  });

  it("conserve la palette de marque dans le thème OLED", () => {
    const darkTokens = extractCssBlock(globals, ".dark");

    expect(toHex(readNumericToken(darkTokens, "--brand-amber"))).toBe("#F59E0B");
    expect(toHex(readNumericToken(darkTokens, "--brand-oled"))).toBe("#09090B");
  });
});

describe("design system — typographie UI-04", () => {
  const globals = readProjectFile("src/app/globals.css");
  const layout = readProjectFile("src/app/layout.tsx");

  it("charge Inter via next/font/local (build sans accès réseau)", () => {
    expect(layout).toContain('from "next/font/local"');
    expect(layout).not.toContain("next/font/google");
    expect(layout).toContain("localFont(");
    expect(layout).toContain("--font-inter");
    expect(layout).toContain("./fonts/Inter-Variable-latin.woff2");
    expect(layout).toContain("./fonts/Inter-Variable-latin-ext.woff2");
  });

  it("versionne les fichiers .woff2 d'Inter dans src/app/fonts", () => {
    const fontsDir = `${ROOT}src/app/fonts`;
    const entries = readdirSync(fontsDir).filter((entry) => entry.endsWith(".woff2"));

    expect(entries).toEqual(
      expect.arrayContaining([
        "Inter-Variable-latin.woff2",
        "Inter-Variable-latin-ext.woff2",
      ]),
    );

    for (const entry of entries) {
      const bytes = readFileSync(`${fontsDir}/${entry}`);

      // Signature WOFF2 : « wOF2 » (RFC 9229 §3).
      expect(bytes.subarray(0, 4).toString("latin1"), `${entry} n'est pas un WOFF2`).toBe("wOF2");
      expect(bytes.byteLength).toBeGreaterThan(0);
    }
  });

  it("expose une classe de chiffres tabulaires", () => {
    expect(globals).toContain("font-variant-numeric: tabular-nums");
    expect(globals).toContain(".text-amount");
  });

  it("applique les chiffres tabulaires au composant de montage", () => {
    const amount = readProjectFile("src/components/ui/amount.tsx");

    expect(amount).toContain("tabular-nums");
    expect(amount).toContain("formatFCFA");
  });
});

describe("design system — cibles tactiles NFR-07", () => {
  const tailwindConfig = readProjectFile("tailwind.config.ts");

  it("déclare une échelle tactile de 48 px (3rem)", () => {
    expect(tailwindConfig).toMatch(/spacing:\s*\{\s*touch:\s*"3rem"/);
    expect(tailwindConfig).toMatch(/minHeight:\s*\{\s*touch:\s*"3rem"/);
    expect(tailwindConfig).toMatch(/minWidth:\s*\{\s*touch:\s*"3rem"/);
  });

  it.each([
    "src/components/ui/button.tsx",
    "src/components/ui/input.tsx",
    "src/components/ui/select.tsx",
    "src/components/ui/dialog.tsx",
  ])("garantit 48 px sur les cibles interactives de %s", (file) => {
    expect(readProjectFile(file)).toContain("min-h-touch");
  });

  it("affiche un contour de focus visible pour la navigation clavier", () => {
    const globals = readProjectFile("src/app/globals.css");

    expect(globals).toContain(":focus-visible");
    expect(globals).toContain("outline: 2px solid");
  });
});

describe("design system — visuels 3D UI-01 / UI-02", () => {
  it("ne livre que des visuels WebP dans public/visuals", () => {
    const entries = readdirSync(`${ROOT}public/visuals`);

    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry.endsWith(".webp"), `${entry} n'est pas un WebP`).toBe(true);
    }
  });

  it("n'embarque aucun moteur 3D temps réel", () => {
    const packageJson = readProjectFile("package.json");

    expect(packageJson).not.toContain('"three"');
    expect(packageJson).not.toContain("@react-three");
    expect(packageJson).not.toContain("@react-three/fiber");
    expect(packageJson).not.toContain("@react-three/drei");
  });
});

describe("maintenabilité NFR-05", () => {
  it("active le mode strict TypeScript et les accès indexés contrôlés", () => {
    const tsconfig = JSON.parse(readProjectFile("tsconfig.json")) as {
      compilerOptions: Record<string, unknown>;
    };

    expect(tsconfig.compilerOptions.strict).toBe(true);
    expect(tsconfig.compilerOptions.noUncheckedIndexedAccess).toBe(true);
    expect(tsconfig.compilerOptions.allowJs).toBe(false);
  });
});
