import { HEROES, type HeroId } from './defs';
import { BOSS_KINDS } from './boss';
import type { Game } from './game';
import { isItemId, ITEMS, POTION, type Equipment, type ItemId } from './items';
import type { BossKind } from './defs';
import type { TownLayout } from '../world/terrain';

export const SAVE_VERSION = 1;
const MAX_LEVEL = 99;
const MAX_GOLD = 999_999;

export interface SaveData {
  readonly v: number;
  readonly seed: number;
  /** Town layout the journey started with; saves written without it are layout 1. */
  readonly layout: TownLayout;
  readonly hero: HeroId;
  readonly level: number;
  readonly xp: number;
  readonly gold: number;
  readonly potions: number;
  readonly equipment: Equipment;
  readonly bag: readonly ItemId[];
  readonly defeated: readonly BossKind[];
  readonly savedAt: number;
}

export function snapshot(g: Game, now: number): SaveData {
  const p = g.player;
  return {
    v: SAVE_VERSION,
    seed: g.seed,
    layout: g.world.layout,
    hero: p.hero,
    level: p.level,
    xp: p.xp,
    gold: g.gold,
    potions: g.potions,
    equipment: { ...g.equipment },
    bag: [...g.bag],
    defeated: [...g.defeatedBosses],
    savedAt: now,
  };
}

/** Puts a saved hero back into a freshly built game of the same seed, layout and hero; the hero stays at the game's start. */
export function restore(g: Game, s: SaveData): void {
  const p = g.player;
  p.level = s.level;
  p.xp = s.xp;
  g.gold = s.gold;
  g.potions = s.potions;
  g.bag = [...s.bag];
  g.equipment = { ...s.equipment };
  for (const kind of s.defeated) g.defeatedBosses.add(kind);
  g.refreshMaxHp();
  p.hp = p.maxHp;
}

const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

/** Validates untrusted save JSON; returns null when any field is missing or out of range. */
export function parseSave(raw: unknown): SaveData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== SAVE_VERSION) return null;
  const seed = int(r.seed, 0, 0xffffffff);
  const level = int(r.level, 1, MAX_LEVEL);
  const xp = int(r.xp, 0, Number.MAX_SAFE_INTEGER);
  const gold = int(r.gold, 0, MAX_GOLD);
  const potions = int(r.potions, 0, POTION.max);
  const savedAt = int(r.savedAt, 0, Number.MAX_SAFE_INTEGER);
  if (seed === null || level === null || xp === null || gold === null || potions === null || savedAt === null) return null;
  const layout = r.layout ?? 1;
  if (layout !== 1 && layout !== 2) return null;
  if (typeof r.hero !== 'string' || !(r.hero in HEROES)) return null;
  if (!Array.isArray(r.bag) || r.bag.length > 32 || !r.bag.every(isItemId)) return null;
  const bag = [...new Set(r.bag as ItemId[])];
  if (!Array.isArray(r.defeated) || !r.defeated.every((k) => (BOSS_KINDS as readonly unknown[]).includes(k))) return null;
  const eq = r.equipment as Record<string, unknown> | null;
  if (typeof eq !== 'object' || eq === null) return null;
  const slot = (id: unknown, want: 'weapon' | 'charm'): ItemId | null | undefined => {
    if (id === null) return null;
    return isItemId(id) && ITEMS[id].slot === want && bag.includes(id) ? id : undefined;
  };
  const weapon = slot(eq.weapon, 'weapon');
  const charm = slot(eq.charm, 'charm');
  if (weapon === undefined || charm === undefined) return null;
  return {
    v: SAVE_VERSION, seed, layout, hero: r.hero as HeroId, level, xp, gold, potions,
    equipment: { weapon, charm }, bag, defeated: [...new Set(r.defeated as BossKind[])], savedAt,
  };
}
