import { Sound } from './audio';
import { seedFromString } from './core/rng';
import { autopilotInput } from './game/autopilot';
import { BOSSES, bossOfBiome } from './game/boss';
import { ENEMIES, HEROES } from './game/defs';
import { ITEMS } from './game/items';
import { Game } from './game/game';
import { circleHitsShape } from './game/shapes';
import type { GameEvent } from './game/state';
import { HeroSelect, savedHero } from './heroSelect';
import { Hud } from './hud';
import { InputController } from './input/input';
import { Lobby, type LobbyUser } from './lobby/lobby';
import { Fx } from './render/fx';
import { Renderer } from './render/renderer';
import { BIOME_NAME } from './world/terrain';
import { restore, snapshot, type SaveData } from './game/save';
import { saveOffer, type SaveOffer } from './game/saveOffer';
import { loadLocal, loadRemote, saveLocal, saveRemote, SessionExpired, settledLocal, settleLocal, storedSession, storeSession, type SaveSession } from './game/saveStore';
import { TownUi } from './townUi';
import { applyStaticText, setLang, term, tx } from './i18n';
import { deviceType, initPlatform, loadingStart, loadingStop, onPlatformMute, platformLang, storage } from './platform';
import type { Crazy } from './cg/crazy';

if (__CRAZYGAMES__) {
  await initPlatform();
  loadingStart();
  setLang(platformLang());
  applyStaticText();
}

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const SEED_WORDS = __CRAZYGAMES__ && platformLang() === 'en'
  ? ['bluewind', 'redsand', 'frostridge', 'kite', 'inkline', 'wildpath', 'farsail', 'stonebell', 'cloudfir', 'tide']
  : ['青嵐', '赤砂', '霜脊', '紙鳶', '墨線', '野徑', '遠帆', '石鐘', '雲杉', '潮汐'];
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
const continueBtn = $<HTMLButtonElement>('btn-continue');
const offerEl = $('save-offer');
const offerText = $('save-offer-text');
const offerLocalBtn = $<HTMLButtonElement>('btn-offer-local');
const offerKeepBtn = $<HTMLButtonElement>('btn-offer-keep');
const lobbyStatus = $('lobby-status');
const loginBtn = $<HTMLButtonElement>('btn-login');
const logoutBtn = $<HTMLButtonElement>('btn-logout');
const muteBtn = $<HTMLButtonElement>('btn-mute');

const hud = new Hud();
const sound = new Sound();
const input = new InputController(canvas, $('btn-attack'), $('btn-dodge'));
let fx = new Fx();
const heroSelect = new HeroSelect($('heroes'), heroNote);

let lobby: Lobby | null = null;
let lobbyUser: LobbyUser | null = null;
/** Set once this game's server has verified the lobby account; saves then go to the server. */
let saveSession: SaveSession | null = null;
let verifiedName: string | null = null;
let pendingSave: SaveData | null = null;
let offer: SaveOffer = { kind: 'none' };
let displayName = '';

let game = new Game(seedFromText(initialSeedText()), savedHero());
let renderer = new Renderer(canvas, game.seed);
renderer.snapCamera(game.player.x, game.player.y);
let running = false;
let paused = false;

const townUi = new TownUi({
  game: () => game,
  setPaused: (value) => {
    setPaused(value, false);
    if (!value) crazy?.naturalBreak();
  },
  save: saveAtStone,
  banner: (text, sec) => hud.banner(text, sec),
});

const crazy: Crazy | null = __CRAZYGAMES__
  ? new (await import('./cg/crazy')).Crazy({
    game: () => game,
    running: () => running,
    paused: () => paused,
    touch: () => input.touchMode,
    banner: (text, sec) => hud.banner(text, sec),
  })
  : null;

/** The CrazyGames build asks the SDK for the device; the web build checks for a coarse pointer. */
function prefersTouch(): boolean {
  if (__CRAZYGAMES__) {
    const device = deviceType();
    return device === 'mobile' || device === 'tablet';
  }
  return matchMedia('(pointer: coarse)').matches;
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : '未知錯誤');

