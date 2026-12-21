import { hash3 } from '../core/rng';
import type { LandBiome } from '../world/terrain';
import type { World } from '../world/world';
import { ENEMIES, type BossKind, type EnemyKind } from './defs';
import type { ItemId } from './items';
import { circleHitsShape, type Shape } from './shapes';
import type { Enemy, GameEvent, Player } from './state';

/** The hero must stay within this distance of the lair; beyond it the boss walks home and heals. */
export const LAIR_LEASH = 560;
/** Bosses appear when the hero comes this close to the lair. */
export const LAIR_WAKE = 900;
const EVADE_MARGIN = 46;
const RAM_SPEED = 620;
export const LEAP_TIME = 0.42;
/** Second-stage attacks wind up and recover faster, and the boss walks faster. */
/** Share of its missing HP a boss mends when the hero falls; leaving the lair alive heals it fully. */
const DEATH_MEND = 0.5;
const RAGE = { windup: 0.78, recover: 0.7, speed: 1.15 } as const;

export type MoveId = 'ram' | 'stomp' | 'pods' | 'sweep' | 'cross' | 'sting' | 'rain' | 'pounce' | 'lances';

interface MoveDef {
  readonly windup: number;
  readonly recover: number;
  /** Starts when the hero is within this distance. */
  readonly range: number;
  /** Skipped while the hero is closer than this. */
  readonly minRange?: number;
  readonly act: 'instant' | 'charge' | 'leap';
  /** Damage multiplier on the boss's base damage. */
  readonly hit: number;
  readonly shapes: (e: Enemy, p: Player) => Shape[];
}

const toward = (e: Enemy, p: Player): number => Math.atan2(p.y - e.y, p.x - e.x);

/** Circles around the hero, offset by a deterministic turn so each cast looks different. */
function scatter(e: Enemy, p: Player, count: number, spread: number, r: number): Shape[] {
  const turn = hash3(e.id, e.moves, 5, 0) * Math.PI * 2;
  const out: Shape[] = [{ kind: 'circle', x: p.x, y: p.y, r }];
  for (let i = 0; i < count - 1; i++) {
    const a = turn + (i / (count - 1)) * Math.PI * 2;
    out.push({ kind: 'circle', x: p.x + Math.cos(a) * spread, y: p.y + Math.sin(a) * spread, r });
  }
  return out;
}

export const MOVES: Readonly<Record<MoveId, MoveDef>> = {
  ram: { windup: 1.0, recover: 1.0, range: 320, act: 'charge', hit: 1.2,
    shapes: (e, p) => [{ kind: 'lane', x: e.x, y: e.y, angle: toward(e, p), length: 330, width: 64 }] },
  stomp: { windup: 1.0, recover: 0.9, range: 120, act: 'instant', hit: 1.0,
    shapes: (e) => [{ kind: 'circle', x: e.x, y: e.y, r: 120 }] },
  pods: { windup: 1.15, recover: 0.8, range: 380, act: 'instant', hit: 0.9,
    shapes: (e, p) => scatter(e, p, 3, 95, 58) },
  sweep: { windup: 1.05, recover: 0.9, range: 150, act: 'instant', hit: 1.0,
    shapes: (e, p) => [{ kind: 'sector', x: e.x, y: e.y, angle: toward(e, p), arc: (150 * Math.PI) / 180, r: 156 }] },
  cross: { windup: 1.0, recover: 0.9, range: 160, act: 'instant', hit: 1.0,
    shapes: (e, p) => {
      const a = toward(e, p);
      const arc = (120 * Math.PI) / 180;
      return [{ kind: 'sector', x: e.x, y: e.y, angle: a, arc, r: 166 }, { kind: 'sector', x: e.x, y: e.y, angle: a + Math.PI, arc, r: 166 }];
    } },
  sting: { windup: 0.95, recover: 0.8, range: 330, act: 'instant', hit: 1.1,
    shapes: (_e, p) => [{ kind: 'circle', x: p.x, y: p.y, r: 64 }] },
  rain: { windup: 1.2, recover: 0.8, range: 380, act: 'instant', hit: 0.9,
    shapes: (e, p) => scatter(e, p, 4, 115, 56) },
  pounce: { windup: 0.95, recover: 1.4, range: 300, minRange: 150, act: 'leap', hit: 0.9,
    shapes: (_e, p) => [{ kind: 'circle', x: p.x, y: p.y, r: 78 }] },
  lances: { windup: 1.05, recover: 0.9, range: 240, act: 'instant', hit: 1.0,
    shapes: (e, p) => {
      const a = toward(e, p);
      return [0, 1, 2, 3].map((k): Shape => ({ kind: 'lane', x: e.x, y: e.y, angle: a + (k * Math.PI) / 2, length: 300, width: 46 }));
    } },
};

