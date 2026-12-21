import { BIOME_NAME, findSpawn, type Biome } from '../world/terrain';
import { World } from '../world/world';
import {
  DEATH_XP_KEEP, ENEMIES, HEROES, HP_PER_LEVEL, powerAt, REGEN_DELAY, REGEN_RATE,
  RESPAWN_DELAY, RESPAWN_IFRAMES, scaleXp, xpToNext, type HeroId,
} from './defs';
import { updateEnemy } from './enemy';
import { createPlayer, currentSwing, updatePlayer } from './player';
import { inArc } from './shapes';
import { Spawner } from './spawner';
import type { Enemy, GameEvent, Input, Player, Stats } from './state';

/** Auto-aim picks the nearest monster within this distance when the player gives no aim. */
const AUTO_AIM_RANGE = 170;
const HURT_IFRAMES = 0.55;
const HURT_HITSTOP = 0.07;
const HURT_SHAKE = 7;
const CAMPFIRE_REACH = 40;
const SPAWNER_INTERVAL = 0.25;
/** Longest simulated step; slower frames are split so fast attacks never tunnel. */
const MAX_STEP = 1 / 30;
const SEPARATION_GAP = 6;
const SEPARATION_SPEED = 140;

export class Game {
  readonly world: World;
  readonly player: Player;
  readonly spawner: Spawner;
  readonly stats: Stats = { kills: 0, deaths: 0, hitsLanded: 0, hitsTaken: 0, evades: 0, distance: 0, levelUps: 0 };
  readonly origin: { readonly x: number; readonly y: number };
  readonly litCampfires = new Set<string>();
  time = 0;
  hitstop = 0;
  shake = 0;
  biome: Biome;
  private events: GameEvent[] = [];
  private spawnerClock = 0;

  constructor(readonly seed: number, hero: HeroId) {
    this.world = new World(seed);
    this.origin = findSpawn(seed);
    this.player = createPlayer(hero, HEROES[hero].name, this.origin.x, this.origin.y);
    this.spawner = new Spawner(seed, this.origin.x, this.origin.y);
    this.biome = this.world.biome(this.origin.x, this.origin.y);
    this.spawner.update(this.world, this.player.x, this.player.y, 0);
  }

  get enemies(): readonly Enemy[] {
    return this.spawner.enemies;
  }

