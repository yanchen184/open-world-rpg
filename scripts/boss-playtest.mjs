// Boss playtest: picks a hero, walks into the first lair with the debug autopilot and screenshots the warning, the second stage and the kill.
// Usage: node scripts/boss-playtest.mjs <url-with-?debug=1> <outDir> <width> <height> [hero] [chromium|firefox|webkit]
import { chromium, firefox, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [url, outDir, wArg, hArg, heroArg = 'baobo', engineArg = 'chromium'] = process.argv.slice(2);
const width = Number(wArg);
const height = Number(hArg);
const touch = width < 600;
const label = `${engineArg}-${width}-${heroArg}`;
const engines = { chromium, firefox, webkit };
mkdirSync(outDir, { recursive: true });

const browser = await engines[engineArg].launch();
const context = await browser.newContext({
  viewport: { width, height },
  hasTouch: touch,
  isMobile: touch && engineArg !== 'firefox',
  deviceScaleFactor: touch ? 3 : 1,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const shot = (name) => page.screenshot({ path: path.join(outDir, `${label}-${name}.png`) });
const press = (sel) => (touch ? page.tap(sel) : page.click(sel));

const result = { label, steps: [], errors };
try {
  await page.goto(url);
  await page.waitForFunction(() => window.__rpg !== undefined);
  await press(`.hero[data-hero="${heroArg}"]`);
  await press('#btn-start');
  await page.waitForFunction(() => window.__rpg.running);

  const lair = await page.evaluate(() => {
    const r = window.__rpg;
    const p = r.player;
    const l = [...r.lairs].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    r.debug.teleport(l.x - 260, l.y);
    return l;
  });
  result.steps.push(`lair ${lair.boss} at ${Math.round(lair.x)},${Math.round(lair.y)}`);
  await page.waitForFunction(() => window.__rpg.boss !== null, null, { timeout: 15_000 });
  const level = await page.evaluate(() => {
    const r = window.__rpg;
    r.debug.setLevel(r.boss.level);
    r.debug.setAutopilot(true);
    return r.boss.level;
  });
  result.steps.push(`boss awake, level ${level}`);

  await page.waitForFunction(() => window.__rpg.enemies.some((e) => e.telegraph && e.mode === 'windup' && e.kind === window.__rpg.boss?.kind), null, { timeout: 20_000 });
  await page.waitForTimeout(350);
  await shot('01-warning');
  result.steps.push('warning shown');

  await page.waitForFunction(() => window.__rpg.boss?.phase === 2, null, { timeout: 240_000, polling: 200 });
  await page.waitForTimeout(500);
  await shot('02-rage');
  result.steps.push('second stage');

  await page.waitForFunction(() => window.__rpg.defeated.length > 0, null, { timeout: 300_000, polling: 200 });
  await page.waitForTimeout(250);
  await shot('03-down');
  const after = await page.evaluate(() => ({ gold: window.__rpg.gold, bag: window.__rpg.bag, equipment: window.__rpg.equipment, defeated: window.__rpg.defeated, stats: window.__rpg.stats }));
  result.after = after;
  result.steps.push('boss down');
  result.ok = true;
} catch (err) {
  result.ok = false;
  result.failure = String(err);
  await shot('99-failure').catch(() => {});
} finally {
  writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(result, null, 2));
  await browser.close();
}
process.stdout.write(`${label} ok=${result.ok} errors=${errors.length}\n`);
process.exit(result.ok && errors.length === 0 ? 0 : 1);
