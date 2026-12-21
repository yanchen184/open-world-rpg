import type { Game } from './game';
import { ITEM_IDS, ITEMS, POTION, sellPrice, type ItemId } from './items';

export type TradeResult = 'ok' | 'poor' | 'full' | 'owned' | 'worn' | 'missing';

export const SHOP_STOCK: readonly ItemId[] = ITEM_IDS.filter((id) => ITEMS[id].inShop);

export function buyPotion(g: Game): TradeResult {
  if (g.potions >= POTION.max) return 'full';
  if (g.gold < POTION.price) return 'poor';
  g.gold -= POTION.price;
  g.potions += 1;
  g.emit({ type: 'trade', gold: -POTION.price });
  return 'ok';
}

export function buyItem(g: Game, id: ItemId): TradeResult {
  if (!ITEMS[id].inShop) return 'missing';
  if (g.bag.includes(id)) return 'owned';
  if (g.gold < ITEMS[id].price) return 'poor';
  g.gold -= ITEMS[id].price;
  g.takeItem(id);
  g.emit({ type: 'trade', gold: -ITEMS[id].price });
  return 'ok';
}

/** Worn gear cannot be sold; take something else off first. */
export function sellItem(g: Game, id: ItemId): TradeResult {
  if (!g.bag.includes(id)) return 'missing';
  if (g.equipment[ITEMS[id].slot] === id) return 'worn';
  const price = sellPrice(id);
  g.bag = g.bag.filter((b) => b !== id);
  g.gold += price;
  g.emit({ type: 'trade', gold: price });
  return 'ok';
}

export function drinkPotion(g: Game): TradeResult {
  const p = g.player;
  if (g.potions <= 0) return 'missing';
  if (p.mode === 'dead' || p.hp >= p.maxHp) return 'full';
  const amount = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * POTION.heal));
  g.potions -= 1;
  p.hp += amount;
  g.emit({ type: 'heal', x: p.x, y: p.y, amount, source: 'potion' });
  return 'ok';
}