async function ensureSession(): Promise<SaveSession> {
  if (saveSession) return saveSession;
  if (!lobby) throw new Error('大廳未連線');
  const user = await lobby.signIn();
  verifiedName = user.name;
  saveSession = { accountId: user.id, token: user.token };
  storeSession(saveSession);
  return saveSession;
}

/** Runs a server save call; an expired session is renewed with a fresh lobby ticket once. */
async function withSession<T>(call: (session: SaveSession) => Promise<T>): Promise<T> {
  try {
    return await call(await ensureSession());
  } catch (error) {
    if (!(error instanceof SessionExpired)) throw error;
    storeSession(null);
    saveSession = null;
    return call(await ensureSession());
  }
}

function saveAtStone(): void {
  const data = snapshot(game, Date.now());
  sound.play({ type: 'campfire', first: false });
  if (!saveSession) {
    const ok = saveLocal(data);
    if (ok) pendingSave = data;
    hud.banner(ok ? tx('已存檔・這台瀏覽器', 'Saved') : tx('存檔失敗・瀏覽器不允許儲存', 'Save failed · this browser blocks storage'), ok ? 1.6 : 3);
    return;
  }
  hud.banner('存檔中…', 2);
  withSession((session) => saveRemote(session, data)).then(
    () => {
      pendingSave = data;
      hud.banner('已存檔・大廳帳號', 1.6);
    },
    (error: unknown) => hud.banner(`存檔失敗：${errorText(error)}`, 3.5),
  );
}

/** CrazyGames build: keeps progress when the player quits, closes the tab or beats a boss. */
function autosave(): void {
  if (!crazy || !running) return;
  const data = snapshot(game, Date.now());
  if (saveLocal(data)) pendingSave = data;
}

function showContinue(): void {
  continueBtn.hidden = pendingSave === null;
  if (pendingSave) continueBtn.textContent = tx(`繼續旅程・${HEROES[pendingSave.hero].name} Lv${pendingSave.level}`, `Continue · ${term(HEROES[pendingSave.hero].name)} Lv${pendingSave.level}`);
}

const saveLabel = (s: SaveData): string => `${HEROES[s.hero].name} Lv${s.level}`;
const savedTime = (s: SaveData): string =>
  new Date(s.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function showOffer(next: SaveOffer): void {
  offer = next;
  offerEl.hidden = next.kind === 'none';
  if (next.kind === 'upload') {
    offerText.textContent = `這台瀏覽器有訪客存檔（${saveLabel(next.local)}）。要上傳到大廳帳號嗎？`;
    offerLocalBtn.textContent = '上傳到帳號';
    offerKeepBtn.textContent = '先不要';
  } else if (next.kind === 'conflict') {
    offerText.textContent = `帳號存檔：${saveLabel(next.remote)}（${savedTime(next.remote)}）；這台瀏覽器：${saveLabel(next.local)}（${savedTime(next.local)}）。要用哪一份？`;
    offerLocalBtn.textContent = '用這台的（覆蓋帳號）';
    offerKeepBtn.textContent = '用帳號的';
  }
  offerLocalBtn.classList.toggle('lead', next.kind === 'upload');
  offerLocalBtn.disabled = false;
  offerKeepBtn.disabled = false;
}

/** Puts this browser's guest save on the lobby account, as the player chose. */
async function uploadLocal(): Promise<void> {
  if (offer.kind === 'none') return;
  const { local } = offer;
  offerLocalBtn.disabled = true;
  offerKeepBtn.disabled = true;
  try {
    await withSession((session) => saveRemote(session, local));
  } catch (error) {
    offerText.textContent = `上傳失敗：${errorText(error)}`;
    offerLocalBtn.disabled = false;
    offerKeepBtn.disabled = false;
    return;
  }
  settleLocal(local.savedAt);
  pendingSave = local;
  showOffer({ kind: 'none' });
  showContinue();
  lobbyStatus.textContent = `已上傳到大廳帳號：${verifiedName ?? lobbyUser?.name ?? ''}`;
}

function keepAccountSave(): void {
  if (offer.kind !== 'none') settleLocal(offer.local.savedAt);
  showOffer({ kind: 'none' });
}

/** Looks up the save to continue: the lobby account's on the server, otherwise this browser's. */
async function refreshSave(): Promise<string> {
  pendingSave = null;
  let next: SaveOffer = { kind: 'none' };
  let notice = '';
  if (lobby && lobbyUser) {
    saveSession = storedSession(lobbyUser.id);
    try {
      pendingSave = await withSession(loadRemote);
      next = saveOffer(loadLocal(), pendingSave, settledLocal());
    } catch (error) {
      notice = `讀取大廳存檔失敗（${errorText(error)}）`;
    }
  } else {
    pendingSave = loadLocal();
  }
  showOffer(next);
  showContinue();
  return notice;
}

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
  const notice = await refreshSave();
  if (notice) lobbyStatus.textContent = notice;
}

