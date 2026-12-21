// Scripted playtest: a bot plays for a fixed time at a given viewport and reports errors, fps and stats.
// Usage: node scripts/playtest.mjs <url> <outDir> <width> <height> <seconds> [hero] [chromium|webkit] [video]
import { chromium, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [url, outDir, wArg, hArg, secArg, heroArg = 'baobo', engineArg = 'chromium', videoArg] = process.argv.slice(2);
const width = Number(wArg);
const height = Number(hArg);
const seconds = Number(secArg);
const touch = width < 600;
const label = `${engineArg}-${width}-${heroArg}`;
const ranged = heroArg === 'jimmy';
mkdirSync(outDir, { recursive: true });

const browser = await (engineArg === 'webkit' ? webkit : chromium).launch();
const context = await browser.newContext({
  viewport: { width, height },
  hasTouch: touch,
  isMobile: touch,
  deviceScaleFactor: touch ? 3 : 1,
  ...(videoArg === 'video' ? { recordVideo: { dir: path.join(outDir, `video-${label}`), size: { width, height } } } : {}),
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

await page.goto(url);
await page.waitForFunction(() => window.__rpg !== undefined);
await page.waitForTimeout(800);
const heroCard = page.locator(`.hero[data-hero="${heroArg}"]`);
if (touch) await heroCard.tap(); else await heroCard.click();
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(outDir, `${label}-01-title.png`) });
if (touch) await page.tap('#btn-start'); else await page.click('#btn-start');
await page.waitForFunction(() => window.__rpg.running);

const cdp = touch && engineArg === 'chromium' ? await context.newCDPSession(page) : null;
const stickBase = { x: Math.round(width * 0.25), y: Math.round(height * 0.72) };
const attackBox = touch ? await page.locator('#btn-attack').boundingBox() : null;
const dodgeBox = touch ? await page.locator('#btn-dodge').boundingBox() : null;
const centre = (b) => ({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
let stickDown = false;
let stickPoint = stickBase;
const touchPoints = (extra) => [...(stickDown ? [{ ...stickPoint, id: 1 }] : []), ...(extra ? [extra] : [])];

async function stick(dx, dy) {
  if (!cdp) return;
  const target = { x: Math.round(stickBase.x + dx * 50), y: Math.round(stickBase.y + dy * 50) };
  if (dx === 0 && dy === 0) {
    if (stickDown) { stickDown = false; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    return;
  }
  if (!stickDown) {
    stickDown = true;
    stickPoint = stickBase;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoints() });
  }
  stickPoint = target;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touchPoints() });
}

async function tapButton(box) {
  if (!cdp) { const c = centre(box); await page.touchscreen.tap(c.x, c.y); return; }
  const p = { ...centre(box), id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoints(p) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: touchPoints() });
}

const held = new Set();
async function keys(dx, dy) {
  const want = new Set();
  if (dx > 0.38) want.add('KeyD');
  if (dx < -0.38) want.add('KeyA');
  if (dy > 0.38) want.add('KeyS');
  if (dy < -0.38) want.add('KeyW');
  for (const k of held) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}

const move = (dx, dy) => (cdp ? stick(dx, dy) : keys(dx, dy));
const attack = () => (touch ? tapButton(attackBox) : page.keyboard.press('KeyJ'));
const dodge = () => (touch ? tapButton(dodgeBox) : page.keyboard.press('Space'));

const start = Date.now();
let wander = Math.random() * Math.PI * 2;
let wanderAt = 0;
let shots = 0;
let lastPos = null;
let lastPosAt = 0;
const shotTimes = [0.15, 0.5, 0.8].map((f) => f * seconds);
while (Date.now() - start < seconds * 1000) {
  const t = (Date.now() - start) / 1000;
  if (shots < shotTimes.length && t >= shotTimes[shots]) {
    shots++;
    await page.screenshot({ path: path.join(outDir, `${label}-0${shots + 1}-play.png`) });
  }
  const s = await page.evaluate(() => ({ threat: window.__rpg.threat, mode: window.__rpg.player.mode, x: window.__rpg.player.x, y: window.__rpg.player.y, hp: window.__rpg.player.hp, maxHp: window.__rpg.player.maxHp }));
  if (s.mode === 'dead') { await move(0, 0); await page.waitForTimeout(200); continue; }
  if (!lastPos || Math.hypot(s.x - lastPos.x, s.y - lastPos.y) > 30) { lastPos = { x: s.x, y: s.y }; lastPosAt = t; }
  else if (t - lastPosAt > 1.2) { wander += Math.PI * (0.5 + Math.random()); wanderAt = t + 4; lastPosAt = t; }
  const { danger, escape, nearest } = s.threat;
  if (danger && escape !== null) {
    await move(Math.cos(escape), Math.sin(escape));
    if (Math.random() < 0.3) await dodge();
  } else if (nearest && nearest.d < (ranged ? 240 : 64)) {
    await move(0, 0);
    await attack();
  } else if (nearest && nearest.d < 420 && s.hp > s.maxHp * 0.25) {
    await move(nearest.dx / nearest.d, nearest.dy / nearest.d);
  } else {
    if (t > wanderAt) { wander += (Math.random() - 0.5) * 1.6; wanderAt = t + 6; }
    await move(Math.cos(wander), Math.sin(wander));
  }
  await page.waitForTimeout(90);
}
await move(0, 0);
await page.screenshot({ path: path.join(outDir, `${label}-05-end.png`) });
if (touch) {
  // Pause screen through the on-screen button.
  await page.tap('#btn-pause');
} else {
  await page.keyboard.press('Escape');
}
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outDir, `${label}-06-pause.png`) });

const result = await page.evaluate(() => ({
  fpsSamples: window.__rpg.fpsSamples, projectiles: window.__rpg.projectiles, stats: window.__rpg.stats, player: window.__rpg.player, biome: window.__rpg.biome,
}));
const fps = result.fpsSamples;
const sorted = [...fps].sort((a, b) => a - b);
const report = {
  viewport: label, seconds, touch, errors,
  fps: { avg: +(fps.reduce((a, b) => a + b, 0) / fps.length).toFixed(1), min: sorted[0], p5: sorted[Math.floor(sorted.length * 0.05)], samples: fps.length },
  hero: result.player.hero, browser: engineArg, projectiles: result.projectiles,
  stats: result.stats, player: { level: result.player.level, hp: Math.round(result.player.hp), maxHp: result.player.maxHp }, biome: result.biome,
};
writeFileSync(path.join(outDir, `${label}-report.json`), JSON.stringify(report, null, 2));
await context.close();
await browser.close();
process.stdout.write(`${JSON.stringify(report)}\n`);
process.exit(errors.length === 0 ? 0 : 1);
