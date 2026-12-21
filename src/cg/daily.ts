/** Daily goals: three goals a day, the same for every player on that date, with a streak bonus. */

export type GoalKind = 'kills' | 'gold' | 'campfires' | 'distance' | 'evades' | 'levelups' | 'potions';

export interface GoalDef {
  readonly kind: GoalKind;
  readonly target: number;
  readonly reward: number;
}

export interface DailyState {
  readonly date: string;
  readonly goals: readonly GoalDef[];
  readonly progress: readonly number[];
  readonly claimed: readonly boolean[];
  /** Days in a row with all three goals done, ending at `lastFullDay`. */
  readonly streak: number;
  readonly lastFullDay: string | null;
}

export const GOAL_POOL: readonly GoalDef[] = [
  { kind: 'kills', target: 20, reward: 60 },
  { kind: 'gold', target: 120, reward: 50 },
  { kind: 'campfires', target: 2, reward: 60 },
  { kind: 'distance', target: 400, reward: 50 },
  { kind: 'evades', target: 10, reward: 50 },
  { kind: 'levelups', target: 2, reward: 60 },
  { kind: 'potions', target: 1, reward: 40 },
];

export const GOALS_PER_DAY = 3;
export const STREAK_BONUS = 40;
export const STREAK_CAP = 5;

export function dateKey(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function goalsFor(date: string): readonly GoalDef[] {
  const pool = [...GOAL_POOL];
  const picked: GoalDef[] = [];
  let h = hash(date);
  while (picked.length < GOALS_PER_DAY) {
    const i = h % pool.length;
    picked.push(pool.splice(i, 1)[0] as GoalDef);
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  }
  return picked;
}

function previousDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return dateKey(new Date(y, m - 1, d - 1));
}

/** Today's state: yesterday's progress is dropped, the streak survives only if yesterday was completed. */
export function rollOver(prev: DailyState | null, today: string): DailyState {
  if (prev && prev.date === today) return prev;
  const keepStreak = prev !== null && prev.lastFullDay !== null && prev.lastFullDay === previousDay(today);
  const goals = goalsFor(today);
  return {
    date: today,
    goals,
    progress: goals.map(() => 0),
    claimed: goals.map(() => false),
    streak: keepStreak && prev ? prev.streak : 0,
    lastFullDay: prev?.lastFullDay ?? null,
  };
}

export interface Advance {
  readonly state: DailyState;
  /** Indexes of goals completed by this step. */
  readonly completed: readonly number[];
  /** Gold earned by this step (goal rewards plus the streak bonus). */
  readonly gold: number;
  readonly allDone: boolean;
}

export function streakBonus(streak: number): number {
  return STREAK_BONUS * Math.min(streak, STREAK_CAP);
}

/** Adds `amount` to every goal of `kind`; completing goals pays out, completing all three extends the streak. */
export function advance(state: DailyState, kind: GoalKind, amount: number): Advance {
  if (amount <= 0) return { state, completed: [], gold: 0, allDone: false };
  const progress = state.goals.map((g, i) => (g.kind === kind ? Math.min(g.target, (state.progress[i] ?? 0) + amount) : state.progress[i] ?? 0));
  const completed = state.goals.flatMap((g, i) => (!state.claimed[i] && (progress[i] ?? 0) >= g.target ? [i] : []));
  if (completed.length === 0) return { state: { ...state, progress }, completed, gold: 0, allDone: false };
  const claimed = state.claimed.map((c, i) => c || completed.includes(i));
  let gold = completed.reduce((sum, i) => sum + (state.goals[i]?.reward ?? 0), 0);
  const allDone = claimed.every(Boolean);
  let { streak, lastFullDay } = state;
  if (allDone) {
    streak += 1;
    lastFullDay = state.date;
    gold += streakBonus(streak);
  }
  return { state: { ...state, progress, claimed, streak, lastFullDay }, completed, gold, allDone };
}

export function parseDaily(text: string | null): DailyState | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null;
    const goals = goalsFor(r.date);
    const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0)) : []);
    const progress = goals.map((_, i) => nums(r.progress)[i] ?? 0);
    const claimed = goals.map((_, i) => (Array.isArray(r.claimed) ? r.claimed[i] === true : false));
    const streak = typeof r.streak === 'number' && Number.isFinite(r.streak) ? Math.max(0, Math.floor(r.streak)) : 0;
    const lastFullDay = typeof r.lastFullDay === 'string' ? r.lastFullDay : null;
    return { date: r.date, goals, progress, claimed, streak, lastFullDay };
  } catch {
    return null;
  }
}

export const serializeDaily = (s: DailyState): string =>
  JSON.stringify({ date: s.date, progress: s.progress, claimed: s.claimed, streak: s.streak, lastFullDay: s.lastFullDay });
