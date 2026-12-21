import { ENEMIES, HEROES } from '../game/defs';
import { lookAngle } from '../game/enemy';
import { currentSwing } from '../game/player';
import type { Enemy, Player } from '../game/state';
import type { Prop, PropKind } from '../world/terrain';
import { INK } from './chunkArt';

const TAU = Math.PI * 2;
const SPRITE_SCALE = 2;
const SPRITE_SIZE = 48;

function shadow(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(35,26,16,.22)';
  c.beginPath();
  c.ellipse(x, y + r * 0.85, r, r * 0.38, 0, 0, TAU);
  c.fill();
}

function drawPropShape(c: CanvasRenderingContext2D, kind: PropKind): void {
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.lineJoin = 'round';
  switch (kind) {
    case 'tree':
      shadow(c, 0, 4, 10);
      c.beginPath(); c.moveTo(0, 6); c.lineTo(0, 12); c.stroke();
      c.fillStyle = '#5d8a4a';
      c.beginPath(); c.arc(0, -3, 11, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.18)';
      c.beginPath(); c.arc(-4, -7, 4, 0, TAU); c.fill();
      break;
    case 'pine':
      shadow(c, 0, 5, 9);
      c.fillStyle = '#4c6e66';
      c.beginPath(); c.moveTo(0, -16); c.lineTo(10, 8); c.lineTo(-10, 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#f4f6f6';
      c.beginPath(); c.moveTo(0, -16); c.lineTo(4, -6); c.lineTo(-4, -6); c.closePath(); c.fill();
      break;
    case 'cactus':
      shadow(c, 0, 5, 7);
      c.fillStyle = '#6f8f4a';
      c.beginPath(); c.roundRect(-4, -14, 8, 24, 4); c.fill(); c.stroke();
      c.beginPath(); c.roundRect(4, -6, 7, 5, 2.5); c.fill(); c.stroke();
      c.beginPath(); c.roundRect(-11, -2, 7, 5, 2.5); c.fill(); c.stroke();
      break;
    case 'rock':
      shadow(c, 0, 2, 9);
      c.fillStyle = '#a89a80';
      c.beginPath(); c.moveTo(-10, 6); c.lineTo(-4, -8); c.lineTo(8, -3); c.lineTo(10, 6); c.closePath(); c.fill(); c.stroke();
      break;
    case 'campfire':
      c.fillStyle = '#8f8676';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        c.beginPath(); c.arc(Math.cos(a) * 9, Math.sin(a) * 6, 3, 0, TAU); c.fill(); c.stroke();
      }
      c.strokeStyle = '#5a3a1e';
      c.lineWidth = 3;
      c.beginPath(); c.moveTo(-6, 3); c.lineTo(6, -2); c.moveTo(-6, -2); c.lineTo(6, 3); c.stroke();
      break;
  }
}

const propCache = new Map<PropKind, HTMLCanvasElement>();

function propSprite(kind: PropKind): HTMLCanvasElement {
  const hit = propCache.get(kind);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE * SPRITE_SCALE;
  canvas.height = SPRITE_SIZE * SPRITE_SCALE;
  const c = canvas.getContext('2d');
  if (c) {
    c.scale(SPRITE_SCALE, SPRITE_SCALE);
    c.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
    drawPropShape(c, kind);
  }
  propCache.set(kind, canvas);
  return canvas;
}

export function drawProp(c: CanvasRenderingContext2D, p: Prop, lit: boolean, time: number): void {
  c.drawImage(propSprite(p.kind), p.x - SPRITE_SIZE / 2, p.y - SPRITE_SIZE / 2, SPRITE_SIZE, SPRITE_SIZE);
  if (p.kind !== 'campfire' || !lit) return;
  const flick = Math.sin(time * 17 + p.x) * 1.5;
  c.fillStyle = 'rgba(255,170,60,.18)';
  c.beginPath(); c.arc(p.x, p.y, 26 + flick, 0, TAU); c.fill();
  c.fillStyle = '#f08a24';
  c.strokeStyle = INK;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(p.x - 6, p.y);
  c.quadraticCurveTo(p.x - 5, p.y - 12 - flick, p.x, p.y - 17 - flick);
  c.quadraticCurveTo(p.x + 5, p.y - 12 + flick, p.x + 6, p.y);
  c.closePath();
  c.fill(); c.stroke();
  c.fillStyle = '#ffd56a';
  c.beginPath(); c.arc(p.x, p.y - 4, 3, 0, TAU); c.fill();
}

function token(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, ring: string): void {
  c.fillStyle = fill;
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = ring;
  c.beginPath(); c.arc(x, y, r * 0.45, 0, TAU); c.fill();
}

