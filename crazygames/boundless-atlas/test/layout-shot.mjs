// Screenshots of the HUD at several window sizes plus a check that no two visible HUD boxes overlap.
// Run from the repo root after `npm run build:crazygames`:
//   node crazygames/boundless-atlas/test/layout-shot.mjs <out-dir>
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '../../tools/harness.mjs';
import { openCrazy } from '../../tools/cg-harness.mjs';

const outDir = path.resolve(process.argv[2] ?? 'layout-shots');
fs.mkdirSync(outDir, { recursive: true });
const SIZES = [
  { name: '1440', viewport: { width: 1440, height: 900 } },
  { name: '800x450', viewport: { width: 800, height: 450 } },
  { name: '700', viewport: { width: 700, height: 900 }, phone: true },
  { name: '560', viewport: { width: 560, height: 900 }, phone: true },
  { name: '431', viewport: { width: 431, height: 900 }, phone: true },
  { name: '390', viewport: { width: 390, height: 844 }, phone: true },
];
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

// Every HUD box that can be on screen during play.
const HUD_BOXES = `(() => {
  const sel = ['.hud-left', '.hud-right', '#boss', '#banner.show', '.cg-tip', '.cg-offer', '#keys-hint', '#touch .stick-base', '#touch button', '#actions button'];
  const boxes = [];
  for (const s of sel) for (const el of document.querySelectorAll(s)) {
    const st = getComputedStyle(el);
    if (el.closest('[hidden]') || st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    boxes.push({ s, x: r.x, y: r.y, w: r.width, h: r.height, out: r.x < 0 || r.y < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 });
  }
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.s === b.s) continue;
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hits.push(a.s + ' x ' + b.s);
  }
  return { hits, out: boxes.filter((b) => b.out).map((b) => b.s) };
})()`;

const server = await serve(path.resolve('dist-crazygames'));
const report = [];
for (const size of SIZES) {
  const { browser, page, log } = await openCrazy(`${server.url}?debug=1`, {
    gpu: true, viewport: size.viewport, isMobile: !!size.phone, hasTouch: !!size.phone, userAgent: size.phone ? PHONE_UA : undefined,
  });
  await page.waitForFunction(() => window.__rpg, null, { timeout: 20000 });
  await page.locator('#btn-start').click();
  await page.waitForFunction(() => window.__rpg.running);
  const shots = [];
  const shoot = async (tag) => {
    const file = path.join(outDir, `${size.name}-${tag}.png`);
    await page.screenshot({ path: file });
    const check = await page.evaluate(HUD_BOXES);
    shots.push({ tag, file, ...check });
  };
  await page.waitForTimeout(600);
  await shoot('start');
  await page.locator('.cg-tip-skip').click().catch(() => {});
  const lairs = await page.evaluate(() => window.__rpg.lairs.map((l) => ({ x: l.x, y: l.y, biome: l.biome })));
  for (const l of lairs) {
    await page.evaluate(({ x, y }) => window.__rpg.debug.teleport(x - 420, y + 40), l);
    await page.waitForTimeout(500);
    await shoot(`region-${l.biome}`);
  }
  const first = lairs[0];
  await page.evaluate(({ x, y }) => { window.__rpg.debug.setLevel(8); window.__rpg.debug.teleport(x - 200, y + 40); }, first);
  await page.waitForFunction(() => window.__rpg.boss !== null, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  await shoot('boss');
  report.push({ size: size.name, errors: log.pageErrors, shots });
  await browser.close();
}
server.close();
fs.writeFileSync(path.join(outDir, 'layout.json'), JSON.stringify(report, null, 2));
let bad = 0;
for (const r of report) for (const s of r.shots) {
  if (s.hits.length || s.out.length) { bad++; console.log(`${r.size} ${s.tag}: overlap ${s.hits.join(', ') || '-'} | off-screen ${s.out.join(', ') || '-'}`); }
}
console.log(`${report.length} sizes, ${bad} screens with HUD overlap → ${outDir}`);
process.exitCode = bad ? 1 : 0;
