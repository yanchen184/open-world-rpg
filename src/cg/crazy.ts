/** CrazyGames layer: ad placements, in-play tutorial, daily goals. Loaded only in the CrazyGames build. */
import { BOSSES } from '../game/boss';
import type { Game } from '../game/game';
import type { GameEvent } from '../game/state';
import { tx } from '../i18n';
import { adsAvailable, happytime, setGameplay, showMidgame, showRewarded, storage, type AdHooks } from '../platform';
import { advance, dateKey, parseDaily, rollOver, serializeDaily, streakBonus, type DailyState, type GoalDef, type GoalKind } from './daily';
import { Tutorial } from './tutorial';
import './cg.css';

const DAILY_KEY = 'owr.cg.daily';
/** Minimum seconds of play between any two ads. */
const MIDGAME_GAP = 180;
/** Minimum seconds of play between two rewarded offers. */
const REWARDED_GAP = 90;
const BOSS_OFFER_SECONDS = 10;
/** Tiles are 8 world units, the same unit the pause sheet shows. */
const TILE = 8;

export interface CrazyHost {
  game(): Game;
  running(): boolean;
  paused(): boolean;
  touch(): boolean;
  banner(text: string, seconds: number): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
};

export function goalText(g: GoalDef): string {
  const labels: Record<GoalKind, [string, string]> = {
    kills: [`擊倒 ${g.target} 隻怪物`, `Defeat ${g.target} monsters`],
    gold: [`撿到 ${g.target} 金幣`, `Collect ${g.target} gold`],
    campfires: [`在 ${g.target} 座營火休息`, `Rest at ${g.target} campfires`],
    distance: [`走 ${g.target} 格`, `Travel ${g.target} tiles`],
    evades: [`閃過 ${g.target} 次攻擊`, `Evade ${g.target} attacks`],
    levelups: [`升 ${g.target} 級`, `Gain ${g.target} levels`],
    potions: [`喝 ${g.target} 瓶藥水`, `Drink ${g.target} potion`],
  };
  const [zh, en] = labels[g.kind];
  return tx(zh, en);
}

export class Crazy {
  /** True while an ad or the revive choice holds the game still. */
  holding = false;
  private playTime = 0;
  private lastAdAt = 0;
  private lastRewardedAt = -Infinity;
  private deathOffered = false;
  private revived = false;
  private bossOffer: { gold: number; left: number } | null = null;
  private lastDistance = 0;
  private daily: DailyState;
  private readonly tutorial: Tutorial;
  private readonly revivePanel = el('div', 'cg-revive');
  private readonly bossPanel = el('div', 'cg-offer');
  private readonly bossBtn = el('button', 'cg-offer-btn');
  private readonly titleDaily = el('div', 'cg-title-daily');
  private readonly pauseExtra = el('div', 'cg-pause-extra');

  constructor(private readonly host: CrazyHost) {
    this.daily = rollOver(parseDaily(storage().getItem(DAILY_KEY)), dateKey(new Date()));
    this.saveDaily();
    this.tutorial = new Tutorial(host.touch);
    this.buildRevive();
    this.bossPanel.append(this.bossBtn);
    this.bossPanel.hidden = true;
    this.bossBtn.addEventListener('click', () => void this.claimBossGold());
    document.body.append(this.bossPanel);
  }

  /** A journey starts: new games get the tutorial unless it was finished or skipped before. */
  onStart(fresh: boolean): void {
    this.holding = false;
    this.revivePanel.hidden = true;
    this.hideBossOffer();
    this.deathOffered = false;
    this.lastDistance = this.host.game().stats.distance;
    if (fresh) this.tutorial.begin();
  }

  onStop(): void {
    this.tutorial.end(false);
    this.hideBossOffer();
    this.revivePanel.hidden = true;
    this.holding = false;
    setGameplay(false);
  }

  /** Called every frame, with the real frame time. */
  update(dt: number): void {
    const live = this.host.running() && !this.host.paused() && !this.holding;
    setGameplay(live);
    if (!live) return;
    this.playTime += dt;
    this.tutorial.update(dt);
    const game = this.host.game();
    const walked = (game.stats.distance - this.lastDistance) / TILE;
    if (walked >= 1) {
      const whole = Math.floor(walked);
      this.lastDistance += whole * TILE;
      this.progress('distance', whole);
      this.tutorial.onMove(whole);
    }
    if (this.bossOffer) {
      this.bossOffer.left -= dt;
      if (this.bossOffer.left <= 0) this.hideBossOffer();
    }
  }

