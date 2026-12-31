import { angleDiff } from '../core/math';
import { BIOME_NAME, findSpawn, HERO_RADIUS, lairsFor, TOWN_LAYOUT, type Biome, type Lair, type TownLayout } from '../world/terrain';
import { World } from '../world/world';
import {
  DEATH_XP_KEEP, ENEMIES, enemyLevelAt, GOLD, HEROES, heroMaxHp, HP_PER_LEVEL, powerAt, REGEN_DELAY, REGEN_RATE,
  RESPAWN_DELAY, RESPAWN_IFRAMES, scaleXp, TRAP, xpToNext, type BossKind, type EnemyKind, type HeroId, type SwingDef,
} from './defs';
import { BOSSES, bossOfBiome, enterRage, isBoss, LAIR_WAKE } from './boss';
import { equip, gearHp, gearPower, itemScore, ITEMS, NO_GEAR, type Equipment, type ItemId } from './items';
import { createEnemy, stunEnemy, updateEnemy } from './enemy';
import { stepBolts, stepTraps } from './projectiles';
import { createPlayer, currentSwing, updatePlayer } from './player';
import { inArc } from './shapes';
import { Spawner } from './spawner';
import { inTown, STATION_REACH, townFor, type Town } from './town';
import type { Bolt, Enemy, GameEvent, Input, Player, Stats, Trap } from './state';

export interface GameOptions {
  /** Fill the world with monsters as the hero explores. Off for scripted arenas. */
  readonly spawn: boolean;
  /** Town layout of the save being continued; new journeys use the current one. */
  readonly layout?: TownLayout;
}

/** Auto-aim picks the nearest monster within this distance when the player gives no aim. */
/** Distance walked before the region name is worked out again. */
const REGION_RECHECK = 48;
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
/** Hit-stop and shake when a boss falls, and when it enters its second stage. */
const BOSS_DOWN_IMPACT = { hitstop: 0.38, shake: 18 } as const;
const BOSS_RAGE_IMPACT = { hitstop: 0.14, shake: 10 } as const;
/** After a boss falls and the hit-stop ends, the world runs at `rate` speed for `duration` real seconds. */
const BOSS_DOWN_SLOWMO = { duration: 0.9, rate: 0.3 } as const;
/** Knockback a boss still takes, as a fraction. */
const BOSS_KNOCKBACK = 0.1;

export class Game {
  readonly world: World;
  readonly player: Player;
  readonly spawner: Spawner;
  readonly stats: Stats = { kills: 0, deaths: 0, hitsLanded: 0, hitsTaken: 0, evades: 0, distance: 0, levelUps: 0, damageTaken: 0, blocked: 0 };
  /** Town centre. */
  readonly origin: { readonly x: number; readonly y: number };
  /** Where the hero stands at the start: the town centre, or the nearest open spot when the hero cannot walk off it. */
  readonly start: { readonly x: number; readonly y: number };
  readonly litCampfires = new Set<string>();
  time = 0;
  hitstop = 0;
  /** Real seconds of slow motion left. */
  slowmo = 0;
  shake = 0;
  biome: Biome;
  /** Where the region name was last worked out. */
  private regionX = Number.POSITIVE_INFINITY;
  private regionY = Number.POSITIVE_INFINITY;
  private events: GameEvent[] = [];
  private spawnerClock = 0;
  private nextShotId = 1;
  private nextArenaId = 1_000_000;
  bolts: Bolt[] = [];
  traps: Trap[] = [];
  gold = 0;
  potions = 0;
  equipment: Equipment = NO_GEAR;
  /** Items carried, worn or not. */
  bag: ItemId[] = [];
  readonly defeatedBosses = new Set<BossKind>();
  readonly lairs: readonly Lair[];
  readonly town: Town;

  constructor(readonly seed: number, hero: HeroId, readonly options: GameOptions = { spawn: true }) {
    const layout = options.layout ?? TOWN_LAYOUT;
    this.world = new World(seed, layout);
    this.origin = findSpawn(seed, layout);
    const { x, y } = this.origin;
    this.start = this.world.canLeave(x, y, HERO_RADIUS) ? this.origin : this.world.openSpot(x, y, HERO_RADIUS) ?? findSpawn(seed);
    this.player = createPlayer(hero, HEROES[hero].name, this.start.x, this.start.y);
    this.spawner = new Spawner(seed, this.origin.x, this.origin.y);
    this.biome = this.world.region(this.origin.x, this.origin.y);
    this.lairs = lairsFor(seed);
    this.town = townFor(seed, layout);
    if (options.spawn) this.spawner.update(this.world, this.player.x, this.player.y, 0);
  }