export interface BossDef {
  readonly kind: BossKind;
  readonly biome: LandBiome;
  /** Short title shown above the boss bar. */
  readonly title: string;
  readonly drop: ItemId;
  readonly phase1: readonly MoveId[];
  readonly phase2: readonly MoveId[];
}

export const BOSSES: Readonly<Record<BossKind, BossDef>> = {
  mossback: { kind: 'mossback', biome: 'meadow', title: '草原之主', drop: 'mossblade', phase1: ['ram', 'stomp'], phase2: ['ram', 'pods', 'stomp', 'pods'] },
  redclaw: { kind: 'redclaw', biome: 'dunes', title: '荒原之主', drop: 'clawblade', phase1: ['sweep', 'sting'], phase2: ['cross', 'rain', 'sweep', 'rain'] },
  rimehorn: { kind: 'rimehorn', biome: 'frost', title: '高地之主', drop: 'rimeblade', phase1: ['pounce', 'stomp'], phase2: ['pounce', 'lances', 'rain', 'lances'] },
};

export const BOSS_KINDS = Object.keys(BOSSES) as BossKind[];
export const isBoss = (kind: EnemyKind): kind is BossKind => kind in BOSSES;
export const bossOfBiome = (biome: LandBiome): BossKind | undefined => BOSS_KINDS.find((k) => BOSSES[k].biome === biome);
export const isBossKind = (x: unknown): x is BossKind => typeof x === 'string' && x in BOSSES;

export interface BossResult {
  readonly damage: number;
}
const NO_HIT: BossResult = { damage: 0 };

function setMode(e: Enemy, mode: Enemy['mode']): void {
  e.mode = mode;
  e.modeTime = 0;
}

const shapesOf = (e: Enemy): readonly Shape[] => (e.telegraph ? [e.telegraph, ...e.extra] : e.extra);
const rage = (e: Enemy, key: keyof typeof RAGE): number => (e.phase >= 2 ? RAGE[key] : 1);
const vulnerable = (p: Player): boolean => p.mode !== 'dead' && p.iframes <= 0;

function clearAttack(e: Enemy): void {
  e.telegraph = null;
  e.extra = [];
  e.move = null;
}

/** Walks toward (tx, ty). Returns false when water or a prop stops the step. */
function walk(e: Enemy, tx: number, ty: number, speed: number, dt: number, world: World): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return true;
  const step = Math.min(d, speed * dt);
  const next = world.move(e.x, e.y, (dx / d) * step, (dy / d) * step, ENEMIES[e.kind].radius);
  const moved = Math.hypot(next.x - e.x, next.y - e.y);
  e.x = next.x;
  e.y = next.y;
  return moved > step * 0.3;
}

function nextMove(e: Enemy): MoveId {
  const def = BOSSES[e.kind as BossKind];
  const list = e.phase >= 2 ? def.phase2 : def.phase1;
  return list[e.moves % list.length] ?? 'stomp';
}

function startMove(e: Enemy, p: Player, id: MoveId): void {
  const m = MOVES[id];
  const [first, ...rest] = m.shapes(e, p);
  e.dir = toward(e, p);
  e.move = id;
  e.telegraph = first ?? null;
  e.extra = rest;
  e.hold = m.windup * rage(e, 'windup');
  e.landed = false;
  e.moves++;
  setMode(e, 'windup');
}

/** Hit if the hero stands in any of the areas; an evade if they just got clear. */
function resolveAreas(e: Enemy, p: Player, hit: number, events: GameEvent[]): BossResult {
  const shapes = shapesOf(e);
  for (const s of shapes) if (s.kind === 'circle') events.push({ type: 'slam', x: s.x, y: s.y, r: s.r });
  if (p.mode === 'dead') return NO_HIT;
  if (shapes.some((s) => circleHitsShape(p.x, p.y, p.r, s))) {
    if (vulnerable(p)) {
      e.landed = true;
      return { damage: Math.round(e.damage * hit) };
    }
    events.push({ type: 'evade', x: p.x, y: p.y });
    return NO_HIT;
  }
  if (shapes.some((s) => circleHitsShape(p.x, p.y, p.r + EVADE_MARGIN, s))) events.push({ type: 'evade', x: p.x, y: p.y });
  return NO_HIT;
}

function updateRam(e: Enemy, p: Player, hit: number, dt: number, world: World, events: GameEvent[]): BossResult {
  const r = ENEMIES[e.kind].radius;
  const next = world.move(e.x, e.y, Math.cos(e.dir) * RAM_SPEED * dt, Math.sin(e.dir) * RAM_SPEED * dt, r);
  const blocked = Math.hypot(next.x - e.x, next.y - e.y) < RAM_SPEED * dt * 0.3;
  e.x = next.x;
  e.y = next.y;
  if (blocked && e.telegraph?.kind === 'lane') e.modeTime = e.telegraph.length / RAM_SPEED;
  if (e.landed || p.mode === 'dead' || Math.hypot(p.x - e.x, p.y - e.y) > p.r + r + 6) return NO_HIT;
  e.landed = true;
  if (vulnerable(p)) return { damage: Math.round(e.damage * hit) };
  events.push({ type: 'evade', x: p.x, y: p.y });
  return NO_HIT;
}

