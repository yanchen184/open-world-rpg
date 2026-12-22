import { biomeAt, CELL, CHUNK_CELLS, CHUNK_SIZE, chunkProps, regionAt, type Biome, type LandBiome, type Prop } from './terrain';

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

export function buildChunk(cx: number, cy: number, seed: number): Chunk {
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
  return { cx, cy, walk, props: chunkProps(cx, cy, seed), mainBiome };
}

const KEEP_RADIUS = 3;

/** Lazily generated, cached chunks around the hero. Generation is pure, so evicting and rebuilding gives the same land. */
export class World {
  private readonly chunks = new Map<string, Chunk>();

  constructor(readonly seed: number) {}

  chunk(cx: number, cy: number): Chunk {
    const key = chunkKey(cx, cy);
    let c = this.chunks.get(key);
    if (!c) {
      c = buildChunk(cx, cy, this.seed);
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
    return this.isLand(x, y) && this.isLand(x + r, y) && this.isLand(x - r, y) && this.isLand(x, y + r) && this.isLand(x, y - r);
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
