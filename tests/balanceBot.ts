import { type EnemyKind, type HeroId } from '../src/game/defs';
import { Game } from '../src/game/game';
import { autopilotInput } from '../src/game/autopilot';
import { findSpawn, nearLair } from '../src/world/terrain';
import { TOWN_RADIUS } from '../src/game/town';
import type { World } from '../src/world/world';

export const ROSTER: readonly EnemyKind[] = ['thornback', 'shellcrab', 'mistcap', 'scorpion', 'frostwolf'];
export const ENEMY_LEVEL = 2;
const DT = 1 / 60;
const ARENA_R = 240;
const PACK = 2;
/** Arenas stay this far from boss lairs, whose cleared ground is not typical terrain. */
const LAIR_AVOID = 600;

export interface BalanceRow {
  readonly hero: HeroId;
  readonly kills: number;
  readonly avgKillTime: number;
  readonly damageTaken: number;
  readonly blocked: number;
  readonly deaths: number;
}

/** True when a body can walk straight from (x, y) along angle `a` for `r` units. */
export function rayClear(world: World, x: number, y: number, a: number, r: number): boolean {
  const step = r / 12;
  let cx = x;
  let cy = y;
  for (let k = 0; k < 12; k++) {
    const next = world.move(cx, cy, Math.cos(a) * step, Math.sin(a) * step, 18);
    if (Math.hypot(next.x - (cx + Math.cos(a) * step), next.y - (cy + Math.sin(a) * step)) > 0.01) return false;
    if (world.biome(next.x, next.y) === 'water') return false;
    cx = next.x;
    cy = next.y;
  }
  return true;
}

/** How many of 16 rays from (x, y) run `r` units without hitting a prop or water. */
function openness(world: World, x: number, y: number, r: number): number {
  let open = 0;
  for (let i = 0; i < 16; i++) if (rayClear(world, x, y, (i / 16) * Math.PI * 2, r)) open++;
  return open;
}

/** The most open patch near the seed's spawn, so props rarely decide the fight. */
export function arena(seed: number, world: World): { x: number; y: number } {
  const s = findSpawn(seed);
  let best = { x: s.x, y: s.y };
  let bestScore = -1;
  for (let i = 0; i < 400; i++) {
    const x = s.x + ((i % 20) - 10) * 140;
    const y = s.y + (Math.floor(i / 20) - 10) * 140;
    if (nearLair(x, y, seed, LAIR_AVOID)) continue;
    if (Math.hypot(x - s.x, y - s.y) < TOWN_RADIUS + ARENA_R) continue;
    const score = openness(world, x, y, ARENA_R);
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
      if (score === 16) break;
    }
  }
  return best;
}

export const botInput = autopilotInput;

/** One hero against the same rotating roster for `seconds`, two monsters on the field at a time. */
export function runBalance(hero: HeroId, seconds: number, seed = 4242): BalanceRow {
  const g = new Game(seed, hero, { spawn: false });
  const spot = arena(seed, g.world);
  const p = g.player;
  p.x = spot.x;
  p.y = spot.y;
  p.respawnX = spot.x;
  p.respawnY = spot.y;
  const born = new Map<number, number>();
  const killTimes: number[] = [];
  let next = 0;
  const frames = Math.round(seconds / DT);
  for (let f = 0; f < frames; f++) {
    const alive = g.enemies.filter((e) => e.mode !== 'dead').length;
    if (alive < PACK) {
      const kind = ROSTER[next % ROSTER.length] ?? 'thornback';
      let a = next * 2.399;
      for (let k = 0; k < 16 && !rayClear(g.world, spot.x, spot.y, a, ARENA_R); k++) a += Math.PI / 8;
      const e = g.addEnemy(kind, ENEMY_LEVEL, spot.x + Math.cos(a) * ARENA_R, spot.y + Math.sin(a) * ARENA_R);
      e.mode = 'chase';
      born.set(e.id, g.time);
      next++;
    }
    g.step(botInput(g, f), DT);
    g.drainEvents();
    for (const e of g.enemies) {
      const t = born.get(e.id);
      if (t !== undefined && e.mode === 'dead') {
        killTimes.push(g.time - t);
        born.delete(e.id);
      }
    }
  }
  const avg = killTimes.length ? killTimes.reduce((a, b) => a + b, 0) / killTimes.length : Infinity;
  return { hero, kills: g.stats.kills, avgKillTime: avg, damageTaken: g.stats.damageTaken, blocked: g.stats.blocked, deaths: g.stats.deaths };
}
