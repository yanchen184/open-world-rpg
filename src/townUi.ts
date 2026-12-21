import type { Game } from './game/game';
import { ITEMS, POTION, sellPrice, type ItemId } from './game/items';
import { buyItem, buyPotion, drinkPotion, sellItem, SHOP_STOCK, type TradeResult } from './game/shop';
import { stationNear, type Station, STATION_NAME } from './game/town';

const SLOT_NAME = { weapon: '武器', charm: '護符' } as const;

const TRADE_NOTE: Readonly<Record<Exclude<TradeResult, 'ok'>, string>> = {
  poor: '金幣不夠',
  full: `藥水最多帶 ${POTION.max} 瓶`,
  owned: '已經有了',
  worn: '裝備中的不能賣',
  missing: '沒有這樣東西',
};

export interface TownUiHooks {
  readonly game: () => Game;
  readonly setPaused: (paused: boolean) => void;
  readonly save: () => void;
  readonly banner: (text: string, sec?: number) => void;
}

const el = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing #${id}`);
  return found as T;
};

function button(label: string, onClick: () => void, disabled = false, cls = 'ghost'): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = label;
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function row(name: string, detail: string, action: HTMLElement): HTMLElement {
  const r = document.createElement('div');
  r.className = 'shop-row';
  const label = document.createElement('div');
  label.className = 'shop-label';
  const n = document.createElement('b');
  n.textContent = name;
  const d = document.createElement('small');
  d.textContent = detail;
  label.append(n, d);
  r.append(label, action);
  return r;
}

const itemDetail = (id: ItemId): string => {
  const it = ITEMS[id];
  const effect = it.power > 0 ? `傷害 +${Math.round(it.power * 100)}%` : `血量上限 +${it.hp}`;
  return `${SLOT_NAME[it.slot]}・${effect}`;
};

/** Context button, potion button and the shop panel. */
export class TownUi {
  private readonly actions = el('actions');
  private readonly actBtn = el<HTMLButtonElement>('btn-act');
  private readonly potionBtn = el<HTMLButtonElement>('btn-potion');
  private readonly shopEl = el('shop');
  private readonly shopGold = el('shop-gold');
  private readonly shopNote = el('shop-note');
  private readonly shopBuy = el('shop-buy');
  private readonly shopBag = el('shop-bag');
  private near: Station | null = null;
  private potionLabel = '';

  constructor(private readonly hooks: TownUiHooks) {
    this.actBtn.addEventListener('click', () => this.interact());
    this.potionBtn.addEventListener('click', () => this.drink());
    el('btn-shop-close').addEventListener('click', () => this.closeShop());
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.shopOpen) {
        if (e.key === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); this.closeShop(); }
        return;
      }
      if (this.actions.hidden) return;
      if (e.code === 'KeyE') this.interact();
      else if (e.code === 'KeyQ') this.drink();
    }, { capture: true });
  }

  get shopOpen(): boolean {
    return !this.shopEl.hidden;
  }

  get station(): Station | null {
    return this.near;
  }

  show(visible: boolean): void {
    this.actions.hidden = !visible;
    if (!visible) this.shopEl.hidden = true;
  }

  /** Called every frame while the game runs. */
  update(): void {
    const g = this.hooks.game();
    const p = g.player;
    const near = p.mode === 'dead' ? null : stationNear(g.town, p.x, p.y);
    const actable = near && near.kind !== 'spring' ? near : null;
    if (actable !== this.near) {
      this.near = actable;
      this.actBtn.hidden = actable === null;
      if (actable) this.actBtn.textContent = actable.kind === 'shop' ? '買賣' : '存檔';
      this.actBtn.setAttribute('aria-label', actable ? STATION_NAME[actable.kind] : '');
    }
    const label = `藥 ×${g.potions}`;
    if (label !== this.potionLabel) {
      this.potionLabel = label;
      this.potionBtn.textContent = label;
    }
    this.potionBtn.disabled = g.potions === 0;
  }

  interact(): void {
    if (!this.near) return;
    if (this.near.kind === 'shop') this.openShop();
    else this.hooks.save();
  }

  drink(): void {
    const result = drinkPotion(this.hooks.game());
    if (result === 'full') this.hooks.banner('血量是滿的', 1.2);
    else if (result === 'missing') this.hooks.banner('沒有藥水了', 1.2);
  }

  openShop(): void {
    this.shopNote.textContent = '';
    this.render();
    this.shopEl.hidden = false;
    this.hooks.setPaused(true);
  }

  closeShop(): void {
    if (this.shopEl.hidden) return;
    this.shopEl.hidden = true;
    this.hooks.setPaused(false);
  }

  private trade(result: TradeResult, done: string): void {
    this.shopNote.textContent = result === 'ok' ? done : TRADE_NOTE[result];
    this.render();
  }

  private render(): void {
    const g = this.hooks.game();
    this.shopGold.textContent = `${g.gold} 金`;
    const potion = row(`藥水 ×${g.potions}`, `回復一半血量・${POTION.price} 金`,
      button('買', () => this.trade(buyPotion(g), '買了一瓶藥水'), g.potions >= POTION.max || g.gold < POTION.price));
    const stock = SHOP_STOCK.map((id) => {
      const owned = g.bag.includes(id);
      return row(ITEMS[id].name, `${itemDetail(id)}・${ITEMS[id].price} 金`,
        button(owned ? '已有' : '買', () => this.trade(buyItem(g, id), `買了${ITEMS[id].name}`), owned || g.gold < ITEMS[id].price));
    });
    this.shopBuy.replaceChildren(potion, ...stock);
    const bag = g.bag.map((id) => {
      const worn = g.equipment[ITEMS[id].slot] === id;
      const actions = document.createElement('div');
      actions.className = 'shop-actions';
      actions.append(
        button(worn ? '裝備中' : '裝備', () => { g.wear(id); this.trade('ok', `裝上${ITEMS[id].name}`); }, worn),
        button(`賣 ${sellPrice(id)}`, () => this.trade(sellItem(g, id), `賣掉${ITEMS[id].name}`), worn),
      );
      return row(ITEMS[id].name, itemDetail(id), actions);
    });
    if (bag.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'note';
      empty.textContent = '背包是空的';
      this.shopBag.replaceChildren(empty);
    } else {
      this.shopBag.replaceChildren(...bag);
    }
  }
}
