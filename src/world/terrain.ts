import { fbm, hash3 } from '../core/rng';

/** World units per terrain cell. Walkability and colour are sampled on this grid. */
export const CELL = 8;
/** Cells per chunk side; a chunk is CHUNK_CELLS * CELL world units wide. */
export const CHUNK_CELLS = 64;
export const CHUNK_SIZE = CELL * CHUNK_CELLS;

export type Biome = 'water' | 'meadow' | 'dunes' | 'frost';

export const BIOME_NAME: Readonly<Record<Biome, string>> = {
  water: '靜水',
  meadow: '青嵐草原',
  dunes: '赤砂荒原',
  frost: '霜脊高地',
};

const WATER_LEVEL = 0.34;
const FROST_LEVEL = 0.72;

/** Elevation in [0, 1). Large features ~1100 units across, so lakes and ridges are worth walking around. */
export function elevation(x: number, y: number, seed: number): number {
  return fbm(x / 1100, y / 1100, 1, seed) * 0.8 + fbm(x / 260, y / 260, 2, seed) * 0.2;
}

/** Heat in [0, 1). Changes slowly so each biome is a region, not noise. */
export function heat(x: number, y: number, seed: number): number {
  return fbm(x / 2600, y / 2600, 3, seed);
}

/** Biome from elevation and heat. */
export function classify(e: number, h: number): Biome {
  if (e < WATER_LEVEL) return 'water';
  if (e > FROST_LEVEL) return 'frost';
  return h > 0.52 ? 'dunes' : 'meadow';
}

export function biomeAt(x: number, y: number, seed: number): Biome {
  return classify(elevation(x, y, seed), heat(x, y, seed));
}

/** Half size and grid step of the area (about one screen) that names the region the player stands in. */
const REGION_HALF_W = 640;
const REGION_HALF_H = 360;
const REGION_STEP = 40;

/**
 * The land biome covering most of the screen-sized area around (x, y).
 * Small frost peaks or meadow pockets inside a larger region do not rename it.
 */
export function regionAt(x: number, y: number, seed: number): LandBiome {
  const counts: Record<LandBiome, number> = { meadow: 0, dunes: 0, frost: 0 };
  for (let dy = -REGION_HALF_H; dy <= REGION_HALF_H; dy += REGION_STEP) {
    for (let dx = -REGION_HALF_W; dx <= REGION_HALF_W; dx += REGION_STEP) {
      const b = biomeAt(x + dx, y + dy, seed);
      if (b !== 'water') counts[b]++;
    }
  }
  const here = biomeAt(x, y, seed);
  let best: LandBiome = here === 'water' ? 'meadow' : here;
  for (const b of ['meadow', 'dunes', 'frost'] as const) if (counts[b] > counts[best]) best = b;
  return best;
}

/** Contour band index (0–9) used for map colouring and contour lines. */
export function band(x: number, y: number, seed: number): number {
  return Math.floor(elevation(x, y, seed) * 10);
}

export type PropKind = 'tree' | 'rock' | 'cactus' | 'pine' | 'campfire';

export interface Prop {
  readonly id: string;
  readonly kind: PropKind;
  readonly x: number;
  readonly y: number;
  /** Collision radius; 0 means walk-through. */
  readonly r: number;
}

const PROP_GRID = 48;

const PROP_BY_BIOME: Readonly<Record<Exclude<Biome, 'water'>, readonly [PropKind, number, number][]>> = {
  // [kind, probability per grid slot, radius]
  meadow: [['tree', 0.16, 11], ['rock', 0.03, 9]],
  dunes: [['cactus', 0.07, 8], ['rock', 0.06, 10]],
  frost: [['pine', 0.14, 10], ['rock', 0.05, 10]],
};

/** Props are kept out of this radius around the spawn point so the town has room. */
export const TOWN_CLEAR = 240;

/** Props for one chunk, deterministic from the seed, with the town square left open. */
export function chunkProps(cx: number, cy: number, seed: number, layout: TownLayout = TOWN_LAYOUT): Prop[] {
  const town = findSpawn(seed, layout);
  return wildProps(cx, cy, seed).filter((p) => Math.hypot(p.x - town.x, p.y - town.y) > TOWN_CLEAR + p.r);
}

