/**
 * Encodeur **PNG** minimal — `FCT-901`, `UI-01`.
 *
 * ## Pourquoi un encodeur maison
 *
 * Les **icônes d'installation** et la **raster de splash** doivent être en PNG
 * (Android exige l'iconset `maskable` en PNG) alors que les visuels 3D
 * in-app restent en WebP. Le projet n'embarque **aucune dépendance npm**
 * supplémentaire : l'encodeur s'appuie donc sur le module natif `node:zlib`
 * (compression *deflate*) et sur quelques dizaines de lignes de format PNG.
 *
 * Le format produit est un PNG **RGBA 8 bits** valide :
 *
 * ```text
 * signature (8 octets) · IHDR · IDAT (données compressées) · IEND
 * ```
 *
 * Chaque ligne de pixels est précédée de son octet de filtre (`0` = *None*),
 * comme l'exige la spécification PNG.
 *
 * ## Usage
 *
 * ```ts
 * const canvas = createCanvas(192, 192);
 * fillRoundedRect(canvas, { x: 0, y: 0, width: 192, height: 192 }, 40, color);
 * const png = encodePng(canvas);
 * ```
 *
 * Le module est **serveur uniquement** (il importe `node:zlib`) : il n'est
 * jamais embarqué dans le bundle client.
 */

import { deflateSync } from "node:zlib";

/** Signature PNG (8 octets) — `FCT-901`. */
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/** Couleur RGBA — canaux dans l'intervalle `0`–`255`. */
export interface RgbaColor {
  /** Canal rouge. */
  readonly r: number;
  /** Canal vert. */
  readonly g: number;
  /** Canal bleu. */
  readonly b: number;
  /** Canal alpha (opacité). */
  readonly a: number;
}

/** Rectangle exprimé en pixels. */
export interface Rect {
  /** Abscisse du bord gauche. */
  readonly x: number;
  /** Ordonnée du bord haut. */
  readonly y: number;
  /** Largeur. */
  readonly width: number;
  /** Hauteur. */
  readonly height: number;
}

/**
 * Toile RGBA.
 *
 * Les pixels sont stockés dans un `ArrayBuffer` piloté par un `DataView` :
 * l'indexation typée (`Uint8Array`) renverrait `number | undefined` sous
 * `noUncheckedIndexedAccess`, ce qui obligerait à multiplier les assertions.
 */
export interface Canvas {
  /** Largeur en pixels. */
  readonly width: number;
  /** Hauteur en pixels. */
  readonly height: number;
  /** Tampon des pixels (4 octets par pixel, RGBA). */
  readonly buffer: ArrayBuffer;
  /** Vue typée du tampon. */
  readonly view: DataView;
}

/**
 * Crée une toile RGBA vide (transparente).
 *
 * @param width Largeur en pixels.
 * @param height Hauteur en pixels.
 * @returns La toile créée.
 */
export function createCanvas(width: number, height: number): Canvas {
  const buffer = new ArrayBuffer(width * height * 4);

  return { width, height, buffer, view: new DataView(buffer) };
}

/**
 * Convertit un code hexadécimal (`#rrggbb` ou `#rrggbbaa`) en couleur RGBA.
 *
 * @param hex Code hexadécimal, avec ou sans `#` initial.
 * @param alpha Opacité globale (0 → 1) appliquée au canal alpha.
 * @returns La couleur correspondante.
 */
export function hexToRgba(hex: string, alpha = 1): RgbaColor {
  const normalized = hex.startsWith("#") ? hex.slice(1) : hex;
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  const hasAlpha = normalized.length >= 8;
  const rawAlpha = hasAlpha
    ? Number.parseInt(normalized.slice(6, 8), 16)
    : 255;

  return {
    r: red,
    g: green,
    b: blue,
    a: Math.round((rawAlpha / 255) * alpha * 255),
  };
}

/**
 * Restreint une valeur à l'intervalle `[0, 1]`.
 *
 * @param value Valeur à borner.
 * @returns La valeur bornée.
 */
function clamp01(value: number): number {
  if (value < 0) {
    return 0;
  }

  if (value > 1) {
    return 1;
  }

  return value;
}

/**
 * Compose une couleur sur un pixel (rendu *source-over*).
 *
 * @param canvas Toile cible.
 * @param offset Position du pixel dans le tampon.
 * @param color Couleur source.
 * @param coverage Couverture du pixel (`0` → `1`).
 */
