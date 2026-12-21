import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { NO_INPUT } from '../src/game/state';
import { arena } from './balanceBot';

/** Walks right for `seconds` at `hz` frames per second and returns where the hero ends up. */
function walk(hz: number, seconds: number): { x: number; y: number; time: number } {
  const g = new Game(5, 'baobo', { spawn: false });
  const spot = arena(5, g.world);
  g.player.x = spot.x;
  g.player.y = spot.y;
  const input = { ...NO_INPUT, moveX: 1 };
  for (let i = 0; i < Math.round(hz * seconds); i++) g.step(input, 1 / hz);
  return { x: g.player.x - spot.x, y: g.player.y - spot.y, time: g.time };
}

describe('refresh rate', () => {
  it('moves the hero the same distance at 60, 120 and 144 Hz', () => {
    const base = walk(60, 2);
    expect(base.x).toBeGreaterThan(50);
    for (const hz of [120, 144]) {
      const run = walk(hz, 2);
      expect(run.time).toBeCloseTo(base.time, 6);
      expect(Math.abs(run.x - base.x)).toBeLessThan(base.x * 0.02);
    }
  });
});
