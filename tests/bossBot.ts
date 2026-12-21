import { autopilotInput } from '../src/game/autopilot';
import { BOSSES } from '../src/game/boss';
import type { BossKind, HeroId } from '../src/game/defs';
import { Game } from '../src/game/game';

const DT = 1 / 60;
/** Where the hero stands, and comes back to after a fall, relative to the lair. */
const START_GAP = 260;

export interface BossRow {
  readonly hero: HeroId;
  readonly boss: BossKind;
  readonly won: boolean;
  /** Seconds from first engagement to the kill, or the cap when not won. */
  readonly seconds: number;
  readonly deaths: number;
  readonly hitsTaken: number;
  readonly evades: number;
}

/** One hero, at the boss's level and with no gear, fights one boss until it falls or `cap` seconds pass. */
export function runBoss(hero: HeroId, boss: BossKind, seed: number, cap = 600): BossRow {
  const g = new Game(seed, hero, { spawn: false });
  const lair = g.lairs.find((l) => l.biome === BOSSES[boss].biome);
  if (!lair) throw new Error(`seed ${seed} has no ${boss} lair`);
  const e = g.spawnBoss(boss, lair);
  const p = g.player;
  p.level = e.level;
  g.refreshMaxHp();
  p.hp = p.maxHp;
  p.x = p.respawnX = lair.x - START_GAP;
  p.y = p.respawnY = lair.y;
  const frames = Math.round(cap / DT);
  for (let f = 0; f < frames && e.mode !== 'dead'; f++) {
    g.step(autopilotInput(g, f), DT);
    g.drainEvents();
  }
  const s = g.stats;
  return { hero, boss, won: e.mode === 'dead', seconds: g.time, deaths: s.deaths, hitsTaken: s.hitsTaken, evades: s.evades };
}
