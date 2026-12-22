// Screenshots the spawn of two CrazyGames builds with the same seed, for comparing art side by side.
// Run from the repo root: node crazygames/boundless-atlas/test/compare-shot.mjs <distA> <distB> <outDir> [seed] [width] [height]
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '../../tools/harness.mjs';
import { openCrazy } from '../../tools/cg-harness.mjs';

const [distA, distB, outArg, seed = '45', w = '1440', h = '900'] = process.argv.slice(2);
const outDir = path.resolve(outArg);
fs.mkdirSync(outDir, { recursive: true });
const size = { width: Number(w), height: Number(h) };

for (const [tag, dir] of [['a', distA], ['b', distB]]) {
  const server = await serve(path.resolve(dir));
  const { browser, page } = await openCrazy(`${server.url}?debug=1&seed=${seed}`, { viewport: size, gpu: true });
  await page.waitForFunction(() => window.__rpg, null, { timeout: 20000 });
  await page.locator('#btn-start').click();
  await page.waitForFunction(() => window.__rpg.running);
  const skip = page.locator('.cg-tip-skip');
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.waitForTimeout(800);
  const file = path.join(outDir, `spawn-${tag}-${size.width}.png`);
  await page.screenshot({ path: file });
  console.log(file);
  await browser.close();
  server.close();
}