/** Starts a new journey, or continues `save` in its own world with its own hero. */
async function startGame(save: SaveData | null = null): Promise<void> {
  sound.unlock();
  startBtn.disabled = true;
  continueBtn.disabled = true;
  let notice = '';
  if (lobby && lobbyUser && !saveSession) {
    startBtn.textContent = '驗證中…';
    try {
      await ensureSession();
    } catch (error) {
      notice = `大廳驗證失敗，以訪客遊玩（${errorText(error)}）`;
    }
  }
  startBtn.disabled = false;
  continueBtn.disabled = false;
  startBtn.textContent = tx('出發', 'Play');
  const seedText = save ? String(save.seed) : seedInput.value.trim() || randomSeedText();
  seedInput.value = seedText;
  const url = new URL(location.href);
  url.searchParams.set('seed', seedText);
  history.replaceState(null, '', url);
  game = new Game(seedFromText(seedText), save ? save.hero : heroSelect.hero);
  if (save) restore(game, save);
  renderer = new Renderer(canvas, game.seed);
  renderer.snapCamera(game.player.x, game.player.y);
  fx = new Fx();
  displayName = saveSession ? verifiedName ?? lobbyUser?.name ?? '' : term(HEROES[game.player.hero].name);
  input.reset();
  titleEl.hidden = true;
  heroSelect.stop();
  running = true;
  setPaused(false);
  hud.show(true);
  touchEl.hidden = !input.touchMode;
  townUi.show(true);
  crazy?.onStart(save === null);
  const area = term(BIOME_NAME[game.biome]);
  hud.banner(notice || (save ? tx(`讀取存檔・Lv${save.level}・${area}`, `Save loaded · Lv${save.level} · ${area}`) : area), notice ? 4 : 2.2);
}

/** `overlay` false pauses behind another panel (the shop) without the pause sheet. */
function setPaused(value: boolean, overlay = true): void {
  if (!running) return;
  if (!value && overlay && townUi.shopOpen) return;
  paused = value;
  pauseEl.hidden = !(value && overlay);
  input.reset();
  if (value) {
    const s = game.stats;
    const rows: readonly (readonly [string, string | number])[] = [
      [tx('擊倒', 'Defeated'), s.kills], [tx('倒下', 'Falls'), s.deaths], [tx('命中', 'Hits'), s.hitsLanded], [tx('被擊中', 'Hits taken'), s.hitsTaken],
      [tx('閃過', 'Evades'), s.evades], [tx('升級', 'Level ups'), s.levelUps],
      [tx('走過', 'Travelled'), tx(`${Math.round(s.distance / 8)} 格`, `${Math.round(s.distance / 8)} tiles`)], [tx('營火', 'Campfires'), game.litCampfires.size],
    ];
    const host = $('pause-stats');
    host.replaceChildren(...rows.flatMap(([k, v]) => {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = String(v);
      return [a, b];
    }));
    crazy?.refreshPause();
  }
}

function quitToTitle(): void {
  autosave();
  crazy?.onStop();
  crazy?.refreshTitle();
  running = false;
  paused = false;
  pauseEl.hidden = true;
  hud.show(false);
  touchEl.hidden = true;
  townUi.show(false);
  titleEl.hidden = false;
  showContinue();
  heroSelect.start();
}

