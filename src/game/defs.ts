/** Tunable numbers for heroes, monsters and levelling. Integers where a player might compare them. */

export type HeroId = 'baobo' | 'dada' | 'jimmy' | 'xiaobai';

/** What one step of a hero's attack chain does when it becomes active. */
export type SwingKind =
  /** Melee arc around the hero (arc = 2π is a full ring). */
  | 'arc'
  /** Fires a bolt along the facing. */
  | 'shot'
  /** Drops a snare ahead of the hero. */
  | 'trap';

export interface SwingDef {
  readonly name: string;
  readonly kind: SwingKind;
  readonly damage: number;
  /** Arc: reach from the hero's centre. Shot: flight distance. Trap: placement distance. World units. */
  readonly reach: number;
  /** Full arc width, radians (arc only). */
  readonly arc: number;
  /** Whole swing duration, seconds. */
  readonly duration: number;
  /** When the attack connects / fires, seconds after the swing starts. */
  readonly activeAt: number;
  /** Forward step during the swing (negative steps back), world units. */
  readonly lunge: number;
  readonly knockback: number;
  /** Hit-stop on connect, seconds. */
  readonly hitstop: number;
  readonly shake: number;
  /** Seconds a monster is stunned (cancels its telegraph). */
  readonly stun: number;
}

/** 1–10 integers shown on the hero select screen. Speed and stamina drive real numbers (see heroSpeed / heroMaxHp). */
export interface HeroStats {
  readonly speed: number;
  readonly power: number;
  readonly precision: number;
  readonly stamina: number;
}

export interface HeroDef {
  readonly id: HeroId;
  readonly name: string;
  /** One-line position shown on the select card. */
  readonly role: string;
  readonly blurb: string;
  readonly stats: HeroStats;
  readonly body: string;
  readonly accent: string;
  readonly combo: readonly SwingDef[];
  readonly dodge: { readonly duration: number; readonly speed: number; readonly iframes: number; readonly cooldown: number };
  /** Shield: hits from within this front arc while not attacking deal `keep` of their damage. */
  readonly guard: { readonly arc: number; readonly keep: number } | null;
}

const deg = (d: number): number => (d * Math.PI) / 180;
const TAU = Math.PI * 2;

const swing = (s: Omit<SwingDef, 'kind' | 'stun'> & Partial<Pick<SwingDef, 'kind' | 'stun'>>): SwingDef => ({ kind: 'arc', stun: 0, ...s });