  onEvent(ev: GameEvent): void {
    this.tutorial.onEvent(ev);
    switch (ev.type) {
      case 'hit': if (ev.kill) this.progress('kills', 1); break;
      case 'gold': this.progress('gold', ev.amount); break;
      case 'campfire': this.progress('campfires', 1); break;
      case 'evade': this.progress('evades', 1); break;
      case 'levelup': this.progress('levelups', 1); break;
      case 'heal': if (ev.source === 'potion') this.progress('potions', 1); break;
      case 'death': this.onDeath(); break;
      case 'respawn': this.onRespawn(); break;
      case 'bossdown': this.onBossDown(ev.gold); break;
      default: break;
    }
  }

  /** Scripted-test helper: counts extra seconds of play toward the ad gaps. */
  skipPlayTime(seconds: number): void {
    this.playTime += Math.max(0, seconds);
  }

  /** A natural break (leaving the trader): the place for a midgame ad. */
  naturalBreak(): void {
    if (!adsAvailable() || this.playTime - this.lastAdAt < MIDGAME_GAP) return;
    this.lastAdAt = this.playTime;
    void showMidgame(this.adHooks());
  }

  /** CrazyGames title: one click plays with the remembered hero; hero and world choice fold away. */
  setupTitle(): void {
    document.body.classList.add('cg');
    const byId = (id: string): HTMLElement => {
      const node = document.getElementById(id);
      if (!node) throw new Error(`missing #${id}`);
      return node;
    };
    const start = byId('btn-start');
    const row = byId('seed-input').closest('.row');
    const setup = el('div', 'cg-setup');
    setup.append(byId('heroes'), byId('hero-note'));
    if (row) setup.append(row);
    setup.hidden = true;
    const more = el('button', 'ghost cg-more', tx('換角色／世界', 'Change hero / world'));
    more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', () => {
      setup.hidden = !setup.hidden;
      more.setAttribute('aria-expanded', String(!setup.hidden));
    });
    start.after(more, setup, this.titleDaily);
    byId('pause-stats').before(this.pauseExtra);
    this.refreshTitle();
  }

  refreshTitle(): void {
    this.titleDaily.replaceChildren(this.dailyCard());
  }

  /** Atlas progress and today's goals on the pause sheet. */
  refreshPause(): void {
    const game = this.host.game();
    const lords = Object.keys(BOSSES).length;
    const atlas = el('div', 'cg-atlas', tx(
      `圖誌進度：頭目 ${game.defeatedBosses.size}/${lords}・營火 ${game.litCampfires.size} 座`,
      `Atlas: lords ${game.defeatedBosses.size}/${lords} · campfires ${game.litCampfires.size}`,
    ));
    this.pauseExtra.replaceChildren(atlas, this.dailyCard());
  }

  /** Lines for the title sheet and the pause sheet. */
  dailyCard(): HTMLElement {
    this.daily = rollOver(this.daily, dateKey(new Date()));
    const card = el('div', 'cg-daily');
    const head = el('div', 'cg-daily-head');
    head.append(el('b', '', tx('今日目標', "Today's goals")));
    if (this.daily.streak > 0) head.append(el('span', 'cg-streak', tx(`連續 ${this.daily.streak} 天`, `${this.daily.streak}-day streak`)));
    card.append(head);
    this.daily.goals.forEach((g, i) => {
      const done = this.daily.claimed[i] ?? false;
      const row = el('div', `cg-goal${done ? ' done' : ''}`);
      const p = Math.min(g.target, Math.floor(this.daily.progress[i] ?? 0));
      row.append(el('span', 'cg-goal-name', goalText(g)), el('span', 'cg-goal-count', done ? '✓' : `${p}/${g.target}`));
      const bar = el('div', 'cg-goal-bar');
      const fill = el('div', '');
      fill.style.width = `${Math.round((p / g.target) * 100)}%`;
      bar.append(fill);
      row.append(bar);
      card.append(row);
    });
    const bonus = streakBonus(this.daily.streak + 1);
    card.append(el('div', 'cg-daily-foot', tx(`全部完成再得 ${bonus} 金幣・每天換新目標`, `Finish all three for +${bonus} gold · new goals every day`)));
    return card;
  }

  private progress(kind: GoalKind, amount: number): void {
    const step = advance(rollOver(this.daily, dateKey(new Date())), kind, amount);
    this.daily = step.state;
    if (step.completed.length === 0) {
      this.saveDailySoon();
      return;
    }
    this.saveDaily();
    this.host.game().gold += step.gold;
    const names = step.completed.map((i) => goalText(this.daily.goals[i] as GoalDef)).join(' · ');
    this.host.banner(step.allDone
      ? tx(`今日目標全部完成・+${step.gold} 金幣`, `All daily goals done · +${step.gold} gold`)
      : tx(`每日目標：${names}・+${step.gold} 金幣`, `Daily goal: ${names} · +${step.gold} gold`), 3);
    if (step.allDone) happytime();
  }

  private saveTimer = 0;
  private saveDailySoon(): void {
    if (this.saveTimer) return;
    this.saveTimer = window.setTimeout(() => { this.saveTimer = 0; this.saveDaily(); }, 4000);
  }

  private saveDaily(): void {
    try { storage().setItem(DAILY_KEY, serializeDaily(this.daily)); } catch { /* storage may be blocked */ }
  }

  private adHooks(): AdHooks {
    return {
      onPause: () => { this.holding = true; setGameplay(false); },
      onResume: () => { this.holding = false; },
    };
  }

  private buildRevive(): void {
    const title = el('div', 'cg-revive-title', tx('要在這裡站起來嗎？', 'Get back up right here?'));
    const adBtn = el('button', 'cg-revive-ad', tx('看廣告・原地復活', 'Revive here (ad)'));
    const skipBtn = el('button', 'cg-revive-skip', tx('回營火重生', 'Respawn at campfire'));
    adBtn.addEventListener('click', () => void this.reviveWithAd());
    skipBtn.addEventListener('click', () => this.closeRevive());
    this.revivePanel.append(title, adBtn, skipBtn);
    this.revivePanel.hidden = true;
    document.body.append(this.revivePanel);
  }

  private canReward(): boolean {
    return adsAvailable() && this.playTime - this.lastRewardedAt >= REWARDED_GAP;
  }

  /** Every other death at most, and never twice inside the rewarded gap. */
  private onDeath(): void {
    this.tutorial.end(false);
    if (this.deathOffered || !this.canReward()) {
      this.deathOffered = false;
      return;
    }
    this.deathOffered = true;
    this.holding = true;
    this.revivePanel.hidden = false;
  }

  private closeRevive(): void {
    this.revivePanel.hidden = true;
    this.holding = false;
  }

  private async reviveWithAd(): Promise<void> {
    this.revivePanel.hidden = true;
    this.lastRewardedAt = this.playTime;
    this.lastAdAt = this.playTime;
    const ok = await showRewarded(this.adHooks());
    if (ok) {
      this.revived = true;
      this.host.game().reviveHere();
      this.host.banner(tx('原地復活', 'Revived'), 1.6);
    } else {
      this.host.banner(tx('廣告沒有播完・回營火重生', 'Ad not finished · respawning at the campfire'), 2.4);
    }
    this.holding = false;
  }

  private onRespawn(): void {
    if (this.revived) {
      this.revived = false;
      return;
    }
    this.naturalBreak();
  }

  private onBossDown(gold: number): void {
    happytime();
    if (gold <= 0 || !this.canReward()) return;
    this.bossOffer = { gold, left: BOSS_OFFER_SECONDS };
    this.bossBtn.textContent = tx(`看廣告・再得 ${gold} 金幣`, `Watch ad: +${gold} gold`);
    this.bossPanel.hidden = false;
  }

  private hideBossOffer(): void {
    this.bossOffer = null;
    this.bossPanel.hidden = true;
  }

  private async claimBossGold(): Promise<void> {
    const offer = this.bossOffer;
    if (!offer) return;
    this.hideBossOffer();
    this.lastRewardedAt = this.playTime;
    this.lastAdAt = this.playTime;
    const ok = await showRewarded(this.adHooks());
    if (ok) {
      this.host.game().gold += offer.gold;
      this.host.banner(tx(`金幣加倍・+${offer.gold}`, `Gold doubled · +${offer.gold}`), 2);
    }
  }
}
