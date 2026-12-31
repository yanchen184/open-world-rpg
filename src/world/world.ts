import { biomeAt, canStepOut, CELL, CHUNK_CELLS, CHUNK_SIZE, chunkProps, circleOnLandCells, FOUR_WAYS, leadsOut, regionAt, STEP_OUT, TOWN_LAYOUT, type Biome, type LandBiome, type Prop, type TownLayout } from './terrain';

export interface Chunk {
  readonly cx: number;
  readonly cy: number;
  /** 1 = walkable land, 0 = water. CHUNK_CELLS² cells, row-major. */
  readonly walk: Uint8Array;
  readonly props: readonly Prop[];
  /** Most common land biome, used to pick which monsters live here. */
  readonly mainBiome: Biome;
}

export const chunkKey = (cx: number, cy: number): string => `${cx},${cy}`;
export const chunkOf = (v: number): number => Math.floor(v / CHUNK_SIZE);

export function buildChunk(cx: number, cy: number, seed: number, layout: TownLayout = TOWN_LAYOUT): Chunk {
  const walk = new Uint8Array(CHUNK_CELLS * CHUNK_CELLS);
  const counts: Record<Biome, number> = { water: 0, meadow: 0, dunes: 0, frost: 0 };
  for (let j = 0; j < CHUNK_CELLS; j++) {
    for (let i = 0; i < CHUNK_CELLS; i++) {
      const b = biomeAt(cx * CHUNK_SIZE + i * CELL + CELL / 2, cy * CHUNK_SIZE + j * CELL + CELL / 2, seed);
      counts[b]++;
      walk[j * CHUNK_CELLS + i] = b === 'water' ? 0 : 1;
    }
  }
  const land: Biome[] = ['meadow', 'dunes', 'frost'];
  const mainBiome = land.reduce((best, b) => (counts[b] > counts[best] ? b : best), 'meadow' as Biome);
  return { cx, cy, walk, props: chunkProps(cx, cy, seed, layout), mainBiome };
}

const KEEP_RADIUS = 3;
const OPEN_SPOT_RANGE = 240;

/** Lazily generated, cached chunks around the hero. Generation is pure, so evicting and rebuilding gives the same land. */
export class World {
  private readonly chunks = new Map<string, Chunk>();

  constructor(readonly seed: number, readonly layout: TownLayout = TOWN_LAYOUT) {}

  chunk(cx: number, cy: number): Chunk {
    const key = chunkKey(cx, cy);
    let c = this.chunks.get(key);
    if (!c) {
      c = buildChunk(cx, cy, this.seed, this.layout);
      this.chunks.set(key, c);
    }
    return c;
  }

  /** Drops chunks far from (x, y). Returns the keys that were dropped. */
  evictFar(x: number, y: number): string[] {
    const pcx = chunkOf(x);
    const pcy = chunkOf(y);
    const dropped: string[] = [];
    for (const [key, c] of this.chunks) {
      if (Math.abs(c.cx - pcx) > KEEP_RADIUS || Math.abs(c.cy - pcy) > KEEP_RADIUS) {
        this.chunks.delete(key);
        dropped.push(key);
      }
    }
    return dropped;
  }

  get loadedCount(): number {
    return this.chunks.size;
  }

  isLand(x: number, y: number): boolean {
    const cx = chunkOf(x);
    const cy = chunkOf(y);
    const c = this.chunk(cx, cy);
    const i = Math.floor((x - cx * CHUNK_SIZE) / CELL);
    const j = Math.floor((y - cy * CHUNK_SIZE) / CELL);
    return c.walk[j * CHUNK_CELLS + i] === 1;
  }

  biome(x: number, y: number): Biome {
    return biomeAt(x, y, this.seed);
  }

  /** Name-giving region: the land biome covering most of the area around (x, y). */
  region(x: number, y: number): LandBiome {
    return regionAt(x, y, this.seed);
  }

  /** Props whose centre is within `range` of (x, y). */
  propsNear(x: number, y: number, range: number): Prop[] {
    const out: Prop[] = [];
    for (let cy = chunkOf(y - range); cy <= chunkOf(y + range); cy++) {
      for (let cx = chunkOf(x - range); cx <= chunkOf(x + range); cx++) {
        for (const p of this.chunk(cx, cy).props) {
          if (Math.abs(p.x - x) <= range && Math.abs(p.y - y) <= range) out.push(p);
        }
      }
    }
    return out;
  }

  /** True when a circle at (x, y) touches only land (checked at its centre and four edge points). */
  circleOnLand(x: number, y: number, r: number): boolean {
    return circleOnLandCells(x, y, r, (lx, ly) => this.isLand(lx, ly));
  }

  /** True when a circle at (x, y) can walk STEP_OUT in at least one of the four directions. */
  canLeave(x: number, y: number, r: number): boolean {
    return FOUR_WAYS.some(([dx, dy]) => {
      let at = { x, y };
      for (let d = 0; d < STEP_OUT; d += 2) at = this.move(at.x, at.y, dx * 2, dy * 2, r);
      return Math.hypot(at.x - x, at.y - y) > STEP_OUT - 1;
    });
  }

  /** (x, y) itself when a circle can stand and walk off there, otherwise the nearest place where it can; null when there is none in range. */
  openSpot(x: number, y: number, r: number): { x: number; y: number } | null {
    const fits = (px: number, py: number, pr: number): boolean => this.circleOnLand(px, py, pr)
      && this.propsNear(px, py, pr + 16).every((p) => p.r === 0 || Math.hypot(p.x - px, p.y - py) >= p.r + pr);
    if (canStepOut(x, y, r, fits)) return { x, y };
    for (let ring = CELL; ring <= OPEN_SPOT_RANGE; ring += CELL) {
      const steps = Math.ceil((Math.PI * 2 * ring) / CELL);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const px = x + Math.cos(a) * ring;
        const py = y + Math.sin(a) * ring;
        if (canStepOut(px, py, r, fits) && leadsOut(px, py, fits)) return { x: px, y: py };
      }
    }
    return null;
  }

  /**
   * Moves a circle from (x, y) by (dx, dy), sliding along water and pushing out of props.
   * Returns the new position.
   */
  move(x: number, y: number, dx: number, dy: number, r: number): { x: number; y: number } {
    let nx = x;
    let ny = y;
    if (this.circleOnLand(x + dx, y, r)) nx = x + dx;
    if (this.circleOnLand(nx, y + dy, r)) ny = y + dy;
    for (const p of this.propsNear(nx, ny, r + 16)) {
      if (p.r === 0) continue;
      const ox = nx - p.x;
      const oy = ny - p.y;
      const d = Math.hypot(ox, oy);
      const min = p.r + r;
      if (d < min) {
        const ux = d > 0.001 ? ox / d : 1;
        const uy = d > 0.001 ? oy / d : 0;
        const px = p.x + ux * min;
        const py = p.y + uy * min;
        if (this.circleOnLand(px, py, r)) {
          nx = px;
          ny = py;
        }
      }
    }
    return { x: nx, y: ny };
  }
}