function handle(ev: GameEvent): void {
  fx.onEvent(ev, game.player.x, game.player.y);
  sound.play(ev);
  if (ev.type === 'biome') hud.banner(term(ev.name));
  else if (ev.type === 'campfire' && ev.first) hud.banner(tx('第一座營火', 'First campfire'));
  else if (ev.type === 'bossnear') hud.banner(`${term(BOSSES[ev.kind].title)}・${term(ENEMIES[ev.kind].name)}`, 2.6);
  else if (ev.type === 'bossphase') hud.banner(tx(`${ENEMIES[ev.kind].name}發怒了`, `${term(ENEMIES[ev.kind].name)} is enraged`), 2);
  else if (ev.type === 'bossreset') hud.banner(tx(`${ENEMIES[ev.kind].name}回到巢穴`, `${term(ENEMIES[ev.kind].name)} went back to its lair`), 2);
  else if (ev.type === 'bossdown') hud.banner(tx(
    `打倒${ENEMIES[ev.kind].name}${ev.item ? `・得到${ITEMS[ev.item].name}` : ''}`,
    `${term(ENEMIES[ev.kind].name)} defeated${ev.item ? ` · got ${term(ITEMS[ev.item].name)}` : ''}`,
  ), 3.5);
  if (ev.type === 'bossdown') autosave();
  crazy?.onEvent(ev);
}

const overlayButtons = ['btn-attack', 'btn-dodge', 'btn-act', 'btn-potion'].map((id) => $<HTMLButtonElement>(id));

type ButtonBox = { btn: HTMLButtonElement; box: DOMRect };

/** Reads button boxes before the frame writes to the DOM, so the read reuses last frame's layout. */
function readButtonBoxes(): ButtonBox[] {
  return input.touchMode ? overlayButtons.map((btn) => ({ btn, box: btn.getBoundingClientRect() })) : [];
}

/** Touch buttons turn see-through while a living monster stands under them. */
function updateSeeThrough(boxes: ButtonBox[]): void {
  if (boxes.length === 0) return;
  const spots = game.enemies.filter((e) => e.mode !== 'dead').map((e) => {
    const s = renderer.toScreen(e.x, e.y);
    return { x: s.x, y: s.y, r: ENEMIES[e.kind].radius * renderer.zoom };
  });
  boxes.forEach(({ btn, box }) => {
    const covered = box.width > 0 && spots.some((s) => s.x + s.r > box.left && s.x - s.r < box.right && s.y + s.r > box.top && s.y - s.r < box.bottom);
    if (btn.classList.contains('see-through') !== covered) btn.classList.toggle('see-through', covered);
  });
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

/** Debug hooks for scripted playtests; only exposed with ?debug=1. */
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
let autopilot = false;

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  trackFps(now);
  const live = running && !paused && !(crazy?.holding ?? false);
  if (live) {
    const boxes = readButtonBoxes();
    const manual = input.sample((sx, sy) => {
      const w = renderer.toWorld(sx, sy);
      return Math.atan2(w.y - game.player.y, w.x - game.player.x);
    });
    const sample = autopilot ? autopilotInput(game, perf.frames) : manual;
    game.step(sample, dt);
    fx.update(dt);
    hud.update(game, displayName, dt);
    townUi.update();
    updateStick();
    updateSeeThrough(boxes);
  }
  if (running) for (const ev of game.drainEvents()) handle(ev);
  crazy?.update(dt);
  renderer.draw(game, fx, live ? dt : 0, game.time);
  requestAnimationFrame(frame);
}

function setMuted(muted: boolean): void {
  sound.setMuted(muted);
  muteBtn.classList.toggle('off', muted);
  muteBtn.setAttribute('aria-pressed', String(muted));
  try { storage().setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* storage may be blocked */ }
}

