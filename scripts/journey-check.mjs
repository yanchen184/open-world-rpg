// Journey check: (lobby sign-in) → pick a hero → town → defeat the nearest boss with the debug autopilot → save at the
// record stone → reload → continue, and checks the hero comes back with the same level, gold, gear and defeated bosses.
// Usage: node scripts/journey-check.mjs <url-with-?debug=1> <outDir> <width> <height> [hero] [chromium|firefox|webkit] [lobby account key]
// With an account key, LIVE_ACCOUNTS_FILE must point at a JSON file { <key>: { email, password } } and the run signs in at the lobby first.
// DPR overrides the touch device scale factor (default 3).
import { chromium, firefox, webkit } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const LOBBY = 'https://game.yanchen.app/';
const [url, outDir, wArg, hArg, heroArg = 'baobo', engineArg = 'chromium', accountKey] = process.argv.slice(2);
const width = Number(wArg);
const height = Number(hArg);
const touch = width < 600;
const dpr = touch ? Number(process.env.DPR ?? 3) : 1;
const label = `${engineArg}-${width}-${heroArg}-${accountKey ? 'lobby' : 'guest'}`;
const engines = { chromium, firefox, webkit };
mkdirSync(outDir, { recursive: true });

const browser = await engines[engineArg].launch();
const context = await browser.newContext({
  viewport: { width, height },
  hasTouch: touch,
  isMobile: touch && engineArg !== 'firefox',
  deviceScaleFactor: dpr,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`); });
const shot = (name) => page.screenshot({
  path: path.join(outDir, `${label}-${name}.png`),
  mask: [page.locator('#lobby-status'), page.locator('#hud-hero')],
  maskColor: '#444',
});
const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
const interact = () => (touch ? page.tap('#btn-act') : page.keyboard.press('KeyE'));

const scan = () => page.evaluate(() => {
  const small = [...document.querySelectorAll('button')]
    .filter((b) => b.offsetParent !== null)
    .map((b) => ({ id: b.id || b.textContent.trim(), r: b.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
    .map(({ id, r }) => `${id} ${Math.round(r.width)}x${Math.round(r.height)}`);
  return { small, overflow: document.documentElement.scrollWidth > window.innerWidth };
});

const state = () => page.evaluate(() => {
  const r = window.__rpg;
  return { hero: r.player.hero, level: r.player.level, gold: r.gold, potions: r.potions, equipment: r.equipment, bag: r.bag, defeated: r.defeated, saveTarget: r.saveTarget };
});

const result = { label, steps: [], errors, seeThrough: [] };
try {
  if (accountKey) {
    const account = JSON.parse(readFileSync(process.env.LIVE_ACCOUNTS_FILE, 'utf8'))[accountKey];
    await page.goto(LOBBY, { waitUntil: 'networkidle' });
    await page.locator('a[href^="/login"]:visible').first().click();
    const form = page.locator('#form-login');
    await form.locator('input[name=email]').fill(account.email);
    await form.locator('input[name=password]').fill(account.password);
    await form.locator('button[type=submit]').click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    result.steps.push('lobby signed in');
  }
  await page.goto(url);
  await page.waitForFunction(() => window.__rpg !== undefined);
  if (!accountKey) await page.evaluate(() => { localStorage.removeItem('owr.save'); localStorage.removeItem('owr.session'); });
  await page.waitForFunction(() => !document.getElementById('lobby-status').textContent.includes('正在連線'), null, { timeout: 20_000 });
  if (accountKey) {
    await page.waitForFunction(() => document.getElementById('lobby-status').textContent.startsWith('大廳帳號'), null, { timeout: 20_000 });
  }
  await page.waitForTimeout(800);
  await shot('01-title');
  result.scans = { title: await scan() };

  await press(`.hero[data-hero="${heroArg}"]`);
  await press('#btn-start');
  await page.waitForFunction(() => window.__rpg.running);
  await page.waitForTimeout(2400);
  result.steps.push(`town: safe=${await page.evaluate(() => window.__rpg.safe)} saveTarget=${await page.evaluate(() => window.__rpg.saveTarget)}`);
  await shot('02-town');
  result.scans.town = await scan();

  const lair = await page.evaluate(() => {
    const r = window.__rpg;
    const p = r.player;
    const l = [...r.lairs].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    r.debug.teleport(l.x - 260, l.y);
    return l;
  });
  await page.waitForFunction(() => window.__rpg.boss !== null, null, { timeout: 20_000 });
  await page.evaluate(() => { const r = window.__rpg; r.debug.setLevel(r.boss.level); r.debug.setAutopilot(true); });
  result.steps.push(`boss ${lair.boss} awake`);
  const fightStart = Date.now();
  let warned = false;
  let respawns = 0;
  while (Date.now() - fightStart < 420_000) {
    const s = await page.evaluate(({ lairX, lairY }) => ({
      down: window.__rpg.defeated.length > 0,
      warn: window.__rpg.enemies.some((e) => e.telegraph && e.mode === 'windup' && e.kind === window.__rpg.boss?.kind),
      see: window.__rpg.seeThrough,
      away: window.__rpg.player.mode !== 'dead' && Math.hypot(window.__rpg.player.x - lairX, window.__rpg.player.y - lairY) > 600,
    }), { lairX: lair.x, lairY: lair.y });
    // A fallen hero wakes in town, out of the boss's reach; walk it back like a player would.
    if (s.away && !s.down) {
      respawns += 1;
      await page.evaluate(({ x, y }) => window.__rpg.debug.teleport(x - 260, y), { x: lair.x, y: lair.y });
    }
    for (const id of s.see) if (!result.seeThrough.includes(id)) result.seeThrough.push(id);
    if (s.warn && !warned) { warned = true; await shot('03-boss-warning'); }
    if (s.down) break;
    await page.waitForTimeout(250);
  }
  await page.evaluate(() => window.__rpg.debug.setAutopilot(false));
  if ((await page.evaluate(() => window.__rpg.defeated.length)) === 0) throw new Error('boss not defeated in 7 minutes');
  result.steps.push(`boss down in ${Math.round((Date.now() - fightStart) / 1000)}s after ${respawns} respawn(s)`);
  await page.waitForTimeout(300);
  await shot('04-boss-down');

  await page.evaluate(() => { const r = window.__rpg; const s = r.town.stations.find((st) => st.kind === 'stone'); r.debug.teleport(s.x, s.y + 30); });
  await page.waitForFunction(() => window.__rpg.station === 'stone', null, { timeout: 8_000 });
  await page.waitForTimeout(300);
  const before = await state();
  await interact();
  await page.waitForFunction(() => (window.__rpg.continueSave?.defeated.length ?? 0) > 0, null, { timeout: 15_000 });
  await page.waitForTimeout(400);
  await shot('05-saved');
  result.before = before;
  result.steps.push(`saved to ${before.saveTarget}`);

  await page.reload();
  await page.waitForFunction(() => window.__rpg !== undefined);
  await page.locator('#btn-continue').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(500);
  await shot('06-title-continue');
  result.continueLabel = await page.locator('#btn-continue').textContent();
  result.scans.continueTitle = await scan();
  await press('#btn-continue');
  await page.waitForFunction(() => window.__rpg.running);
  await page.waitForTimeout(2400);
  await shot('07-restored');
  const after = await state();
  result.after = after;
  const same = (k) => JSON.stringify(before[k]) === JSON.stringify(after[k]);
  result.restored = ['hero', 'level', 'gold', 'potions', 'equipment', 'bag', 'defeated', 'saveTarget'].filter((k) => !same(k));
  result.ok = result.restored.length === 0 && (!accountKey || after.saveTarget === 'server')
    && Object.values(result.scans).every((s) => s.small.length === 0 && !s.overflow);
} catch (e) {
  result.ok = false;
  result.failure = String(e);
  await shot('99-failure').catch(() => {});
} finally {
  writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(result, null, 2));
  await browser.close();
}
process.stdout.write(`${label} ok=${result.ok} errors=${errors.length} mismatched=${(result.restored ?? []).join(',') || '-'} seeThrough=${result.seeThrough.join(',') || '-'} ${result.failure ?? ''}\n`);
process.exit(result.ok && errors.length === 0 ? 0 : 1);
