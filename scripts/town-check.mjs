// Town check: starts a game, visits the spring, the shop (buys a potion and a charm) and the record stone (saves), screenshots each, and scans touch targets.
// Usage: node scripts/town-check.mjs <url-with-?debug=1> <outDir> <width> <height> [hero] [chromium|firefox|webkit]
import { chromium, firefox, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [url, outDir, wArg, hArg, heroArg = 'baobo', engineArg = 'chromium'] = process.argv.slice(2);
const width = Number(wArg);
const height = Number(hArg);
const touch = width < 600;
const label = `${engineArg}-${width}-${heroArg}-town`;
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

/** Visible buttons smaller than 44px and horizontal overflow. */
const scan = () => page.evaluate(() => {
  const small = [...document.querySelectorAll('button')]
    .filter((b) => b.offsetParent !== null)
    .map((b) => ({ id: b.id || b.textContent.trim(), r: b.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
    .map(({ id, r }) => `${id} ${Math.round(r.width)}x${Math.round(r.height)}`);
  return { small, overflow: document.documentElement.scrollWidth > window.innerWidth };
});

const goTo = async (kind) => {
  await page.evaluate((k) => {
    const r = window.__rpg;
    const s = r.town.stations.find((st) => st.kind === k);
    r.debug.teleport(s.x, s.y + 30);
  }, kind);
  await page.waitForFunction((k) => window.__rpg.station === k || (k === 'spring' && window.__rpg.player.hp === window.__rpg.player.maxHp), kind, { timeout: 5_000 });
  await page.waitForTimeout(400);
};

const result = { label, steps: [], scans: {}, errors };
try {
  await page.goto(url);
  await page.evaluate(() => localStorage.removeItem('owr.save'));
  await page.waitForFunction(() => window.__rpg !== undefined);
  await press(`.hero[data-hero="${heroArg}"]`);
  await press('#btn-start');
  await page.waitForFunction(() => window.__rpg.running);
  await page.waitForTimeout(2600);
  result.steps.push(`safe at start: ${await page.evaluate(() => window.__rpg.safe)}`);
  await shot('01-town');
  result.scans.field = await scan();

  await goTo('spring');
  result.steps.push(`spring hp ${await page.evaluate(() => `${window.__rpg.player.hp}/${window.__rpg.player.maxHp}`)}`);
  await shot('02-spring');

  await goTo('shop');
  await page.evaluate(() => window.__rpg.debug.addGold(300));
  await shot('03-shop-near');
  if (touch) await page.tap('#btn-act'); else await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__rpg.shopOpen && window.__rpg.paused);
  await page.locator('#shop-buy .shop-row').first().locator('button').click();
  await page.locator('#shop-buy .shop-row', { hasText: '草籽護符' }).locator('button').click();
  const after = await page.evaluate(() => ({ gold: window.__rpg.gold, potions: window.__rpg.potions, eq: window.__rpg.equipment }));
  result.steps.push(`bought: gold ${after.gold}, potions ${after.potions}, charm ${after.eq.charm}`);
  await shot('04-shop');
  result.scans.shop = await scan();
  await press('#btn-shop-close');
  await page.waitForFunction(() => !window.__rpg.shopOpen && !window.__rpg.paused);

  await goTo('stone');
  await shot('05-stone-near');
  if (touch) await page.tap('#btn-act'); else await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('owr.save') ?? 'null'));
  result.steps.push(`saved: ${saved ? `Lv${saved.level} gold ${saved.gold} potions ${saved.potions} charm ${saved.equipment.charm}` : 'none'}`);
  await shot('06-saved');

  result.ok = errors.length === 0 && saved !== null && after.potions === 1 && after.eq.charm === 'seedcharm'
    && result.scans.field.small.length === 0 && result.scans.shop.small.length === 0 && !result.scans.field.overflow;
} catch (e) {
  result.ok = false;
  result.failure = String(e);
  await shot('99-failure').catch(() => {});
} finally {
  writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  await browser.close();
}
