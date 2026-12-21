import type { BossKind, EnemyKind, HeroId } from './defs';
import type { ItemId } from './items';
import type { Shape } from './shapes';

export interface Input {
  /** Movement direction; length ≤ 1. */
  readonly moveX: number;
  readonly moveY: number;
  /** Pressed this frame. */
  readonly attack: boolean;
  readonly dodge: boolean;
  /** Aim angle from the mouse, or null to use the movement / auto-aim direction. */
  readonly aim: number | null;
}

export const NO_INPUT: Input = { moveX: 0, moveY: 0, attack: false, dodge: false, aim: null };

export type PlayerMode = 'free' | 'attack' | 'dodge' | 'dead';

export interface Player {
  hero: HeroId;
  name: string;
  x: number;
  y: number;
  readonly r: number;
  facing: number;
  mode: PlayerMode;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  /** Index of the current swing in the combo. */
  comboStep: number;
  /** Time into the current swing or dodge. */
  modeTime: number;
  /** The current swing's active frame has been resolved. */
  swingResolved: boolean;
  /** Attack pressed during a swing; starts the next step as soon as allowed. */
  queuedAttack: boolean;
  /** After a swing ends, the next press continues the combo until this runs out. */
  comboWindow: number;
  dodgeCooldown: number;
  dodgeAngle: number;
  iframes: number;
  hurtFlash: number;
  sinceHurt: number;
  deadTime: number;
  respawnX: number;
  respawnY: number;
  /** Inside the town: monsters neither chase nor hurt the hero. */
  safe: boolean;
  /** Walk cycle phase, advances with distance so the step rhythm matches speed. */
  stride: number;
  /** Walked this tick (for the walk pose). */
  moving: boolean;
}

export type EnemyMode = 'idle' | 'chase' | 'windup' | 'act' | 'recover' | 'dead';

export interface Enemy {
  readonly id: number;
  /** Spawn slot, so a killed monster stays dead for a while. */
  readonly slot: string;
  readonly kind: EnemyKind;
  readonly level: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  readonly maxHp: number;
  readonly damage: number;
  mode: EnemyMode;
  modeTime: number;
  telegraph: Shape | null;
  /** More warning areas that land together with `telegraph` (boss attacks). */
  extra: readonly Shape[];
  /** Length of the current windup (or, for bosses, recovery), seconds. */
  hold: number;
  /** Boss stage: 2 once below half HP. Always 1 for ordinary monsters. */
  phase: number;
  /** Boss attack being performed, and how many attacks it has started. */
  move: string | null;
  moves: number;
  /** Charge direction / wander direction. */
  dir: number;
  vx: number;
  vy: number;
  flash: number;
  /** Already damaged the hero during this attack. */
  landed: boolean;
  /** Seconds until it may start another attack. */
  cooldown: number;
  deadTime: number;
  /** Seconds left frozen by a stun or snare; no moving, no attacking. */
  stun: number;
  /** Where a leap started, so it can be drawn and interpolated. */
  leapX: number;
  leapY: number;
}

/** A crossbow bolt in flight. */
export interface Bolt {
  readonly id: number;
  x: number;
  y: number;
  readonly angle: number;
  /** Distance left before it drops. */
  range: number;
  readonly damage: number;
  readonly knockback: number;
  readonly hitstop: number;
  readonly shake: number;
}

/** A snare on the ground, triggered by the first monster that steps in. */
export interface Trap {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  life: number;
  readonly damage: number;
  readonly stun: number;
  readonly hitstop: number;
  readonly shake: number;
}

export type GameEvent =
  | { readonly type: 'swing'; readonly step: number; readonly finisher: boolean; readonly name: string }
  | { readonly type: 'hit'; readonly x: number; readonly y: number; readonly amount: number; readonly heavy: boolean; readonly kill: boolean }
  | { readonly type: 'hurt'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'evade'; readonly x: number; readonly y: number }
  | { readonly type: 'dodge' }
  | { readonly type: 'slam'; readonly x: number; readonly y: number; readonly r: number }
  | { readonly type: 'levelup'; readonly level: number }
  | { readonly type: 'xp'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'death' }
  | { readonly type: 'respawn' }
  | { readonly type: 'campfire'; readonly first: boolean }
  | { readonly type: 'biome'; readonly name: string }
  | { readonly type: 'block'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'shot'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly type: 'trapset'; readonly x: number; readonly y: number }
  | { readonly type: 'snare'; readonly x: number; readonly y: number }
  | { readonly type: 'stun'; readonly x: number; readonly y: number }
  | { readonly type: 'gold'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'bossnear'; readonly kind: BossKind }
  | { readonly type: 'bossphase'; readonly kind: BossKind; readonly x: number; readonly y: number }
  | { readonly type: 'bossdown'; readonly kind: BossKind; readonly x: number; readonly y: number; readonly gold: number; readonly item: ItemId | null }
  | { readonly type: 'bossreset'; readonly kind: BossKind }
  | { readonly type: 'heal'; readonly x: number; readonly y: number; readonly amount: number; readonly source: 'spring' | 'potion' }
  | { readonly type: 'trade'; readonly gold: number };

export interface Stats {
  kills: number;
  deaths: number;
  hitsLanded: number;
  hitsTaken: number;
  evades: number;
  distance: number;
  levelUps: number;
  /** Damage the hero actually lost to monsters. */
  damageTaken: number;
  blocked: number;
}
