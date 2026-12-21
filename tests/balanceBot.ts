import { ENEMIES, HEROES, type EnemyKind, type HeroId } from '../src/game/defs';
import { Game } from '../src/game/game';
import { circleHitsShape } from '../src/game/shapes';
import type { Enemy, Input } from '../src/game/state';
import { findSpawn } from '../src/world/terrain';
import type { World } from '../src/world/world';

export const ROSTER: readonly EnemyKind[] = ['thornback', 'shellcrab', 'mistcap', 'scorpion', 'frostwolf'];
export const ENEMY_LEVEL = 2;
const DT = 1 / 60;
const ARENA_R = 240;
const PACK = 2;
/** Fraction of a windup the bot waits before it reacts, like a player reading the warning. */
const REACTION = 0.45;
const RANGED_KEEP = 190;
/** Out of every ten warnings the bot reads in time; the rest it misses, the same for every hero. */
const READS_PER_TEN = 6;

export interface BalanceRow {
  readonly hero: HeroId;
  readonly kills: number;
  readonly avgKillTime: number;
  readonly damageTaken: number;
  readonly blocked: number;
  readonly deaths: number;
}

/** True when a body can walk straight from (x, y) along angle `a` for `r` units. */
function rayClear(world: World, x: number, y: number, a: number, r: number): boolean {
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
    const score = openness(world, x, y, ARENA_R);
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
      if (score === 16) break;
    }
  }
  return best;
}

function nearest(g: Game): Enemy | null {
  const p = g.player;
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of g.enemies) {
    if (e.mode === 'dead') continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** The monster whose warning covers the hero and is about to land, if any. */
function threat(g: Game): Enemy | null {
  const p = g.player;
  for (const e of g.enemies) {
    if (e.mode !== 'windup' || !e.telegraph) continue;
    if (e.modeTime < ENEMIES[e.kind].windup * REACTION) continue;
    if (((e.id * 7 + Math.round((g.time - e.modeTime) * 10)) >>> 0) % 10 >= READS_PER_TEN) continue;
    if (circleHitsShape(p.x, p.y, p.r + 6, e.telegraph)) return e;
  }
  return null;
}

/** A plain scripted player: reads warnings and dodges out, otherwise closes in (or keeps range) and attacks. */
export function botInput(g: Game, frame: number): Input {
  const p = g.player;
  const idle: Input = { moveX: 0, moveY: 0, attack: false, dodge: false, aim: null };
  if (p.mode === 'dead') return idle;
  const danger = threat(g);
  if (danger && p.dodgeCooldown === 0) {
    const t = danger.telegraph;
    const cx = t ? t.x : danger.x;
    const cy = t ? t.y : danger.y;
    const away = Math.atan2(p.y - cy, p.x - cx) + (frame % 2 ? 0.5 : -0.5);
    return { moveX: Math.cos(away), moveY: Math.sin(away), attack: false, dodge: true, aim: null };
  }
  const target = nearest(g);
  if (!target) return idle;
  const def = HEROES[p.hero];
  const first = def.combo[0];
  const ranged = first?.kind === 'shot';
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const gap = d - ENEMIES[target.kind].radius - p.r;
  const reach = ranged ? RANGED_KEEP : (first?.reach ?? 50) * 0.6;
  let move = 0;
  if (gap > reach) move = 1;
  const aim = Math.atan2(dy, dx);
  const inReach = ranged ? gap < (first?.reach ?? 0) * 0.85 : gap < (first?.reach ?? 0) * 0.85;
  return { moveX: (dx / d) * move, moveY: (dy / d) * move, attack: inReach && frame % 6 === 0, dodge: false, aim };
}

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
