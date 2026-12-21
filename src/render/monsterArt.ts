import { ENEMIES, LEAP } from '../game/defs';
import { isBoss } from '../game/boss';
import { lookAngle } from '../game/enemy';
import { bossLift, drawBossAura, drawBossBody } from './bossArt';
import type { Enemy, Player } from '../game/state';
import { INK } from './chunkArt';

const TAU = Math.PI * 2;
const ALERT = '#be281e';

function ink(c: CanvasRenderingContext2D, w = 2): void {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

function eye(c: CanvasRenderingContext2D, x: number, y: number, r: number, angry: boolean): void {
  c.fillStyle = '#fffaf0';
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = angry ? ALERT : INK;
  c.beginPath(); c.arc(x + r * 0.3, y, r * 0.5, 0, TAU); c.fill();
}

/** Purple boar with a ridge of ink spikes and tusks. Local coords facing +x, feet at y = 0. */
function thornback(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const lean = e.mode === 'windup' ? -3 : e.mode === 'act' ? 4 : 0;
  const step = e.mode === 'chase' || e.mode === 'act' ? Math.sin(time * (e.mode === 'act' ? 40 : 14)) * 2 : 0;
  ink(c);
  c.fillStyle = INK;
  for (const lx of [-8, 7]) c.fillRect(lx + step * (lx > 0 ? 1 : -1), -5, 3.5, 5);
  c.fillStyle = INK;
  for (let i = 0; i < 5; i++) {
    const sx = -11 + i * 5 + lean * 0.3;
    c.beginPath(); c.moveTo(sx - 3, -14); c.lineTo(sx - 1, -24 + (i % 2) * 3); c.lineTo(sx + 3, -14); c.fill();
  }
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(lean * 0.4, -11, 15, 9, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(12 + lean, -10, 7, 6.5, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = mark;
  c.beginPath(); c.moveTo(15 + lean, -7); c.quadraticCurveTo(21 + lean, -7, 20 + lean, -13); c.lineTo(17 + lean, -8); c.fill(); c.stroke();
  eye(c, 13 + lean, -13, 2.2, angry);
}

/** Brown crab with a hexagonal rock shell, eye stalks and two big claws. */
function shellcrab(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const raise = e.mode === 'windup' ? -6 * Math.min(1, e.modeTime / ENEMIES.shellcrab.windup) : 0;
  const scuttle = e.mode === 'chase' ? Math.sin(time * 18) * 1.5 : 0;
  ink(c);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.moveTo(side * 8, -6); c.lineTo(side * (14 + i * 2), -1 + i * 1.5 + scuttle * side); c.stroke();
    }
  }
  c.fillStyle = fill;
  for (const side of [-1, 1]) {
    c.beginPath(); c.ellipse(side * 17, -12 + raise, 6, 5, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(side * 20, -15 + raise); c.lineTo(side * 25, -19 + raise); c.stroke();
  }
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const px = Math.cos(a) * 14;
    const py = -10 + Math.sin(a) * 9;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = mark;
  c.beginPath(); c.ellipse(-2, -12, 6, 3.5, 0, 0, TAU); c.fill();
  for (const ex of [-4, 4]) {
    c.beginPath(); c.moveTo(ex, -17); c.lineTo(ex, -22); c.stroke();
    eye(c, ex, -23, 2.4, angry);
  }
}

/** Red-capped mushroom caster with a stubby stalk and glowing spores while casting. */
function mistcap(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const sway = Math.sin(time * 4 + e.id) * 1.5;
  ink(c);
  c.fillStyle = '#f2e6cc';
  c.beginPath(); c.roundRect(-5, -13, 10, 13, 4); c.fill(); c.stroke();
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(-14 + sway, -12); c.quadraticCurveTo(sway, -32, 14 + sway, -12); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = mark;
  for (const [dx, dy] of [[-6, -17], [2, -22], [7, -15]] as const) {
    c.beginPath(); c.arc(dx + sway, dy, 2.3, 0, TAU); c.fill();
  }
  eye(c, -1.5, -7, 1.8, angry);
  eye(c, 3, -7, 1.8, angry);
  if (e.mode === 'windup') {
    c.fillStyle = 'rgba(190,40,30,.7)';
    for (let i = 0; i < 4; i++) {
      const a = time * 5 + i * (TAU / 4);
      c.beginPath(); c.arc(Math.cos(a) * 16, -18 + Math.sin(a) * 6, 1.8, 0, TAU); c.fill();
    }
  }
}

/** Sand scorpion: flat segmented body, pincers forward, a curled tail that sweeps. */
function scorpion(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const t = e.mode === 'windup' ? Math.min(1, e.modeTime / ENEMIES.scorpion.windup) : 0;
  const swing = e.mode === 'act' ? 1 : 0;
  const scuttle = e.mode === 'chase' ? Math.sin(time * 20) * 1.2 : 0;
  ink(c);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.moveTo(-4 + i * 5, -6); c.lineTo(-6 + i * 6 + scuttle * side, side > 0 ? 0 : -2); c.stroke();
    }
  }
  // Tail: segments curling up and over the back; pulled further back during windup, flicked forward on act.
  c.fillStyle = fill;
  const curl = 0.6 + t * 1.1 - swing * 1.6;
  let tx = -12;
  let ty = -9;
  let a = Math.PI + 0.3;
  for (let i = 0; i < 4; i++) {
    a += curl * 0.45;
    tx += Math.cos(a) * 6;
    ty += Math.sin(a) * 6;
    c.beginPath(); c.arc(tx, ty, 4 - i * 0.4, 0, TAU); c.fill(); c.stroke();
  }
  c.fillStyle = t > 0 || swing > 0 ? ALERT : mark;
  c.beginPath(); c.moveTo(tx, ty - 3); c.lineTo(tx + Math.cos(a) * 8, ty + Math.sin(a) * 8); c.lineTo(tx + 3, ty + 1); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(0, -8, 13, 6.5, 0, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = mark;
  c.lineWidth = 1.2;
  for (const sx of [-5, 0, 5]) { c.beginPath(); c.moveTo(sx, -13); c.lineTo(sx, -3); c.stroke(); }
  ink(c);
  c.fillStyle = fill;
  for (const side of [-1, 1]) {
    const px = 17;
    const py = -8 + side * 6;
    c.beginPath(); c.moveTo(11, -8 + side * 3); c.lineTo(px, py); c.stroke();
    c.beginPath(); c.arc(px + 3, py, 3.5, side > 0 ? -2.4 : -0.4, side > 0 ? 2.0 : 2.4 + 1.6); c.fill(); c.stroke();
  }
  eye(c, 9, -11, 1.8, angry);
}

/** Frost wolf: pale body, white spiky mane, crouches before leaping. */
function frostwolf(c: CanvasRenderingContext2D, e: Enemy, fill: string, mark: string, angry: boolean, time: number): void {
  const crouch = e.mode === 'windup' ? 3 * Math.min(1, e.modeTime / ENEMIES.frostwolf.windup) : 0;
  const run = e.mode === 'chase' ? Math.sin(time * 16) * 2.5 : 0;
  const stretch = e.mode === 'act' ? 4 : 0;
  ink(c);
  c.fillStyle = '#5f7686';
  for (const lx of [-9, -4, 6, 11]) {
    const s = (lx > 0 ? 1 : -1) * run;
    c.beginPath(); c.roundRect(lx + s - 1.5 - (stretch && lx < 0 ? stretch : 0), -6 + crouch, 3.5, 6 - crouch, 1.5); c.fill(); c.stroke();
  }
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(-14 - stretch, -12 + crouch); c.quadraticCurveTo(-24 - stretch, -16 + Math.sin(time * 6) * 2, -20 - stretch, -21); c.lineTo(-13, -14 + crouch); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(0, -11 + crouch, 14 + stretch * 0.5, 7, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = mark;
  c.beginPath();
  c.moveTo(2, -17 + crouch);
  for (let i = 0; i < 5; i++) c.lineTo(4 + i * 2.5, -22 + crouch + (i % 2) * 4);
  c.lineTo(14, -10 + crouch);
  c.lineTo(4, -9 + crouch);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = fill;
  c.beginPath(); c.ellipse(15 + stretch, -15 + crouch, 6.5, 5.5, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(20 + stretch, -16 + crouch); c.lineTo(26 + stretch, -13 + crouch); c.lineTo(20 + stretch, -11 + crouch); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(11 + stretch, -18 + crouch); c.lineTo(12 + stretch, -25 + crouch); c.lineTo(16 + stretch, -19 + crouch); c.fill(); c.stroke();
  eye(c, 17 + stretch, -16 + crouch, 1.8, angry);
}

/** Hit flash for bosses: the body colour pushed halfway to white, so the boss stays recognisable under rapid hits. */
function paler(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number): number => Math.round(v + (255 - v) * 0.5);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

const ART = { thornback, shellcrab, mistcap, scorpion, frostwolf } as const;


/** Height the wolf flies at during its leap, 0 on the ground. */
function airborne(e: Enemy): number {
  if (isBoss(e.kind)) return bossLift(e);
  if (e.kind !== 'frostwolf' || e.mode !== 'act') return 0;
  const t = Math.min(1, e.modeTime / LEAP.time);
  return Math.sin(t * Math.PI) * 26;
}

export function drawMonster(c: CanvasRenderingContext2D, e: Enemy, p: Player, time: number): void {
  const def = ENEMIES[e.kind];
  const r = def.radius;
  if (e.mode === 'dead') {
    c.save();
    c.globalAlpha = Math.max(0, 1 - e.deadTime / 0.7);
    ink(c);
    c.beginPath(); c.arc(e.x, e.y, r * (1 + e.deadTime * 1.5), 0, TAU); c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + e.id;
      const d = r + e.deadTime * 40;
      c.beginPath(); c.moveTo(e.x + Math.cos(a) * d * 0.7, e.y + Math.sin(a) * d * 0.7); c.lineTo(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d); c.stroke();
    }
    c.restore();
    return;
  }
  const tremble = e.mode === 'windup' ? Math.sin(time * 70) * 1.4 : 0;
  const x = e.x + tremble;
  const feet = e.y + r * 0.55;
  const lift = airborne(e);
  const look = lookAngle(e, p);
  const flip = Math.cos(look) >= 0 ? 1 : -1;
  const angry = e.mode === 'windup' || e.mode === 'act';
  const flash = e.flash > 0;
  c.save();
  c.fillStyle = 'rgba(35,26,16,.2)';
  c.beginPath(); c.ellipse(e.x, feet, r * (1 - lift / 60), r * 0.38, 0, 0, TAU); c.fill();
  const boss = isBoss(e.kind);
  if (boss) drawBossAura(c, e, x, feet - lift, r, time);
  c.translate(x, feet - lift);
  c.scale(flip, 1);
  const fill = flash ? (boss ? paler(def.body) : '#ffffff') : def.body;
  if (isBoss(e.kind)) drawBossBody(c, e, e.kind, fill, def.mark, angry, time);
  else ART[e.kind](c, e, fill, def.mark, angry, time);
  c.restore();
  if (e.stun > 0) {
    c.fillStyle = '#e8d36a';
    ink(c, 1.2);
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * TAU) / 3;
      const sx = e.x + Math.cos(a) * 10;
      const sy = feet - r * 2 - 6 + Math.sin(a) * 3;
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const rr = k % 2 === 0 ? 3.2 : 1.4;
        const ka = (k / 10) * TAU - Math.PI / 2;
        if (k === 0) c.moveTo(sx + Math.cos(ka) * rr, sy + Math.sin(ka) * rr); else c.lineTo(sx + Math.cos(ka) * rr, sy + Math.sin(ka) * rr);
      }
      c.closePath(); c.fill(); c.stroke();
    }
  }
  const top = feet - lift - r * 2 - 6;
  if (e.mode === 'windup') {
    c.fillStyle = ALERT;
    c.font = '900 18px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('!', x, top - 6);
  }
  if (!boss && e.hp < e.maxHp) {
    const w = 26;
    c.fillStyle = 'rgba(35,26,16,.55)';
    c.fillRect(x - w / 2, top, w, 4);
    c.fillStyle = ALERT;
    c.fillRect(x - w / 2, top, (w * e.hp) / e.maxHp, 4);
  }
  if (!boss && e.level > 1) {
    c.fillStyle = INK;
    c.font = '700 10px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(`Lv${e.level}`, x, feet + 12);
  }
}
