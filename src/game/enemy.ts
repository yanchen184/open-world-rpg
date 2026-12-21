import { hash3 } from '../core/rng';
import type { World } from '../world/world';
import { isBoss, updateBoss } from './boss';
import { BURST_RADIUS, CHARGE, ENEMIES, LEAP, MISTCAP_BAND, SLAM_RADIUS, SWEEP, scaleDamage, scaleHp, type EnemyKind, type MonsterKind } from './defs';
import { circleHitsShape, type Shape } from './shapes';
import type { Enemy, GameEvent, Player } from './state';

/** Gives up the chase this far from home. */
const LEASH = 620;
const ACT_TIME: Readonly<Record<MonsterKind, number>> = {
  thornback: CHARGE.length / CHARGE.speed,
  shellcrab: 0.16,
  mistcap: 0.16,
  scorpion: 0.16,
  frostwolf: LEAP.time,
};
/** A hero this close to a telegraph when it resolves without being hit counts as an evade. */
const EVADE_MARGIN = 46;
const KNOCKBACK_DECAY = 9;

export function createEnemy(id: number, slot: string, kind: EnemyKind, level: number, x: number, y: number): Enemy {
  const def = ENEMIES[kind];
  const hp = scaleHp(def.hp, level);
  return {
    id, slot, kind, level, x, y, homeX: x, homeY: y,
    hp, maxHp: hp, damage: scaleDamage(def.damage, level),
    mode: 'idle', modeTime: 0, telegraph: null, extra: [], hold: def.windup, phase: 1, move: null, moves: 0,
    dir: hash3(id, 7, 0, 0) * Math.PI * 2,
    vx: 0, vy: 0, flash: 0, landed: false,
    cooldown: 0.6 + hash3(id, 3, 0, 0) * 0.8,
    deadTime: 0,
    stun: 0,
    leapX: x,
    leapY: y,
  };
}

export interface EnemyResult {
  /** Damage dealt to the hero this frame (0 if none). */
  readonly damage: number;
}

const NO_HIT: EnemyResult = { damage: 0 };

function setMode(e: Enemy, mode: Enemy['mode']): void {
  e.mode = mode;
  e.modeTime = 0;
}

/** Hero can be hit right now. */
const vulnerable = (p: Player): boolean => p.mode !== 'dead' && p.iframes <= 0;

function startWindup(e: Enemy, p: Player): void {
  const def = ENEMIES[e.kind];
  e.landed = false;
  e.hold = def.windup;
  if (e.kind === 'thornback') {
    e.dir = Math.atan2(p.y - e.y, p.x - e.x);
    e.telegraph = { kind: 'lane', x: e.x, y: e.y, angle: e.dir, length: CHARGE.length + def.radius, width: CHARGE.width };
  } else if (e.kind === 'shellcrab') {
    e.telegraph = { kind: 'circle', x: e.x, y: e.y, r: SLAM_RADIUS_FOR(e) };
  } else if (e.kind === 'scorpion') {
    e.dir = Math.atan2(p.y - e.y, p.x - e.x);
    e.telegraph = { kind: 'sector', x: e.x, y: e.y, angle: e.dir, arc: SWEEP.arc, r: SWEEP.reach };
  } else if (e.kind === 'frostwolf') {
    e.dir = Math.atan2(p.y - e.y, p.x - e.x);
    e.telegraph = { kind: 'circle', x: p.x, y: p.y, r: LEAP.radius };
  } else {
    e.telegraph = { kind: 'circle', x: p.x, y: p.y, r: BURST_RADIUS };
  }
  setMode(e, 'windup');
}

// Shell crabs grow their slam slightly with level so later zones feel heavier.
const SLAM_RADIUS_FOR = (e: Enemy): number => SLAM_RADIUS + Math.min(24, (e.level - 1) * 3);

function nearShape(p: Player, s: Shape): boolean {
  return circleHitsShape(p.x, p.y, p.r + EVADE_MARGIN, s);
}

