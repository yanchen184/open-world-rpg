/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { autopilotInput } from '../src/game/autopilot';
import { BOSSES, BOSS_KINDS, LAIR_LEASH, enterRage } from '../src/game/boss';
import { GOLD, HERO_ORDER, type BossKind } from '../src/game/defs';
import { stunEnemy, updateEnemy } from '../src/game/enemy';
import { Game } from '../src/game/game';
import type { Enemy, GameEvent } from '../src/game/state';
import { runBoss, type BossRow } from './bossBot';

const SEEDS = [4242, 11, 90210];
const DT = 1 / 60;

function table(rows: readonly (BossRow & { seed: number })[]): string {
  const head = '| 種子 | 主角 | 頭目 | 打贏 | 秒數 | 倒下 | 被擊中 | 閃過 |\n|---|---|---|---|---|---|---|---|';
  const body = rows.map((r) => `| ${r.seed} | ${r.hero} | ${r.boss} | ${r.won ? '是' : '否'} | ${r.seconds.toFixed(0)} | ${r.deaths} | ${r.hitsTaken} | ${r.evades} |`);
  return [head, ...body].join('\n');
}

/** A game with one boss awake in its lair and the hero standing `gap` west of the lair centre. */
function arena(kind: BossKind, gap = 100): { g: Game; e: Enemy } {
  const g = new Game(4242, 'baobo', { spawn: false });
  const lair = g.lairs.find((l) => l.biome === BOSSES[kind].biome);
  if (!lair) throw new Error(`no ${kind} lair`);
  const e = g.spawnBoss(kind, lair);
  g.player.x = lair.x - gap;
  g.player.y = lair.y;
  return { g, e };
}

/** Runs the boss alone (the hero stands still) until `until` holds or `seconds` pass. */
function tickBoss(g: Game, e: Enemy, seconds: number, until: () => boolean, events: GameEvent[] = []): void {
  for (let t = 0; t < seconds && !until(); t += DT) {
    updateEnemy(e, g.player, DT, g.world, events);
  }
}

describe('boss mechanics', () => {
  it('every land biome has a lair with its own boss', () => {
    const g = new Game(4242, 'baobo', { spawn: false });
    for (const kind of BOSS_KINDS) expect(g.lairs.some((l) => l.biome === BOSSES[kind].biome), kind).toBe(true);
  });

  it('wakes when the hero comes close and warns before every move', () => {
    const { g, e } = arena('mossback');
    const events: GameEvent[] = [];
    tickBoss(g, e, 5, () => e.mode === 'windup', events);
    expect(events.some((ev) => ev.type === 'bossnear')).toBe(true);
    expect(e.mode).toBe('windup');
    expect(e.telegraph).not.toBeNull();
    expect(e.hold).toBeGreaterThan(0.7);
  });

  it('switches to its second move set at half HP', () => {
    const { e } = arena('mossback');
    e.mode = 'chase';
    e.hp = e.maxHp * 0.6;
    expect(enterRage(e)).toBe(false);
    e.hp = e.maxHp * 0.5;
    expect(enterRage(e)).toBe(true);
    expect(e.phase).toBe(2);
    expect(enterRage(e)).toBe(false);
  });

  it('second stage casts several warning areas at once', () => {
    const { g, e } = arena('mossback', 260);
    e.mode = 'chase';
    e.phase = 2;
    e.moves = 1;
    tickBoss(g, e, 5, () => e.mode === 'windup');
    expect(e.move).toBe('pods');
    expect(e.extra.length).toBeGreaterThan(0);
  });

  it('picks another attack when terrain stops it from closing in', () => {
    for (let moves = 0; moves < 6; moves++) {
      const { g, e } = arena('mossback', 250);
      const walled = Object.create(g.world, { move: { value: (x: number, y: number) => ({ x, y }) } });
      e.mode = 'chase';
      e.cooldown = 0;
      e.moves = moves;
      for (let t = 0; t < 3 && e.mode === 'chase'; t += DT) updateEnemy(e, g.player, DT, walled, []);
      expect(e.mode, `starting at move ${moves}`).toBe('windup');
    }
  });

  it('cannot be stunned', () => {
    const { e } = arena('redclaw');
    expect(stunEnemy(e, 1)).toBe(false);
    expect(e.stun).toBe(0);
  });

  it('heals fully when the hero leaves the lair alive', () => {
    const { g, e } = arena('rimehorn');
    const events: GameEvent[] = [];
    tickBoss(g, e, 2, () => e.mode !== 'idle', events);
    e.hp = e.maxHp * 0.3;
    g.player.x = e.homeX - LAIR_LEASH - 50;
    tickBoss(g, e, DT * 2, () => false, events);
    expect(e.hp).toBe(e.maxHp);
    expect(e.phase).toBe(1);
    expect(events.some((ev) => ev.type === 'bossreset')).toBe(true);
  });

  it('mends half its wounds when the hero falls', () => {
    const { g, e } = arena('rimehorn');
    tickBoss(g, e, 2, () => e.mode !== 'idle');
    e.hp = e.maxHp * 0.2;
    e.phase = 2;
    g.player.mode = 'dead';
    tickBoss(g, e, DT * 2, () => false);
    expect(e.hp).toBeCloseTo(e.maxHp * 0.6);
    expect(e.phase).toBe(1);
  });

  it('drops gold and its weapon once, and is remembered as defeated', () => {
    const { g, e } = arena('redclaw');
    e.hp = 1;
    const events: GameEvent[] = [];
    for (let f = 0; f < 60 * 20 && e.mode !== 'dead'; f++) {
      g.step(autopilotInput(g, f), DT);
      events.push(...g.drainEvents());
    }
    expect(e.mode).toBe('dead');
    const down = events.find((ev) => ev.type === 'bossdown');
    expect(down).toMatchObject({ kind: 'redclaw', item: BOSSES.redclaw.drop, gold: GOLD.redclaw * e.level });
    expect(g.gold).toBe(GOLD.redclaw * e.level);
    expect(g.bag).toEqual([BOSSES.redclaw.drop]);
    expect(g.equipment.weapon).toBe(BOSSES.redclaw.drop);
    expect(g.defeatedBosses.has('redclaw')).toBe(true);
    expect(g.slowmo).toBeGreaterThan(0);
    const before = g.time;
    for (let f = 0; f < 30; f++) g.step(autopilotInput(g, f), DT);
    expect(g.time - before).toBeLessThan(30 * DT * 0.5);
    expect(e.telegraph).toBeNull();
    expect(e.extra).toEqual([]);
  });
});

describe('boss fights', () => {
  it('every hero beats every boss at its level', () => {
    const rows = SEEDS.flatMap((seed) => HERO_ORDER.flatMap((h) => BOSS_KINDS.map((b) => ({ ...runBoss(h, b, seed), seed }))));
    if (process.env.BALANCE_REPORT) process.stdout.write(`\n${table(rows)}\n`);
    for (const r of rows) expect(r.won, `${r.hero} vs ${r.boss} (seed ${r.seed})`).toBe(true);
  }, 600_000);
});
