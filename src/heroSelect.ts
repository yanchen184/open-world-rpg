import { HERO_ORDER, HEROES, type HeroId, type HeroStats } from './game/defs';
import { createPlayer } from './game/player';
import type { Player } from './game/state';
import { drawPlayer } from './render/sprites';
import { term, tx } from './i18n';
import { storage } from './platform';

const statLabels = (): readonly (readonly [keyof HeroStats, string])[] => [
  ['speed', tx('速度', 'Speed')],
  ['power', tx('力量', 'Power')],
  ['precision', tx('準度', 'Precision')],
  ['stamina', tx('體力', 'Stamina')],
];
const HERO_KEY = 'owr.hero';
const ART = 120;
const ART_SCALE = 2.2;
/** Seconds the selected portrait rests between demo combos. */
const DEMO_REST = 0.9;

interface Card {
  readonly id: HeroId;
  readonly el: HTMLButtonElement;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly player: Player;
}

function isHeroId(v: string | null): v is HeroId {
  return v !== null && (HERO_ORDER as readonly string[]).includes(v);
}

export function savedHero(): HeroId {
  try {
    const v = storage().getItem(HERO_KEY);
    return isHeroId(v) ? v : 'baobo';
  } catch {
    return 'baobo';
  }
}

function statRow(label: string, value: number): HTMLElement {
  const row = document.createElement('span');
  row.className = 'stat';
  const name = document.createElement('span');
  name.className = 'sl';
  name.textContent = label;
  const bar = document.createElement('span');
  bar.className = 'sb';
  bar.style.setProperty('--v', String(value / 10));
  const num = document.createElement('span');
  num.className = 'sv';
  num.textContent = String(value);
  row.append(name, bar, num);
  return row;
}

/** Hero cards with animated portraits, role and 1–10 stats. The choice is remembered in platform storage. */
export class HeroSelect {
  private readonly cards: Card[] = [];
  private selected: HeroId;
  private demoClock = 0;
  private last = 0;
  private raf = 0;

  constructor(host: HTMLElement, private readonly note: HTMLElement) {
    this.selected = savedHero();
    for (const id of HERO_ORDER) this.cards.push(this.buildCard(host, id));
    this.pick(this.selected);
  }

  get hero(): HeroId {
    return this.selected;
  }

  private buildCard(host: HTMLElement, id: HeroId): Card {
    const def = HEROES[id];
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hero';
    el.dataset.hero = id;
    el.setAttribute('aria-label', `${term(def.name)}${tx('：', ': ')}${term(def.role)}`);
    const art = document.createElement('canvas');
    art.width = ART;
    art.height = ART;
    const head = document.createElement('span');
    head.className = 'hh';
    const name = document.createElement('span');
    name.className = 'hn';
    name.textContent = term(def.name);
    const role = document.createElement('span');
    role.className = 'hr';
    role.textContent = term(def.role);
    head.append(name, role);
    const stats = document.createElement('span');
    stats.className = 'hstats';
    for (const [key, label] of statLabels()) stats.append(statRow(label, def.stats[key]));
    el.append(art, head, stats);
    el.addEventListener('click', () => this.pick(id));
    host.append(el);
    const player = createPlayer(id, def.name, 0, 0);
    player.facing = 0.35;
    return { id, el, ctx: art.getContext('2d'), player };
  }

  pick(id: HeroId): void {
    this.selected = id;
    this.demoClock = 0;
    for (const card of this.cards) {
      card.el.classList.toggle('selected', card.id === id);
      card.el.setAttribute('aria-pressed', String(card.id === id));
    }
    const def = HEROES[id];
    const moves = [...new Set(def.combo.map((s) => term(s.name)))].join(' → ');
    this.note.textContent = tx(`${def.blurb}　招式：${moves}`, `${term(def.blurb)} Moves: ${moves}`);
    try {
      storage().setItem(HERO_KEY, id);
    } catch {
      // Storage can be unavailable (private mode); the choice still applies to this visit.
    }
  }

  start(): void {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.draw(dt, now / 1000);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** The selected hero loops its combo; the others breathe in place. */
  private draw(dt: number, time: number): void {
    this.demoClock += dt;
    for (const card of this.cards) {
      const p = card.player;
      if (card.id === this.selected) this.animateDemo(p);
      else {
        p.mode = 'free';
        p.comboStep = 0;
      }
      const c = card.ctx;
      if (!c) continue;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, ART, ART);
      c.setTransform(ART_SCALE, 0, 0, ART_SCALE, ART / 2 - 6, ART * 0.74);
      drawPlayer(c, p, time);
    }
  }

  private animateDemo(p: Player): void {
    const combo = HEROES[p.hero].combo;
    let t = this.demoClock - DEMO_REST;
    p.mode = 'free';
    p.comboStep = 0;
    if (t < 0) return;
    for (let i = 0; i < combo.length; i++) {
      const s = combo[i];
      if (!s) break;
      if (t < s.duration) {
        p.mode = 'attack';
        p.comboStep = i;
        p.modeTime = t;
        return;
      }
      t -= s.duration;
    }
    this.demoClock = 0;
  }
}
