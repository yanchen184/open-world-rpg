/** Deterministic hashing and value noise. Same seed + same coordinates → same number on every device. */

/** 32-bit integer hash of up to three integers and a seed, mapped to [0, 1). */
export function hash3(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1103515245) ^ Math.imul(seed | 0, 2246822519 | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2654435761 | 0);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** FNV-1a hash of a seed string to a 32-bit integer. */
export function seedFromString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const fade = (t: number): number => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1). `layer` picks an independent noise field. */
export function valueNoise(x: number, y: number, layer: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const a = hash3(xi, yi, layer, seed);
  const b = hash3(xi + 1, yi, layer, seed);
  const c = hash3(xi, yi + 1, layer, seed);
  const d = hash3(xi + 1, yi + 1, layer, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

/** Two-octave noise, still in [0, 1). */
export function fbm(x: number, y: number, layer: number, seed: number): number {
  return valueNoise(x, y, layer, seed) * 0.68 + valueNoise(x * 2.7, y * 2.7, layer + 101, seed) * 0.32;
}

/** Small sequential PRNG (mulberry32) for in-run randomness such as damage spread. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
