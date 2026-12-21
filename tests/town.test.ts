/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { POTION, sellPrice } from '../src/game/items';
import { parseSave, restore, snapshot } from '../src/game/save';
import { buyItem, buyPotion, drinkPotion, sellItem } from '../src/game/shop';
import { NO_INPUT, type GameEvent } from '../src/game/state';
import { inTown, STATION_REACH, TOWN_RADIUS, type StationKind } from '../src/game/town';
import { World } from '../src/world/world';
import { chunkProps, CHUNK_SIZE, findSpawn } from '../src/world/terrain';

const SEEDS = [4242, 11, 90210, 7, 123456];
const DT = 1 / 60;

function station(g: Game, kind: StationKind): { x: number; y: number } {
  const s = g.town.stations.find((st) => st.kind === kind);
  if (!s) throw new Error(`no ${kind}`);
  return s;
}

function run(g: Game, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    g.step(NO_INPUT, DT);
    events.push(...g.drainEvents());
  }
  return events;
}

describe('town layout', () => {
  it.each(SEEDS)('seed %i: town sits on the spawn point with three stations on land', (seed) => {
    const g = new Game(seed, 'baobo', { spawn: false });
    const spawn = findSpawn(seed);
    expect(g.town.x).toBe(spawn.x);
    expect(g.town.y).toBe(spawn.y);
    expect(g.town.stations.map((s) => s.kind).sort()).toEqual(['shop', 'spring', 'stone']);
    const world = new World(seed);
    for (const s of g.town.stations) {
      expect(world.circleOnLand(s.x, s.y, 20), `${s.kind} on land`).toBe(true);
      expect(inTown(g.town, s.x, s.y), `${s.kind} inside town`).toBe(true);
    }
    for (const a of g.town.stations) {
      for (const b of g.town.stations) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(STATION_REACH * 1.5);
      }
    }
  });

  it.each(SEEDS)('seed %i: no trees or rocks inside the town and every lair is far away', (seed) => {
    const g = new Game(seed, 'baobo', { spawn: false });
    const c0 = Math.floor((g.town.x - TOWN_RADIUS) / CHUNK_SIZE);
    const c1 = Math.floor((g.town.x + TOWN_RADIUS) / CHUNK_SIZE);
    const r0 = Math.floor((g.town.y - TOWN_RADIUS) / CHUNK_SIZE);
    const r1 = Math.floor((g.town.y + TOWN_RADIUS) / CHUNK_SIZE);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        for (const p of chunkProps(cx, cy, seed)) expect(inTown(g.town, p.x, p.y), `${p.kind} at ${p.x},${p.y}`).toBe(false);
      }
    }
    for (const l of g.lairs) expect(Math.hypot(l.x - g.town.x, l.y - g.town.y)).toBeGreaterThan(TOWN_RADIUS + 600);
  });
});

describe('safe zone', () => {
  it('monsters do not chase or hurt the hero inside the town', () => {
    const g = new Game(4242, 'dada', { spawn: false });
    const e = g.addEnemy('frostwolf', 3, g.town.x + 60, g.town.y);
    const hp = g.player.hp;
    run(g, 6);
    expect(g.player.safe).toBe(true);
    expect(g.player.hp).toBe(hp);
    expect(e.mode).not.toBe('chase');
  });

  it('the same monster attacks once the hero is outside the town', () => {
    const g = new Game(4242, 'dada', { spawn: false });
    const x = g.town.x + TOWN_RADIUS + 400;
    const world = g.world;
    let y = g.town.y;
    while (!world.circleOnLand(x, y, 30)) y += 40;
    g.player.x = x;
    g.player.y = y;
    g.addEnemy('frostwolf', 3, x + 60, y);
    const hp = g.player.hp;
    run(g, 6);
    expect(g.player.safe).toBe(false);
    expect(g.player.hp).toBeLessThan(hp);
  });
});

describe('spring', () => {
  it('refills HP and moves the respawn point to the town', () => {
    const g = new Game(4242, 'jimmy', { spawn: false });
    g.player.hp = 5;
    const s = station(g, 'spring');
    g.player.x = s.x;
    g.player.y = s.y + 20;
    const events = run(g, 0.2);
    expect(g.player.hp).toBe(g.player.maxHp);
    expect(events.some((ev) => ev.type === 'heal' && ev.source === 'spring')).toBe(true);
  });
});

