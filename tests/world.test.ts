import { describe, expect, it } from 'vitest';
import { seedFromString } from '../src/core/rng';
import { biomeAt, findSpawn, type Biome } from '../src/world/terrain';
import { World } from '../src/world/world';
import { Game } from '../src/game/game';

describe('world generation', () => {
  it('is reproducible from the seed', () => {
    const a = new Game(4242, 'baobo');
    const b = new Game(4242, 'baobo');
    expect(a.origin).toEqual(b.origin);
    expect(a.enemies.map((e) => [e.kind, Math.round(e.x), Math.round(e.y)])).toEqual(b.enemies.map((e) => [e.kind, Math.round(e.x), Math.round(e.y)]));
    for (let i = 0; i < 50; i++) expect(biomeAt(i * 997, -i * 613, 4242)).toBe(biomeAt(i * 997, -i * 613, 4242));
  });

  it('differs between seeds', () => {
    expect(findSpawn(1)).not.toEqual(findSpawn(2));
  });

  it('hashes text seeds stably', () => {
    expect(seedFromString('圖誌')).toBe(seedFromString('圖誌'));
    expect(seedFromString('圖誌')).not.toBe(seedFromString('圖志'));
  });

  it('has at least two land regions within reach of the start', () => {
    const seed = 7;
    const { x, y } = findSpawn(seed);
    const found = new Set<Biome>();
    for (let dx = -6000; dx <= 6000; dx += 200) for (let dy = -6000; dy <= 6000; dy += 200) found.add(biomeAt(x + dx, y + dy, seed));
    found.delete('water');
    expect(found.size).toBeGreaterThanOrEqual(2);
  });

  it('starts the hero with no tree or rock within reach', () => {
    for (const seed of [1, 2, 3, 99, 12345, 2911302932]) {
      const { x, y } = findSpawn(seed);
      const world = new World(seed);
      expect(world.propsNear(x, y, 60).filter((p) => p.r > 0 && Math.hypot(p.x - x, p.y - y) < 60 + p.r)).toEqual([]);
    }
  });

  it('starts the hero on land', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const { x, y } = findSpawn(seed);
      expect(biomeAt(x, y, seed)).not.toBe('water');
    }
  });
});
