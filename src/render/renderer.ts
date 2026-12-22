import { clamp } from '../core/math';
import { bossOfBiome } from '../game/boss';
import { ENEMIES } from '../game/defs';
import type { Game } from '../game/game';
import type { Enemy } from '../game/state';
import type { Shape } from '../game/shapes';
import { CHUNK_SIZE } from '../world/terrain';
import { chunkOf } from '../world/world';
import { drawLair } from './bossArt';
import { INK, PAPER, paintChunk } from './chunkArt';
import type { Fx } from './fx';
import { drawBolt, drawEnemy, drawPlayer, drawProp, drawTrap } from './sprites';
import { drawLabel, drawStation, drawStationReach, drawTownGround, stationLabel } from './townArt';
import { characterBox, placeLabels, type Box } from './labels';
import { stationNear, TOWN_RADIUS } from '../game/town';
import { term } from '../i18n';

/** Radius of the stone ring drawn around each boss lair. */
const LAIR_RING = 170;

/** Height of the hero's name tag above the feet, clear of the tallest hat. */
const NAME_LIFT = 48;

/** New chunk paintings allowed per frame, so walking into new land never stalls a frame for long. */
const PAINTS_PER_FRAME = 2;
const MAX_DPR = 2;
const RED = '#be281e';

function hatchPattern(c: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 12;
  tile.height = 12;
  const t = tile.getContext('2d');
  if (!t) return null;
  t.strokeStyle = 'rgba(190,40,30,.7)';
  t.lineWidth = 2;
  t.beginPath();
  t.moveTo(-3, 15); t.lineTo(15, -3);
  t.moveTo(-3, 3); t.lineTo(3, -3);
  t.moveTo(9, 15); t.lineTo(15, 9);
  t.stroke();
  return c.createPattern(tile, 'repeat');
}

function shapePath(c: CanvasRenderingContext2D, s: Shape, scale: number): void {
  c.beginPath();
  if (s.kind === 'circle') {
    c.arc(s.x, s.y, s.r * scale, 0, Math.PI * 2);
  } else if (s.kind === 'sector') {
    c.moveTo(s.x, s.y);
    c.arc(s.x, s.y, s.r * scale, s.angle - s.arc / 2, s.angle + s.arc / 2);
    c.closePath();
  } else {
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    const w = s.width / 2;
    const l = s.length * scale;
    c.moveTo(s.x - sin * w, s.y + cos * w);
    c.lineTo(s.x + cos * l - sin * w, s.y + sin * l + cos * w);
    c.lineTo(s.x + cos * l + sin * w, s.y + sin * l - cos * w);
    c.lineTo(s.x + sin * w, s.y - cos * w);
    c.closePath();
  }
}

