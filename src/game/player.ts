import { HERO_RADIUS } from '../world/terrain';
import { HEROES, heroMaxHp, heroSpeed, type SwingDef } from './defs';
import type { Input, Player } from './state';
import type { World } from '../world/world';

export function createPlayer(hero: Player['hero'], name: string, x: number, y: number): Player {
  return {
    hero,
    name,
    x,
    y,
    r: HERO_RADIUS,
    facing: 0,
    mode: 'free',
    hp: heroMaxHp(hero),
    maxHp: heroMaxHp(hero),
    level: 1,
    xp: 0,
    comboStep: 0,
    modeTime: 0,
    swingResolved: false,
    queuedAttack: false,
    comboWindow: 0,
    dodgeCooldown: 0,
    dodgeAngle: 0,
    iframes: 0,
    hurtFlash: 0,
    sinceHurt: 99,
    deadTime: 0,
    respawnX: x,
    respawnY: y,
    safe: false,
    stride: 0,
    moving: false,
  };
}

export const currentSwing = (p: Player): SwingDef | null => {
  if (p.mode !== 'attack') return null;
  return HEROES[p.hero].combo[p.comboStep] ?? null;
};

/** The swing has passed its active frame, so a dodge may cancel the rest. */
const pastActive = (p: Player): boolean => {
  const s = currentSwing(p);
  return !s || p.modeTime >= s.activeAt + 0.02;
};

export interface PlayerSignals {
  /** A swing started this frame. */
  swingStarted: boolean;
  /** The active frame of the swing is this frame: resolve hits now. */
  swingActive: boolean;
  dodged: boolean;
}

/**
 * Advances the hero by `dt`. `autoAim` (nearest monster angle, or null) is used when the
 * player gave no explicit aim, so touch players are not punished for not aiming.
 */
export function updatePlayer(p: Player, input: Input, dt: number, world: World, autoAim: number | null): PlayerSignals {
  const def = HEROES[p.hero];
  const signals: PlayerSignals = { swingStarted: false, swingActive: false, dodged: false };
  p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  p.iframes = Math.max(0, p.iframes - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  p.comboWindow = Math.max(0, p.comboWindow - dt);
  p.sinceHurt += dt;
  if (p.mode === 'dead') return signals;

  const moveLen = Math.hypot(input.moveX, input.moveY);
  const moveAngle = moveLen > 0.1 ? Math.atan2(input.moveY, input.moveX) : null;

  if (input.dodge && p.dodgeCooldown === 0 && (p.mode === 'free' || (p.mode === 'attack' && pastActive(p)))) {
    p.mode = 'dodge';
    p.modeTime = 0;
    p.dodgeAngle = moveAngle ?? p.facing;
    p.facing = p.dodgeAngle;
    p.iframes = Math.max(p.iframes, def.dodge.iframes);
    p.queuedAttack = false;
    signals.dodged = true;
  }

  if (input.attack) {
    if (p.mode === 'free') startSwing(p, input, moveAngle, autoAim, signals);
    else p.queuedAttack = true;
  }

  p.modeTime += dt;
  let speed = 0;
  let angle = moveAngle ?? p.facing;
  if (p.mode === 'dodge') {
    speed = def.dodge.speed;
    angle = p.dodgeAngle;
    if (p.modeTime >= def.dodge.duration) {
      p.mode = 'free';
      p.dodgeCooldown = def.dodge.cooldown;
      if (p.queuedAttack) startSwing(p, input, moveAngle, autoAim, signals);
    }
  } else if (p.mode === 'attack') {
    const s = currentSwing(p);
    if (s) {
      const lungeTime = s.activeAt + 0.04;
      if (p.modeTime <= lungeTime) {
        speed = s.lunge / lungeTime;
        angle = p.facing;
      } else if (moveAngle !== null) {
        speed = heroSpeed(p.hero) * 0.25 * Math.min(1, moveLen);
        angle = moveAngle;
      }
      if (!p.swingResolved && p.modeTime >= s.activeAt) {
        p.swingResolved = true;
        signals.swingActive = true;
      }
      if (p.modeTime >= s.duration) {
        const last = p.comboStep >= def.combo.length - 1;
        p.mode = 'free';
        p.comboWindow = last ? 0 : 0.32;
        p.comboStep = last ? 0 : p.comboStep + 1;
        if (p.queuedAttack) startSwing(p, input, moveAngle, autoAim, signals);
      }
    }
  } else if (moveAngle !== null) {
    speed = heroSpeed(p.hero) * Math.min(1, moveLen);
    p.facing = moveAngle;
    if (p.comboWindow === 0) p.comboStep = 0;
  } else if (p.comboWindow === 0) {
    p.comboStep = 0;
  }

  p.moving = speed > 0 && p.mode === 'free';
  if (speed > 0) {
    const before = { x: p.x, y: p.y };
    const next = world.move(p.x, p.y, Math.cos(angle) * speed * dt, Math.sin(angle) * speed * dt, p.r);
    p.x = next.x;
    p.y = next.y;
    p.stride += Math.hypot(p.x - before.x, p.y - before.y);
  }
  return signals;
}

function startSwing(p: Player, input: Input, moveAngle: number | null, autoAim: number | null, signals: PlayerSignals): void {
  const combo = HEROES[p.hero].combo;
  if (combo.length === 0) return;
  if (p.comboWindow === 0) p.comboStep = 0;
  p.facing = input.aim ?? autoAim ?? moveAngle ?? p.facing;
  p.mode = 'attack';
  p.modeTime = 0;
  p.swingResolved = false;
  p.queuedAttack = false;
  signals.swingStarted = true;
}
