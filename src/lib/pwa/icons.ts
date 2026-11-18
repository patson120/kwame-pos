/**
 * Jeu d'icônes **PNG** de l'application installable — `FCT-901`, `UI-01`.
 *
 * ## Périmètre des formats (`UI-01`)
 *
 * | Élément | Format | Justification |
 * | :--- | :--- | :--- |
 * | Icônes d'installation (192, 512, `maskable`) | **PNG** | Android exige l'iconset `maskable` en PNG |
 * | Icône iOS (`apple-touch-icon`) | **PNG** | iOS ne rend pas les icônes vectorielles |
 * | Raster de splash | **PNG** | `FCT-901` — splash screen en PNG |
 * | Visuels 3D in-app | WebP | `UI-01` — Visuels 3D en WebP (déjà livrés dans `public/visuals/`) |
 *
 * ## Traitement graphique
 *
 * Les icônes sont **dessinées par le code** (aucun fichier binaire externe,
 * aucune dépendance npm) : un aplat vert émeraude dégradé (`#059669` →
 * `#10B981`) et le monogramme « K » de KWAMÉ en blanc.
 *
 * La variante `maskable` respecte la **zone de sécurité** d'Android : le fond
 * occupe toute la surface (pas de transparence) et le monogramme est réduit à
 * 62 % pour rester dans le cercle sûr.
 */

import {
  createCanvas,
  encodePng,
  fillCapsule,
  fillCircle,
  fillRoundedRect,
  fillRoundedRectGradient,
  hexToRgba,
  type Canvas,
  type RgbaColor,
} from "./png";

/** Vert émeraude de marque (`UI-03`) — teinte sombre. */
const EMERALD_DARK = hexToRgba("#047857");

/** Vert émeraude de marque (`UI-03`) — teinte claire (dégradé). */
const EMERALD_LIGHT = hexToRgba("#10B981");

/** Blanc du monogramme. */
const WHITE = hexToRgba("#FFFFFF");

/** Ambre de marque (`UI-03`). */
const AMBER = hexToRgba("#F59E0B");

/** Noir OLED (`UI-09`) — fond du splash et du thème « Mode ENEO ». */
const OLED = hexToRgba("#09090B");

/** Usage d'une icône —_INSTALLABLE (le `purpose` du manifeste web). */
export type IconPurpose = "any" | "maskable" | "apple" | "splash";

/** Spécification d'une icône PNG. */
export interface PwaIconSpec {
  /** Nom du fichier dans `public/icons/`. */
  readonly fileName: string;
  /** Largeur en pixels. */
  readonly width: number;
  /** Hauteur en pixels. */
  readonly height: number;
  /** Usage déclaré dans le manifeste web. */
  readonly purpose: IconPurpose;
  /** Trace le dessin dans la toile. */
  readonly draw: (canvas: Canvas) => void;
}

/**
 * Dessine le monogramme « K » de KWAMÉ.
 *
 * Les coordonnées sont **normalisées** (`0` → `1`) puis converties en pixels :
 * le monogramme reste ainsi proportionnel, quelle que soit la taille de
 * l'icône.
 *
 * @param canvas Toile cible.
 * @param color Couleur du monogramme.
 * @param scale Facteur d'échelle appliqué autour du centre.
 */
function drawMonogram(
  canvas: Canvas,
  color: RgbaColor,
  scale: number,
): void {
  const size = Math.min(canvas.width, canvas.height);
  const originX = (canvas.width - size) / 2;
  const originY = (canvas.height - size) / 2;

  const toX = (u: number): number =>
    originX + (0.5 + (u - 0.5) * scale) * size;
  const toY = (v: number): number =>
    originY + (0.5 + (v - 0.5) * scale) * size;
  const toLength = (value: number): number => value * scale * size;

  // Tige verticale.
  fillRoundedRect(
    canvas,
    {
      x: toX(0.34),
      y: toY(0.22),
      width: toLength(0.1),
      height: toLength(0.56),
    },
    toLength(0.03),
    color,
  );

  // Branche ascendante.
  fillCapsule(
    canvas,
    toX(0.44),
    toY(0.5),
    toX(0.7),
    toY(0.22),
    toLength(0.1),
    color,
  );

  // Branche descendante.
  fillCapsule(
    canvas,
    toX(0.44),
    toY(0.5),
    toX(0.7),
    toY(0.78),
    toLength(0.1),
    color,
  );
}

/**
 * Dessine le fond « carte de visite » : carré à coins arrondis, dégradé émeraude.
 *
 * @param canvas Toile cible.
 */
function drawAppTile(canvas: Canvas): void {
  const inset = Math.round(Math.min(canvas.width, canvas.height) * 0.06);
  const size = Math.min(canvas.width, canvas.height) - inset * 2;

  fillRoundedRectGradient(
    canvas,
    {
      x: inset,
      y: inset,
      width: size,
      height: size,
    },
    Math.round(size * 0.22),
    EMERALD_LIGHT,
    EMERALD_DARK,
  );

  drawMonogram(canvas, WHITE, 0.86);
}