export const HEROES: Readonly<Record<HeroId, HeroDef>> = {
  baobo: {
    id: 'baobo',
    name: '包柏',
    role: '速度型・雙短刃連擊',
    blurb: '出手最快、閃避最遠。貼身三連斬，第三下破風斬擊退一圈。',
    stats: { speed: 9, power: 4, precision: 5, stamina: 6 },
    body: '#2f5d8f',
    accent: '#ff8a3d',
    combo: [
      swing({ name: '疾風斬', damage: 9, reach: 54, arc: deg(115), duration: 0.22, activeAt: 0.06, lunge: 26, knockback: 70, hitstop: 0.05, shake: 2.5 }),
      swing({ name: '迴風斬', damage: 10, reach: 56, arc: deg(135), duration: 0.24, activeAt: 0.07, lunge: 26, knockback: 80, hitstop: 0.055, shake: 3 }),
      swing({ name: '破風三連', damage: 22, reach: 68, arc: deg(170), duration: 0.36, activeAt: 0.1, lunge: 58, knockback: 220, hitstop: 0.11, shake: 7 }),
    ],
    dodge: { duration: 0.2, speed: 560, iframes: 0.28, cooldown: 0.42 },
    guard: null,
  },
  dada: {
    id: 'dada',
    name: '達達',
    role: '全能型・劍盾',
    blurb: '盾牌擋住正面來的攻擊（只受四成傷害）。兩劍之後盾擊，敵人暈眩。',
    stats: { speed: 6, power: 6, precision: 6, stamina: 6 },
    body: '#3f7a4f',
    accent: '#e8d36a',
    combo: [
      swing({ name: '橫劍', damage: 14, reach: 62, arc: deg(120), duration: 0.32, activeAt: 0.1, lunge: 22, knockback: 90, hitstop: 0.06, shake: 3 }),
      swing({ name: '回劍', damage: 15, reach: 62, arc: deg(130), duration: 0.32, activeAt: 0.1, lunge: 22, knockback: 100, hitstop: 0.065, shake: 3.5 }),
      swing({ name: '盾擊', damage: 20, reach: 52, arc: deg(100), duration: 0.42, activeAt: 0.14, lunge: 40, knockback: 300, hitstop: 0.12, shake: 7, stun: 0.9 }),
    ],
    dodge: { duration: 0.2, speed: 460, iframes: 0.24, cooldown: 0.55 },
    guard: { arc: deg(110), keep: 0.4 },
  },
  jimmy: {
    id: 'jimmy',
    name: '吉米',
    role: '控制型・弩箭與陷阱',
    blurb: '遠遠放箭，第三下在前方丟絆索陷阱：踩到的怪被定住、預警取消。',
    stats: { speed: 7, power: 4, precision: 9, stamina: 4 },
    body: '#6b3f8f',
    accent: '#7fe0d0',
    combo: [
      swing({ name: '連弩', kind: 'shot', damage: 9, reach: 300, arc: 0, duration: 0.36, activeAt: 0.08, lunge: -6, knockback: 20, hitstop: 0.04, shake: 1.5 }),
      swing({ name: '連弩', kind: 'shot', damage: 9, reach: 300, arc: 0, duration: 0.36, activeAt: 0.08, lunge: -6, knockback: 20, hitstop: 0.04, shake: 1.5 }),
      swing({ name: '絆索陷阱', kind: 'trap', damage: 24, reach: 78, arc: 0, duration: 0.4, activeAt: 0.16, lunge: -18, knockback: 0, hitstop: 0.09, shake: 4, stun: 1.8 }),
    ],
    dodge: { duration: 0.2, speed: 500, iframes: 0.24, cooldown: 0.5 },
    guard: null,
  },
  xiaobai: {
    id: 'xiaobai',
    name: '小白',
    role: '力量型・巨錘',
    blurb: '出手慢、一下最重。第二下震地，整圈的怪都被震退暈眩。',
    stats: { speed: 4, power: 10, precision: 3, stamina: 7 },
    body: '#e9e4d8',
    accent: '#c9483a',
    combo: [
      swing({ name: '重錘', damage: 30, reach: 66, arc: deg(150), duration: 0.8, activeAt: 0.24, lunge: 18, knockback: 260, hitstop: 0.12, shake: 7 }),
      swing({ name: '震地', damage: 36, reach: 86, arc: TAU, duration: 1.05, activeAt: 0.36, lunge: 0, knockback: 340, hitstop: 0.16, shake: 11, stun: 0.8 }),
    ],
    dodge: { duration: 0.24, speed: 400, iframes: 0.26, cooldown: 0.7 },
    guard: null,
  },
};

export const HERO_ORDER: readonly HeroId[] = ['baobo', 'dada', 'jimmy', 'xiaobai'];

/** Walking speed, world units per second, from the speed stat. */
export const heroSpeed = (id: HeroId): number => 140 + 8 * HEROES[id].stats.speed;
/** Level-1 max HP from the stamina stat. */
export const heroMaxHp = (id: HeroId): number => 50 + 10 * HEROES[id].stats.stamina;

/** Bolt flight speed and hit radius. */
export const BOLT = { speed: 640, radius: 5 } as const;
/** Snare radius, seconds before it disarms, and how many may be on the ground at once. */
export const TRAP = { radius: 30, life: 14, max: 3 } as const;

export type MonsterKind = 'thornback' | 'shellcrab' | 'mistcap' | 'scorpion' | 'frostwolf';
export type BossKind = 'mossback' | 'redclaw' | 'rimehorn';
export type EnemyKind = MonsterKind | BossKind;

export interface EnemyDef {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
  readonly xp: number;
  /** Notices the hero within this distance. */
  readonly aggro: number;
  /** Starts its attack within this distance. */
  readonly attackRange: number;
  /** Telegraph time before the hit lands, seconds. */
  readonly windup: number;
  /** Vulnerable pause after the attack, seconds. */
  readonly recover: number;
  readonly body: string;
  readonly mark: string;
}