export class Renderer {
  private readonly c: CanvasRenderingContext2D;
  private readonly chunks = new Map<string, HTMLCanvasElement>();
  /** World boxes of the station labels and characters drawn last frame, for layout checks. */
  lastLabels: { readonly labels: readonly Box[]; readonly characters: readonly Box[] } = { labels: [], characters: [] };
  private readonly hatch: CanvasPattern | null;
  private camX = 0;
  private camY = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  zoom = 1;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly seed: number) {
    const c = canvas.getContext('2d', { alpha: false });
    if (!c) throw new Error('Canvas 2D is not available');
    this.c = c;
    this.hatch = hatchPattern(c);
    this.resize();
  }

  resize(): void {
    this.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.zoom = clamp(Math.min(this.width, this.height) / 440, 0.85, 1.6);
  }

  snapCamera(x: number, y: number): void {
    this.camX = x;
    this.camY = y;
  }

  /** Screen (CSS px) to world coordinates. */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: this.camX + (sx - this.width / 2) / this.zoom, y: this.camY + (sy - this.height / 2) / this.zoom };
  }

  /** World to screen (CSS px). */
  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.camX) * this.zoom + this.width / 2, y: (y - this.camY) * this.zoom + this.height / 2 };
  }

  draw(game: Game, fx: Fx, dt: number, time: number): void {
    const c = this.c;
    const p = game.player;
    const follow = 1 - Math.exp(-dt * 9);
    this.camX += (p.x - this.camX) * follow;
    this.camY += (p.y - this.camY) * follow;
    const sh = game.shake;
    const shakeX = sh > 0 ? (Math.random() - 0.5) * sh * 2 : 0;
    const shakeY = sh > 0 ? (Math.random() - 0.5) * sh * 2 : 0;

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = PAPER;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const scale = this.zoom * this.dpr;
    c.setTransform(scale, 0, 0, scale, this.width * this.dpr / 2 - (this.camX + shakeX) * scale, this.height * this.dpr / 2 - (this.camY + shakeY) * scale);

    const halfW = this.width / 2 / this.zoom + 40;
    const halfH = this.height / 2 / this.zoom + 40;
    const view = { x0: this.camX - halfW, y0: this.camY - halfH, x1: this.camX + halfW, y1: this.camY + halfH };
    this.drawGround(view);
    for (const l of game.lairs) {
      if (l.x + LAIR_RING < view.x0 || l.x - LAIR_RING > view.x1 || l.y + LAIR_RING < view.y0 || l.y - LAIR_RING > view.y1) continue;
      const boss = bossOfBiome(l.biome);
      drawLair(c, l.x, l.y, LAIR_RING, boss !== undefined && game.defeatedBosses.has(boss));
    }
    const town = game.town;
    const townVisible = !(town.x + TOWN_RADIUS < view.x0 || town.x - TOWN_RADIUS > view.x1 || town.y + TOWN_RADIUS < view.y0 || town.y - TOWN_RADIUS > view.y1);
    if (townVisible) {
      drawTownGround(c, town);
      const near = p.mode === 'dead' ? null : stationNear(town, p.x, p.y);
      for (const s of town.stations) drawStationReach(c, s, s === near);
    }
    this.drawTelegraphs(game.enemies);
    for (const t of game.traps) drawTrap(c, t, time);

    const props = game.world.propsNear(this.camX, this.camY, Math.max(halfW, halfH) + 24)
      .filter((pr) => pr.x > view.x0 && pr.x < view.x1 && pr.y > view.y0 && pr.y < view.y1);
    const flat = props.filter((pr) => pr.kind === 'campfire');
    for (const pr of flat) drawProp(c, pr, game.litCampfires.has(pr.id), time);

    const drawables: { y: number; draw: () => void }[] = [];
    const characters: Box[] = [];
    for (const pr of props) if (pr.kind !== 'campfire') drawables.push({ y: pr.y, draw: () => drawProp(c, pr, false, time) });
    for (const e of game.enemies) {
      const m = Math.max(ENEMIES[e.kind].radius * 3, 120);
      if (e.x + m < view.x0 || e.x - m > view.x1 || e.y + m < view.y0 || e.y - m > view.y1) continue;
      drawables.push({ y: e.y, draw: () => drawEnemy(c, e, p, time) });
      characters.push(characterBox(e.x, e.y, ENEMIES[e.kind].radius));
    }
    if (townVisible) for (const s of town.stations) drawables.push({ y: s.y, draw: () => drawStation(c, s, time) });
    drawables.push({ y: p.y, draw: () => drawPlayer(c, p, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    for (const b of game.bolts) drawBolt(c, b);
    characters.push(characterBox(p.x, p.y, 0));
    if (!__CRAZYGAMES__ && p.mode !== 'dead') {
      c.font = '700 12px system-ui, sans-serif';
      const half = c.measureText(term(p.name)).width / 2 + 3;
      characters.push({ x0: p.x - half, y0: p.y - NAME_LIFT - 14, x1: p.x + half, y1: p.y - NAME_LIFT + 3 });
    }
    const labels = townVisible ? placeLabels(town.stations.map((s) => stationLabel(c, s)), characters) : [];
    for (const l of labels) drawLabel(c, l);
    this.lastLabels = { labels: labels.map((l) => l.box), characters };

    // The CrazyGames HUD already shows the hero's name, so the build leaves the world free for station labels and damage numbers.
    if (!__CRAZYGAMES__ && p.mode !== 'dead') {
      c.font = '700 12px system-ui, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = PAPER;
      c.strokeText(term(p.name), p.x, p.y - NAME_LIFT);
      c.fillStyle = INK;
      c.fillText(term(p.name), p.x, p.y - NAME_LIFT);
    }
    fx.draw(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    fx.drawScreen(c, this.canvas.width, this.canvas.height);
  }

  private drawGround(view: { x0: number; y0: number; x1: number; y1: number }): void {
    let painted = 0;
    const cx0 = chunkOf(view.x0);
    const cx1 = chunkOf(view.x1);
    const cy0 = chunkOf(view.y0);
    const cy1 = chunkOf(view.y1);
    const wanted = new Set<string>();
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cy}`;
        wanted.add(key);
        let art = this.chunks.get(key);
        if (!art && painted < PAINTS_PER_FRAME) {
          art = paintChunk(cx, cy, this.seed);
          this.chunks.set(key, art);
          painted++;
        }
        // Overdraw by a pixel so seams never show at fractional zoom.
        if (art) this.c.drawImage(art, cx * CHUNK_SIZE - 0.5, cy * CHUNK_SIZE - 0.5, CHUNK_SIZE + 1, CHUNK_SIZE + 1);
      }
    }
    if (this.chunks.size > 40) {
      for (const key of this.chunks.keys()) if (!wanted.has(key) && this.chunks.size > 30) this.chunks.delete(key);
    }
  }

  private drawTelegraphs(enemies: readonly Enemy[]): void {
    for (const e of enemies) {
      const progress = e.mode === 'windup' ? clamp(e.modeTime / e.hold, 0, 1) : 1;
      if (e.telegraph) this.drawTelegraph(e, e.telegraph, progress);
      for (const s of e.extra) this.drawTelegraph(e, s, progress);
    }
  }

  private drawTelegraph(e: Enemy, s: Shape, progress: number): void {
    const c = this.c;
    c.globalAlpha = 0.55 + progress * 0.35;
    shapePath(c, s, 1);
    if (this.hatch) {
      c.fillStyle = this.hatch;
      c.fill();
    }
    c.globalAlpha = 1;
    c.setLineDash(e.mode === 'windup' ? [8, 6] : []);
    c.strokeStyle = RED;
    c.lineWidth = 2.5;
    c.stroke();
    c.setLineDash([]);
    // The solid fill grows to the edge: when it is full, the attack lands.
    c.fillStyle = e.mode === 'act' ? 'rgba(190,40,30,.45)' : 'rgba(190,40,30,.22)';
    shapePath(c, s, s.kind === 'lane' ? Math.max(0.02, progress) : Math.max(0.05, progress));
    c.fill();
  }
}
