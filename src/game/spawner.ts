import { hash3 } from '../core/rng';
import { CHUNK_SIZE, nearLair, type Biome } from '../world/terrain';
import { chunkOf, type World } from '../world/world';
import { enemyLevelAt, type EnemyKind } from './defs';
import { createEnemy } from './enemy';
import type { Enemy } from './state';

/** Monster mix per land biome: [kind, weight]. */
const MIX: Readonly<Record<Exclude<Biome, 'water'>, readonly (readonly [EnemyKind, number])[]>> = {
  meadow: [['thornback', 0.5], ['mistcap', 0.5]],
  dunes: [['scorpion', 0.5], ['shellcrab', 0.3], ['thornback', 0.2]],
  frost: [['frostwolf', 0.5], ['shellcrab', 0.25], ['mistcap', 0.25]],
};

/** No monsters this close to the world spawn point. */
export const SAFE_RADIUS = 350;
/** No regular monsters within this distance of a boss lair. */
export const LAIR_QUIET = 340;
/** Never pop a monster into view right next to the hero. */
const MIN_SPAWN_GAP = 380;
/** A killed monster's slot refills after this many seconds. */
export const RESPAWN_SECONDS = 75;
/** Chunks within this Chebyshev distance of the hero are populated. */
const ACTIVE_RANGE = 1;
/** Monsters further than this many chunks away are removed (they come back from their slot). */
const DESPAWN_RANGE = 2;
/** Corpses stay visible this long before being removed. */
const CORPSE_SECONDS = 0.7;

export interface SpawnSlot {
  readonly slot: string;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
}

function pickKind(biome: Biome, roll: number): EnemyKind | null {
  if (biome === 'water') return null;
  let acc = 0;
  const mix = MIX[biome];
  for (const [kind, w] of mix) {
    acc += w;
    if (roll < acc) return kind;
  }
  return mix[mix.length - 1]?.[0] ?? null;
}

/** The monster slots of one chunk. Pure function of seed and chunk coordinates. */
export function chunkSlots(cx: number, cy: number, seed: number, world: World): SpawnSlot[] {
  const countRoll = hash3(cx, cy, 11, seed);
  const count = countRoll < 0.2 ? 0 : countRoll < 0.55 ? 1 : countRoll < 0.85 ? 2 : 3;
  const slots: SpawnSlot[] = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const x = (cx + 0.1 + hash3(cx, cy, 20 + i * 8 + attempt, seed) * 0.8) * CHUNK_SIZE;
      const y = (cy + 0.1 + hash3(cx, cy, 21 + i * 8 + attempt, seed) * 0.8) * CHUNK_SIZE;
      if (!world.circleOnLand(x, y, 18)) continue;
      const kind = pickKind(world.biome(x, y), hash3(cx, cy, 40 + i, seed));
      if (kind) slots.push({ slot: `${cx},${cy},${i}`, kind, x, y });
      break;
    }
  }
  return slots;
}

export class Spawner {
  readonly enemies: Enemy[] = [];
  private readonly respawnAt = new Map<string, number>();
  private nextId = 1;

  constructor(private readonly seed: number, private readonly originX: number, private readonly originY: number) {}

  /** Fills nearby slots, removes far monsters and cleared corpses. */
  update(world: World, heroX: number, heroY: number, now: number): void {
    const hcx = chunkOf(heroX);
    const hcy = chunkOf(heroY);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      const far = Math.abs(chunkOf(e.homeX) - hcx) > DESPAWN_RANGE || Math.abs(chunkOf(e.homeY) - hcy) > DESPAWN_RANGE;
      const cleared = e.mode === 'dead' && e.deadTime > CORPSE_SECONDS;
      if (cleared) this.respawnAt.set(e.slot, now + RESPAWN_SECONDS);
      if (far || cleared) this.enemies.splice(i, 1);
    }
    const live = new Set(this.enemies.map((e) => e.slot));
    for (let cy = hcy - ACTIVE_RANGE; cy <= hcy + ACTIVE_RANGE; cy++) {
      for (let cx = hcx - ACTIVE_RANGE; cx <= hcx + ACTIVE_RANGE; cx++) {
        for (const s of chunkSlots(cx, cy, this.seed, world)) {
          if (live.has(s.slot)) continue;
          const due = this.respawnAt.get(s.slot);
          if (due !== undefined && due > now) continue;
          if (Math.hypot(s.x - this.originX, s.y - this.originY) < SAFE_RADIUS) continue;
          if (nearLair(s.x, s.y, this.seed, LAIR_QUIET)) continue;
          if (Math.hypot(s.x - heroX, s.y - heroY) < MIN_SPAWN_GAP) continue;
          this.respawnAt.delete(s.slot);
          const level = enemyLevelAt(Math.hypot(s.x - this.originX, s.y - this.originY));
          this.enemies.push(createEnemy(this.nextId++, s.slot, s.kind, level, s.x, s.y));
        }
      }
    }
  }
}
