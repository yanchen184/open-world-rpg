import type { Input } from '../game/state';

const MOVE_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const ATTACK_KEYS = new Set(['KeyJ', 'Enter']);
const DODGE_KEYS = new Set(['KeyK', 'Space', 'ShiftLeft', 'ShiftRight']);
/** Thumb travel (CSS px) for a full-speed stick. */
const STICK_RADIUS = 56;
const STICK_DEADZONE = 0.18;

export interface Stick {
  readonly active: boolean;
  readonly baseX: number;
  readonly baseY: number;
  readonly knobX: number;
  readonly knobY: number;
}

/**
 * Collects keyboard, mouse and touch input. Presses are latched until the next `sample`,
 * so a tap shorter than one frame is never lost.
 */
export class InputController {
  private readonly keys = new Set<string>();
  private attackLatch = false;
  private dodgeLatch = false;
  private aimLatch: { x: number; y: number } | null = null;
  private stickId: number | null = null;
  private stick = { baseX: 0, baseY: 0, knobX: 0, knobY: 0 };
  private touchSeen = false;
  onTouchMode: (() => void) | null = null;
  onPause: (() => void) | null = null;

  constructor(private readonly surface: HTMLElement, attackButton: HTMLElement, dodgeButton: HTMLElement) {
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    surface.addEventListener('pointerdown', (e) => this.surfaceDown(e));
    surface.addEventListener('pointermove', (e) => this.surfaceMove(e));
    surface.addEventListener('pointerup', (e) => this.surfaceUp(e));
    surface.addEventListener('pointercancel', (e) => this.surfaceUp(e));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    this.bindButton(attackButton, () => { this.attackLatch = true; });
    this.bindButton(dodgeButton, () => { this.dodgeLatch = true; });
  }

  /** Coarse-pointer devices start with touch controls shown. */
  markTouchPreferred(): void {
    this.touchSeen = true;
  }

  get touchMode(): boolean {
    return this.touchSeen;
  }

  get stickState(): Stick {
    return { active: this.stickId !== null, ...this.stick };
  }

  /** Reads this frame's input. `aimAngle` turns a clicked screen point into a world angle. */
  sample(aimAngle: (sx: number, sy: number) => number): Input {
    let mx = 0;
    let my = 0;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir) { mx += dir[0]; my += dir[1]; }
    }
    if (this.stickId !== null) {
      const dx = (this.stick.knobX - this.stick.baseX) / STICK_RADIUS;
      const dy = (this.stick.knobY - this.stick.baseY) / STICK_RADIUS;
      const m = Math.hypot(dx, dy);
      if (m > STICK_DEADZONE) { mx += dx; my += dy; }
    }
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    const aim = this.aimLatch ? aimAngle(this.aimLatch.x, this.aimLatch.y) : null;
    const input: Input = { moveX: mx, moveY: my, attack: this.attackLatch, dodge: this.dodgeLatch, aim };
    this.attackLatch = false;
    this.dodgeLatch = false;
    this.aimLatch = null;
    return input;
  }

  reset(): void {
    this.keys.clear();
    this.stickId = null;
    this.attackLatch = false;
    this.dodgeLatch = false;
    this.aimLatch = null;
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onPause?.(); return; }
    if (MOVE_KEYS[e.code]) { this.keys.add(e.code); e.preventDefault(); return; }
    if (e.repeat) return;
    if (ATTACK_KEYS.has(e.code)) { this.attackLatch = true; e.preventDefault(); }
    if (DODGE_KEYS.has(e.code)) { this.dodgeLatch = true; e.preventDefault(); }
  }

  private markTouch(e: PointerEvent): void {
    if (e.pointerType === 'touch' && !this.touchSeen) {
      this.touchSeen = true;
      this.onTouchMode?.();
    }
  }

  private surfaceDown(e: PointerEvent): void {
    this.markTouch(e);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (this.stickId === null && e.clientX < window.innerWidth * 0.6) {
        this.stickId = e.pointerId;
        this.stick = { baseX: e.clientX, baseY: e.clientY, knobX: e.clientX, knobY: e.clientY };
        this.surface.setPointerCapture(e.pointerId);
      } else {
        this.attackLatch = true;
      }
      e.preventDefault();
      return;
    }
    if (e.button === 0) {
      this.attackLatch = true;
      this.aimLatch = { x: e.clientX, y: e.clientY };
    } else if (e.button === 2) {
      this.dodgeLatch = true;
    }
  }

  private surfaceMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    let dx = e.clientX - this.stick.baseX;
    let dy = e.clientY - this.stick.baseY;
    const m = Math.hypot(dx, dy);
    if (m > STICK_RADIUS) {
      // Drag past the rim pulls the base along, so the stick never "sticks" at full tilt.
      const over = m - STICK_RADIUS;
      this.stick.baseX += (dx / m) * over;
      this.stick.baseY += (dy / m) * over;
      dx = e.clientX - this.stick.baseX;
      dy = e.clientY - this.stick.baseY;
    }
    this.stick.knobX = this.stick.baseX + dx;
    this.stick.knobY = this.stick.baseY + dy;
  }

  private surfaceUp(e: PointerEvent): void {
    if (e.pointerId === this.stickId) this.stickId = null;
  }

  private bindButton(el: HTMLElement, press: () => void): void {
    el.addEventListener('pointerdown', (e) => {
      this.markTouch(e);
      press();
      el.classList.add('pressed');
      e.preventDefault();
      e.stopPropagation();
    });
    const release = (): void => el.classList.remove('pressed');
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }
}