/** One prop slot per 48×48 area, jittered. */
function wildProps(cx: number, cy: number, seed: number): Prop[] {
  const props: Prop[] = [];
  const per = CHUNK_SIZE / PROP_GRID;
  for (let gy = 0; gy < per; gy++) {
    for (let gx = 0; gx < per; gx++) {
      const sx = cx * per + gx;
      const sy = cy * per + gy;
      const x = sx * PROP_GRID + 8 + hash3(sx, sy, 11, seed) * (PROP_GRID - 16);
      const y = sy * PROP_GRID + 8 + hash3(sx, sy, 12, seed) * (PROP_GRID - 16);
      const biome = biomeAt(x, y, seed);
      if (biome === 'water' || nearLair(x, y, seed)) continue;
      const roll = hash3(sx, sy, 13, seed);
      if (roll < 0.006 && Math.abs(sx) + Math.abs(sy) > 6) {
        props.push({ id: `f${sx},${sy}`, kind: 'campfire', x, y, r: 0 });
        continue;
      }
      let acc = 0.006;
      for (const [kind, p, r] of PROP_BY_BIOME[biome]) {
        acc += p;
        if (roll < acc) {
          props.push({ id: `p${sx},${sy}`, kind, x, y, r });
          break;
        }
      }
    }
  }
  return props;
}

/** Radius around the spawn point that must be free of trees and rocks. */
const SPAWN_CLEAR = 60;

function propsClear(x: number, y: number, seed: number): boolean {
  const ccx = Math.floor(x / CHUNK_SIZE);
  const ccy = Math.floor(y / CHUNK_SIZE);
  for (let cy = ccy - 1; cy <= ccy + 1; cy++) {
    for (let cx = ccx - 1; cx <= ccx + 1; cx++) {
      for (const p of wildProps(cx, cy, seed)) {
        if (p.r > 0 && Math.hypot(p.x - x, p.y - y) < SPAWN_CLEAR + p.r) return false;
      }
    }
  }
  return true;
}

/** Collision radius of the hero. */
export const HERO_RADIUS = 11;
/** How far the hero can walk in each of the four directions from a start or respawn point. */
export const STEP_OUT = 24;
/** Distance from the start that must be reachable on foot. */
const WAY_OUT = 400;
export const FOUR_WAYS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** True when a circle of radius r fits at (x, y) and can walk STEP_OUT up, down, left and right. */
export function canStepOut(x: number, y: number, r: number, fits: (x: number, y: number, r: number) => boolean): boolean {
  if (!fits(x, y, r)) return false;
  return FOUR_WAYS.every(([dx, dy]) => {
    for (let d = CELL; d <= STEP_OUT; d += CELL) if (!fits(x + dx * d, y + dy * d, r)) return false;
    return true;
  });
}

/** True when the centre and four edge points of a circle are on land cells. */
export function circleOnLandCells(x: number, y: number, r: number, isLand: (x: number, y: number) => boolean): boolean {
  return isLand(x, y) && isLand(x + r, y) && isLand(x - r, y) && isLand(x, y + r) && isLand(x, y - r);
}

const cellCentre = (v: number): number => Math.floor(v / CELL) * CELL + CELL / 2;

/** The same land grid the World walks on, read straight from the seed. */
const landCell = (x: number, y: number, seed: number): boolean => biomeAt(cellCentre(x), cellCentre(y), seed) !== 'water';

