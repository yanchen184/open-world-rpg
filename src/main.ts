import { Sound } from './audio';
import { seedFromString } from './core/rng';
import { HERO_ORDER, HEROES, type HeroId } from './game/defs';
import { Game } from './game/game';
import { createPlayer } from './game/player';
import { circleHitsShape } from './game/shapes';
import type { GameEvent } from './game/state';
import { Hud } from './hud';
import { InputController } from './input/input';
import { Lobby, type LobbyUser } from './lobby/lobby';
import { Fx } from './render/fx';
import { Renderer } from './render/renderer';
import { drawPlayer } from './render/sprites';
import { BIOME_NAME } from './world/terrain';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const SEED_WORDS = ['青嵐', '赤砂', '霜脊', '紙鳶', '墨線', '野徑', '遠帆', '石鐘', '雲杉', '潮汐'];
const MUTE_KEY = 'owr.muted';
const MAX_FRAME = 0.1;

const canvas = $<HTMLCanvasElement>('game');
const titleEl = $('title');
const pauseEl = $('pause');
const touchEl = $('touch');
const stickBase = $('stick-base');
const stickKnob = $('stick-knob');
const seedInput = $<HTMLInputElement>('seed-input');
const heroNote = $('hero-note');
const startBtn = $<HTMLButtonElement>('btn-start');
const lobbyStatus = $('lobby-status');
const loginBtn = $<HTMLButtonElement>('btn-login');
const logoutBtn = $<HTMLButtonElement>('btn-logout');
const muteBtn = $<HTMLButtonElement>('btn-mute');

const hud = new Hud();
const sound = new Sound();
const input = new InputController(canvas, $('btn-attack'), $('btn-dodge'));
let fx = new Fx();

let selectedHero: HeroId = 'baobo';
let lobby: Lobby | null = null;
let lobbyUser: LobbyUser | null = null;
let verifiedUser: LobbyUser | null = null;
let displayName = '';

let game = new Game(seedFromText(initialSeedText()), selectedHero);
let renderer = new Renderer(canvas, game.seed);
renderer.snapCamera(game.player.x, game.player.y);
let running = false;
let paused = false;

/** Numeric text is used as-is so a seed can be shared exactly; any other text is hashed. */
function seedFromText(text: string): number {
  const trimmed = text.trim();
  return /^\d{1,10}$/.test(trimmed) ? Number(trimmed) >>> 0 : seedFromString(trimmed);
}

function randomSeedText(): string {
  const word = SEED_WORDS[Math.floor(Math.random() * SEED_WORDS.length)];
  return `${word}${Math.floor(Math.random() * 1000)}`;
}

function initialSeedText(): string {
  const fromUrl = new URLSearchParams(location.search).get('seed');
  const text = fromUrl && fromUrl.trim() ? fromUrl.trim().slice(0, 24) : randomSeedText();
  seedInput.value = text;
  return text;
}

function buildHeroCards(): void {
  const host = $('heroes');
  for (const id of HERO_ORDER) {
    const def = HEROES[id];
    const card = document.createElement('button');
    card.className = `hero${def.playable ? '' : ' locked'}${id === selectedHero ? ' selected' : ''}`;
    card.dataset.hero = id;
    const art = document.createElement('canvas');
    art.width = 112;
    art.height = 112;
    const c = art.getContext('2d');
    if (c) {
      const p = createPlayer(id, def.name, 0, 0);
      p.facing = Math.PI / 2;
      c.setTransform(3.2, 0, 0, 3.2, 56, 52);
      drawPlayer(c, p, 0);
    }
    card.append(art);
    const name = document.createElement('span');
    name.className = 'hn';
    name.textContent = def.name;
    const role = document.createElement('span');
    role.className = 'hr';
    role.textContent = def.role;
    card.append(name, role);
    if (!def.playable) {
      const lock = document.createElement('span');
      lock.className = 'lock';
      lock.textContent = '第二回合開放';
      card.append(lock);
    }
    card.addEventListener('click', () => pickHero(id));
    host.append(card);
  }
  heroNote.textContent = HEROES[selectedHero].blurb;
}

