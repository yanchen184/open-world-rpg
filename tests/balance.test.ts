/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { HERO_ORDER, type HeroId } from '../src/game/defs';
import { runBalance, type BalanceRow } from './balanceBot';

const SECONDS = 180;
const SEEDS = [11, 4242, 90210] as const;
/** No hero may fall outside these bands around the four-hero mean. */
const KILL_BAND = 0.2;
const DAMAGE_BAND = 0.45;

function averaged(hero: HeroId): BalanceRow {
  const runs = SEEDS.map((s) => runBalance(hero, SECONDS, s));
  const mean = (f: (r: BalanceRow) => number): number => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  return { hero, kills: mean((r) => r.kills), avgKillTime: mean((r) => r.avgKillTime), damageTaken: mean((r) => r.damageTaken), blocked: mean((r) => r.blocked), deaths: mean((r) => r.deaths) };
}

function table(rows: readonly BalanceRow[]): string {
  const head = '| 主角 | 3 分鐘擊殺 | 平均擊殺時間 (秒) | 承受傷害 | 盾擋次數 | 倒下 |\n|---|---|---|---|---|---|';
  const body = rows.map((r) => `| ${r.hero} | ${r.kills.toFixed(1)} | ${r.avgKillTime.toFixed(1)} | ${r.damageTaken.toFixed(0)} | ${r.blocked.toFixed(1)} | ${r.deaths.toFixed(1)} |`);
  return [head, ...body].join('\n');
}

describe('hero balance', () => {
  it('keeps every hero within reach of the others on the same three-minute roster', () => {
    const rows = HERO_ORDER.map(averaged);
    if (process.env.BALANCE_REPORT) process.stdout.write(`\n${table(rows)}\n`);
    const meanKills = rows.reduce((a, r) => a + r.kills, 0) / rows.length;
    const meanDamage = rows.reduce((a, r) => a + r.damageTaken, 0) / rows.length;
    for (const r of rows) {
      expect(Math.abs(r.kills - meanKills) / meanKills, `${r.hero} kills`).toBeLessThanOrEqual(KILL_BAND);
      expect(Math.abs(r.damageTaken - meanDamage) / meanDamage, `${r.hero} damage`).toBeLessThanOrEqual(DAMAGE_BAND);
    }
  }, 120_000);
});
