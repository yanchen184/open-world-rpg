import type { GameEvent } from '../game/state';
import { term, tx } from '../i18n';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  readonly max: number;
  readonly color: string;
  readonly size: number;
}

interface FloatText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Numbers arc and fall under gravity; labels drift straight up. */
  readonly arc: boolean;
  life: number;
  readonly max: number;
  readonly text: string;
  readonly color: string;
  readonly size: number;
}

interface Ring {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  life: number;
  readonly max: number;
  readonly color: string;
}

interface Spark {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  life: number;
  readonly max: number;
  readonly color: string;
}

const MAX_PARTICLES = 260;
const MAX_SPARKS = 80;
/** Seconds a number spends scaling up from its pop size to its rest size. */
const POP_TIME = 0.12;
const POP_SCALE = 1.7;
const TEXT_GRAVITY = 260;

/** Short-lived visual effects driven by game events. Runs on real time so it keeps moving during hit-stop. */
export class Fx {
  readonly particles: Particle[] = [];
  readonly texts: FloatText[] = [];
  readonly rings: Ring[] = [];
  readonly sparks: Spark[] = [];
  /** Full-screen white flash, 0..1, fading on real time. */
  flash = 0;

  burst(x: number, y: number, count: number, color: string, speed: number, size = 3): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 0.25 + Math.random() * 0.3;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, color, size: size * (0.6 + Math.random() * 0.8) });
    }
  }

  text(x: number, y: number, text: string, color: string, size = 15, max = 0.8): void {
    this.texts.push({ x, y, vx: 0, vy: -34, arc: false, life: max, max, text, color, size });
  }

  /** A damage number that pops in large and arcs away from the hit. */
  number(x: number, y: number, text: string, color: string, size: number, max = 0.75): void {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.texts.push({ x, y, vx: side * (30 + Math.random() * 40), vy: -170 - Math.random() * 40, arc: true, life: max, max, text, color, size });
  }

  /** Short bright streaks thrown out from a hit point. */
  spark(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count && this.sparks.length < MAX_SPARKS; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.6 + Math.random() * 0.7);
      const max = 0.12 + Math.random() * 0.1;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, color });
    }
  }

  ring(x: number, y: number, r: number, color: string, max = 0.35): void {
    this.rings.push({ x, y, r, life: max, max, color });
  }

  onEvent(ev: GameEvent, heroX: number, heroY: number): void {
    switch (ev.type) {
      case 'hit':
        this.burst(ev.x, ev.y, ev.kill ? 22 : ev.heavy ? 14 : 8, '#231a10', ev.heavy ? 260 : 180, ev.heavy ? 4 : 3);
        this.spark(ev.x, ev.y, ev.heavy ? 10 : 6, ev.heavy ? '#ffd45a' : '#fff6d8', ev.heavy ? 520 : 400);
        this.number(ev.x, ev.y - 18, String(ev.amount), ev.heavy ? '#be281e' : '#231a10', ev.heavy ? 24 : 17);
        if (ev.kill) this.ring(ev.x, ev.y, 34, '#231a10', 0.4);
        break;
      case 'hurt':
        this.burst(ev.x, ev.y, 12, '#be281e', 200, 3.5);
        this.number(ev.x, ev.y - 22, `-${ev.amount}`, '#be281e', 19);
        break;
      case 'swing':
        if (ev.finisher) this.text(heroX, heroY - 68, term(ev.name), '#be281e', 18, 0.7);
        break;
      case 'block':
        this.ring(ev.x, ev.y, 26, '#2f5d8f', 0.25);
        this.burst(ev.x, ev.y, 8, '#e8d36a', 160, 2.5);
        this.text(ev.x, ev.y - 30, tx(`擋下 -${ev.amount}`, `Blocked -${ev.amount}`), '#2f5d8f', 16, 0.8);
        break;
      case 'shot':
        this.burst(ev.x + Math.cos(ev.angle) * 16, ev.y + Math.sin(ev.angle) * 16, 3, '#231a10', 90, 2);
        break;
      case 'trapset':
        this.ring(ev.x, ev.y, 30, '#6b3f8f', 0.3);
        break;
      case 'snare':
        this.ring(ev.x, ev.y, 36, '#6b3f8f', 0.4);
        this.text(ev.x, ev.y - 30, tx('絆住！', 'Snared!'), '#6b3f8f', 17, 0.9);
        break;
      case 'stun':
        this.text(ev.x, ev.y - 40, tx('暈眩', 'Stunned'), '#c27a2c', 14, 0.8);
        break;
      case 'evade':
        this.text(ev.x, ev.y - 26, tx('閃過', 'Evaded'), '#2f5d8f', 15, 0.7);
        break;
      case 'slam':
        this.ring(ev.x, ev.y, ev.r, '#be281e', 0.3);
        this.burst(ev.x, ev.y, 10, '#8a5a3c', 160, 3);
        break;
      case 'gold':
        this.text(ev.x + 14, ev.y - 22, tx(`+${ev.amount} 金`, `+${ev.amount} gold`), '#a07a12', 13, 1.0);
        break;
      case 'bossphase':
        this.ring(ev.x, ev.y, 80, '#be281e', 0.6);
        this.burst(ev.x, ev.y, 24, '#be281e', 280, 4);
        break;
      case 'bossdown':
        this.flash = 0.85;
        this.spark(ev.x, ev.y, 40, '#fff6d8', 700);
        this.ring(ev.x, ev.y, 200, '#efe6cf', 1.1);
        this.ring(ev.x, ev.y, 60, '#231a10', 0.6);
        this.ring(ev.x, ev.y, 120, '#e2b93f', 0.9);
        this.burst(ev.x, ev.y, 46, '#231a10', 360, 5);
        this.burst(ev.x, ev.y, 30, '#e2b93f', 260, 4);
        this.text(ev.x, ev.y + 52, tx(`+${ev.gold} 金`, `+${ev.gold} gold`), '#a07a12', 22, 1.6);
        break;
      case 'xp':
        this.text(ev.x, ev.y - 36, tx(`+${ev.amount} 經驗`, `+${ev.amount} XP`), '#6a4f1d', 13, 1.0);
        break;
      case 'levelup':
        this.ring(heroX, heroY, 60, '#ff8a3d', 0.6);
        this.text(heroX, heroY - 70, tx(`升級！Lv ${ev.level}`, `Level up! Lv ${ev.level}`), '#ff8a3d', 22, 1.4);
        break;
      case 'campfire':
        this.ring(heroX, heroY, 50, '#e0782a', 0.5);
        this.text(heroX, heroY - 40, tx('營火點亮・重生點已更新', 'Campfire lit · respawn point set'), '#a24a10', 14, 1.6);
        break;
      case 'heal':
        this.ring(ev.x, ev.y, 44, '#3f8f5a', 0.5);
        this.text(ev.x, ev.y - 40, `+${ev.amount}`, '#2f7a46', 19, 1.0);
        break;
      default:
        break;
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.88;
      p.vy *= 0.88;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]!;
      t.life -= dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.arc) t.vy += TEXT_GRAVITY * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.flash = Math.max(0, this.flash - dt * 2.2);
  }

  /** Screen-space overlay; call with an identity transform. */
  drawScreen(c: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.flash <= 0) return;
    c.globalAlpha = this.flash;
    c.fillStyle = '#fffaf0';
    c.fillRect(0, 0, width, height);
    c.globalAlpha = 1;
  }

  draw(c: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      c.globalAlpha = 1 - t;
      c.strokeStyle = r.color;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(r.x, r.y, r.r * (0.6 + t * 0.6), 0, Math.PI * 2);
      c.stroke();
    }
    for (const p of this.particles) {
      c.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      c.fillStyle = p.color;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    c.lineCap = 'round';
    for (const s of this.sparks) {
      const k = s.life / s.max;
      c.globalAlpha = k;
      c.strokeStyle = s.color;
      c.lineWidth = 2.5 * k + 0.5;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      c.stroke();
    }
    c.textAlign = 'center';
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, (t.life / t.max) * 2);
      const age = t.max - t.life;
      const pop = t.arc && age < POP_TIME ? POP_SCALE - (POP_SCALE - 1) * (age / POP_TIME) : 1;
      c.font = `800 ${Math.round(t.size * pop)}px system-ui, sans-serif`;
      c.lineWidth = 3.5;
      c.strokeStyle = '#efe6cf';
      c.strokeText(t.text, t.x, t.y);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
  }
}
