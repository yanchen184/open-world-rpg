import { STATION_NAME, STATION_REACH, TOWN_RADIUS, type Station, type Town } from '../game/town';
import { INK, PAPER } from './chunkArt';
import { term } from '../i18n';
import { drawPaintedStation } from './paintedArt';
import { art } from './artAssets';

const TAU = Math.PI * 2;
/** World size of one repeat of the painted road texture (src/art/road.webp). */
const ROAD_TILE = 160;
/** Width of the painted paths from the town centre to each station. */
const ROAD_WIDTH = 30;

let roadPattern: { img: HTMLImageElement; pattern: CanvasPattern } | null = null;

/** Repeating road pattern in world units, or null until road.webp has decoded. */
function roadFill(c: CanvasRenderingContext2D): CanvasPattern | null {
  const img = art('road');
  if (!img) return null;
  if (roadPattern?.img !== img) {
    const pattern = c.createPattern(img, 'repeat');
    if (!pattern) return null;
    pattern.setTransform(new DOMMatrix().scaleSelf(ROAD_TILE / img.width, ROAD_TILE / img.height));
    roadPattern = { img, pattern };
  }
  return roadPattern.pattern;
}

function drawPaths(c: CanvasRenderingContext2D, t: Town): void {
  const road = roadFill(c);
  c.lineCap = 'round';
  const passes: readonly [string | CanvasPattern, number][] = road
    ? [['rgba(110, 82, 48, 0.45)', ROAD_WIDTH + 6], [road, ROAD_WIDTH]]
    : [['rgba(150, 118, 70, 0.5)', 18]];
  for (const [style, width] of passes) {
    c.strokeStyle = style;
    c.lineWidth = width;
    for (const s of t.stations) {
      c.beginPath();
      c.moveTo(t.x, t.y);
      c.lineTo(s.x, s.y);
      c.stroke();
    }
  }
}

function ink(c: CanvasRenderingContext2D, w = 1.4): void {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

/** Packed-earth square, a low fence of posts on its edge and paths out to each station. */
export function drawTownGround(c: CanvasRenderingContext2D, t: Town): void {
  c.save();
  c.fillStyle = 'rgba(196, 168, 118, 0.28)';
  c.beginPath();
  c.arc(t.x, t.y, TOWN_RADIUS, 0, TAU);
  c.fill();
  drawPaths(c, t);
  const posts = 28;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * TAU;
    const px = t.x + Math.cos(a) * TOWN_RADIUS;
    const py = t.y + Math.sin(a) * TOWN_RADIUS;
    c.fillStyle = '#9a7a4e';
    c.fillRect(px - 2.5, py - 9, 5, 10);
    ink(c, 1);
    c.strokeRect(px - 2.5, py - 9, 5, 10);
  }
  c.restore();
}

/** Dashed ring showing how close the hero has to stand to use a station. */
export function drawStationReach(c: CanvasRenderingContext2D, s: Station, active: boolean): void {
  c.save();
  c.strokeStyle = active ? 'rgba(190, 40, 30, 0.6)' : 'rgba(35, 26, 16, 0.22)';
  c.lineWidth = active ? 2 : 1.2;
  c.setLineDash([6, 8]);
  c.beginPath();
  c.arc(s.x, s.y, STATION_REACH, 0, TAU);
  c.stroke();
  c.restore();
}

function drawSpring(c: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  c.fillStyle = '#8f8676';
  c.beginPath();
  c.ellipse(x, y, 30, 20, 0, 0, TAU);
  c.fill();
  ink(c, 1.6);
  c.stroke();
  c.fillStyle = '#6fa8c9';
  c.beginPath();
  c.ellipse(x, y, 22, 13, 0, 0, TAU);
  c.fill();
  ink(c, 1.2);
  c.stroke();
  const ripple = (time * 0.6) % 1;
  c.strokeStyle = `rgba(239, 230, 207, ${0.8 * (1 - ripple)})`;
  c.lineWidth = 1.4;
  c.beginPath();
  c.ellipse(x, y, 4 + ripple * 16, 2.5 + ripple * 9, 0, 0, TAU);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4;
    c.fillStyle = '#b9b2a4';
    c.beginPath();
    c.ellipse(x + Math.cos(a) * 30, y + Math.sin(a) * 20, 6, 4, a, 0, TAU);
    c.fill();
    ink(c, 1);
    c.stroke();
  }
}

function drawStall(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.fillStyle = '#8a6238';
  c.fillRect(x - 26, y - 14, 52, 18);
  ink(c, 1.5);
  c.strokeRect(x - 26, y - 14, 52, 18);
  for (const px of [x - 24, x + 20]) {
    c.fillStyle = '#6b4a28';
    c.fillRect(px, y - 44, 4, 32);
    ink(c, 1);
    c.strokeRect(px, y - 44, 4, 32);
  }
  const stripes = 5;
  for (let i = 0; i < stripes; i++) {
    c.fillStyle = i % 2 === 0 ? '#be281e' : PAPER;
    c.beginPath();
    c.moveTo(x - 32 + i * 12.8, y - 52);
    c.lineTo(x - 32 + (i + 1) * 12.8, y - 52);
    c.lineTo(x - 32 + (i + 1) * 12.8, y - 42);
    c.quadraticCurveTo(x - 32 + (i + 0.5) * 12.8, y - 36, x - 32 + i * 12.8, y - 42);
    c.closePath();
    c.fill();
  }
  ink(c, 1.5);
  c.strokeRect(x - 32, y - 52, 64, 10);
  const goods: readonly (readonly [number, string])[] = [[-16, '#d14a3a'], [-4, '#e2b93f'], [9, '#3f8f5a']];
  for (const [dx, color] of goods) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x + dx, y - 18, 4.5, 0, TAU);
    c.fill();
    ink(c, 1);
    c.stroke();
  }
}

function drawStone(c: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  c.fillStyle = 'rgba(35, 26, 16, 0.18)';
  c.beginPath();
  c.ellipse(x, y + 2, 20, 7, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#9c968a';
  c.beginPath();
  c.moveTo(x - 14, y);
  c.lineTo(x - 12, y - 40);
  c.quadraticCurveTo(x, y - 52, x + 12, y - 40);
  c.lineTo(x + 14, y);
  c.closePath();
  c.fill();
  ink(c, 1.6);
  c.stroke();
  const glow = 0.55 + 0.45 * Math.sin(time * 2.4);
  c.strokeStyle = `rgba(47, 93, 143, ${glow})`;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x, y - 38); c.lineTo(x, y - 12);
  c.moveTo(x - 6, y - 30); c.lineTo(x + 6, y - 22);
  c.moveTo(x + 6, y - 30); c.lineTo(x - 6, y - 22);
  c.stroke();
}

const LABEL_LIFT = { spring: 34, shop: 62, stone: 60 } as const;

export function drawStation(c: CanvasRenderingContext2D, s: Station, time: number): void {
  c.save();
  if (!drawPaintedStation(c, s)) {
    if (s.kind === 'spring') drawSpring(c, s.x, s.y, time);
    else if (s.kind === 'shop') drawStall(c, s.x, s.y);
    else drawStone(c, s.x, s.y, time);
  }
  const name = term(STATION_NAME[s.kind]);
  const ly = s.y - LABEL_LIFT[s.kind];
  c.font = '700 13px system-ui, sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 3;
  c.strokeStyle = PAPER;
  c.strokeText(name, s.x, ly);
  c.fillStyle = INK;
  c.fillText(name, s.x, ly);
  c.restore();
}
