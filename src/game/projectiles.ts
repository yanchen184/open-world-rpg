import type { World } from '../world/world';
import { BOLT, ENEMIES } from './defs';
import type { Bolt, Enemy, Trap } from './state';

export interface BoltHit {
  readonly bolt: Bolt;
  readonly enemy: Enemy;
}

/** Moves bolts; returns the ones that hit a monster. Bolts that hit, run out of range or meet a wall are dropped. */
export function stepBolts(bolts: Bolt[], enemies: readonly Enemy[], dt: number, world: World): { readonly kept: Bolt[]; readonly hits: BoltHit[] } {
  const kept: Bolt[] = [];
  const hits: BoltHit[] = [];
  for (const b of bolts) {
    const step = Math.min(b.range, BOLT.speed * dt);
    const dx = Math.cos(b.angle) * step;
    const dy = Math.sin(b.angle) * step;
    const target = firstAlong(b, dx, dy, enemies);
    if (target) {
      hits.push({ bolt: b, enemy: target });
      continue;
    }
    const next = world.move(b.x, b.y, dx, dy, BOLT.radius);
    const stopped = Math.hypot(next.x - b.x, next.y - b.y) < step * 0.5;
    b.x = next.x;
    b.y = next.y;
    b.range -= step;
    if (!stopped && b.range > 0) kept.push(b);
  }
  return { kept, hits };
}

/** Nearest living monster the segment from the bolt to (bolt + d) passes through. */
function firstAlong(b: Bolt, dx: number, dy: number, enemies: readonly Enemy[]): Enemy | null {
  const len2 = dx * dx + dy * dy;
  let best: Enemy | null = null;
  let bestT = Infinity;
  for (const e of enemies) {
    if (e.mode === 'dead') continue;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((e.x - b.x) * dx + (e.y - b.y) * dy) / len2)) : 0;
    const cx = b.x + dx * t;
    const cy = b.y + dy * t;
    if (Math.hypot(e.x - cx, e.y - cy) > ENEMIES[e.kind].radius + BOLT.radius) continue;
    if (t < bestT) {
      bestT = t;
      best = e;
    }
  }
  return best;
}

/** Ages snares; returns the ones a monster stepped into (each snares the first monster only). */
export function stepTraps(traps: Trap[], enemies: readonly Enemy[], dt: number): { readonly kept: Trap[]; readonly sprung: TrapHit[] } {
  const kept: Trap[] = [];
  const sprung: TrapHit[] = [];
  for (const t of traps) {
    t.life -= dt;
    const victim = enemies.find((e) => e.mode !== 'dead' && Math.hypot(e.x - t.x, e.y - t.y) <= t.r + ENEMIES[e.kind].radius * 0.5);
    if (victim) sprung.push({ trap: t, enemy: victim });
    else if (t.life > 0) kept.push(t);
  }
  return { kept, sprung };
}

export interface TrapHit {
  readonly trap: Trap;
  readonly enemy: Enemy;
}
