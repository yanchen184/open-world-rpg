import { ENEMIES, HEROES } from './defs';
import { isBoss, LAIR_LEASH } from './boss';
import type { Game } from './game';
import { circleHitsShape, type Shape } from './shapes';
import type { Enemy, Input } from './state';

/** Fraction of a windup the pilot waits before it reacts, like a player reading the warning. */
const REACTION = 0.45;
const RANGED_KEEP = 190;
/** Distance from a boss's lair centre past which the pilot walks back in, short of the leash. */
const LAIR_STAY = LAIR_LEASH - 40;
/** Out of every ten warnings the pilot reads in time; the rest it misses, the same for every hero. */
const READS_PER_TEN = 6;
const IDLE: Input = { moveX: 0, moveY: 0, attack: false, dodge: false, aim: null };

/** The boss in play if there is one, so a respawned pilot walks back to its lair; otherwise the nearest monster. */
function pickTarget(g: Game): Enemy | null {
  const boss = g.enemies.find((e) => isBoss(e.kind) && e.mode !== 'dead');
  if (boss) return boss;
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

/** The warning shape that covers the hero and is about to land, if the pilot reads it. */
function threat(g: Game): Shape | null {
  const p = g.player;
  for (const e of g.enemies) {
    if (e.mode !== 'windup') continue;
    if (e.modeTime < e.hold * REACTION) continue;
    if (((e.id * 7 + Math.round((g.time - e.modeTime) * 10)) >>> 0) % 10 >= READS_PER_TEN) continue;
    const shapes = e.telegraph ? [e.telegraph, ...e.extra] : e.extra;
    const hit = shapes.find((s) => circleHitsShape(p.x, p.y, p.r + 6, s));
    if (hit) return hit;
  }
  return null;
}

/** True when a body at (x, y) would stand in any warning the pilot can see. */
function inWarning(g: Game, x: number, y: number): boolean {
  const r = g.player.r + 6;
  return g.enemies.some((e) => e.mode === 'windup' && (e.telegraph ? [e.telegraph, ...e.extra] : e.extra).some((s) => circleHitsShape(x, y, r, s)));
}

/** Out of a lane sideways; out of a circle or wedge away from its centre. */
function escapeAngle(s: Shape, x: number, y: number): number {
  if (s.kind !== 'lane') return Math.atan2(y - s.y, x - s.x);
  const side = Math.cos(s.angle) * (y - s.y) - Math.sin(s.angle) * (x - s.x) >= 0 ? 1 : -1;
  return s.angle + (side * Math.PI) / 2;
}

const STEER_TURNS = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1];

/** Heads along `angle`, or the nearest turn that actually gets around water or a prop in the way. */
function steer(g: Game, angle: number): { moveX: number; moveY: number } {
  const p = g.player;
  const step = 48;
  for (const turn of STEER_TURNS) {
    const a = angle + turn;
    const next = g.world.move(p.x, p.y, Math.cos(a) * step, Math.sin(a) * step, p.r);
    if (Math.hypot(next.x - p.x, next.y - p.y) > step * 0.7) return { moveX: Math.cos(a), moveY: Math.sin(a) };
  }
  return { moveX: Math.cos(angle), moveY: Math.sin(angle) };
}

/** A plain scripted player: reads warnings and dodges out, otherwise closes in (or keeps range) and attacks. */
export function autopilotInput(g: Game, frame: number): Input {
  const p = g.player;
  if (p.mode === 'dead') return IDLE;
  const danger = threat(g);
  if (danger && p.dodgeCooldown === 0) {
    const away = escapeAngle(danger, p.x, p.y) + (frame % 2 ? 0.5 : -0.5);
    return { moveX: Math.cos(away), moveY: Math.sin(away), attack: false, dodge: true, aim: null };
  }
  const target = pickTarget(g);
  if (!target) return IDLE;
  const first = HEROES[p.hero].combo[0];
  const ranged = first?.kind === 'shot';
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const gap = d - ENEMIES[target.kind].radius - p.r;
  const reach = ranged ? RANGED_KEEP : (first?.reach ?? 50) * 0.6;
  const step = HEROES[p.hero].dodge.speed * 0.1;
  const blocked = !inWarning(g, p.x, p.y) && inWarning(g, p.x + (dx / d) * step, p.y + (dy / d) * step);
  const move = gap > reach && !blocked ? 1 : 0;
  const inReach = gap < (first?.reach ?? 0) * 0.85;
  const hx = target.homeX - p.x;
  const hy = target.homeY - p.y;
  const home = Math.hypot(hx, hy);
  if (isBoss(target.kind) && home > LAIR_STAY) {
    return { ...steer(g, Math.atan2(hy, hx)), attack: inReach && frame % 6 === 0, dodge: false, aim: Math.atan2(dy, dx) };
  }
  const walk = move ? steer(g, Math.atan2(dy, dx)) : { moveX: 0, moveY: 0 };
  return { ...walk, attack: inReach && frame % 6 === 0, dodge: false, aim: Math.atan2(dy, dx) };
}
