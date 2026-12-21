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

const MAX_PARTICLES = 260;

/** Short-lived visual effects driven by game events. Runs on real time so it keeps moving during hit-stop. */
export class Fx {
  readonly particles: Particle[] = [];
  readonly texts: FloatText[] = [];
  readonly rings: Ring[] = [];

  burst(x: number, y: number, count: number, color: string, speed: number, size = 3): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      const max = 0.25 + Math.random() * 0.3;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, color, size: size * (0.6 + Math.random() * 0.8) });
    }
  }

  text(x: number, y: number, text: string, color: string, size = 15, max = 0.8): void {
    this.texts.push({ x, y, life: max, max, text, color, size });
  }

  ring(x: number, y: number, r: number, color: string, max = 0.35): void {
    this.rings.push({ x, y, r, life: max, max, color });
  }

  onEvent(ev: GameEvent, heroX: number, heroY: number): void {
    switch (ev.type) {
      case 'hit':
        this.burst(ev.x, ev.y, ev.kill ? 22 : ev.heavy ? 14 : 8, '#231a10', ev.heavy ? 260 : 180, ev.heavy ? 4 : 3);
        this.text(ev.x, ev.y - 18, String(ev.amount), ev.heavy ? '#be281e' : '#231a10', ev.heavy ? 22 : 16);
        if (ev.kill) this.ring(ev.x, ev.y, 34, '#231a10', 0.4);
        break;
      case 'hurt':
        this.burst(ev.x, ev.y, 12, '#be281e', 200, 3.5);
        this.text(ev.x, ev.y - 22, `-${ev.amount}`, '#be281e', 19);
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
      t.y -= 34 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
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
    c.textAlign = 'center';
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, (t.life / t.max) * 2);
      c.font = `800 ${t.size}px system-ui, sans-serif`;
      c.lineWidth = 3.5;
      c.strokeStyle = '#efe6cf';
      c.strokeText(t.text, t.x, t.y);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
  }
}