  /** Puts a monster at a fixed spot (arenas and tests). */
  addEnemy(kind: EnemyKind, level: number, x: number, y: number): Enemy {
    const e = createEnemy(this.nextArenaId++, `arena-${this.nextArenaId}`, kind, level, x, y);
    this.spawner.enemies.push(e);
    return e;
  }

  get enemies(): readonly Enemy[] {
    return this.spawner.enemies;
  }

  /** Events produced since the last call. */
  emit(ev: GameEvent): void {
    this.events.push(ev);
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  step(input: Input, frameDt: number): void {
    let remaining = Math.min(frameDt, 0.25);
    if (this.slowmo > 0 && this.hitstop <= 0) {
      this.slowmo = Math.max(0, this.slowmo - remaining);
      remaining *= BOSS_DOWN_SLOWMO.rate;
    }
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

    p.safe = p.mode !== 'dead' && inTown(this.town, p.x, p.y);
    const signals = updatePlayer(p, input, dt, this.world, this.autoAim());
    if (signals.dodged) this.events.push({ type: 'dodge' });
    if (signals.swingStarted) {
      const s = currentSwing(p);
      if (s) this.events.push({ type: 'swing', step: p.comboStep, finisher: p.comboStep === HEROES[p.hero].combo.length - 1, name: s.name });
    }
    if (signals.swingActive) this.resolveSwing();

    this.stepShots(dt);

    for (const e of this.spawner.enemies) {
      const before = this.events.length;
      const result = updateEnemy(e, p, dt, this.world, this.events);
      for (let i = before; i < this.events.length; i++) if (this.events[i]?.type === 'evade') this.stats.evades++;
      if (result.damage > 0) this.hurtPlayer(result.damage, e.x, e.y);
    }

    this.separateEnemies(dt);
    this.updateLife(dt);
    this.checkCampfires();
    this.drinkSpring();
    this.stats.distance += Math.hypot(p.x - beforeX, p.y - beforeY);

    if (Math.hypot(p.x - this.regionX, p.y - this.regionY) > REGION_RECHECK) {
      this.regionX = p.x;
      this.regionY = p.y;
      const biome = this.world.region(p.x, p.y);
      if (biome !== this.biome) {
        this.biome = biome;
        this.events.push({ type: 'biome', name: BIOME_NAME[biome] });
      }
    }

    this.spawnerClock -= dt;
    if (this.options.spawn && this.spawnerClock <= 0) {
      this.spawnerClock = SPAWNER_INTERVAL;
      this.spawner.update(this.world, p.x, p.y, this.time);
      this.wakeBosses();
      this.world.evictFar(p.x, p.y);
    }
  }

  /** The boss currently fighting the hero, if any. */
  get activeBoss(): Enemy | null {
    return this.enemies.find((e) => isBoss(e.kind) && e.mode !== 'dead' && (e.mode !== 'idle' || e.hp < e.maxHp)) ?? null;
  }

  /** Puts each undefeated boss in its lair while the hero is near it. */
  private wakeBosses(): void {
    const p = this.player;
    for (const lair of this.lairs) {
      const kind = bossOfBiome(lair.biome);
      if (!kind || this.defeatedBosses.has(kind)) continue;
      if (Math.hypot(lair.x - p.x, lair.y - p.y) > LAIR_WAKE) continue;
      if (this.spawner.enemies.some((e) => e.kind === kind)) continue;
      this.spawnBoss(kind, lair);
    }
  }

  /** The boss of a lair, one level above the monsters around it. */
  spawnBoss(kind: BossKind, lair: Lair): Enemy {
    const level = enemyLevelAt(Math.hypot(lair.x - this.origin.x, lair.y - this.origin.y)) + 1;
    const e = createEnemy(this.nextArenaId++, `boss-${kind}`, kind, level, lair.x, lair.y);
    this.spawner.enemies.push(e);
    return e;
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
    const first = HEROES[p.hero].combo[0];
    let bestD = first?.kind === 'shot' ? first.reach * 0.9 : AUTO_AIM_RANGE;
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
    const damage = Math.round(s.damage * powerAt(p.level) * (1 + gearPower(this.equipment)));
    if (s.kind === 'shot') {
      this.bolts.push({
        id: this.nextShotId++, x: p.x + Math.cos(p.facing) * (p.r + 4), y: p.y + Math.sin(p.facing) * (p.r + 4),
        angle: p.facing, range: s.reach, damage, knockback: s.knockback, hitstop: s.hitstop, shake: s.shake,
      });
      this.events.push({ type: 'shot', x: p.x, y: p.y, angle: p.facing });
      return;
    }
    if (s.kind === 'trap') {
      this.placeTrap(s, damage);
      return;
    }
    const heavy = p.comboStep === HEROES[p.hero].combo.length - 1;
    let connected = false;
    for (const e of this.spawner.enemies) {
      if (e.mode === 'dead') continue;
      if (!inArc(p.x, p.y, p.facing, s.reach, s.arc, e.x, e.y, ENEMIES[e.kind].radius)) continue;
      connected = true;
      this.damageEnemy(e, damage, s.knockback, p.x, p.y, heavy, s.stun);
    }
    if (connected) this.impact(s.hitstop, s.shake);
  }

  private placeTrap(s: SwingDef, damage: number): void {
    const p = this.player;
    const spot = this.world.move(p.x, p.y, Math.cos(p.facing) * s.reach, Math.sin(p.facing) * s.reach, 6);
    const trap: Trap = { id: this.nextShotId++, x: spot.x, y: spot.y, r: TRAP.radius, life: TRAP.life, damage, stun: s.stun, hitstop: s.hitstop, shake: s.shake };
    this.traps = [...this.traps, trap].slice(-TRAP.max);
    this.events.push({ type: 'trapset', x: trap.x, y: trap.y });
  }

  private stepShots(dt: number): void {
    const bolts = stepBolts(this.bolts, this.spawner.enemies, dt, this.world);
    this.bolts = bolts.kept;
    for (const { bolt, enemy } of bolts.hits) {
      if (enemy.mode === 'dead') continue;
      this.damageEnemy(enemy, bolt.damage, bolt.knockback, bolt.x - Math.cos(bolt.angle) * 40, bolt.y - Math.sin(bolt.angle) * 40, false, 0);
      this.impact(bolt.hitstop, bolt.shake);
    }
    const traps = stepTraps(this.traps, this.spawner.enemies, dt);
    this.traps = traps.kept;
    for (const { trap, enemy } of traps.sprung) {
      if (enemy.mode === 'dead') continue;
      this.events.push({ type: 'snare', x: trap.x, y: trap.y });
      this.damageEnemy(enemy, trap.damage, 0, trap.x, trap.y, true, trap.stun);
      this.impact(trap.hitstop, trap.shake);
    }
  }

  private impact(hitstop: number, shake: number): void {
    this.hitstop = Math.max(this.hitstop, hitstop);
    this.shake = Math.max(this.shake, shake);
  }

  /** Applies one hit from a point; pushes the monster away from it. */
  private damageEnemy(e: Enemy, damage: number, knockback: number, fromX: number, fromY: number, heavy: boolean, stun: number): void {
    e.hp -= damage;
    e.flash = 0.12;
    const away = Math.atan2(e.y - fromY, e.x - fromX);
    // Monsters mid-attack are committed: they flinch but are not pushed off their telegraph.
    const committed = (e.mode === 'windup' || e.mode === 'act') && stun <= 0 ? knockback * 0.25 : knockback;
    const push = isBoss(e.kind) ? knockback * BOSS_KNOCKBACK : committed;
    e.vx = Math.cos(away) * push * 6;
    e.vy = Math.sin(away) * push * 6;
    const kill = e.hp <= 0;
    this.stats.hitsLanded++;
    this.events.push({ type: 'hit', x: e.x, y: e.y, amount: damage, heavy, kill });
    if (kill) {
      this.killEnemy(e);
      return;
    }
    if (enterRage(e)) {
      this.events.push({ type: 'bossphase', kind: e.kind as BossKind, x: e.x, y: e.y });
      this.impact(BOSS_RAGE_IMPACT.hitstop, BOSS_RAGE_IMPACT.shake);
    }
    if (stunEnemy(e, stun)) this.events.push({ type: 'stun', x: e.x, y: e.y });
    if (e.mode === 'idle') e.mode = 'chase';
  }

  private killEnemy(e: Enemy): void {
    e.hp = 0;
    e.mode = 'dead';
    e.modeTime = 0;
    e.deadTime = 0;
    e.telegraph = null;
    e.extra = [];
    this.stats.kills++;
    const xp = scaleXp(ENEMIES[e.kind].xp, e.level);
    const gold = GOLD[e.kind] * e.level;
    this.gold += gold;
    this.events.push({ type: 'xp', x: e.x, y: e.y, amount: xp });
    if (isBoss(e.kind)) this.bossDown(e.kind, e, gold);
    else this.events.push({ type: 'gold', x: e.x, y: e.y, amount: gold });
    this.gainXp(xp);
  }

  private bossDown(kind: BossKind, e: Enemy, gold: number): void {
    this.defeatedBosses.add(kind);
    const drop = BOSSES[kind].drop;
    const item = this.bag.includes(drop) ? null : drop;
    if (item) this.takeItem(item);
    this.impact(BOSS_DOWN_IMPACT.hitstop, BOSS_DOWN_IMPACT.shake);
    this.slowmo = BOSS_DOWN_SLOWMO.duration;
    this.events.push({ type: 'bossdown', kind, x: e.x, y: e.y, gold, item });
  }

  /** Adds an item to the bag and wears it if it beats what is worn in that slot. */
  takeItem(id: ItemId): void {
    this.bag = [...this.bag, id];
    const worn = this.equipment[ITEMS[id].slot];
    if (!worn || itemScore(id) > itemScore(worn)) this.wear(id);
  }

  wear(id: ItemId): void {
    if (!this.bag.includes(id)) return;
    this.equipment = equip(this.equipment, id);
    this.refreshMaxHp();
  }

  /** Max HP from hero, level and gear; current HP keeps its share. */
  refreshMaxHp(): void {
    const p = this.player;
    const next = heroMaxHp(p.hero) + HP_PER_LEVEL * (p.level - 1) + gearHp(this.equipment);
    if (next === p.maxHp) return;
    p.hp = Math.min(next, Math.max(1, Math.round((p.hp * next) / p.maxHp)));
    p.maxHp = next;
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

  /** Damage from a monster at (fromX, fromY). A shield facing it soaks most of the hit. */
  private hurtPlayer(raw: number, fromX: number, fromY: number): void {
    const p = this.player;
    if (p.mode === 'dead' || p.safe) return;
    const guard = HEROES[p.hero].guard;
    const facingIt = Math.abs(angleDiff(Math.atan2(fromY - p.y, fromX - p.x), p.facing)) <= (guard?.arc ?? 0) / 2;
    const blocked = guard !== null && p.mode === 'free' && facingIt;
    const amount = blocked ? Math.max(1, Math.round(raw * guard.keep)) : raw;
    if (blocked) {
      this.stats.blocked++;
      this.events.push({ type: 'block', x: p.x, y: p.y, amount: raw - amount });
    }
    this.stats.damageTaken += Math.min(p.hp, amount);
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

  /** Scripted-test helper: a lethal hit on the hero. */
  strikePlayer(): void {
    this.hurtPlayer(1e6, this.player.x + 1, this.player.y);
  }

  /** Scripted-test helper: finishes the awake boss with one hit. */
  finishBoss(): void {
    const e = this.activeBoss;
    if (e && e.mode !== 'dead') this.damageEnemy(e, e.hp, 0, e.x, e.y, true, 0);
  }

  /** Brings a fallen hero back where they fell, at full HP and without the XP loss. */
  reviveHere(): void {
    const p = this.player;
    if (p.mode !== 'dead') return;
    p.mode = 'free';
    p.modeTime = 0;
    p.comboStep = 0;
    p.hp = p.maxHp;
    p.iframes = RESPAWN_IFRAMES;
    this.bolts = [];
    for (const e of this.spawner.enemies) {
      if (e.mode === 'dead') continue;
      e.telegraph = null;
      if (e.mode !== 'idle') { e.mode = 'idle'; e.modeTime = 0; }
    }
    this.events.push({ type: 'respawn' });
  }

  private updateLife(dt: number): void {
    const p = this.player;
    if (p.mode === 'dead') {
      p.deadTime += dt;
      if (p.deadTime >= RESPAWN_DELAY) {
        p.mode = 'free';
        p.modeTime = 0;
        p.comboStep = 0;
        const spot = this.world.openSpot(p.respawnX, p.respawnY, p.r) ?? this.start;
        p.x = spot.x;
        p.y = spot.y;
        p.hp = p.maxHp;
        p.xp = Math.floor(p.xp * DEATH_XP_KEEP);
        p.iframes = RESPAWN_IFRAMES;
        this.bolts = [];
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

  /** The town spring heals fully and becomes the respawn point. */
  private drinkSpring(): void {
    const p = this.player;
    const spring = this.town.stations.find((s) => s.kind === 'spring');
    if (!spring || p.mode === 'dead' || Math.hypot(spring.x - p.x, spring.y - p.y) > STATION_REACH) return;
    p.respawnX = spring.x;
    p.respawnY = spring.y + STATION_REACH * 0.6;
    if (p.hp >= p.maxHp) return;
    const amount = p.maxHp - p.hp;
    p.hp = p.maxHp;
    this.events.push({ type: 'heal', x: p.x, y: p.y, amount, source: 'spring' });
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
