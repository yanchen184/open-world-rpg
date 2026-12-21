// Takes the gameplay screenshot the store covers are cut from (a boss lair, 1920x1080 at 1.5x).
// Run from the repo root: node crazygames/boundless-atlas/test/cover-shot.mjs <hires-dir>
// then: python crazygames/tools/make_covers.py <hires-dir> boundless-atlas
import fs from 'node:fs';
import path from 'node:path';
import { unzipToTemp, serve } from '../../tools/harness.mjs';
import { openCrazy } from '../../tools/cg-harness.mjs';

const SLUG = 'boundless-atlas';
const outDir = path.resolve(process.argv[2] ?? 'hires', SLUG);
fs.mkdirSync(outDir, { recursive: true });
const zip = unzipToTemp(path.resolve('crazygames', SLUG, `${SLUG}-crazygames.zip`));
const server = await serve(zip.dir);
const { browser, page } = await openCrazy(`${server.url}?debug=1`, { viewport: { width: 1280, height: 720 }, gpu: true, scale: 1.5 });
await page.waitForFunction(() => window.__rpg, null, { timeout: 20000 });
await page.locator('#btn-start').click();
await page.waitForFunction(() => window.__rpg.running);
await page.locator('.cg-tip-skip').click();
await page.evaluate(() => {
  const r = window.__rpg;
  const t = r.town;
  const l = [...r.lairs].sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
  r.debug.setLevel(6);
  r.debug.teleport(l.x - 200, l.y + 40);
});
await page.waitForFunction(() => window.__rpg.boss !== null, null, { timeout: 20000 });
await page.waitForTimeout(700);
// The store art shows the world only: the DOM HUD, hints and buttons are hidden.
await page.addStyleTag({ content: 'body > *:not(#game) { visibility: hidden !important; }' });
await page.waitForTimeout(100);
await page.screenshot({ path: path.join(outDir, '02-boss.png') });
console.log(path.join(outDir, '02-boss.png'));
await browser.close();
server.close();