/**
 * Dessine l'icône `maskable` : fond **plein cadre** et monogramme réduit.
 *
 * @param canvas Toile cible.
 */
function drawMaskableTile(canvas: Canvas): void {
  fillRoundedRectGradient(
    canvas,
    { x: 0, y: 0, width: canvas.width, height: canvas.height },
    0,
    EMERALD_LIGHT,
    EMERALD_DARK,
  );

  // Zone de sécurité Android : le monogramme reste dans le cercle central.
  drawMonogram(canvas, WHITE, 0.62);
}

/**
 * Dessine l'icône iOS : fond **opaque** (iOS n'accepte pas la transparence).
 *
 * @param canvas Toile cible.
 */
function drawAppleTile(canvas: Canvas): void {
  fillRoundedRectGradient(
    canvas,
    { x: 0, y: 0, width: canvas.width, height: canvas.height },
    0,
    EMERALD_LIGHT,
    EMERALD_DARK,
  );

  drawMonogram(canvas, WHITE, 0.8);
}

/**
 * Dessine la raster de splash : fond OLED (`#09090B`), monogramme et barre ambrée.
 *
 * @param canvas Toile cible.
 */
function drawSplash(canvas: Canvas): void {
  const size = Math.min(canvas.width, canvas.height);

  fillRoundedRect(
    canvas,
    { x: 0, y: 0, width: canvas.width, height: canvas.height },
    0,
    OLED,
  );

  const markSize = size * 0.34;
  const markLeft = (canvas.width - markSize) / 2;
  const markTop = (canvas.height - markSize) / 2 - size * 0.06;

  // Halo discret derrière le monogramme.
  fillCircle(
    canvas,
    canvas.width / 2,
    markTop + markSize / 2,
    markSize * 0.78,
    hexToRgba("#10B981", 0.12),
  );

  const mark = createCanvas(Math.round(markSize), Math.round(markSize));
  drawMonogram(mark, WHITE, 1);

  // Report du monogramme dans la raster de splash.
  for (let y = 0; y < mark.height; y += 1) {
    for (let x = 0; x < mark.width; x += 1) {
      const alpha = mark.view.getUint8((y * mark.width + x) * 4 + 3);

      if (alpha === 0) {
        continue;
      }

      const targetX = Math.round(markLeft + x);
      const targetY = Math.round(markTop + y);

      if (
        targetX < 0 ||
        targetY < 0 ||
        targetX >= canvas.width ||
        targetY >= canvas.height
      ) {
        continue;
      }

      const offset = (targetY * canvas.width + targetX) * 4;
      const destinationAlpha = canvas.view.getUint8(offset + 3) / 255;
      const sourceAlpha = alpha / 255;
      const outputAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha);

      if (outputAlpha <= 0) {
        continue;
      }

      const blend = (source: number, destination: number): number =>
        Math.round(
          (source * sourceAlpha +
            destination * destinationAlpha * (1 - sourceAlpha)) /
            outputAlpha,
        );

      canvas.view.setUint8(
        offset,
        blend(WHITE.r, canvas.view.getUint8(offset)),
      );
      canvas.view.setUint8(
        offset + 1,
        blend(WHITE.g, canvas.view.getUint8(offset + 1)),
      );
      canvas.view.setUint8(
        offset + 2,
        blend(WHITE.b, canvas.view.getUint8(offset + 2)),
      );
      canvas.view.setUint8(offset + 3, Math.round(outputAlpha * 255));
    }
  }

  // Barre d'accent ambrée, sous le monogramme.
  const barWidth = size * 0.22;
  const barHeight = Math.max(2, Math.round(size * 0.012));
  fillRoundedRect(
    canvas,
    {
      x: (canvas.width - barWidth) / 2,
      y: markTop + markSize + size * 0.06,
      width: barWidth,
      height: barHeight,
    },
    barHeight / 2,
    AMBER,
  );
}

/** Jeu d'icônes PNG livrées dans `public/icons/`. */
export const PWA_ICONS: readonly PwaIconSpec[] = [
  {
    fileName: "icon-192.png",
    width: 192,
    height: 192,
    purpose: "any",
    draw: drawAppTile,
  },
  {
    fileName: "icon-512.png",
    width: 512,
    height: 512,
    purpose: "any",
    draw: drawAppTile,
  },
  {
    fileName: "icon-maskable-512.png",
    width: 512,
    height: 512,
    purpose: "maskable",
    draw: drawMaskableTile,
  },
  {
    fileName: "apple-touch-icon.png",
    width: 180,
    height: 180,
    purpose: "apple",
    draw: drawAppleTile,
  },
  {
    fileName: "splash-1024.png",
    width: 1024,
    height: 1024,
    purpose: "splash",
    draw: drawSplash,
  },
];

/**
 * Rend une icône en PNG.
 *
 * @param spec Spécification de l'icône.
 * @returns Le contenu du fichier PNG.
 */
export function renderIcon(spec: PwaIconSpec): Buffer {
  const canvas = createCanvas(spec.width, spec.height);
  spec.draw(canvas);

  return encodePng(canvas);
}
