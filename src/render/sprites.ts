import type { Bolt, Enemy, Player, Trap } from '../game/state';
import type { Prop, PropKind } from '../world/terrain';
import { INK } from './chunkArt';
import { drawHero } from './heroArt';
import { drawMonster } from './monsterArt';
import { drawPaintedProp } from './paintedArt';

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
  if (drawPaintedProp(c, p.kind, p.x, p.y)) return;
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

export function drawPlayer(c: CanvasRenderingContext2D, p: Player, time: number): void {
  drawHero(c, p, time);
}

export function drawEnemy(c: CanvasRenderingContext2D, e: Enemy, p: Player, time: number): void {
  drawMonster(c, e, p, time);
}

/** Crossbow bolt: a short shaft with a teal head. */
export function drawBolt(c: CanvasRenderingContext2D, b: Bolt): void {
  c.save();
  c.translate(b.x, b.y - 12);
  c.rotate(b.angle);
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(-10, 0); c.lineTo(6, 0); c.stroke();
  c.fillStyle = '#7fe0d0';
  c.beginPath(); c.moveTo(10, 0); c.lineTo(4, -3); c.lineTo(4, 3); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

/** Snare on the ground: a rope loop with stakes, fading as it ages. */
export function drawTrap(c: CanvasRenderingContext2D, t: Trap, time: number): void {
  c.save();
  c.globalAlpha = Math.min(1, t.life / 2);
  c.strokeStyle = '#7a5230';
  c.lineWidth = 2.5;
  c.setLineDash([5, 3]);
  c.beginPath(); c.ellipse(t.x, t.y, t.r, t.r * 0.62, 0, 0, TAU); c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#7fe0d0';
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const sx = t.x + Math.cos(a) * t.r;
    const sy = t.y + Math.sin(a) * t.r * 0.62;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx, sy - 6); c.stroke();
    c.beginPath(); c.arc(sx, sy - 6, 1.8 + Math.sin(time * 5 + i) * 0.3, 0, TAU); c.fill(); c.stroke();
  }
  c.restore();
}