function blendPixel(
  canvas: Canvas,
  offset: number,
  color: RgbaColor,
  coverage: number,
): void {
  const sourceAlpha = (color.a / 255) * coverage;

  if (sourceAlpha <= 0) {
    return;
  }

  const destinationAlpha = canvas.view.getUint8(offset + 3) / 255;
  const outputAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha);

  if (outputAlpha <= 0) {
    canvas.view.setUint8(offset, 0);
    canvas.view.setUint8(offset + 1, 0);
    canvas.view.setUint8(offset + 2, 0);
    canvas.view.setUint8(offset + 3, 0);
    return;
  }

  const blend = (source: number, destination: number): number =>
    Math.round(
      (source * sourceAlpha + destination * destinationAlpha * (1 - sourceAlpha)) /
        outputAlpha,
    );

  canvas.view.setUint8(
    offset,
    blend(color.r, canvas.view.getUint8(offset)),
  );
  canvas.view.setUint8(
    offset + 1,
    blend(color.g, canvas.view.getUint8(offset + 1)),
  );
  canvas.view.setUint8(
    offset + 2,
    blend(color.b, canvas.view.getUint8(offset + 2)),
  );
  canvas.view.setUint8(offset + 3, Math.round(outputAlpha * 255));
}

/**
 * Remplit la toile selon une fonction de couverture.
 *
 * La couverture est calculée par **antialiasing analytique** (distance signée
 * au bord de la forme) : les bords sont donc lisses sans suréchantillonnage.
 *
 * @param canvas Toile cible.
 * @param color Couleur de remplissage.
 * @param coverageAt Fonction retournant la couverture d'un pixel.
 */
function fillByCoverage(
  canvas: Canvas,
  color: RgbaColor,
  coverageAt: (x: number, y: number) => number,
): void {
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const coverage = coverageAt(x + 0.5, y + 0.5);

      if (coverage <= 0) {
        continue;
      }

      blendPixel(canvas, (y * canvas.width + x) * 4, color, coverage);
    }
  }
}

/**
 * Distance signée à un rectangle à coins arrondis (négative à l'intérieur).
 *
 * @param x Abscisse du point.
 * @param y Ordonnée du point.
 * @param rect Rectangle cible.
 * @param radius Rayon d'arrondi.
 * @returns La distance signée.
 */
function roundedRectDistance(
  x: number,
  y: number,
  rect: Rect,
  radius: number,
): number {
  const halfWidth = rect.width / 2;
  const halfHeight = rect.height / 2;
  const centerX = rect.x + halfWidth;
  const centerY = rect.y + halfHeight;
  const corner = Math.min(radius, halfWidth, halfHeight);
  const qx = Math.abs(x - centerX) - (halfWidth - corner);
  const qy = Math.abs(y - centerY) - (halfHeight - corner);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));

  return outside + Math.min(Math.max(qx, qy), 0) - corner;
}

/**
 * Remplit un rectangle à coins arrondis.
 *
 * @param canvas Toile cible.
 * @param rect Rectangle à remplir.
 * @param radius Rayon d'arrondi (en pixels).
 * @param color Couleur de remplissage.
 */
export function fillRoundedRect(
  canvas: Canvas,
  rect: Rect,
  radius: number,
  color: RgbaColor,
): void {
  fillByCoverage(canvas, color, (x, y) =>
    clamp01(0.5 - roundedRectDistance(x, y, rect, radius)),
  );
}

/**
 * Remplit un rectangle à coins arrondis d'un **dégradé vertical**.
 *
 * @param canvas Toile cible.
 * @param rect Rectangle à remplir.
 * @param radius Rayon d'arrondi (en pixels).
 * @param topColor Couleur en haut du dégradé.
 * @param bottomColor Couleur en bas du dégradé.
 */
export function fillRoundedRectGradient(
  canvas: Canvas,
  rect: Rect,
  radius: number,
  topColor: RgbaColor,
  bottomColor: RgbaColor,
): void {
  // Couche 1 : couleur du haut, opaque, sur toute la forme.
  fillByCoverage(canvas, topColor, (x, y) =>
    clamp01(0.5 - roundedRectDistance(x, y, rect, radius)),
  );

  // Couche 2 : couleur du bas, posée en fondu progressif (composition
  // *source-over* : le résultat va de `topColor` à `bottomColor`).
  const span = Math.max(rect.height, 1);

  for (let y = 0; y < canvas.height; y += 1) {
    const ratio = clamp01((y + 0.5 - rect.y) / span);

    if (ratio <= 0) {
      continue;
    }

    for (let x = 0; x < canvas.width; x += 1) {
      const coverage = clamp01(
        0.5 - roundedRectDistance(x + 0.5, y + 0.5, rect, radius),
      );

      if (coverage <= 0) {
        continue;
      }

      blendPixel(canvas, (y * canvas.width + x) * 4, bottomColor, coverage * ratio);
    }
  }
}

