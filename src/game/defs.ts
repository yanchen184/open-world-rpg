/** Tunable numbers for heroes, monsters and levelling. Integers where a player might compare them. */

export type HeroId = 'baobo' | 'dada' | 'jimmy' | 'xiaobai';

export interface SwingDef {
  readonly name: string;
  readonly damage: number;
  /** Reach from the hero's centre, world units. */
  readonly reach: number;
  /** Full arc width, radians. */
  readonly arc: number;
  /** Whole swing duration, seconds. */
  readonly duration: number;
  /** When the blade connects, seconds after the swing starts. */
  readonly activeAt: number;
  /** Forward step during the swing, world units. */
  readonly lunge: number;
  readonly knockback: number;
  /** Hit-stop on connect, seconds. */
  readonly hitstop: number;
  readonly shake: number;
}

export interface HeroDef {
  readonly id: HeroId;
  readonly name: string;
  readonly role: string;
  readonly blurb: string;
  readonly playable: boolean;
  readonly body: string;
  readonly accent: string;
  readonly speed: number;
  readonly maxHp: number;
  readonly combo: readonly SwingDef[];
  readonly dodge: { readonly duration: number; readonly speed: number; readonly iframes: number; readonly cooldown: number };
}

const deg = (d: number): number => (d * Math.PI) / 180;

export const HEROES: Readonly<Record<HeroId, HeroDef>> = {
  baobo: {
    id: 'baobo',
    name: '包柏',
    role: '速度・近戰連擊',
    blurb: '雙短刃三段連擊，閃避最遠、冷卻最短。',
    playable: true,
    body: '#2f5d8f',
    accent: '#ff8a3d',
    speed: 205,
    maxHp: 100,
    combo: [
      { name: '疾風斬', damage: 9, reach: 54, arc: deg(115), duration: 0.22, activeAt: 0.06, lunge: 26, knockback: 70, hitstop: 0.05, shake: 2.5 },
      { name: '迴風斬', damage: 10, reach: 56, arc: deg(135), duration: 0.24, activeAt: 0.07, lunge: 26, knockback: 80, hitstop: 0.055, shake: 3 },
      { name: '破風三連', damage: 22, reach: 68, arc: deg(170), duration: 0.36, activeAt: 0.1, lunge: 58, knockback: 220, hitstop: 0.11, shake: 7 },
    ],
    dodge: { duration: 0.2, speed: 560, iframes: 0.28, cooldown: 0.42 },
  },
  dada: {
    id: 'dada',
    name: '達達',
    role: '全能・劍盾',
    blurb: '劍盾兼備，可格擋正面攻擊。第二回合開放。',
    playable: false,
    body: '#3f7a4f',
    accent: '#e8d36a',
    speed: 180,
    maxHp: 120,
    combo: [],
    dodge: { duration: 0.2, speed: 460, iframes: 0.24, cooldown: 0.6 },
  },
  jimmy: {
    id: 'jimmy',
    name: '吉米',
    role: '遠程・陷阱與射擊',
    blurb: '拉開距離射擊、地上佈陷阱。第二回合開放。',
    playable: false,
    body: '#6b3f8f',
    accent: '#7fe0d0',
    speed: 190,
    maxHp: 85,
    combo: [],
    dodge: { duration: 0.2, speed: 500, iframes: 0.24, cooldown: 0.5 },
  },
  xiaobai: {
    id: 'xiaobai',
    name: '小白',
    role: '力量・重擊',
    blurb: '蓄力重錘，一擊震退一圈怪。第二回合開放。',
    playable: false,
    body: '#e9e4d8',
    accent: '#c9483a',
    speed: 165,
    maxHp: 140,
    combo: [],
    dodge: { duration: 0.22, speed: 420, iframes: 0.24, cooldown: 0.7 },
  },
};

export const HERO_ORDER: readonly HeroId[] = ['baobo', 'dada', 'jimmy', 'xiaobai'];

export type EnemyKind = 'thornback' | 'shellcrab' | 'mistcap';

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
};

export const CHARGE = { length: 240, width: 40, speed: 760 } as const;
export const SLAM_RADIUS = 88;
export const BURST_RADIUS = 54;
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
