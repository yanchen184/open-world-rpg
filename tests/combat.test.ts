import { describe, expect, it } from 'vitest';
import { circleHitsShape, inArc } from '../src/game/shapes';
import { createEnemy, updateEnemy } from '../src/game/enemy';
import { createPlayer } from '../src/game/player';
import { World } from '../src/world/world';
import { findSpawn } from '../src/world/terrain';
import type { EnemyKind } from '../src/game/defs';
import type { GameEvent } from '../src/game/state';

describe('shapes', () => {
  it('detects circle overlap', () => {
    const s = { kind: 'circle', x: 0, y: 0, r: 50 } as const;
    expect(circleHitsShape(60, 0, 12, s)).toBe(true);
    expect(circleHitsShape(70, 0, 12, s)).toBe(false);
  });

  it('detects lane overlap along and across', () => {
    const s = { kind: 'lane', x: 0, y: 0, angle: 0, length: 200, width: 40 } as const;
    expect(circleHitsShape(100, 25, 10, s)).toBe(true);
    expect(circleHitsShape(100, 40, 10, s)).toBe(false);
    expect(circleHitsShape(230, 0, 10, s)).toBe(false);
  });

  it('limits a swing to its arc and reach', () => {
    expect(inArc(0, 0, 0, 60, Math.PI / 2, 50, 10, 10)).toBe(true);
    expect(inArc(0, 0, 0, 60, Math.PI / 2, -50, 0, 10)).toBe(false);
    expect(inArc(0, 0, 0, 60, Math.PI / 2, 90, 0, 10)).toBe(false);
  });
});

const SEED = 31;
const DT = 1 / 60;

/** A spot with a clear 400 px run west to east, so props never shield the hero. */
function openGround(world: World): { x: number; y: number } {
  const s = findSpawn(SEED);
  for (let i = 0; i < 400; i++) {
    const x = s.x + (i % 20) * 160;
    const y = s.y + Math.floor(i / 20) * 160;
    let cx = x - 100;
    let clear = true;
    for (let k = 0; k < 40 && clear; k++) {
      const next = world.move(cx, y, 10, 0, 22);
      clear = Math.abs(next.x - (cx + 10)) < 0.01 && Math.abs(next.y - y) < 0.01 && world.biome(cx, y) !== 'water';
      cx = next.x;
    }
    if (clear) return { x, y };
  }
  throw new Error('no open ground near spawn');
}

/** Runs one monster against a standing hero; `onWarn` may move the hero once the warning shows. */
function duel(kind: EnemyKind, onWarn: (p: ReturnType<typeof createPlayer>) => void) {
  const world = new World(SEED);
  const start = openGround(world);
  const p = createPlayer('baobo', '包柏', start.x, start.y);
  const e = createEnemy(1, 's', kind, 1, start.x + 60, start.y);
  const events: GameEvent[] = [];
  let warned = false;
  let damage = 0;
  let hitWhileUnwarned = false;
  for (let t = 0; t < 6; t += DT) {
    const r = updateEnemy(e, p, DT, world, events);
    if (e.telegraph && !warned) {
      warned = true;
      onWarn(p);
    }
    if (r.damage > 0 && !warned) hitWhileUnwarned = true;
    damage += r.damage;
    if (warned && e.mode === 'recover') break;
  }
  return { warned, damage, hitWhileUnwarned };
}

describe.each<EnemyKind>(['thornback', 'shellcrab', 'mistcap'])('%s', (kind) => {
  it('always warns before it hurts, and hits a hero who stays', () => {
    const r = duel(kind, () => {});
    expect(r.warned).toBe(true);
    expect(r.hitWhileUnwarned).toBe(false);
    expect(r.damage).toBeGreaterThan(0);
  });

  it('misses a hero who steps out of the warning', () => {
    const r = duel(kind, (p) => {
      p.x -= 400;
      p.y += 400;
    });
    expect(r.warned).toBe(true);
    expect(r.damage).toBe(0);
  });
});