function pickHero(id: HeroId): void {
  const def = HEROES[id];
  if (!def.playable) {
    heroNote.textContent = `${def.name}（${def.role}）第二回合開放，這次先由${HEROES[selectedHero].name}出發。`;
    return;
  }
  selectedHero = id;
  for (const el of document.querySelectorAll<HTMLElement>('.hero')) el.classList.toggle('selected', el.dataset.hero === id);
  heroNote.textContent = def.blurb;
}

function showLobbyState(): void {
  loginBtn.hidden = !lobby || lobbyUser !== null;
  logoutBtn.hidden = lobbyUser === null;
  if (!lobby) lobbyStatus.textContent = '大廳未連線・以訪客遊玩';
  else if (lobbyUser) lobbyStatus.textContent = `大廳帳號：${lobbyUser.name}`;
  else lobbyStatus.textContent = '未登入・以訪客遊玩';
}

async function connectLobby(): Promise<void> {
  try {
    lobby = await Lobby.connect();
    lobbyUser = await lobby.user();
  } catch {
    lobby = null;
    lobbyUser = null;
  }
  showLobbyState();
}

async function startGame(): Promise<void> {
  sound.unlock();
  startBtn.disabled = true;
  let notice = '';
  if (lobby && lobbyUser && !verifiedUser) {
    startBtn.textContent = '驗證中…';
    try {
      verifiedUser = await lobby.signIn();
    } catch (error) {
      notice = `大廳驗證失敗，以訪客遊玩（${error instanceof Error ? error.message : '未知錯誤'}）`;
    }
  }
  startBtn.disabled = false;
  startBtn.textContent = '出發';
  const seedText = seedInput.value.trim() || randomSeedText();
  seedInput.value = seedText;
  const url = new URL(location.href);
  url.searchParams.set('seed', seedText);
  history.replaceState(null, '', url);
  game = new Game(seedFromText(seedText), selectedHero);
  renderer = new Renderer(canvas, game.seed);
  renderer.snapCamera(game.player.x, game.player.y);
  fx = new Fx();
  displayName = verifiedUser ? verifiedUser.name : HEROES[selectedHero].name;
  input.reset();
  titleEl.hidden = true;
  running = true;
  setPaused(false);
  hud.show(true);
  touchEl.hidden = !input.touchMode;
  hud.banner(notice || BIOME_NAME[game.biome], notice ? 4 : 2.2);
}

function setPaused(value: boolean): void {
  if (!running) return;
  paused = value;
  pauseEl.hidden = !value;
  input.reset();
  if (value) {
    const s = game.stats;
    const rows: readonly (readonly [string, string | number])[] = [
      ['擊倒', s.kills], ['倒下', s.deaths], ['命中', s.hitsLanded], ['被擊中', s.hitsTaken],
      ['閃過', s.evades], ['升級', s.levelUps], ['走過', `${Math.round(s.distance / 8)} 格`], ['營火', game.litCampfires.size],
    ];
    const host = $('pause-stats');
    host.replaceChildren(...rows.flatMap(([k, v]) => {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = String(v);
      return [a, b];
    }));
  }
}

function quitToTitle(): void {
  running = false;
  paused = false;
  pauseEl.hidden = true;
  hud.show(false);
  touchEl.hidden = true;
  titleEl.hidden = false;
}

function handle(ev: GameEvent): void {
  fx.onEvent(ev, game.player.x, game.player.y);
  sound.play(ev);
  if (ev.type === 'biome') hud.banner(ev.name);
  else if (ev.type === 'campfire' && ev.first) hud.banner('第一座營火');
}

function updateStick(): void {
  const s = input.stickState;
  stickBase.classList.toggle('idle', !s.active);
  if (s.active) {
    stickBase.style.left = `${s.baseX}px`;
    stickBase.style.top = `${s.baseY}px`;
    stickKnob.style.transform = `translate(${s.knobX - s.baseX}px, ${s.knobY - s.baseY}px)`;
  } else {
    stickBase.style.left = '';
    stickBase.style.top = '';
    stickKnob.style.transform = '';
  }
}

const perf = { frames: 0, fps: 0, windowStart: 0, windowFrames: 0, samples: [] as number[] };