/**
 * Remplit un disque.
 *
 * @param canvas Toile cible.
 * @param centerX Abscisse du centre.
 * @param centerY Ordonnée du centre.
 * @param radius Rayon du disque.
 * @param color Couleur de remplissage.
 */
export function fillCircle(
  canvas: Canvas,
  centerX: number,
  centerY: number,
  radius: number,
  color: RgbaColor,
): void {
  fillByCoverage(
    canvas,
    color,
    (x, y) => clamp01(0.5 - (Math.hypot(x - centerX, y - centerY) - radius)),
  );
}

/**
 * Remplit un segment épais (capsule) — utilisé pour les diagonales du monogramme.
 *
 * @param canvas Toile cible.
 * @param startX Abscisse du point de départ.
 * @param startY Ordonnée du point de départ.
 * @param endX Abscisse du point d'arrivée.
 * @param endY Ordonnée du point d'arrivée.
 * @param thickness Épaisseur du segment.
 * @param color Couleur de remplissage.
 */
export function fillCapsule(
  canvas: Canvas,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  thickness: number,
  color: RgbaColor,
): void {
  const halfThickness = thickness / 2;
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;

  fillByCoverage(canvas, color, (x, y) => {
    const projection =
      segmentLengthSquared === 0
        ? 0
        : clamp01(
            ((x - startX) * segmentX + (y - startY) * segmentY) /
              segmentLengthSquared,
          );
    const closestX = startX + projection * segmentX;
    const closestY = startY + projection * segmentY;

    return clamp01(
      0.5 - (Math.hypot(x - closestX, y - closestY) - halfThickness),
    );
  });
}

/** Table de CRC-32 (polynôme PNG standard `0xedb88320`). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table[index] = value >>> 0;
  }

  return table;
})();

/**
 * Calcule le CRC-32 d'un tampon.
 *
 * @param data Données à contrôler.
 * @returns Le CRC-32 (entier non signé 32 bits).
 */
function crc32(data: Buffer): number {
  let crc = 0xffffffff;

  for (const byte of data) {
    const index = (crc ^ byte) & 0xff;
    crc = (CRC_TABLE[index] ?? 0) ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Assemble un chunk PNG (longueur, type, données, CRC).
 *
 * @param type Type du chunk (`IHDR`, `IDAT`, `IEND`).
 * @param data Données du chunk.
 * @returns Le chunk assemblé.
 */
function buildChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBytes = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);

  return Buffer.concat([length, typeBytes, data, crc]);
}

/**
 * Encode une toile en PNG (RGBA 8 bits).
 *
 * @param canvas Toile à encoder.
 * @returns Le contenu du fichier PNG.
 */
export function encodePng(canvas: Canvas): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(canvas.width, 0);
  header.writeUInt32BE(canvas.height, 4);
  header.writeUInt8(8, 8); // profondeur de bit
  header.writeUInt8(6, 9); // type de couleur : RGBA
  header.writeUInt8(0, 10); // méthode de compression : deflate
  header.writeUInt8(0, 11); // méthode de filtrage : adaptive
  header.writeUInt8(0, 12); // aucun entrelacement

  const stride = canvas.width * 4;
  const raw = Buffer.alloc((stride + 1) * canvas.height);

  for (let y = 0; y < canvas.height; y += 1) {
    const rowStart = y * (stride + 1);
    raw.writeUInt8(0, rowStart); // filtre « None »

    for (let byte = 0; byte < stride; byte += 1) {
      raw.writeUInt8(canvas.view.getUint8(y * stride + byte), rowStart + 1 + byte);
    }
  }

  return Buffer.concat([
    PNG_SIGNATURE,
    buildChunk("IHDR", header),
    buildChunk("IDAT", deflateSync(raw, { level: 9 })),
    buildChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Dimensions déclarées dans l'en-tête `IHDR` d'un PNG.
 *
 * @param png Contenu du fichier PNG.
 * @returns La largeur et la hauteur, ou `null` si le fichier n'est pas un PNG.
 */
export function readPngDimensions(
  png: Buffer,
): { readonly width: number; readonly height: number } | null {
  if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return null;
  }

  if (png.subarray(12, 16).toString("ascii") !== "IHDR") {
    return null;
  }

  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  };
}

/**
 * Indique si un tampon commence par la signature PNG.
 *
 * @param data Tampon analysé.
 * @returns `true` si le tampon est un PNG.
 */
export function hasPngSignature(data: Buffer): boolean {
  return data.length >= 8 && data.subarray(0, 8).equals(PNG_SIGNATURE);
}