export function drawPlayer(c: CanvasRenderingContext2D, p: Player, time: number): void {
  const def = HEROES[p.hero];
  if (p.mode === 'dead') {
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(p.x - 9, p.y - 9); c.lineTo(p.x + 9, p.y + 9); c.moveTo(p.x + 9, p.y - 9); c.lineTo(p.x - 9, p.y + 9); c.stroke();
    return;
  }
  const blink = p.iframes > 0 && p.mode !== 'dodge' && Math.floor(time * 16) % 2 === 0;
  c.globalAlpha = blink ? 0.45 : 1;
  const bob = p.mode === 'free' ? Math.sin(p.stride / 9) * 1.2 : 0;
  shadow(c, p.x, p.y, 12);
  const r = 13;
  token(c, p.x, p.y + bob, r, p.hurtFlash > 0 ? '#be281e' : def.body, def.accent);
  // Facing notch.
  const fx = p.x + Math.cos(p.facing) * (r + 4);
  const fy = p.y + bob + Math.sin(p.facing) * (r + 4);
  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(fx, fy);
  c.lineTo(p.x + Math.cos(p.facing + 0.45) * r, p.y + bob + Math.sin(p.facing + 0.45) * r);
  c.lineTo(p.x + Math.cos(p.facing - 0.45) * r, p.y + bob + Math.sin(p.facing - 0.45) * r);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;

  const s = currentSwing(p);
  if (s) {
    const t = Math.min(1, p.modeTime / Math.max(0.01, s.activeAt + 0.06));
    const fade = 1 - Math.max(0, (p.modeTime - s.activeAt) / (s.duration - s.activeAt));
    const dir = p.comboStep % 2 === 0 ? 1 : -1;
    const start = p.facing - (dir * s.arc) / 2;
    const end = start + dir * s.arc * t;
    c.globalAlpha = Math.max(0, fade);
    c.strokeStyle = p.comboStep === 2 ? '#be281e' : INK;
    c.lineCap = 'round';
    c.lineWidth = p.comboStep === 2 ? 7 : 5;
    c.beginPath();
    c.arc(p.x, p.y, s.reach - 6, Math.min(start, end), Math.max(start, end));
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.x, p.y, s.reach - 16, Math.min(start, end), Math.max(start, end));
    c.stroke();
    c.globalAlpha = 1;
    c.lineCap = 'butt';
  }
}

export function drawEnemy(c: CanvasRenderingContext2D, e: Enemy, p: Player, time: number): void {
  const def = ENEMIES[e.kind];
  const r = def.radius;
  if (e.mode === 'dead') {
    c.globalAlpha = Math.max(0, 1 - e.deadTime / 0.7);
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath(); c.arc(e.x, e.y, r * (1 + e.deadTime), 0, TAU); c.stroke();
    c.globalAlpha = 1;
    return;
  }
  const tremble = e.mode === 'windup' ? Math.sin(time * 70) * 1.6 : 0;
  const x = e.x + tremble;
  const y = e.y;
  const look = lookAngle(e, p);
  const fill = e.flash > 0 ? '#ffffff' : def.body;
  shadow(c, x, y, r);
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  if (e.kind === 'thornback') {
    c.fillStyle = INK;
    for (let i = -2; i <= 2; i++) {
      const a = look + Math.PI + i * 0.45;
      c.beginPath();
      c.moveTo(x + Math.cos(a - 0.18) * r, y + Math.sin(a - 0.18) * r);
      c.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
      c.lineTo(x + Math.cos(a + 0.18) * r, y + Math.sin(a + 0.18) * r);
      c.fill();
    }
    token(c, x, y, r, fill, def.mark);
  } else if (e.kind === 'shellcrab') {
    c.fillStyle = fill;
    for (const side of [-1, 1]) {
      const a = look + side * 0.7;
      c.beginPath(); c.arc(x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4), 5.5, 0, TAU); c.fill(); c.stroke();
    }
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r * 0.9;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = def.mark;
    c.beginPath(); c.arc(x, y, r * 0.42, 0, TAU); c.fill();
  } else {
    c.fillStyle = '#f2e6cc';
    c.beginPath(); c.roundRect(x - 5, y - 2, 10, 12, 3); c.fill(); c.stroke();
    c.fillStyle = fill;
    c.beginPath(); c.arc(x, y - 1, r, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = def.mark;
    for (const [dx, dy] of [[-5, -6], [3, -9], [6, -3]] as const) {
      c.beginPath(); c.arc(x + dx, y + dy, 2.2, 0, TAU); c.fill();
    }
  }
  if (e.mode === 'windup') {
    c.fillStyle = '#be281e';
    c.font = '900 18px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('!', x, y - r - 10);
  }
  if (e.hp < e.maxHp) {
    const w = 26;
    c.fillStyle = 'rgba(35,26,16,.55)';
    c.fillRect(x - w / 2, y - r - 8, w, 4);
    c.fillStyle = '#be281e';
    c.fillRect(x - w / 2, y - r - 8, (w * e.hp) / e.maxHp, 4);
  }
  if (e.level > 1) {
    c.fillStyle = INK;
    c.font = '700 10px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(`Lv${e.level}`, x, y + r + 13);
  }
}
