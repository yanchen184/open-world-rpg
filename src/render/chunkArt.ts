import { CHUNK_SIZE, classify, elevation, heat, type Biome } from '../world/terrain';
import { art } from './artAssets';

/** World units per sample when painting a chunk. */
const SAMPLE = 4;
const N = CHUNK_SIZE / SAMPLE;

export const PAPER = '#efe6cf';
export const INK = '#231a10';

function hsl(h: number, sPct: number, lPct: number): readonly [number, number, number] {
  const sat = sPct / 100;
  const l = lPct / 100;
  const k = (n: number): number => (n + h / 30) % 12;
  const a = sat * Math.min(l, 1 - l);
  const f = (n: number): number => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return [f(0), f(8), f(4)];
}

function colour(b: Biome, band: number): readonly [number, number, number] {
  switch (b) {
    case 'water': return hsl(198, 42, 56 + band * 4);
    case 'meadow': return hsl(88 + band * 5, 30, 50 + band * 3.5);
    case 'dunes': return hsl(30 + band * 2, 52, 58 + band * 3);
    case 'frost': return hsl(205, 18 - band, 74 + band * 2);
  }
}

const BIOMES: readonly Biome[] = ['water', 'meadow', 'dunes', 'frost'];
/** World size of one repeat of a painted ground texture. */
const GROUND_TILE = 256;
/** How much of the painted texture covers the elevation colours underneath. */
const GROUND_COVER = 0.82;

/**
 * Lays each biome's painted texture (src/art/ground-<biome>.webp) over its area.
 * The biome map is upscaled with smoothing, so borders between textures are soft.
 */
function paintTextures(c: CanvasRenderingContext2D, kinds: Uint8Array, cx: number, cy: number): void {
  const layer = document.createElement('canvas');
  layer.width = CHUNK_SIZE;
  layer.height = CHUNK_SIZE;
  const lc = layer.getContext('2d');
  const mask = document.createElement('canvas');
  mask.width = N;
  mask.height = N;
  const mc = mask.getContext('2d');
  if (!lc || !mc) return;
  const maskData = mc.createImageData(N, N);
  BIOMES.forEach((biome, kind) => {
    const img = art(`ground-${biome}`);
    if (!img) return;
    let any = false;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const on = kinds[j * (N + 1) + i] === kind;
        maskData.data[(j * N + i) * 4 + 3] = on ? 255 : 0;
        any ||= on;
      }
    }
    if (!any) return;
    mc.putImageData(maskData, 0, 0);
    lc.globalCompositeOperation = 'copy';
    lc.imageSmoothingEnabled = true;
    lc.drawImage(mask, 0, 0, CHUNK_SIZE, CHUNK_SIZE);
    // One fill over the whole layer: under source-in, each draw call clears everything outside the area it covers.
    lc.globalCompositeOperation = 'source-in';
    const pattern = lc.createPattern(img, 'repeat');
    if (!pattern) return;
    // Tiles are placed on the world grid so neighbouring chunks line up.
    const ox = -((cx * CHUNK_SIZE) % GROUND_TILE + GROUND_TILE) % GROUND_TILE;
    const oy = -((cy * CHUNK_SIZE) % GROUND_TILE + GROUND_TILE) % GROUND_TILE;
    pattern.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(GROUND_TILE / img.width, GROUND_TILE / img.height));
    lc.fillStyle = pattern;
    lc.fillRect(0, 0, CHUNK_SIZE, CHUNK_SIZE);
    c.globalAlpha = GROUND_COVER;
    c.drawImage(layer, 0, 0);
    c.globalAlpha = 1;
  });
}
/** RGB per [biome index * 10 + band]. */
const PALETTE = BIOMES.flatMap((b) => Array.from({ length: 10 }, (_, band) => colour(b, band)));

/** Paints one chunk's ground: elevation bands, contour dots and a coast outline. */
export function paintChunk(cx: number, cy: number, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CHUNK_SIZE;
  canvas.height = CHUNK_SIZE;
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  const ox = cx * CHUNK_SIZE;
  const oy = cy * CHUNK_SIZE;
  // One extra row/column so contour checks across the chunk edge match the neighbour.
  const bands = new Int8Array((N + 1) * (N + 1));
  const kinds = new Uint8Array((N + 1) * (N + 1));
  const KIND: Readonly<Record<Biome, number>> = { water: 0, meadow: 1, dunes: 2, frost: 3 };
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = ox + i * SAMPLE + SAMPLE / 2;
      const y = oy + j * SAMPLE + SAMPLE / 2;
      const e = elevation(x, y, seed);
      bands[j * (N + 1) + i] = Math.floor(e * 10);
      kinds[j * (N + 1) + i] = KIND[classify(e, heat(x, y, seed))];
    }
  }
  const at = (i: number, j: number): number => j * (N + 1) + i;
  const small = document.createElement('canvas');
  small.width = N;
  small.height = N;
  const sc = small.getContext('2d');
  if (sc) {
    const img = sc.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = at(i, j);
        const rgb = PALETTE[kinds[k]! * 10 + Math.max(0, Math.min(9, bands[k]!))]!;
        const o = (j * N + i) * 4;
        img.data[o] = rgb[0];
        img.data[o + 1] = rgb[1];
        img.data[o + 2] = rgb[2];
        img.data[o + 3] = 255;
      }
    }
    sc.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, CHUNK_SIZE, CHUNK_SIZE);
  }
  paintTextures(c, kinds, cx, cy);
  // Contour dots where the elevation band changes; coast drawn heavier.
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = at(i, j);
      const b = bands[k]!;
      const right = at(i + 1, j);
      const down = at(i, j + 1);
      const coast = (kinds[k] === 0) !== (kinds[right] === 0) || (kinds[k] === 0) !== (kinds[down] === 0);
      if (coast) {
        c.fillStyle = 'rgba(35,26,16,.75)';
        c.fillRect(i * SAMPLE + 1, j * SAMPLE + 1, 2.4, 2.4);
      } else if (b !== bands[right] || b !== bands[down]) {
        c.fillStyle = 'rgba(80,60,40,.42)';
        c.fillRect(i * SAMPLE + 1.5, j * SAMPLE + 1.5, 1.4, 1.4);
      }
    }
  }
  // Paper grain: a few deterministic specks.
  c.fillStyle = 'rgba(60,45,30,.08)';
  for (let n = 0; n < 220; n++) {
    const h = Math.imul(n + 1, 2654435761) ^ Math.imul(cx, 97) ^ Math.imul(cy, 131) ^ seed;
    const x = ((h >>> 0) % CHUNK_SIZE);
    const y = ((Math.imul(h, 1597334677) >>> 0) % CHUNK_SIZE);
    c.fillRect(x, y, 1.5, 1.5);
  }
  return canvas;
}