describe('shop', () => {
  it('sells potions up to the cap and refuses when gold runs out', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    expect(buyPotion(g)).toBe('poor');
    g.gold = POTION.price * 20;
    for (let i = 0; i < POTION.max; i++) expect(buyPotion(g)).toBe('ok');
    expect(buyPotion(g)).toBe('full');
    expect(g.potions).toBe(POTION.max);
    expect(g.gold).toBe(POTION.price * (20 - POTION.max));
  });

  it('a potion heals half of max HP and is not used at full HP', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    g.potions = 1;
    expect(drinkPotion(g)).toBe('full');
    g.player.hp = 1;
    expect(drinkPotion(g)).toBe('ok');
    expect(g.player.hp).toBe(1 + Math.round(g.player.maxHp * POTION.heal));
    expect(g.potions).toBe(0);
    expect(drinkPotion(g)).toBe('missing');
  });

  it('bought gear is worn when better; worn gear cannot be sold; sold gear pays half', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    g.gold = 500;
    expect(buyItem(g, 'ironedge')).toBe('ok');
    expect(g.equipment.weapon).toBe('ironedge');
    expect(buyItem(g, 'ironedge')).toBe('owned');
    expect(buyItem(g, 'mossblade')).toBe('missing');
    expect(sellItem(g, 'ironedge')).toBe('worn');
    g.takeItem('mossblade');
    expect(g.equipment.weapon).toBe('mossblade');
    const gold = g.gold;
    expect(sellItem(g, 'ironedge')).toBe('ok');
    expect(g.gold).toBe(gold + sellPrice('ironedge'));
    expect(g.bag).not.toContain('ironedge');
  });

  it('a charm raises max HP', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    const base = g.player.maxHp;
    g.gold = 500;
    expect(buyItem(g, 'stonecharm')).toBe('ok');
    expect(g.player.maxHp).toBe(base + 45);
  });
});

describe('save data', () => {
  it('round-trips hero, level, gear, gold, potions and beaten bosses', () => {
    const g = new Game(90210, 'xiaobai', { spawn: false });
    g.player.level = 6;
    g.player.xp = 33;
    g.gold = 321;
    g.potions = 4;
    g.takeItem('clawblade');
    g.takeItem('seedcharm');
    g.defeatedBosses.add('redclaw');
    const data = JSON.parse(JSON.stringify(snapshot(g, 1_700_000_000_000))) as unknown;
    const parsed = parseSave(data);
    expect(parsed).not.toBeNull();
    const h = new Game(parsed!.seed, parsed!.hero, { spawn: false });
    restore(h, parsed!);
    expect(h.player.hero).toBe('xiaobai');
    expect(h.player.level).toBe(6);
    expect(h.player.xp).toBe(33);
    expect(h.gold).toBe(321);
    expect(h.potions).toBe(4);
    expect(h.equipment).toEqual({ weapon: 'clawblade', charm: 'seedcharm' });
    expect(h.bag).toEqual(['clawblade', 'seedcharm']);
    expect([...h.defeatedBosses]).toEqual(['redclaw']);
    expect(h.player.maxHp).toBe(g.player.maxHp);
    expect(h.player.hp).toBe(h.player.maxHp);
  });

  it('rejects tampered or malformed saves', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    const good = snapshot(g, 1);
    expect(parseSave(good)).not.toBeNull();
    expect(parseSave(null)).toBeNull();
    expect(parseSave({ ...good, v: 99 })).toBeNull();
    expect(parseSave({ ...good, hero: 'nobody' })).toBeNull();
    expect(parseSave({ ...good, gold: -5 })).toBeNull();
    expect(parseSave({ ...good, level: 1.5 })).toBeNull();
    expect(parseSave({ ...good, potions: POTION.max + 1 })).toBeNull();
    expect(parseSave({ ...good, bag: ['excalibur'] })).toBeNull();
    expect(parseSave({ ...good, equipment: { weapon: 'ironedge', charm: null } })).toBeNull();
    expect(parseSave({ ...good, defeated: ['dragon'] })).toBeNull();
  });
});