/** Resolves an area attack: hit if the hero is inside, evade if they just got out. */
function resolveArea(e: Enemy, p: Player, events: GameEvent[]): EnemyResult {
  const s = e.telegraph;
  if (!s) return NO_HIT;
  if (s.kind === 'circle') events.push({ type: 'slam', x: s.x, y: s.y, r: s.r });
  if (circleHitsShape(p.x, p.y, p.r, s)) {
    if (vulnerable(p)) {
      e.landed = true;
      return { damage: e.damage };
    }
    if (p.mode !== 'dead') events.push({ type: 'evade', x: p.x, y: p.y });
    return NO_HIT;
  }
  if (p.mode !== 'dead' && nearShape(p, s)) events.push({ type: 'evade', x: p.x, y: p.y });
  return NO_HIT;
}

function moveToward(e: Enemy, tx: number, ty: number, speed: number, dt: number, world: World): void {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  const step = Math.min(d, speed * dt);
  const next = world.move(e.x, e.y, (dx / d) * step, (dy / d) * step, ENEMIES[e.kind].radius);
  e.x = next.x;
  e.y = next.y;
}

function updateIdle(e: Enemy, p: Player, dt: number, world: World): void {
  const def = ENEMIES[e.kind];
  const dHero = Math.hypot(p.x - e.x, p.y - e.y);
  if (p.mode !== 'dead' && !p.safe && dHero < def.aggro) {
    setMode(e, 'chase');
    return;
  }
  // Slow wander around home; turn back when it drifts too far.
  if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > 90) e.dir = Math.atan2(e.homeY - e.y, e.homeX - e.x);
  else if (e.modeTime > 1.6) {
    e.dir += (hash3(e.id, Math.floor(e.x), Math.floor(e.y), 1) - 0.5) * 2.4;
    e.modeTime = 0;
  }
  const speed = def.speed * 0.35;
  const next = world.move(e.x, e.y, Math.cos(e.dir) * speed * dt, Math.sin(e.dir) * speed * dt, def.radius);
  if (next.x === e.x && next.y === e.y) e.dir += Math.PI / 2;
  e.x = next.x;
  e.y = next.y;
}

function updateChase(e: Enemy, p: Player, dt: number, world: World): void {
  const def = ENEMIES[e.kind];
  const dHero = Math.hypot(p.x - e.x, p.y - e.y);
  if (p.mode === 'dead' || p.safe || dHero > def.aggro * 1.6 || Math.hypot(e.x - e.homeX, e.y - e.homeY) > LEASH) {
    setMode(e, 'idle');
    e.dir = Math.atan2(e.homeY - e.y, e.homeX - e.x);
    return;
  }
  if (e.cooldown <= 0 && dHero <= def.attackRange) {
    startWindup(e, p);
    return;
  }
  if (e.kind === 'mistcap') {
    // Keep a casting distance: back off when close, close in when far.
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    if (dHero < MISTCAP_BAND.min) moveToward(e, e.x - Math.cos(ang) * 50, e.y - Math.sin(ang) * 50, def.speed, dt, world);
    else if (dHero > MISTCAP_BAND.max) moveToward(e, p.x, p.y, def.speed, dt, world);
    else moveToward(e, e.x - Math.sin(ang) * 40, e.y + Math.cos(ang) * 40, def.speed * 0.5, dt, world);
    return;
  }
  const stop = e.kind === 'shellcrab' ? def.attackRange * 0.6 : def.attackRange * 0.7;
  if (dHero > stop) moveToward(e, p.x, p.y, def.speed, dt, world);
}

function updateCharge(e: Enemy, p: Player, dt: number, world: World, events: GameEvent[]): EnemyResult {
  const def = ENEMIES[e.kind];
  const next = world.move(e.x, e.y, Math.cos(e.dir) * CHARGE.speed * dt, Math.sin(e.dir) * CHARGE.speed * dt, def.radius);
  const blocked = Math.hypot(next.x - e.x, next.y - e.y) < CHARGE.speed * dt * 0.3;
  e.x = next.x;
  e.y = next.y;
  if (!e.landed && p.mode !== 'dead' && Math.hypot(p.x - e.x, p.y - e.y) <= p.r + def.radius + 6) {
    e.landed = true;
    if (vulnerable(p)) return { damage: e.damage };
    events.push({ type: 'evade', x: p.x, y: p.y });
    return NO_HIT;
  }
  if (blocked) e.modeTime = ACT_TIME.thornback;
  return NO_HIT;
}

