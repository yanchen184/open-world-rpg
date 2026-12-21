/** In-play tutorial: one hint at a time, each cleared by doing it; skippable, shown once. */
import type { GameEvent } from '../game/state';
import { tx } from '../i18n';
import { storage } from '../platform';

const DONE_KEY = 'owr.cg.tutorial';
const MOVE_TILES = 6;
const LAST_STEP_SECONDS = 6;

type Step = 'move' | 'attack' | 'dodge' | 'explore';
const ORDER: readonly Step[] = ['move', 'attack', 'dodge', 'explore'];

export class Tutorial {
  private step: Step | null = null;
  private moved = 0;
  private timer = 0;
  private readonly box = document.createElement('div');
  private readonly text = document.createElement('span');
  private readonly skip = document.createElement('button');

  constructor(private readonly touch: () => boolean) {
    this.box.className = 'cg-tip';
    this.box.hidden = true;
    this.skip.className = 'cg-tip-skip';
    this.skip.addEventListener('click', () => this.end(true));
    this.box.append(this.text, this.skip);
    // The tip sits in the HUD's centre column, between the boss bar and the region banner.
    document.getElementById('banner')!.before(this.box);
  }

  begin(): void {
    let done = false;
    try { done = storage().getItem(DONE_KEY) === '1'; } catch { /* storage may be blocked */ }
    if (done) return;
    this.show('move');
  }

  /** `finished` true stores the flag so the tutorial never shows again. */
  end(finished: boolean): void {
    if (this.step === null) return;
    this.step = null;
    this.box.hidden = true;
    if (finished) {
      try { storage().setItem(DONE_KEY, '1'); } catch { /* storage may be blocked */ }
    }
  }

  get active(): boolean {
    return this.step !== null;
  }

  update(dt: number): void {
    if (this.step !== 'explore') return;
    this.timer += dt;
    if (this.timer >= LAST_STEP_SECONDS) this.end(true);
  }

  onMove(tiles: number): void {
    if (this.step !== 'move') return;
    this.moved += tiles;
    if (this.moved >= MOVE_TILES) this.next();
  }

  onEvent(ev: GameEvent): void {
    if ((this.step === 'attack' && ev.type === 'swing') || (this.step === 'dodge' && ev.type === 'dodge')) this.next();
  }

  private next(): void {
    const i = this.step ? ORDER.indexOf(this.step) : -1;
    const step = ORDER[i + 1];
    if (step) this.show(step);
    else this.end(true);
  }

  private show(step: Step): void {
    this.step = step;
    this.moved = 0;
    this.timer = 0;
    this.text.textContent = this.hint(step);
    this.skip.textContent = tx('略過教學', 'Skip tutorial');
    this.box.hidden = false;
  }

  private hint(step: Step): string {
    const touch = this.touch();
    switch (step) {
      case 'move': return touch ? tx('在畫面左半邊拖曳來移動', 'Drag on the left half of the screen to move') : tx('WASD 或方向鍵移動', 'Move with WASD or the arrow keys');
      case 'attack': return touch ? tx('點「攻」攻擊，連點打出三段連擊', 'Tap Hit to attack · keep tapping for a combo') : tx('J 或滑鼠左鍵攻擊，連按打出三段連擊', 'Attack with J or left click · keep pressing for a combo');
      case 'dodge': return touch ? tx('點「閃」翻滾，翻滾時不會受傷', 'Tap Roll to dodge · you cannot be hit mid-roll') : tx('K 或空白鍵翻滾，翻滾時不會受傷', 'Roll with K or Space · you cannot be hit mid-roll');
      case 'explore': return tx('點亮營火當重生點・打倒三個地區的頭目', 'Light campfires to respawn there · defeat the lords of all three lands');
    }
  }
}