function updateLeap(e: Enemy): void {
  const s = e.telegraph;
  if (!s || s.kind !== 'circle') return;
  const t = Math.min(1, e.modeTime / LEAP_TIME);
  e.x = e.leapX + (s.x - e.leapX) * t;
  e.y = e.leapY + (s.y - e.leapY) * t;
}

function actTime(e: Enemy, m: MoveDef): number {
  if (m.act === 'leap') return LEAP_TIME;
  if (m.act === 'charge' && e.telegraph?.kind === 'lane') return e.telegraph.length / RAM_SPEED;
  return 0.16;
}

/** Glides home through obstacles. */
function returnHome(e: Enemy, dt: number): void {
  const dx = e.homeX - e.x;
  const dy = e.homeY - e.y;
  const d = Math.hypot(dx, dy);
  const step = Math.min(d, ENEMIES[e.kind].speed * 1.6 * dt);
  if (d > 0) {
    e.x += (dx / d) * step;
    e.y += (dy / d) * step;
  }
}

/** One boss tick. The hero must fight inside the lair; leaving it resets the fight. */
export function updateBoss(e: Enemy, p: Player, dt: number, world: World, events: GameEvent[]): BossResult {
  const def = ENEMIES[e.kind];
  const heroAway = p.mode === 'dead' || Math.hypot(p.x - e.homeX, p.y - e.homeY) > LAIR_LEASH;
  if (heroAway && e.mode !== 'idle') {
    clearAttack(e);
    setMode(e, 'idle');
    if (p.mode === 'dead') {
      e.hp += (e.maxHp - e.hp) * DEATH_MEND;
    } else if (e.hp < e.maxHp) {
      e.hp = e.maxHp;
      events.push({ type: 'bossreset', kind: e.kind as BossKind });
    }
    if (e.hp > e.maxHp / 2) e.phase = 1;
    e.moves = 0;
  }
  switch (e.mode) {
    case 'idle':
      if (!heroAway && Math.hypot(p.x - e.x, p.y - e.y) < def.aggro) {
        setMode(e, 'chase');
        e.cooldown = Math.max(e.cooldown, 0.8);
        events.push({ type: 'bossnear', kind: e.kind as BossKind });
        return NO_HIT;
      }
      returnHome(e, dt);
      return NO_HIT;
    case 'chase': {
      const id = nextMove(e);
      const m = MOVES[id];
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < (m.minRange ?? 0)) {
        e.moves++;
        return NO_HIT;
      }
      if (e.cooldown <= 0 && d <= m.range) {
        startMove(e, p, id);
        return NO_HIT;
      }
      const blocked = d > Math.min(m.range * 0.7, 90 + def.radius) && !walk(e, p.x, p.y, def.speed * rage(e, 'speed'), dt, world);
      // Terrain between boss and hero: move on to the next attack instead of pressing into the wall.
      if (blocked && d > m.range) e.moves++;
      return NO_HIT;
    }
    case 'windup': {
      const m = MOVES[(e.move ?? 'stomp') as MoveId];
      if (e.modeTime < e.hold) return NO_HIT;
      setMode(e, 'act');
      e.leapX = e.x;
      e.leapY = e.y;
      return m.act === 'instant' ? resolveAreas(e, p, m.hit, events) : NO_HIT;
    }
    case 'act': {
      const m = MOVES[(e.move ?? 'stomp') as MoveId];
      let result = m.act === 'charge' ? updateRam(e, p, m.hit, dt, world, events) : NO_HIT;
      if (m.act === 'leap') updateLeap(e);
      if (e.modeTime >= actTime(e, m)) {
        if (m.act === 'leap') result = resolveAreas(e, p, m.hit, events);
        const recover = m.recover * rage(e, 'recover');
        clearAttack(e);
        setMode(e, 'recover');
        e.hold = recover;
      }
      return result;
    }
    case 'recover':
      if (e.modeTime >= e.hold) {
        e.cooldown = 0.35 + hash3(e.id, e.moves, 2, 0) * 0.5;
        setMode(e, 'chase');
      }
      return NO_HIT;
    case 'dead':
      return NO_HIT;
  }
}

/** Moves a boss into its second stage once it drops to half HP. Returns true on the change. */
export function enterRage(e: Enemy): boolean {
  if (!isBoss(e.kind) || e.phase >= 2 || e.mode === 'dead' || e.hp > e.maxHp / 2) return false;
  e.phase = 2;
  clearAttack(e);
  setMode(e, 'recover');
  e.hold = 0.9;
  return true;
}