/** Wolf flies from where the leap started to the marked circle's centre. */
function updateLeap(e: Enemy, world: World): void {
  const s = e.telegraph;
  if (!s || s.kind !== 'circle') return;
  const t = Math.min(1, e.modeTime / LEAP.time);
  const tx = e.leapX + (s.x - e.leapX) * t;
  const ty = e.leapY + (s.y - e.leapY) * t;
  const next = world.move(e.x, e.y, tx - e.x, ty - e.y, ENEMIES[e.kind].radius);
  e.x = next.x;
  e.y = next.y;
}

/** Freezes a monster; an attack it was winding up or performing is cancelled. */
export function stunEnemy(e: Enemy, seconds: number): boolean {
  if (e.mode === 'dead' || seconds <= 0 || isBoss(e.kind)) return false;
  e.stun = Math.max(e.stun, seconds);
  if (e.mode === 'windup' || e.mode === 'act') {
    e.telegraph = null;
    setMode(e, 'recover');
  }
  return true;
}

/** Advances one monster. Pushes telegraph / evade / slam events; returns damage dealt to the hero. */
export function updateEnemy(e: Enemy, p: Player, dt: number, world: World, events: GameEvent[]): EnemyResult {
  const def = ENEMIES[e.kind];
  e.modeTime += dt;
  e.flash = Math.max(0, e.flash - dt);
  e.cooldown = Math.max(0, e.cooldown - dt);
  if (e.mode === 'dead') {
    e.deadTime += dt;
    return NO_HIT;
  }
  if (e.vx !== 0 || e.vy !== 0) {
    const next = world.move(e.x, e.y, e.vx * dt, e.vy * dt, def.radius);
    e.x = next.x;
    e.y = next.y;
    const k = Math.exp(-KNOCKBACK_DECAY * dt);
    e.vx = Math.abs(e.vx * k) < 2 ? 0 : e.vx * k;
    e.vy = Math.abs(e.vy * k) < 2 ? 0 : e.vy * k;
  }
  if (isBoss(e.kind)) return updateBoss(e, p, dt, world, events);
  if (e.stun > 0) {
    e.stun = Math.max(0, e.stun - dt);
    e.modeTime = Math.min(e.modeTime, 0);
    return NO_HIT;
  }
  switch (e.mode) {
    case 'idle':
      updateIdle(e, p, dt, world);
      return NO_HIT;
    case 'chase':
      updateChase(e, p, dt, world);
      return NO_HIT;
    case 'windup':
      if (e.kind === 'thornback' && e.telegraph?.kind === 'lane') {
        // The lane follows the body if knockback moved it, but the direction stays locked.
        e.telegraph = { ...e.telegraph, x: e.x, y: e.y };
      }
      if (e.kind === 'scorpion' && e.telegraph?.kind === 'sector') e.telegraph = { ...e.telegraph, x: e.x, y: e.y };
      if (e.modeTime >= def.windup) {
        setMode(e, 'act');
        e.leapX = e.x;
        e.leapY = e.y;
        if (e.kind !== 'thornback' && e.kind !== 'frostwolf') return resolveArea(e, p, events);
      }
      return NO_HIT;
    case 'act': {
      let result = e.kind === 'thornback' ? updateCharge(e, p, dt, world, events) : NO_HIT;
      if (e.kind === 'frostwolf') updateLeap(e, world);
      if (e.modeTime >= ACT_TIME[e.kind as MonsterKind]) {
        if (e.kind === 'frostwolf') result = resolveArea(e, p, events);
        if (e.kind === 'thornback' && !e.landed && e.telegraph && p.mode !== 'dead' && nearShape(p, e.telegraph)) {
          events.push({ type: 'evade', x: p.x, y: p.y });
        }
        e.telegraph = null;
        setMode(e, 'recover');
      }
      return result;
    }
    case 'recover':
      if (e.modeTime >= def.recover) {
        e.cooldown = 0.5 + hash3(e.id, Math.floor(e.x), 0, 2) * 0.9;
        setMode(e, 'chase');
      }
      return NO_HIT;
  }
}

/** Direction from the monster to the hero, for facing / eye drawing. */
export const lookAngle = (e: Enemy, p: Player): number =>
  e.kind !== 'shellcrab' && e.kind !== 'mistcap' && (e.mode === 'windup' || e.mode === 'act') ? e.dir : Math.atan2(p.y - e.y, p.x - e.x);