/** True when land the hero can walk on leads from (x, y) out of the town, so a start or respawn point is not a small island. */
export function leadsOut(x: number, y: number, fits: (x: number, y: number, r: number) => boolean): boolean {
  const step = CELL * 2;
  const seen = new Set<string>(['0,0']);
  const open: (readonly [number, number])[] = [[0, 0]];
  for (let at = open.pop(); at; at = open.pop()) {
    if (Math.hypot(at[0], at[1]) * step > WAY_OUT) return true;
    for (const [dx, dy] of FOUR_WAYS) {
      const i = at[0] + dx;
      const j = at[1] + dy;
      const key = `${i},${j}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (fits(x + i * step, y + j * step, HERO_RADIUS) && fits(x + (i - dx / 2) * step, y + (j - dy / 2) * step, HERO_RADIUS)) open.push([i, j]);
    }
  }
  return false;
}

/**
 * Rule that picks the town centre from the seed. Saves hold the layout they were made with, so their town stays put.
 * 1: land to the left and right. 2: also room to walk in all four directions and a way out of the town.
 */
export type TownLayout = 1 | 2;
export const TOWN_LAYOUT: TownLayout = 2;

const spawnCache: Readonly<Record<TownLayout, Map<number, { x: number; y: number }>>> = { 1: new Map(), 2: new Map() };

/** Town centre: the nearest point to (0, 0) on a spiral that is on land, not boxed in by props, and meets the layout's rule. */
export function findSpawn(seed: number, layout: TownLayout = TOWN_LAYOUT): { x: number; y: number } {
  const hit = spawnCache[layout].get(seed);
  if (hit) return hit;
  const found = searchSpawn(seed, layout);
  spawnCache[layout].set(seed, found);
  return found;
}

function searchSpawn(seed: number, layout: TownLayout): { x: number; y: number } {
  const fits = (px: number, py: number, r: number): boolean => circleOnLandCells(px, py, r, (lx, ly) => landCell(lx, ly, seed));
  const walkable = (x: number, y: number): boolean => layout === 1 || (canStepOut(x, y, HERO_RADIUS, fits) && leadsOut(x, y, fits));
  for (let ring = 0; ring < 200; ring++) {
    const steps = Math.max(1, ring * 8);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * ring * 40);
      const y = Math.round(Math.sin(a) * ring * 40);
      if (biomeAt(x, y, seed) !== 'water' && biomeAt(x + 60, y, seed) !== 'water' && biomeAt(x - 60, y, seed) !== 'water' && propsClear(x, y, seed) && walkable(x, y)) return { x, y };
    }
  }
  return { x: 0, y: 0 };
}

export type LandBiome = Exclude<Biome, 'water'>;

export interface Lair {
  readonly biome: LandBiome;
  readonly x: number;
  readonly y: number;
}

/** Props are kept out of this radius around a lair so the fight has room. */
export const LAIR_CLEAR = 190;
const LAIR_MIN_DIST = 1100;
const LAIR_MAX_DIST = 9000;
const LAIR_STEP = 150;
const LAIR_BIOMES: readonly LandBiome[] = ['meadow', 'dunes', 'frost'];
const lairCache = new Map<number, readonly Lair[]>();

/** True when (x, y) sits well inside `biome`: two rings around it are the same land. */
function deepIn(x: number, y: number, biome: LandBiome, seed: number): boolean {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (biomeAt(x + Math.cos(a) * 200, y + Math.sin(a) * 200, seed) !== biome) return false;
    if (biomeAt(x + Math.cos(a) * 320, y + Math.sin(a) * 320, seed) === 'water') return false;
  }
  return true;
}

/** One lair per land biome: the nearest open spot of that biome at least LAIR_MIN_DIST from the spawn search origin. */
export function lairsFor(seed: number): readonly Lair[] {
  const hit = lairCache.get(seed);
  if (hit) return hit;
  const found = new Map<LandBiome, Lair>();
  for (let r = LAIR_MIN_DIST; r <= LAIR_MAX_DIST && found.size < LAIR_BIOMES.length; r += LAIR_STEP) {
    const steps = Math.ceil((Math.PI * 2 * r) / LAIR_STEP);
    const turn = hash3(r, 0, 31, seed) * Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const a = turn + (i / steps) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * r);
      const y = Math.round(Math.sin(a) * r);
      const b = biomeAt(x, y, seed);
      if (b === 'water' || found.has(b)) continue;
      if (deepIn(x, y, b, seed)) found.set(b, { biome: b, x, y });
    }
  }
  const lairs = LAIR_BIOMES.flatMap((b) => {
    const l = found.get(b);
    return l ? [l] : [];
  });
  lairCache.set(seed, lairs);
  return lairs;
}

export function nearLair(x: number, y: number, seed: number, radius = LAIR_CLEAR): boolean {
  return lairsFor(seed).some((l) => Math.hypot(l.x - x, l.y - y) < radius);
}
