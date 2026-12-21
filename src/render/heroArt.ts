import { HEROES, type HeroId, type SwingDef } from '../game/defs';
import { currentSwing } from '../game/player';
import type { Player } from '../game/state';
import { INK } from './chunkArt';
import { art } from './artAssets';
import { drawPaintedHero } from './paintedArt';

const TAU = Math.PI * 2;
const SKIN = '#f2cfa5';
const HURT = '#be281e';

export type HeroPose = 'idle' | 'walk' | 'attack' | 'dodge' | 'hurt' | 'down';

/** Which of the six poses the hero is in right now. */
export function heroPose(p: Player): HeroPose {
  if (p.mode === 'dead') return 'down';
  if (p.mode === 'dodge') return 'dodge';
  if (p.mode === 'attack') return 'attack';
  if (p.hurtFlash > 0) return 'hurt';
  return p.moving ? 'walk' : 'idle';
}

interface Look {
  readonly torso: number;
  readonly hair: string;
  readonly shirt: string;
  readonly trim: string;
}

const LOOKS: Readonly<Record<HeroId, Look>> = {
  baobo: { torso: 6.5, hair: '#2b2118', shirt: '#2f5d8f', trim: '#ff8a3d' },
  dada: { torso: 7.5, hair: '#6b4424', shirt: '#3f7a4f', trim: '#e8d36a' },
  jimmy: { torso: 6.5, hair: '#3a2340', shirt: '#6b3f8f', trim: '#7fe0d0' },
  xiaobai: { torso: 9.5, hair: '#2b2118', shirt: '#e9e4d8', trim: '#c9483a' },
};