export const ENEMIES: Readonly<Record<EnemyKind, EnemyDef>> = {
  // Charges along a telegraphed lane.
  thornback: { kind: 'thornback', name: '棘背獸', hp: 34, speed: 64, radius: 13, damage: 13, xp: 7, aggro: 300, attackRange: 220, windup: 0.75, recover: 0.85, body: '#6b3f7f', mark: '#f1e6ff' },
  // Slams a circle around itself.
  shellcrab: { kind: 'shellcrab', name: '岩殼蟹', hp: 64, speed: 42, radius: 16, damage: 19, xp: 12, aggro: 260, attackRange: 92, windup: 0.95, recover: 1.0, body: '#8a5a3c', mark: '#e4c39a' },
  // Marks a circle under the hero and bursts it.
  mistcap: { kind: 'mistcap', name: '霧菇巫', hp: 26, speed: 56, radius: 12, damage: 12, xp: 8, aggro: 340, attackRange: 330, windup: 1.1, recover: 0.7, body: '#c9483a', mark: '#f6e7cf' },
  // Sweeps its tail across a wedge in front of it.
  scorpion: { kind: 'scorpion', name: '沙鞭蠍', hp: 44, speed: 58, radius: 14, damage: 15, xp: 9, aggro: 280, attackRange: 96, windup: 0.8, recover: 0.8, body: '#c27a2c', mark: '#3b2414' },
  // Marks where the hero stands and leaps onto it.
  frostwolf: { kind: 'frostwolf', name: '霜鬃狼', hp: 40, speed: 78, radius: 14, damage: 16, xp: 10, aggro: 320, attackRange: 210, windup: 0.85, recover: 0.9, body: '#9fb8c8', mark: '#ffffff' },
  // Region bosses; their attacks come from BOSSES in boss.ts, windup / recover here are the defaults.
  mossback: { kind: 'mossback', name: '苔角古獸', hp: 980, speed: 62, radius: 30, damage: 18, xp: 60, aggro: 380, attackRange: 0, windup: 1, recover: 0.9, body: '#5f7a3a', mark: '#e9dfb8' },
  redclaw: { kind: 'redclaw', name: '赤鉗沙君', hp: 1000, speed: 64, radius: 30, damage: 17, xp: 70, aggro: 380, attackRange: 0, windup: 1, recover: 0.9, body: '#a8402a', mark: '#f3d9a4' },
  rimehorn: { kind: 'rimehorn', name: '霜角雪靈', hp: 960, speed: 74, radius: 28, damage: 18, xp: 80, aggro: 380, attackRange: 0, windup: 1, recover: 0.9, body: '#cfe3ee', mark: '#4a6f8c' },
};

/** Coins a monster drops per level. */
export const GOLD: Readonly<Record<EnemyKind, number>> = {
  thornback: 3, shellcrab: 5, mistcap: 3, scorpion: 4, frostwolf: 4,
  mossback: 60, redclaw: 70, rimehorn: 80,
};

export const CHARGE = { length: 240, width: 40, speed: 760 } as const;
export const SLAM_RADIUS = 88;
export const BURST_RADIUS = 54;
/** Tail sweep wedge: reach from the scorpion's centre and full width. */
export const SWEEP = { reach: 104, arc: deg(130) } as const;
/** Leap landing circle and flight time. */
export const LEAP = { radius: 46, time: 0.32 } as const;
/** Mistcap keeps this distance band from the hero. */
export const MISTCAP_BAND = { min: 170, max: 260 } as const;

/** Monster level from distance to the starting point: +1 every 1400 units. */
export function enemyLevelAt(distanceFromStart: number): number {
  return 1 + Math.floor(Math.max(0, distanceFromStart) / 1400);
}

export const scaleHp = (base: number, level: number): number => Math.round(base * (1 + 0.3 * (level - 1)));
export const scaleDamage = (base: number, level: number): number => Math.round(base * (1 + 0.18 * (level - 1)));
export const scaleXp = (base: number, level: number): number => base * level;

/** XP needed to go from `level` to `level + 1`. */
export const xpToNext = (level: number): number => Math.round(25 * Math.pow(level, 1.35));
export const HP_PER_LEVEL = 14;
/** Hero damage multiplier at a level: +10% per level, compounding. */
export const powerAt = (level: number): number => Math.pow(1.1, level - 1);
/** Fraction of progress toward the next level kept after dying. */
export const DEATH_XP_KEEP = 0.6;
export const RESPAWN_DELAY = 2.4;
export const RESPAWN_IFRAMES = 1.5;
/** Seconds without taking damage before natural regeneration starts, and the rate (fraction of max HP per second). */
export const REGEN_DELAY = 5;
export const REGEN_RATE = 0.03;