function trackFps(now: number): void {
  perf.frames++;
  perf.windowFrames++;
  if (perf.windowStart === 0) perf.windowStart = now;
  const span = now - perf.windowStart;
  if (span >= 1000) {
    perf.fps = (perf.windowFrames * 1000) / span;
    if (running && !paused) perf.samples.push(Math.round(perf.fps * 10) / 10);
    perf.windowStart = now;
    perf.windowFrames = 0;
  }
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  trackFps(now);
  if (running && !paused) {
    const sample = input.sample((sx, sy) => {
      const w = renderer.toWorld(sx, sy);
      return Math.atan2(w.y - game.player.y, w.x - game.player.x);
    });
    game.step(sample, dt);
    for (const ev of game.drainEvents()) handle(ev);
    fx.update(dt);
    hud.update(game, displayName, dt);
    updateStick();
  }
  renderer.draw(game, fx, running && !paused ? dt : 0, game.time);
  requestAnimationFrame(frame);
}

function setMuted(muted: boolean): void {
  sound.setMuted(muted);
  muteBtn.classList.toggle('off', muted);
  muteBtn.setAttribute('aria-pressed', String(muted));
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* storage may be blocked */ }
}

function bindUi(): void {
  buildHeroCards();
  startBtn.addEventListener('click', () => void startGame());
  $('btn-reseed').addEventListener('click', () => { seedInput.value = randomSeedText(); });
  seedInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void startGame(); });
  loginBtn.addEventListener('click', () => { if (lobby) location.href = lobby.loginUrl(location.href); });
  logoutBtn.addEventListener('click', () => {
    if (!lobby) return;
    void lobby.logout().finally(() => {
      lobbyUser = null;
      verifiedUser = null;
      showLobbyState();
    });
  });
  $('btn-pause').addEventListener('click', () => setPaused(!paused));
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-quit').addEventListener('click', quitToTitle);
  muteBtn.addEventListener('click', () => { sound.unlock(); setMuted(!sound.muted); });
  input.onPause = () => setPaused(!paused);
  input.onTouchMode = () => {
    document.body.classList.add('touch');
    touchEl.hidden = !running;
  };
  if (matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('touch');
    input.markTouchPreferred();
  }
  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
  window.addEventListener('keydown', () => sound.unlock(), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) setPaused(true); });
  let stored = false;
  try { stored = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* storage may be blocked */ }
  setMuted(stored);
}

declare global {
  interface Window {
    __rpg: unknown;
  }
}

window.__rpg = {
  get running() { return running; },
  get paused() { return paused; },
  get fps() { return perf.fps; },
  get fpsSamples() { return [...perf.samples]; },
  get frames() { return perf.frames; },
  get seed() { return game.seed; },
  get biome() { return game.biome; },
  get stats() { return { ...game.stats }; },
  get displayName() { return displayName; },
  get player() {
    const p = game.player;
    return { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, level: p.level, xp: p.xp, mode: p.mode, facing: p.facing };
  },
  /** Danger summary for the scripted playtest: is the hero inside a warning, and which way is clear. */
  get threat() {
    const p = game.player;
    const live = game.enemies.filter((e) => e.mode !== 'dead');
    const inside = (x: number, y: number): boolean => live.some((e) => e.telegraph !== null && circleHitsShape(x, y, p.r + 8, e.telegraph));
    const danger = inside(p.x, p.y);
    let escape: number | null = null;
    if (danger) {
      for (let i = 0; i < 16 && escape === null; i++) {
        const a = (i / 16) * Math.PI * 2;
        if (!inside(p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 70) && game.world.isLand(p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 70)) escape = a;
      }
    }
    let nearest: { dx: number; dy: number; d: number; mode: string } | null = null;
    for (const e of live) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (!nearest || d < nearest.d) nearest = { dx: e.x - p.x, dy: e.y - p.y, d, mode: e.mode };
    }
    return { danger, escape, nearest };
  },
  get enemies() {
    return game.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, mode: e.mode, telegraph: e.telegraph }));
  },
};

bindUi();
void connectLobby();
requestAnimationFrame(frame);
