/** Gear the hero can carry: one weapon and one charm are worn at a time. */

export type GearSlot = 'weapon' | 'charm';
export type ItemId = 'ironedge' | 'mossblade' | 'clawblade' | 'rimeblade' | 'seedcharm' | 'stonecharm';

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly slot: GearSlot;
  /** Extra damage as a fraction (0.1 = +10%). */
  readonly power: number;
  /** Extra max HP. */
  readonly hp: number;
  /** Shop price; selling returns half. */
  readonly price: number;
  /** Sold in the town shop; otherwise only dropped by a boss. */
  readonly inShop: boolean;
}

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = {
  ironedge: { id: 'ironedge', name: '精鐵刃', slot: 'weapon', power: 0.1, hp: 0, price: 90, inShop: true },
  mossblade: { id: 'mossblade', name: '苔紋刃', slot: 'weapon', power: 0.2, hp: 0, price: 300, inShop: false },
  clawblade: { id: 'clawblade', name: '赤鉗刃', slot: 'weapon', power: 0.28, hp: 0, price: 400, inShop: false },
  rimeblade: { id: 'rimeblade', name: '霜晶刃', slot: 'weapon', power: 0.36, hp: 0, price: 500, inShop: false },
  seedcharm: { id: 'seedcharm', name: '草籽護符', slot: 'charm', power: 0, hp: 20, price: 70, inShop: true },
  stonecharm: { id: 'stonecharm', name: '岩心護符', slot: 'charm', power: 0, hp: 45, price: 200, inShop: true },
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const isItemId = (x: unknown): x is ItemId => typeof x === 'string' && x in ITEMS;

/** Potion price and the fraction of max HP it restores. */
export const POTION = { price: 25, heal: 0.5, max: 9 } as const;

export const sellPrice = (id: ItemId): number => Math.floor(ITEMS[id].price / 2);

export interface Equipment {
  readonly weapon: ItemId | null;
  readonly charm: ItemId | null;
}

export const NO_GEAR: Equipment = { weapon: null, charm: null };

export function gearPower(eq: Equipment): number {
  return (eq.weapon ? ITEMS[eq.weapon].power : 0) + (eq.charm ? ITEMS[eq.charm].power : 0);
}

export function gearHp(eq: Equipment): number {
  return (eq.weapon ? ITEMS[eq.weapon].hp : 0) + (eq.charm ? ITEMS[eq.charm].hp : 0);
}

/** Wearing `id` in its slot; returns a new equipment record. */
export const equip = (eq: Equipment, id: ItemId): Equipment => ({ ...eq, [ITEMS[id].slot]: id });

/** Score used to decide whether a new drop is better than what is worn. */
export const itemScore = (id: ItemId): number => ITEMS[id].power * 200 + ITEMS[id].hp;
