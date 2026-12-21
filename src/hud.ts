import { BOSSES, isBoss } from './game/boss';
import { ENEMIES, RESPAWN_DELAY, xpToNext } from './game/defs';
import type { Game } from './game/game';
import { BIOME_NAME, CELL } from './world/terrain';
import { term, tx } from './i18n';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

/** DOM heads-up display. Text nodes are written only when their value changes. */
export class Hud {
  private readonly root = $('hud');
  private readonly hero = $('hud-hero');
  private readonly level = $('hud-level');
  private readonly hpFill = $('hud-hp-fill');
  private readonly hpText = $('hud-hp-text');
  private readonly xpFill = $('hud-xp-fill');
  private readonly xpText = $('hud-xp-text');
  private readonly area = $('hud-area');
  private readonly coord = $('hud-coord');
  private readonly bannerEl = $('banner');
  private readonly death = $('death');
  private readonly deathText = $('death-text');
  private readonly gold = $('hud-gold');
  private readonly boss = $('boss');
  private readonly bossTitle = $('boss-title');
  private readonly bossName = $('boss-name');
  private readonly bossLevel = $('boss-level');
  private readonly bossFill = $('boss-fill');
  private readonly cache = new Map<HTMLElement, string>();
  private bannerTimer = 0;

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.death.hidden = true;
  }

  banner(text: string, seconds = 2.2): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('show');
    this.bannerTimer = seconds;
  }

  update(game: Game, displayName: string, dt: number): void {
    const p = game.player;
    const need = xpToNext(p.level);
    this.set(this.hero, displayName);
    this.set(this.level, `Lv ${p.level}`);
    this.set(this.hpText, `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.setWidth(this.hpFill, p.hp / p.maxHp);
    this.set(this.xpText, `${p.xp} / ${need}`);
    this.setWidth(this.xpFill, p.xp / need);
    this.set(this.area, term(BIOME_NAME[game.biome]));
    // Coordinates and seed are a development aid; release builds leave the line empty.
    if (import.meta.env.DEV) this.set(this.coord, `${Math.round(p.x / CELL)}, ${Math.round(p.y / CELL)} · ${tx('種子', 'seed')} ${game.seed}`);
    this.set(this.gold, String(game.gold));
    this.updateBoss(game);
    const dead = p.mode === 'dead';
    this.death.hidden = !dead;
    if (dead) this.set(this.deathText, tx(`${Math.max(0, RESPAWN_DELAY - p.deadTime).toFixed(1)} 秒後在營火重生，保留 60% 經驗`, `Respawning at the campfire in ${Math.max(0, RESPAWN_DELAY - p.deadTime).toFixed(1)}s · you keep 60% XP`));
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.remove('show');
    }
  }

  private updateBoss(game: Game): void {
    const b = game.activeBoss;
    this.boss.hidden = !b;
    if (!b || !isBoss(b.kind)) return;
    this.set(this.bossTitle, term(BOSSES[b.kind].title));
    this.set(this.bossName, term(ENEMIES[b.kind].name));
    this.set(this.bossLevel, `Lv ${b.level}`);
    this.setWidth(this.bossFill, b.hp / b.maxHp);
    this.boss.classList.toggle('rage', b.phase > 1);
  }

  private set(el: HTMLElement, text: string): void {
    if (this.cache.get(el) === text) return;
    this.cache.set(el, text);
    el.textContent = text;
  }

  private setWidth(el: HTMLElement, ratio: number): void {
    el.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10}%`;
  }
}
