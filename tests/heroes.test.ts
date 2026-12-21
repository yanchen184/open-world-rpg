import { describe, expect, it } from 'vitest';
import { HERO_ORDER, HEROES, heroMaxHp, heroSpeed, type HeroId } from '../src/game/defs';
import { createEnemy, stunEnemy } from '../src/game/enemy';
import { Game } from '../src/game/game';
import { stepTraps } from '../src/game/projectiles';
import type { GameEvent, Input } from '../src/game/state';
import { arena } from './balanceBot';

const DT = 1 / 60;
const SEED = 4242;
const still: Input = { moveX: 0, moveY: 0, attack: false, dodge: false, aim: null };

function arenaGame(hero: HeroId): Game {
  const g = new Game(SEED, hero, { spawn: false });
  const spot = arena(SEED, g.world);
  g.player.x = spot.x;
  g.player.y = spot.y;
  return g;
}

function run(g: Game, seconds: number, input: (frame: number) => Input = () => still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let f = 0; f < Math.round(seconds / DT); f++) {
    g.step(input(f), DT);
    events.push(...g.drainEvents());
  }
  return events;
}

describe('hero stats', () => {
  it('uses whole numbers from 1 to 10', () => {
    for (const id of HERO_ORDER) {
      for (const v of Object.values(HEROES[id].stats)) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(10);
      }
    }
  });

  it('turns speed into walking speed and stamina into health', () => {
    expect(heroSpeed('baobo')).toBeGreaterThan(heroSpeed('dada'));
    expect(heroSpeed('dada')).toBeGreaterThan(heroSpeed('xiaobai'));
    expect(heroMaxHp('xiaobai')).toBeGreaterThan(heroMaxHp('jimmy'));
  });

  it('gives each hero a different way to fight', () => {
    const kinds = HERO_ORDER.map((id) => HEROES[id].combo.map((s) => s.kind).join());
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(2);
    expect(HEROES.dada.guard).not.toBeNull();
    expect(HEROES.jimmy.combo.some((s) => s.kind === 'trap')).toBe(true);
    expect(Math.max(...HEROES.xiaobai.combo.map((s) => s.damage))).toBeGreaterThan(Math.max(...HEROES.baobo.combo.map((s) => s.damage)));
  });
});

describe('達達 shield', () => {
  it('blocks a frontal charge and takes less than 包柏 would', () => {
    const taken = (hero: HeroId): { damage: number; blocks: number } => {
      const g = arenaGame(hero);
      g.player.facing = 0;
      const e = g.addEnemy('thornback', 1, g.player.x + 90, g.player.y);
      e.mode = 'chase';
      run(g, 4);
      return { damage: g.stats.damageTaken, blocks: g.stats.blocked };
    };
    const dada = taken('dada');
    const baobo = taken('baobo');
    expect(dada.blocks).toBeGreaterThan(0);
    expect(baobo.damage).toBeGreaterThan(0);
    expect(dada.damage).toBeLessThan(baobo.damage);
  });
});

describe('吉米 crossbow and snare', () => {
  it('hits a monster far beyond melee reach', () => {
    const g = arenaGame('jimmy');
    const e = g.addEnemy('shellcrab', 1, g.player.x + 200, g.player.y);
    const hp = e.hp;
    const events = run(g, 0.8, (f) => ({ ...still, attack: f === 0, aim: 0 }));
    expect(events.some((ev) => ev.type === 'shot')).toBe(true);
    expect(e.hp).toBeLessThan(hp);
  });

  it('a trap snares the monster that steps on it', () => {
    const e = createEnemy(1, 's', 'thornback', 1, 0, 0);
    const trap = { id: 1, x: 5, y: 0, r: 30, life: 10, damage: 16, stun: 1.8, hitstop: 0.09, shake: 4 };
    const { kept, sprung } = stepTraps([trap], [e], DT);
    expect(sprung).toHaveLength(1);
    expect(kept).toHaveLength(0);
  });

  it('stunning a monster mid-warning cancels its attack', () => {
    const e = createEnemy(1, 's', 'scorpion', 1, 0, 0);
    e.mode = 'windup';
    e.telegraph = { kind: 'circle', x: 0, y: 0, r: 40 };
    expect(stunEnemy(e, 1.8)).toBe(true);
    expect(e.telegraph).toBeNull();
    expect(e.stun).toBeGreaterThan(0);
  });
});