function ink(c: CanvasRenderingContext2D, w = 2): void {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

function blob(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
  c.stroke();
}

/** Swing progress 0..1 up to the active frame, eased per hero so heavy hits wind up and snap. */
function swingProgress(p: Player, s: SwingDef): number {
  const t = Math.min(1, p.modeTime / Math.max(0.01, s.activeAt + 0.03));
  return p.hero === 'xiaobai' ? t * t * t : t;
}

/** World angle the weapon points at. */
function weaponAngle(p: Player, flip: number): number {
  const s = currentSwing(p);
  const rest = p.facing + flip * 1.05;
  if (!s) return p.mode === 'dodge' ? p.facing + flip * 2.2 : rest;
  if (s.kind !== 'arc') return s.kind === 'trap' ? p.facing - flip * 0.9 : p.facing;
  const t = swingProgress(p, s);
  if (s.arc >= TAU - 0.01) {
    // Ground slam: raise overhead, then bring it down in front.
    return p.facing - flip * (2.6 - 2.6 * t);
  }
  const dir = p.comboStep % 2 === 0 ? 1 : -1;
  const wind = p.hero === 'xiaobai' ? 0.6 : 0.15;
  return p.facing - (dir * (s.arc / 2 + wind)) + dir * (s.arc + wind) * t;
}

function drawWeapon(c: CanvasRenderingContext2D, hero: HeroId, x: number, y: number, a: number, recoil: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.translate(-recoil, 0);
  ink(c, 1.8);
  if (hero === 'baobo') {
    for (const off of [-3, 3]) {
      c.fillStyle = '#d9dee3';
      c.beginPath(); c.moveTo(4, off - 1.6); c.lineTo(17, off); c.lineTo(4, off + 1.6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#5a3a22';
      c.fillRect(0, off - 1.4, 4.5, 2.8); c.strokeRect(0, off - 1.4, 4.5, 2.8);
    }
  } else if (hero === 'dada') {
    c.fillStyle = '#dfe4e8';
    c.beginPath(); c.moveTo(5, -2.2); c.lineTo(22, -1.4); c.lineTo(25, 0); c.lineTo(22, 1.4); c.lineTo(5, 2.2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e8d36a';
    c.fillRect(3, -4.5, 2.5, 9); c.strokeRect(3, -4.5, 2.5, 9);
    c.fillStyle = '#5a3a22';
    c.fillRect(-2, -1.5, 5, 3); c.strokeRect(-2, -1.5, 5, 3);
  } else if (hero === 'jimmy') {
    c.fillStyle = '#7a5230';
    c.fillRect(-2, -2, 18, 4); c.strokeRect(-2, -2, 18, 4);
    c.strokeStyle = '#3b2a1a';
    c.lineWidth = 2.4;
    c.beginPath(); c.arc(9, 0, 9, -1.2, 1.2); c.stroke();
    c.strokeStyle = '#efe6cf';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(12.3, -8.4); c.lineTo(4 - recoil * 0.6, 0); c.lineTo(12.3, 8.4); c.stroke();
    c.fillStyle = '#7fe0d0';
    c.beginPath(); c.arc(16, 0, 1.8, 0, TAU); c.fill();
  } else {
    c.fillStyle = '#9a6a3e';
    c.fillRect(-2, -1.8, 24, 3.6); c.strokeRect(-2, -1.8, 24, 3.6);
    c.fillStyle = '#c8a06a';
    c.beginPath(); c.roundRect(19, -7, 11, 14, 2.5); c.fill(); c.stroke();
    c.fillStyle = '#c9483a';
    c.fillRect(19, -7, 2.5, 14);
  }
  c.restore();
}

function drawShield(c: CanvasRenderingContext2D, x: number, y: number, raised: boolean): void {
  ink(c, 2);
  c.fillStyle = '#9a6a3e';
  c.beginPath(); c.arc(x, y, raised ? 8.5 : 7.5, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = '#e8d36a';
  c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, raised ? 6 : 5, 0, TAU); c.stroke();
  c.fillStyle = '#e8d36a';
  c.beginPath(); c.arc(x, y, 1.8, 0, TAU); c.fill();
}

/** Head with each hero's hair / headwear. Local coords, facing +x. */
function drawHead(c: CanvasRenderingContext2D, hero: HeroId, look: Look, hy: number, hurt: boolean, down: boolean, time: number): void {
  ink(c, 2);
  if (hero === 'jimmy') {
    // Hood behind and around the face.
    c.fillStyle = look.shirt;
    c.beginPath(); c.ellipse(-1.5, hy - 1, 11.5, 11, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-10, hy - 2); c.quadraticCurveTo(-18, hy + 4, -14, hy + 8); c.lineTo(-8, hy + 4); c.closePath(); c.fill(); c.stroke();
  }
  blob(c, 0, hy, 9.5, 9, hurt ? '#f0a090' : SKIN);
  if (hero === 'baobo') {
    c.fillStyle = look.hair;
    c.beginPath();
    c.moveTo(-9.5, hy - 1);
    for (let i = 0; i <= 5; i++) {
      const a = Math.PI + (i / 5) * Math.PI;
      c.lineTo(Math.cos(a) * 11.5, hy - 2 + Math.sin(a) * 11);
      c.lineTo(Math.cos(a + 0.3) * 8, hy - 2 + Math.sin(a + 0.3) * 8);
    }
    c.closePath(); c.fill(); c.stroke();
    // Headband with tails that flutter behind.
    c.fillStyle = look.trim;
    c.fillRect(-9.6, hy - 4.5, 19.2, 3.2); c.strokeRect(-9.6, hy - 4.5, 19.2, 3.2);
    const flap = Math.sin(time * 12) * 2;
    c.beginPath(); c.moveTo(-9, hy - 3); c.lineTo(-17, hy - 6 + flap); c.lineTo(-16, hy - 1 + flap); c.closePath(); c.fill(); c.stroke();
  } else if (hero === 'dada') {
    c.fillStyle = look.hair;
    c.beginPath(); c.ellipse(-1, hy - 3, 10, 6.5, 0, Math.PI, TAU); c.fill(); c.stroke();
    c.fillStyle = look.shirt;
    c.beginPath(); c.moveTo(-10.5, hy - 4); c.quadraticCurveTo(0, hy - 18, 10.5, hy - 4); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = look.trim;
    c.beginPath(); c.moveTo(-2, hy - 13); c.lineTo(-9, hy - 19); c.lineTo(-3, hy - 10); c.closePath(); c.fill(); c.stroke();
  } else if (hero === 'jimmy') {
    c.fillStyle = look.hair;
    c.beginPath(); c.ellipse(1, hy - 6, 8, 3.5, 0, Math.PI, TAU); c.fill();
    // Goggles on the forehead.
    c.fillStyle = look.trim;
    for (const gx of [1.5, 6.5]) { c.beginPath(); c.arc(gx, hy - 5, 2.6, 0, TAU); c.fill(); c.stroke(); }
  } else {
    c.fillStyle = look.hair;
    c.beginPath(); c.ellipse(0, hy - 3, 10, 7, 0, Math.PI, TAU); c.fill(); c.stroke();
    c.fillStyle = look.trim;
    c.beginPath(); c.moveTo(-10, hy - 3); c.quadraticCurveTo(0, hy - 12, 10, hy - 3); c.lineTo(10, hy - 1); c.lineTo(-10, hy - 1); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-9, hy - 2); c.lineTo(-15, hy + 1); c.lineTo(-12, hy + 4); c.closePath(); c.fill(); c.stroke();
  }
  // Face: eyes toward +x.
  c.fillStyle = INK;
  if (down) {
    c.lineWidth = 1.5;
    for (const ex of [3, 7]) {
      c.beginPath(); c.moveTo(ex - 1.6, hy - 1.6); c.lineTo(ex + 1.6, hy + 1.6); c.moveTo(ex + 1.6, hy - 1.6); c.lineTo(ex - 1.6, hy + 1.6); c.stroke();
    }
  } else if (hurt) {
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(1.5, hy - 1.5); c.lineTo(4, hy); c.lineTo(1.5, hy + 1.5); c.moveTo(8.5, hy - 1.5); c.lineTo(6, hy); c.lineTo(8.5, hy + 1.5); c.stroke();
  } else {
    for (const ex of [3, 7.5]) { c.beginPath(); c.ellipse(ex, hy, 1.3, 2, 0, 0, TAU); c.fill(); }
  }
  c.fillStyle = 'rgba(214,96,80,.45)';
  c.beginPath(); c.arc(2, hy + 3.5, 1.8, 0, TAU); c.fill();
}

function drawBody(c: CanvasRenderingContext2D, p: Player, pose: HeroPose, time: number): void {
  const look = LOOKS[p.hero];
  const hurt = pose === 'hurt' || p.hurtFlash > 0;
  const shirt = hurt && Math.floor(time * 20) % 2 === 0 ? HURT : look.shirt;
  const walk = pose === 'walk' ? Math.sin(p.stride / 7) : 0;
  const breathe = pose === 'idle' ? Math.sin(time * 3.2) * 0.6 : 0;
  const tw = look.torso;
  ink(c, 2);
  // Legs.
  c.fillStyle = '#4a3a2c';
  for (const [side, phase] of [[-1, walk], [1, -walk]] as const) {
    const lx = side * (tw * 0.45) + phase * 3.5;
    const lift = Math.max(0, phase) * 2.5;
    c.beginPath(); c.roundRect(lx - 2.6, -8 - lift, 5.2, 8, 2); c.fill(); c.stroke();
  }
  // Torso.
  c.fillStyle = shirt;
  c.beginPath(); c.roundRect(-tw, -21 + breathe, tw * 2, 15 - breathe, 5); c.fill(); c.stroke();
  c.fillStyle = look.trim;
  if (p.hero === 'baobo') {
    c.beginPath(); c.moveTo(-tw, -19 + breathe); c.lineTo(tw, -19 + breathe); c.lineTo(tw - 1, -15); c.lineTo(-tw - 5, -13 - walk * 2); c.closePath(); c.fill(); c.stroke();
  } else if (p.hero === 'dada') {
    c.fillRect(-tw + 1, -10, tw * 2 - 2, 2.6);
  } else if (p.hero === 'jimmy') {
    c.fillStyle = look.shirt;
    c.beginPath(); c.moveTo(-tw, -19); c.lineTo(-tw - 5, -5 + walk); c.lineTo(-tw + 2, -6); c.closePath(); c.fill(); c.stroke();
  } else {
    c.fillStyle = '#c9b9a0';
    c.fillRect(-tw + 1.5, -11, tw * 2 - 3, 2.5);
  }
  drawHead(c, p.hero, look, -29 + breathe * 0.6, hurt, pose === 'down', time);
}

/** Draws a hero as a small cartoon figure at its world position. */
export function drawHero(c: CanvasRenderingContext2D, p: Player, time: number): void {
  const pose = heroPose(p);
  const flip = Math.cos(p.facing) >= 0 ? 1 : -1;
  const feetY = p.y + 9;
  const blink = p.iframes > 0 && pose !== 'dodge' && pose !== 'down' && Math.floor(time * 16) % 2 === 0;
  c.save();
  c.globalAlpha = blink ? 0.5 : 1;
  c.fillStyle = 'rgba(35,26,16,.2)';
  c.beginPath(); c.ellipse(p.x, feetY, 13, 4.5, 0, 0, TAU); c.fill();

  const s = currentSwing(p);
  const handX = p.x + Math.cos(p.facing) * 5;
  const handY = feetY - 14 + Math.sin(p.facing) * 4;
  const aim = weaponAngle(p, flip);
  const recoil = s && s.kind === 'shot' && p.modeTime > s.activeAt ? Math.max(0, 4 - (p.modeTime - s.activeAt) * 30) : 0;
  // Weapon behind the body when pointing up the screen.
  const behind = Math.sin(aim) < -0.25;
  // A painted sheet carries its own weapon and shield.
  const painted = art(`hero-${p.hero}`) !== null;
  if (!painted && behind && pose !== 'down') drawWeapon(c, p.hero, handX, handY, aim, recoil);

  c.save();
  c.translate(p.x, feetY);
  if (pose === 'dodge') {
    const t = Math.min(1, p.modeTime / Math.max(0.01, HEROES[p.hero].dodge.duration));
    c.translate(0, -14);
    c.rotate(flip * t * TAU);
    c.scale(1, 0.82);
    c.translate(0, 14);
  } else if (pose === 'down') {
    c.rotate(-flip * Math.PI / 2);
    c.translate(0, 4);
  } else if (pose === 'hurt') {
    c.translate(-flip * 2.5, 0);
    c.rotate(-flip * 0.22);
  } else if (pose === 'attack' && s) {
    const lean = s.kind === 'arc' ? 0.12 : -0.08;
    c.rotate(flip * lean * Math.min(1, p.modeTime / Math.max(0.01, s.activeAt)));
  }
  if (!painted || !drawPaintedHero(c, p, pose, time)) {
    c.scale(flip, 1);
    drawBody(c, p, pose, time);
  }
  c.restore();

  if (!painted && p.hero === 'dada' && pose !== 'down') {
    const raised = pose === 'idle' || pose === 'walk';
    const sa = p.facing - flip * 0.5;
    drawShield(c, p.x + Math.cos(sa) * 9, feetY - 13 + Math.sin(sa) * 5, raised);
  }
  if (!painted && !behind && pose !== 'down') drawWeapon(c, p.hero, handX, handY, aim, recoil);

  if (pose === 'dodge') {
    ink(c, 1.5);
    c.globalAlpha = 0.5;
    for (const off of [-6, 0, 6]) {
      const bx = p.x - Math.cos(p.dodgeAngle) * 18 - Math.sin(p.dodgeAngle) * off;
      const by = feetY - 12 - Math.sin(p.dodgeAngle) * 18 + Math.cos(p.dodgeAngle) * off;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - Math.cos(p.dodgeAngle) * 10, by - Math.sin(p.dodgeAngle) * 10); c.stroke();
    }
  }
  c.restore();
  if (s && s.kind === 'arc') drawTrail(c, p, s);
}

/** Ink arc showing where the swing reaches. */
function drawTrail(c: CanvasRenderingContext2D, p: Player, s: SwingDef): void {
  const fade = 1 - Math.max(0, (p.modeTime - s.activeAt) / Math.max(0.01, s.duration - s.activeAt));
  if (p.modeTime < s.activeAt * 0.6 || fade <= 0) return;
  const heavy = p.comboStep === HEROES[p.hero].combo.length - 1;
  c.save();
  c.globalAlpha = fade;
  c.strokeStyle = heavy ? HURT : INK;
  c.lineCap = 'round';
  if (s.arc >= TAU - 0.01) {
    const grow = Math.min(1, (p.modeTime - s.activeAt * 0.6) / 0.15);
    c.lineWidth = 5;
    c.beginPath(); c.ellipse(p.x, p.y + 6, s.reach * grow, s.reach * grow * 0.8, 0, 0, TAU); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.ellipse(p.x, p.y + 6, s.reach * grow * 0.7, s.reach * grow * 0.56, 0, 0, TAU); c.stroke();
  } else {
    const t = swingProgress(p, s);
    const dir = p.comboStep % 2 === 0 ? 1 : -1;
    const start = p.facing - (dir * s.arc) / 2;
    const end = start + dir * s.arc * t;
    c.lineWidth = heavy ? 7 : 5;
    c.beginPath(); c.arc(p.x, p.y, s.reach - 6, Math.min(start, end), Math.max(start, end)); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.arc(p.x, p.y, s.reach - 16, Math.min(start, end), Math.max(start, end)); c.stroke();
  }
  c.restore();
}