function bindUi(): void {
  heroSelect.start();
  startBtn.addEventListener('click', () => void startGame());
  continueBtn.addEventListener('click', () => { if (pendingSave) void startGame(pendingSave); });
  offerLocalBtn.addEventListener('click', () => void uploadLocal());
  offerKeepBtn.addEventListener('click', keepAccountSave);
  $('btn-reseed').addEventListener('click', () => { seedInput.value = randomSeedText(); });
  seedInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void startGame(); });
  loginBtn.addEventListener('click', () => { if (lobby) location.href = lobby.loginUrl(location.href); });
  logoutBtn.addEventListener('click', () => {
    if (!lobby) return;
    void lobby.logout().finally(() => {
      lobbyUser = null;
      saveSession = null;
      verifiedName = null;
      storeSession(null);
      showLobbyState();
      void refreshSave();
    });
  });
  $('btn-pause').addEventListener('click', () => { if (!townUi.shopOpen) setPaused(!paused); });
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-quit').addEventListener('click', quitToTitle);
  muteBtn.addEventListener('click', () => { sound.unlock(); setMuted(!sound.muted); });
  input.onPause = () => { if (!townUi.shopOpen) setPaused(!paused); };
  input.onTouchMode = () => {
    document.body.classList.add('touch');
    touchEl.hidden = !running;
  };
  if (prefersTouch()) {
    document.body.classList.add('touch');
    input.markTouchPreferred();
  }
  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
  window.addEventListener('keydown', () => sound.unlock(), { once: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    autosave();
    if (running && !townUi.shopOpen) setPaused(true);
  });
  window.addEventListener('pagehide', autosave);
  let stored = false;
  try { stored = storage().getItem(MUTE_KEY) === '1'; } catch { /* storage may be blocked */ }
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
  get time() { return game.time; },
  get seed() { return game.seed; },
  get biome() { return game.biome; },
  get stats() { return { ...game.stats }; },
  get projectiles() { return { bolts: game.bolts.length, traps: game.traps.length }; },
  get displayName() { return displayName; },
  get seeThrough() { return overlayButtons.filter((b) => b.classList.contains('see-through')).map((b) => b.id); },
  /** Screen positions (CSS px) of living monsters, for layout checks. */
  get enemyScreen() { return game.enemies.filter((e) => e.mode !== 'dead').map((e) => ({ kind: e.kind, ...renderer.toScreen(e.x, e.y), r: ENEMIES[e.kind].radius * renderer.zoom })); },
  get saveTarget() { return saveSession ? 'server' : 'local'; },
  get saveOffer() { return offer.kind; },
  get continueSave() { return pendingSave ? { hero: pendingSave.hero, level: pendingSave.level, gold: pendingSave.gold, seed: pendingSave.seed, defeated: [...pendingSave.defeated] } : null; },
  get player() {
    const p = game.player;
    return { hero: p.hero, x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, level: p.level, xp: p.xp, mode: p.mode, facing: p.facing };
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
    return game.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, mode: e.mode, phase: e.phase, telegraph: e.telegraph, extra: e.extra.length }));
  },
  get gold() { return game.gold; },
  get potions() { return game.potions; },
  get equipment() { return { ...game.equipment }; },
  get bag() { return [...game.bag]; },
  get defeated() { return [...game.defeatedBosses]; },
  get town() { return { x: game.town.x, y: game.town.y, stations: game.town.stations.map((s) => ({ ...s })) }; },
  get safe() { return game.player.safe; },
  get station() { return townUi.station?.kind ?? null; },
  get shopOpen() { return townUi.shopOpen; },
  get lairs() { return game.lairs.map((l) => ({ ...l, boss: bossOfBiome(l.biome) ?? null })); },
  get boss() {
    const e = game.activeBoss;
    return e ? { kind: e.kind, hp: e.hp, maxHp: e.maxHp, phase: e.phase, mode: e.mode, level: e.level } : null;
  },
  get debug() {
    if (!DEBUG) return null;
    return {
      teleport(x: number, y: number) { game.player.x = x; game.player.y = y; },
      setLevel(level: number) { game.player.level = Math.max(1, Math.floor(level)); game.refreshMaxHp(); game.player.hp = game.player.maxHp; },
      setAutopilot(on: boolean) { autopilot = on; },
      addGold(amount: number) { game.gold += Math.max(0, Math.floor(amount)); },
      strikePlayer() { game.strikePlayer(); },
      finishBoss() { game.finishBoss(); },
      skipPlayTime(seconds: number) { crazy?.skipPlayTime(seconds); },
    };
  },
};

bindUi();
if (crazy) {
  crazy.setupTitle();
  onPlatformMute((muted) => sound.setHostMuted(muted));
  void refreshSave().finally(() => requestAnimationFrame(() => loadingStop()));
} else {
  void connectLobby();
}
requestAnimationFrame(frame);
