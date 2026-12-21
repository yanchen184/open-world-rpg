import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { DEATH_XP_KEEP, HP_PER_LEVEL, RESPAWN_DELAY, xpToNext } from '../src/game/defs';
import { NO_INPUT } from '../src/game/state';
import { arena } from './balanceBot';

describe('progression', () => {
  it('levels up, raises max hp and heals', () => {
    const g = new Game(5, 'baobo');
    const hp0 = g.player.maxHp;
    g.gainXp(xpToNext(1) + xpToNext(2));
    expect(g.player.level).toBe(3);
    expect(g.player.maxHp).toBe(hp0 + 2 * HP_PER_LEVEL);
    expect(g.player.hp).toBe(g.player.maxHp);
    expect(g.drainEvents().filter((e) => e.type === 'levelup')).toHaveLength(2);
  });

  it('dies, keeps part of the xp, and respawns at full hp', () => {
    const g = new Game(5, 'baobo', { spawn: false });
    const spot = arena(5, g.world);
    g.player.x = spot.x;
    g.player.y = spot.y;
    g.gainXp(10);
    g.player.hp = 1;
    g.addEnemy('shellcrab', 1, spot.x + 50, spot.y);
    const seen: string[] = [];
    for (let t = 0; t < 20 && !seen.includes('respawn'); t += 1 / 60) {
      g.step(NO_INPUT, 1 / 60);
      for (const ev of g.drainEvents()) seen.push(ev.type);
    }
    expect(seen).toContain('death');
    expect(seen).toContain('respawn');
    expect(seen.indexOf('respawn')).toBeGreaterThan(seen.indexOf('death'));
    expect(g.player.hp).toBe(g.player.maxHp);
    expect(g.player.xp).toBe(Math.floor(10 * DEATH_XP_KEEP));
    expect(g.stats.deaths).toBe(1);
    expect(RESPAWN_DELAY).toBeGreaterThan(0);
  });
});

describe('headless run', () => {
  it('survives three simulated minutes of wandering and fighting', () => {
    const g = new Game(77, 'baobo');
    let angle = 0;
    for (let i = 0; i < 180 * 60; i++) {
      if (i % 120 === 0) angle += 1.3;
      g.step({ moveX: Math.cos(angle), moveY: Math.sin(angle), attack: i % 20 === 0, dodge: i % 300 === 0, aim: null }, 1 / 60);
      g.drainEvents();
      expect(Number.isFinite(g.player.x) && Number.isFinite(g.player.y)).toBe(true);
    }
    expect(g.stats.distance).toBeGreaterThan(0);
    expect(g.enemies.length).toBeGreaterThan(0);
  });
});
