import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { RESPAWN_DELAY } from '../src/game/defs';
import { parseSave, restore, snapshot } from '../src/game/save';
import { NO_INPUT } from '../src/game/state';
import { findSpawn, HERO_RADIUS, STEP_OUT } from '../src/world/terrain';
import { World } from '../src/world/world';

const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** How far the hero gets from (x, y) in one direction, in steps of one 60 Hz frame. */
function walk(world: World, x: number, y: number, dx: number, dy: number): number {
  let at = { x, y };
  for (let i = 0; i < 12; i++) at = world.move(at.x, at.y, dx * 2, dy * 2, HERO_RADIUS);
  return Math.hypot(at.x - x, at.y - y);
}

describe('start and respawn points', () => {
  // On these seeds the point nearest to the origin touches water above or below the hero.
  const SHORE = [2971870260, 704711416, 2493169476, 1866542167, 613287549, 1204993649, 691371656, 269173530];

  it('lets the hero walk away in all four directions', () => {
    for (const seed of [...SHORE, 1, 2, 3, 99, 12345]) {
      const { x, y } = findSpawn(seed);
      const world = new World(seed);
      expect(world.circleOnLand(x, y, HERO_RADIUS)).toBe(true);
      for (const [dx, dy] of WAYS) expect(walk(world, x, y, dx, dy)).toBeCloseTo(STEP_OUT);
    }
  });

  it('brings a fallen hero back on open land when the respawn point touches water', () => {
    const seed = 2971870260;
    const game = new Game(seed, 'baobo', { spawn: false });
    const world = new World(seed);
    const wet = { x: -63, y: 395 };
    expect(world.circleOnLand(wet.x, wet.y, HERO_RADIUS)).toBe(false);
    game.player.respawnX = wet.x;
    game.player.respawnY = wet.y;
    game.strikePlayer();
    expect(game.player.mode).toBe('dead');
    for (let t = 0; t < RESPAWN_DELAY + 0.5; t += 0.2) game.step(NO_INPUT, 0.2);
    expect(game.player.mode).toBe('free');
    for (const [dx, dy] of WAYS) expect(walk(world, game.player.x, game.player.y, dx, dy)).toBeCloseTo(STEP_OUT);
    expect(Math.hypot(game.player.x - wet.x, game.player.y - wet.y)).toBeLessThan(80);
  });
});

describe('saves made with town layout 1', () => {
  // Saves of this kind have no `layout` field.
  const oldSave = (seed: number): unknown => ({
    v: 1, seed, hero: 'dada', level: 6, xp: 12, gold: 210, potions: 2,
    equipment: { weapon: 'clawblade', charm: null }, bag: ['clawblade'], defeated: ['redclaw'], savedAt: 1_700_000_000_000,
  });
  const load = (raw: unknown): Game => {
    const save = parseSave(JSON.parse(JSON.stringify(raw)))!;
    const game = new Game(save.seed, save.hero, { spawn: false, layout: save.layout });
    restore(game, save);
    return game;
  };

  it('keep their town, hero position and progress on seeds where layout 2 picks another town', () => {
    const TOWNS = [
      { seed: 774553834, x: 0, y: -280, spring: [0, -340], stone: [49, -245] },
      { seed: 2175734977, x: -31, y: -198, spring: [-31, -316], stone: [88, -111] },
    ] as const;
    for (const t of TOWNS) {
      expect(findSpawn(t.seed)).not.toEqual({ x: t.x, y: t.y });
      const game = load(oldSave(t.seed));
      expect([game.player.x + 0, game.player.y + 0]).toEqual([t.x, t.y]);
      expect([game.town.x + 0, game.town.y + 0]).toEqual([t.x, t.y]);
      const at = (kind: string): number[] => game.town.stations.filter((s) => s.kind === kind).flatMap((s) => [s.x, s.y]);
      expect(at('spring')).toEqual(t.spring);
      expect(at('stone')).toEqual(t.stone);
      expect(game.world.propsNear(t.x, t.y, 160).filter((p) => p.r > 0)).toEqual([]);
      expect({ ...snapshot(game, 1_700_000_000_000), layout: undefined }).toEqual({ ...(oldSave(t.seed) as object), layout: undefined });
    }
  });

  it('keep layout 1 when saved again, while new journeys save layout 2', () => {
    const again = parseSave(snapshot(load(oldSave(774553834)), 1));
    expect(again?.layout).toBe(1);
    expect(snapshot(new Game(774553834, 'dada', { spawn: false }), 1).layout).toBe(2);
    expect(parseSave({ ...(oldSave(7) as object), layout: 3 })).toBeNull();
  });

  it('put the hero on the nearest open spot when the old town centre cannot be walked off', () => {
    const game = load(oldSave(2971870260));
    expect([game.town.x, game.town.y]).toEqual([-63, 395]);
    expect(Math.hypot(game.player.x + 63, game.player.y - 395)).toBeLessThan(80);
    for (const [dx, dy] of WAYS) expect(walk(game.world, game.player.x, game.player.y, dx, dy)).toBeCloseTo(STEP_OUT);
  });
});
