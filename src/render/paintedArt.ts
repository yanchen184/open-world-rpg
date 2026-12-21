import { isBoss } from '../game/boss';
import { ENEMIES } from '../game/defs';
import type { Enemy, Player } from '../game/state';
import type { Station } from '../game/town';
import type { PropKind } from '../world/terrain';
import { art } from './artAssets';
import type { HeroPose } from './heroArt';

/**
 * Sheet layout written by tools/art/cut_sheets.py:
 * every cell is square, the figure's feet sit on the cell's bottom edge minus FOOT_PAD of the cell height, centred.
 */
const FOOT_PAD = 0.04;
/** Hero sheets: rows down, left, right, up; columns idle, step A, step B, attack. */
const HERO_ROWS = { down: 0, left: 1, right: 2, up: 3 } as const;
const HERO_COLS = 4;
/** World size of one hero cell. */
const HERO_CELL = 66;
/** Monster sheets: columns idle, attack; drawn facing right. */
const MONSTER_COLS = 2;
/** World size of one monster cell as a multiple of the monster's collision radius. */
const MONSTER_CELL = 3.6;
const BOSS_CELL = 3.1;
/** Props sheet: tree, pine, cactus, rock. */
const PROP_ORDER: readonly PropKind[] = ['tree', 'pine', 'cactus', 'rock'];
const PROP_CELL: Readonly<Partial<Record<PropKind, number>>> = { tree: 62, pine: 60, cactus: 46, rock: 34 };
/** Town sheet: spring, shop with its trader, save stone. */
const STATION_ORDER = ['spring', 'shop', 'stone'] as const;
const STATION_CELL = { spring: 96, shop: 118, stone: 92 } as const;

let scratch: HTMLCanvasElement | null = null;

/** Draws one sheet cell with its feet at (x, feetY); `white` 0..1 blends the figure toward white for hit flashes. */
function cell(c: CanvasRenderingContext2D, img: HTMLImageElement, col: number, row: number, cols: number, rows: number, x: number, feetY: number, size: number, flip: boolean, white: number): void {
  const sw = img.width / cols;
  const sh = img.height / rows;
  const top = feetY - size * (1 - FOOT_PAD);
  c.save();
  c.translate(x, 0);
  if (flip) c.scale(-1, 1);
  if (white > 0) {
    scratch ??= document.createElement('canvas');
    if (scratch.width !== sw || scratch.height !== sh) {
      scratch.width = sw;
      scratch.height = sh;
    }
    const s = scratch.getContext('2d')!;
    s.globalCompositeOperation = 'copy';
    s.drawImage(img, col * sw, row * sh, sw, sh, 0, 0, sw, sh);
    s.globalCompositeOperation = 'source-atop';
    s.fillStyle = `rgba(255,255,255,${white})`;
    s.fillRect(0, 0, sw, sh);
    c.drawImage(scratch, -size / 2, top, size, size);
  } else {
    c.drawImage(img, col * sw, row * sh, sw, sh, -size / 2, top, size, size);
  }
  c.restore();
}

function heroRow(facing: number): number {
  const cx = Math.cos(facing);
  const sy = Math.sin(facing);
  if (Math.abs(cx) > Math.abs(sy) * 1.1) return cx > 0 ? HERO_ROWS.right : HERO_ROWS.left;
  return sy > 0 ? HERO_ROWS.down : HERO_ROWS.up;
}

/** Painted hero body at the current transform origin (feet); false when the sheet is not loaded. */
export function drawPaintedHero(c: CanvasRenderingContext2D, p: Player, pose: HeroPose, time: number): boolean {
  const img = art(`hero-${p.hero}`);
  if (!img) return false;
  let col = 0;
  if (pose === 'walk') col = Math.floor(p.stride / 22) % 2 === 0 ? 1 : 2;
  else if (pose === 'attack' || pose === 'dodge') col = 3;
  const bob = pose === 'idle' ? Math.sin(time * 3.2) * 0.8 : 0;
  const white = pose === 'hurt' && Math.floor(time * 20) % 2 === 0 ? 0.85 : 0;
  cell(c, img, col, heroRow(p.facing), HERO_COLS, 4, 0, bob, HERO_CELL, false, white);
  return true;
}

/** Painted monster or boss body drawn at the current transform origin (feet); false when not loaded. */
export function drawPaintedMonster(c: CanvasRenderingContext2D, e: Enemy, angry: boolean, flash: boolean, time: number): boolean {
  const img = art(`mon-${e.kind}`);
  if (!img) return false;
  const boss = isBoss(e.kind);
  const size = ENEMIES[e.kind].radius * (boss ? BOSS_CELL : MONSTER_CELL);
  const breathe = angry ? 0 : Math.sin(time * 4 + e.id) * 0.025;
  c.save();
  c.scale(1 - breathe, 1 + breathe);
  cell(c, img, angry ? 1 : 0, 0, MONSTER_COLS, 1, 0, 0, size, false, flash ? (boss ? 0.5 : 0.9) : 0);
  c.restore();
  return true;
}

/** Painted tree, pine, cactus or rock; false when not loaded or the kind has no painting. */
export function drawPaintedProp(c: CanvasRenderingContext2D, kind: PropKind, x: number, y: number): boolean {
  const img = art('props');
  const i = PROP_ORDER.indexOf(kind);
  const size = PROP_CELL[kind];
  if (!img || i < 0 || size === undefined) return false;
  c.fillStyle = 'rgba(35,26,16,.2)';
  c.beginPath();
  c.ellipse(x, y + 8, size * 0.26, size * 0.09, 0, 0, Math.PI * 2);
  c.fill();
  cell(c, img, i, 0, PROP_ORDER.length, 1, x, y + 9, size, false, 0);
  return true;
}

/** Painted town station; false when not loaded. */
export function drawPaintedStation(c: CanvasRenderingContext2D, s: Station): boolean {
  const img = art('town');
  if (!img) return false;
  const size = STATION_CELL[s.kind];
  cell(c, img, STATION_ORDER.indexOf(s.kind), 0, STATION_ORDER.length, 1, s.x, s.y + size * 0.3, size, false, 0);
  return true;
}
