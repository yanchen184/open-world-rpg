import { describe, expect, it } from 'vitest';
import { biomeAt, findSpawn, regionAt, type LandBiome } from '../src/world/terrain';
import { Game } from '../src/game/game';

/** Majority land biome over a 1280x720 screen around (x, y), sampled every 16 units. */
function screenMajority(x: number, y: number, seed: number): LandBiome {
  const counts: Record<LandBiome, number> = { meadow: 0, dunes: 0, frost: 0 };
  for (let dy = -360; dy <= 360; dy += 16) {
    for (let dx = -640; dx <= 640; dx += 16) {
      const b = biomeAt(x + dx, y + dy, seed);
      if (b !== 'water') counts[b]++;
    }
  }
  return (Object.keys(counts) as LandBiome[]).reduce((a, b) => (counts[b] > counts[a] ? b : a));
}

describe('region name', () => {
  it('names the biome that covers most of the screen at spawn', () => {
    let mismatches = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = findSpawn(seed);
      const want = screenMajority(s.x, s.y, seed);
      if (regionAt(s.x, s.y, seed) !== want) mismatches++;
    }
    expect(mismatches).toBe(0);
  });

  it('a new game starts with the spawn region name', () => {
    const g = new Game(7, 'baobo', { spawn: false });
    expect(g.biome).toBe(regionAt(g.player.x, g.player.y, 7));
  });
});
