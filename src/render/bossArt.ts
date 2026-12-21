import { LEAP_TIME } from '../game/boss';
import type { BossKind } from '../game/defs';
import type { Enemy } from '../game/state';
import { INK } from './chunkArt';

const TAU = Math.PI * 2;
const ALERT = '#be281e';
/** Boss bodies are drawn in monster-sized units and scaled up. */
const BOSS_SCALE = 2;

type BossArt = (c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number) => void;

function ink(c: CanvasRenderingContext2D, w = 1.4): void {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, angry: boolean): void {
  c.fillStyle = angry ? '#fff1c2' : '#fffaf0';
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = angry ? ALERT : INK;
  c.beginPath(); c.arc(x + r * 0.3, y, r * 0.5, 0, TAU); c.fill();
}

/** Old grazing beast: a mound of moss and flowers on its back, two curled stone horns. */
function mossback(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const lean = e.mode === 'windup' ? -2 : e.mode === 'act' ? 3 : 0;
  const step = e.mode === 'chase' || e.mode === 'act' ? Math.sin(time * (e.mode === 'act' ? 30 : 9)) * 1.5 : 0;
  ink(c);
  c.fillStyle = INK;
  for (const lx of [-10, -3, 5, 10]) c.fillRect(lx + step * (lx > 0 ? 1 : -1), -5, 3.5, 5);
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(0, -10, 16, 8.5, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = e.phase > 1 ? '#7f9a3c' : '#4d6a2c';
  c.beginPath();
  c.moveTo(-15, -12);
  for (let i = 0; i <= 6; i++) c.quadraticCurveTo(-13 + i * 4.4, -25 + (i % 2) * 3, -11 + i * 4.4, -15);
  c.lineTo(12, -12);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = e.phase > 1 ? '#f3d06a' : '#f0e6c6';
  for (const [fx, fy] of [[-8, -20], [0, -22], [7, -19]] as const) {
    c.beginPath(); c.arc(fx, fy, 1.6, 0, TAU); c.fill();
  }
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(15 + lean, -9, 6.5, 5.5, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = mark;
  c.beginPath(); c.moveTo(13 + lean, -13); c.quadraticCurveTo(11 + lean, -21, 17 + lean, -21); c.quadraticCurveTo(14 + lean, -18, 16 + lean, -14); c.closePath(); c.fill(); c.stroke();
  eye(c, 17 + lean, -10, 1.6, angry);
}

/** Desert lord: domed sand-plated shell with a crest, one great pincer and one small. */
function redclaw(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const raise = e.mode === 'windup' ? -4 : 0;
  const scuttle = e.mode === 'chase' ? Math.sin(time * 14) * 1.2 : 0;
  ink(c);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.moveTo(side * 9, -6); c.lineTo(side * (16 + i * 2), -1 + i * 1.5 + scuttle * side); c.stroke();
    }
  }
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(0, -10, 14, 9, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = mark;
  c.beginPath(); c.moveTo(-8, -16); c.lineTo(-4, -24); c.lineTo(0, -18); c.lineTo(4, -25); c.lineTo(8, -16); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = INK;
  c.beginPath(); c.moveTo(-10, -9); c.quadraticCurveTo(0, -5, 10, -9); c.stroke();
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(10, -12); c.lineTo(17, -15 + raise); c.stroke();
  c.beginPath(); c.ellipse(20, -16 + raise, 6, 4.5, -0.3, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(24, -19 + raise); c.lineTo(29, -22 + raise * 1.5); c.lineTo(25, -15 + raise); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(24, -14 + raise); c.lineTo(29, -11 + raise * 0.5); c.lineTo(23, -12 + raise); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(12, -5, 3.5, 2.5, 0, 0, TAU); c.fill(); c.stroke();
  eye(c, 9, -15, 1.5, angry);
  eye(c, 5, -16, 1.3, angry);
}

/** Highland spirit: snow-white floating body, crystal antlers and a trailing mist tail. */
function rimehorn(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const bob = Math.sin(time * 3) * 1.2;
  const crouch = e.mode === 'windup' ? 2 : 0;
  ink(c);
  c.fillStyle = 'rgba(207,227,238,.55)';
  for (let i = 0; i < 3; i++) {
    c.beginPath(); c.arc(-14 - i * 5, -9 + bob + Math.sin(time * 4 + i) * 1.5, 4 - i, 0, TAU); c.fill();
  }
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(0, -11 + bob + crouch, 14, 8, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = INK;
  for (const lx of [-7, 6]) c.fillRect(lx, -5 + bob + crouch, 2.5, 4);
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(13, -17 + bob + crouch, 6, 5, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = e.phase > 1 ? '#8fd0f2' : mark;
  for (const dx of [10, 15]) {
    c.beginPath(); c.moveTo(dx, -21 + bob + crouch); c.lineTo(dx - 3, -31 + bob); c.lineTo(dx + 1, -26 + bob); c.lineTo(dx + 3, -33 + bob); c.lineTo(dx + 2, -21 + bob + crouch); c.closePath(); c.fill(); c.stroke();
  }
  eye(c, 15, -17 + bob + crouch, 1.6, angry);
}

const ART: Readonly<Record<BossKind, BossArt>> = { mossback, redclaw, rimehorn };

/** Height a boss flies at during a leap, 0 on the ground. */
export function bossLift(e: Enemy): number {
  if (e.mode !== 'act' || e.move !== 'pounce') return 0;
  return Math.sin(Math.min(1, e.modeTime / LEAP_TIME) * Math.PI) * 40;
}

/** A glow behind the boss that brightens as a windup completes; red-edged in the second stage. */
export function drawBossAura(c: CanvasRenderingContext2D, e: Enemy, x: number, feet: number, r: number, time: number): void {
  const charge = e.mode === 'windup' ? Math.min(1, e.modeTime / e.hold) : 0;
  if (charge <= 0 && e.phase < 2) return;
  c.save();
  const pulse = 0.5 + 0.5 * Math.sin(time * (8 + charge * 20));
  const g = c.createRadialGradient(x, feet - r, r * 0.4, x, feet - r, r * 1.9);
  const tint = e.phase > 1 ? '190,40,30' : '255,236,170';
  g.addColorStop(0, `rgba(${tint},${0.15 + charge * 0.5 * pulse})`);
  g.addColorStop(1, `rgba(${tint},0)`);
  c.fillStyle = g;
  c.beginPath(); c.arc(x, feet - r, r * 1.9, 0, TAU); c.fill();
  c.restore();
}

export function drawBossBody(c: CanvasRenderingContext2D, e: Enemy, kind: BossKind, fill: string, mark: string, angry: boolean, time: number): void {
  c.scale(BOSS_SCALE, BOSS_SCALE);
  ART[kind](c, e, fill, mark, angry, time);
}

/** Ring of standing stones around a lair; a beaten lair keeps its stones but loses the scorched floor. */
export function drawLair(c: CanvasRenderingContext2D, x: number, y: number, r: number, beaten: boolean): void {
  c.save();
  if (!beaten) {
    c.fillStyle = 'rgba(60, 40, 20, 0.08)';
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    ink(c, 1.2);
    c.strokeStyle = 'rgba(80, 50, 30, 0.35)';
    c.setLineDash([10, 12]);
    c.beginPath();
    c.arc(x, y, r - 14, 0, TAU);
    c.stroke();
    c.setLineDash([]);
  }
  const stones = 12;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * TAU + 0.13;
    const sx = x + Math.cos(a) * r;
    const sy = y + Math.sin(a) * r * 0.92;
    c.fillStyle = beaten ? '#b9b2a4' : '#8f8676';
    c.beginPath();
    c.ellipse(sx, sy, 9, 6, a, 0, TAU);
    c.fill();
    ink(c, 1.2);
    c.stroke();
  }
  c.restore();
}