  /** Events produced since the last call. */
  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  step(input: Input, frameDt: number): void {
    let remaining = Math.min(frameDt, 0.25);
    let first = true;
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, MAX_STEP);
      remaining -= dt;
      this.tick(first ? input : { ...input, attack: false, dodge: false }, dt);
      first = false;
    }
  }

  private tick(input: Input, dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 40);
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      // Presses during the freeze are not lost: they queue into the swing.
      if (input.attack && this.player.mode === 'attack') this.player.queuedAttack = true;
      return;
    }
    this.time += dt;
    const p = this.player;
    const beforeX = p.x;
    const beforeY = p.y;

    const signals = updatePlayer(p, input, dt, this.world, this.autoAim());
    if (signals.dodged) this.events.push({ type: 'dodge' });
    if (signals.swingStarted) {
      const s = currentSwing(p);
      if (s) this.events.push({ type: 'swing', step: p.comboStep, name: s.name });
    }
    if (signals.swingActive) this.resolveSwing();

    for (const e of this.spawner.enemies) {
      const before = this.events.length;
      const result = updateEnemy(e, p, dt, this.world, this.events);
      for (let i = before; i < this.events.length; i++) if (this.events[i]?.type === 'evade') this.stats.evades++;
      if (result.damage > 0) this.hurtPlayer(result.damage);
    }

    this.separateEnemies(dt);
    this.updateLife(dt);
    this.checkCampfires();
    this.stats.distance += Math.hypot(p.x - beforeX, p.y - beforeY);

    const biome = this.world.biome(p.x, p.y);
    if (biome !== this.biome && biome !== 'water') {
      this.biome = biome;
      this.events.push({ type: 'biome', name: BIOME_NAME[biome] });
    }

    this.spawnerClock -= dt;
    if (this.spawnerClock <= 0) {
      this.spawnerClock = SPAWNER_INTERVAL;
      this.spawner.update(this.world, p.x, p.y, this.time);
      this.world.evictFar(p.x, p.y);
    }
  }

  /** Overlapping monsters drift apart so a pack stays readable. Monsters mid-attack are left alone so a warning never drifts off its owner. */
  private separateEnemies(dt: number): void {
    const list = this.spawner.enemies.filter((e) => e.mode !== 'dead' && e.mode !== 'act' && e.mode !== 'windup');
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (!a || !b) continue;
        const ra = ENEMIES[a.kind].radius;
        const rb = ENEMIES[b.kind].radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const overlap = ra + rb + SEPARATION_GAP - d;
        if (overlap <= 0) continue;
        const ux = d > 0.001 ? dx / d : 1;
        const uy = d > 0.001 ? dy / d : 0;
        const push = Math.min(overlap / 2, SEPARATION_SPEED * dt);
        const na = this.world.move(a.x, a.y, -ux * push, -uy * push, ra);
        const nb = this.world.move(b.x, b.y, ux * push, uy * push, rb);
        a.x = na.x; a.y = na.y;
        b.x = nb.x; b.y = nb.y;
      }
    }
  }

  private autoAim(): number | null {
    const p = this.player;
    let best: Enemy | null = null;
    let bestD = AUTO_AIM_RANGE;
    for (const e of this.spawner.enemies) {
      if (e.mode === 'dead') continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y) - ENEMIES[e.kind].radius;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best ? Math.atan2(best.y - p.y, best.x - p.x) : null;
  }

  private resolveSwing(): void {
    const p = this.player;
    const s = currentSwing(p);
    if (!s) return;
    const damage = Math.round(s.damage * powerAt(p.level));
    const heavy = p.comboStep === HEROES[p.hero].combo.length - 1;
    let connected = false;
    for (const e of this.spawner.enemies) {
      if (e.mode === 'dead') continue;
      const r = ENEMIES[e.kind].radius;
      if (!inArc(p.x, p.y, p.facing, s.reach, s.arc, e.x, e.y, r)) continue;
      connected = true;
      e.hp -= damage;
      e.flash = 0.12;
      const away = Math.atan2(e.y - p.y, e.x - p.x);
      // Monsters mid-attack are committed: they flinch but are not pushed off their telegraph.
      const push = e.mode === 'windup' || e.mode === 'act' ? s.knockback * 0.25 : s.knockback;
      e.vx = Math.cos(away) * push * 6;
      e.vy = Math.sin(away) * push * 6;
      const kill = e.hp <= 0;
      this.stats.hitsLanded++;
      this.events.push({ type: 'hit', x: e.x, y: e.y, amount: damage, heavy, kill });
      if (kill) this.killEnemy(e);
      else if (e.mode === 'idle') e.mode = 'chase';
    }
    if (connected) {
      this.hitstop = Math.max(this.hitstop, s.hitstop);
      this.shake = Math.max(this.shake, s.shake);
    }
  }

  private killEnemy(e: Enemy): void {
    e.hp = 0;
    e.mode = 'dead';
    e.modeTime = 0;
    e.deadTime = 0;
    e.telegraph = null;
    this.stats.kills++;
    const xp = scaleXp(ENEMIES[e.kind].xp, e.level);
    this.events.push({ type: 'xp', x: e.x, y: e.y, amount: xp });
    this.gainXp(xp);
  }

  gainXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    while (p.xp >= xpToNext(p.level)) {
      p.xp -= xpToNext(p.level);
      p.level++;
      p.maxHp += HP_PER_LEVEL;
      p.hp = p.maxHp;
      this.stats.levelUps++;
      this.events.push({ type: 'levelup', level: p.level });
    }
  }

  private hurtPlayer(amount: number): void {
    const p = this.player;
    if (p.mode === 'dead') return;
    p.hp = Math.max(0, p.hp - amount);
    p.iframes = HURT_IFRAMES;
    p.hurtFlash = 0.25;
    p.sinceHurt = 0;
    this.stats.hitsTaken++;
    this.hitstop = Math.max(this.hitstop, HURT_HITSTOP);
    this.shake = Math.max(this.shake, HURT_SHAKE);
    this.events.push({ type: 'hurt', x: p.x, y: p.y, amount });
    if (p.hp <= 0) {
      p.mode = 'dead';
      p.deadTime = 0;
      p.queuedAttack = false;
      this.stats.deaths++;
      this.events.push({ type: 'death' });
    }
  }

  private updateLife(dt: number): void {
    const p = this.player;
    if (p.mode === 'dead') {
      p.deadTime += dt;
      if (p.deadTime >= RESPAWN_DELAY) {
        p.mode = 'free';
        p.modeTime = 0;
        p.comboStep = 0;
        p.x = p.respawnX;
        p.y = p.respawnY;
        p.hp = p.maxHp;
        p.xp = Math.floor(p.xp * DEATH_XP_KEEP);
        p.iframes = RESPAWN_IFRAMES;
        // Monsters that were mid-attack drop their telegraphs so the hero does not respawn into one.
        for (const e of this.spawner.enemies) {
          if (e.mode === 'dead') continue;
          e.mode = 'idle';
          e.modeTime = 0;
          e.telegraph = null;
        }
        this.events.push({ type: 'respawn' });
      }
      return;
    }
    if (p.sinceHurt >= REGEN_DELAY && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * REGEN_RATE * dt);
    }
  }

  private checkCampfires(): void {
    const p = this.player;
    if (p.mode === 'dead') return;
    for (const prop of this.world.propsNear(p.x, p.y, CAMPFIRE_REACH + 20)) {
      if (prop.kind !== 'campfire') continue;
      if (Math.hypot(prop.x - p.x, prop.y - p.y) > CAMPFIRE_REACH + prop.r) continue;
      const isNew = !this.litCampfires.has(prop.id);
      const moved = p.respawnX !== prop.x || p.respawnY !== prop.y;
      if (!isNew && !moved && p.hp >= p.maxHp) continue;
      this.litCampfires.add(prop.id);
      p.respawnX = prop.x;
      p.respawnY = prop.y;
      p.hp = p.maxHp;
      if (isNew || moved) this.events.push({ type: 'campfire', first: this.litCampfires.size === 1 && isNew });
    }
  }
}
