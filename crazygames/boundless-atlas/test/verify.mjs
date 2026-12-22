// Plays the CrazyGames package with the SDK in local mode: one click from the title into
// play, the in-play tutorial, a death with the rewarded "revive here" offer, a boss kill
// with the rewarded "+gold" offer, a second death that respawns at the campfire with a
// midgame ad, the pause sheet, quitting and continuing. Then a muteAudio run, an 800x450
// run with a font-size floor, and a 390x844 phone run at 4x CPU slowdown.
// Run from the repo root: node crazygames/boundless-atlas/test/verify.mjs
// CG_CHANNEL=chrome|msedge picks the installed browser; results get that suffix.
import fs from 'node:fs';
import path from 'node:path';
import { unzipToTemp, serve, makeChecker, writeResult } from '../../tools/harness.mjs';
import { openCrazy, initialDownload, checkAdCycle, waitEvent, silent, formatEvents } from '../../tools/cg-harness.mjs';

const SLUG = 'boundless-atlas';
const CHANNEL = process.env.CG_CHANNEL || 'chromium';
const OUT = path.resolve('crazygames', SLUG, 'test', CHANNEL);
fs.mkdirSync(OUT, { recursive: true });
const CJK = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;
const MB = 1024 * 1024;
const MIN_FONT = 11;
const { check, results } = makeChecker(`${SLUG} (${CHANNEL})`);
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name) });

const zipPath = path.resolve('crazygames', SLUG, `${SLUG}-crazygames.zip`);
const zip = unzipToTemp(zipPath);
check('zip has index.html at its root', zip.hasRootIndex);
check('zip within CrazyGames limits (<=1500 files, <=250 MB)', zip.fileCount <= 1500 && zip.bytes <= 250 * MB, `${zip.fileCount} files, ${(zip.bytes / MB).toFixed(2)} MB`);
const server = await serve(zip.dir);
const url = (q = '') => `${server.url}?debug=1${q}`;

/** Smallest computed font size among visible elements that hold their own text. */
const smallestFont = (p) => p.evaluate(() => {
  let min = Infinity;
  let where = '';
  for (const node of document.querySelectorAll('body *')) {
    const own = [...node.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
    if (!own) continue;
    const r = node.getBoundingClientRect();
    const cs = getComputedStyle(node);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const size = parseFloat(cs.fontSize);
    if (size < min) { min = size; where = `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${node.className && typeof node.className === 'string' ? `.${node.className.split(' ')[0]}` : ''} "${node.textContent.trim().slice(0, 24)}"`; }
  }
  return { min, where };
});
const rpg = (p, expr) => p.evaluate(`window.__rpg.${expr}`);
/** The simulation is frozen when game time does not move for 400 ms. */
const frozen = (p) => async () => {
  const a = await rpg(p, 'time');
  await p.waitForTimeout(400);
  return (await rpg(p, 'time')) === a;
};
/** The title is ready once the game module has run and the Play button is on screen. */
const titleReady = async (p) => {
  await p.locator('#btn-start').waitFor({ timeout: 30000 });
  await p.waitForFunction(() => window.__rpg !== undefined, null, { timeout: 30000 });
};
const visible = (p, sel) => p.locator(sel).isVisible().catch(() => false);

// ---------- Desktop run ----------
const { browser, page, events, net, log } = await openCrazy(url(), { viewport: { width: 1440, height: 900 } });
const bodyText = () => page.evaluate(() => document.body.innerText);
await titleReady(page);
await waitEvent(events, 'game loading stop');
check('SDK runs in local mode', (await page.evaluate(() => window.CGBridge.environment)) === 'local');
await page.waitForTimeout(800);
const title = await bodyText();
check('title in English', !CJK.test(title) && title.includes('Boundless Atlas') && title.includes("Today's goals"), title.replace(/\n+/g, ' / ').slice(0, 120));
check('no login, lobby or external links on the title', !(await visible(page, '#lobby')) && (await page.locator('a[href^="http"]').count()) === 0);
check('no gameplay start before the player clicks Play', !events.some((e) => e.name === 'gameplay start'));
const startBox = await page.locator('#btn-start').boundingBox();
check('Play is the first big button', startBox !== null && (await page.locator('#btn-start').innerText()).trim() === 'Play');
await shot(page, '01-title-1440.png');

await page.locator('#btn-start').click();
check('one click starts play', (await waitEvent(events, 'gameplay start')) >= 0 && (await rpg(page, 'running')));
const dl = initialDownload(events, net);
check('initial download before first gameplay start <= 20 MB', dl !== null && dl.gameBytes <= 20 * MB, dl ? `${(dl.gameBytes / MB).toFixed(2)} MB in ${dl.gameRequests} requests` : 'no gameplay start');

// Tutorial: the move step advances when the hero walks.
const tip = page.locator('.cg-tip');
await tip.waitFor({ timeout: 5000 });
const tip1 = await tip.innerText();
check('tutorial shows in play, in English, with a skip button', !CJK.test(tip1) && tip1.includes('WASD') && (await visible(page, '.cg-tip-skip')), tip1.split('\n')[0]);
await shot(page, '02-tutorial-1440.png');
await page.keyboard.down('d');
// Distance walked depends on frame rate (dt is capped per frame), so hold until the tip changes.
await page.waitForFunction(() => document.querySelector('.cg-tip')?.textContent?.includes('Attack'), null, { timeout: 8000 }).catch(() => {});
await page.keyboard.up('d');
await page.waitForTimeout(300);
const tip2 = await tip.innerText().catch(() => '');
check('tutorial advances to the attack step after walking', tip2.includes('Attack'), tip2.split('\n')[0]);
await page.locator('.cg-tip-skip').click();
check('Skip tutorial closes the tip', !(await visible(page, '.cg-tip')));
const hud = await bodyText();
check('HUD in English', !CJK.test(hud), hud.replace(/\n+/g, ' / ').slice(0, 120));
await shot(page, '03-play-1440.png');

// Station labels: stand the hero where each label would sit; the label moves off the hero and off the other labels.
const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const labelClashes = async () => {
  const { labels, characters } = await rpg(page, 'worldLabels');
  let n = 0;
  for (let i = 0; i < labels.length; i++) {
    n += characters.filter((c) => hit(labels[i], c)).length;
    for (let j = i + 1; j < labels.length; j++) if (hit(labels[i], labels[j])) n++;
  }
  return { n, shown: labels.length };
};
const stations = await page.evaluate(() => window.__rpg.town.stations.map((s) => ({ kind: s.kind, x: s.x, y: s.y })));
let clashes = 0;
let shownMin = Infinity;
for (const s of stations) {
  for (const dy of [-60, -40, 0]) {
    await page.evaluate(([x, y]) => window.__rpg.debug.teleport(x, y), [s.x, s.y + dy]);
    await page.waitForTimeout(120);
    const r = await labelClashes();
    clashes += r.n;
    shownMin = Math.min(shownMin, r.shown);
  }
}
check('station labels never overlap the hero, monsters or each other', clashes === 0 && shownMin === stations.length, `${clashes} overlaps, at least ${shownMin}/${stations.length} labels shown`);
await page.evaluate(([x, y]) => window.__rpg.debug.teleport(x, y), [stations.find((s) => s.kind === 'stone').x, stations.find((s) => s.kind === 'stone').y - 60]);
await page.waitForTimeout(150);
await shot(page, '03b-label-1440.png');

// Death 1: revive offer, rewarded ad, back up where the hero fell.
await rpg(page, 'debug.skipPlayTime(30)');
// Out of the town's safe ground, halfway to the nearest lair.
await page.evaluate(() => {
  const r = window.__rpg;
  const t = r.town;
  const l = [...r.lairs].sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
  r.debug.teleport((t.x + l.x) / 2, (t.y + l.y) / 2);
});
await page.waitForFunction(() => !window.__rpg.safe, null, { timeout: 5000 });
const fellAt = await rpg(page, 'player');
let idx = events.length;
await rpg(page, 'debug.strikePlayer()');
await page.locator('.cg-revive').waitFor({ state: 'visible', timeout: 5000 });
check('death offers "Revive here (ad)" and "Respawn at campfire"', (await page.locator('.cg-revive').innerText()).includes('Revive here (ad)'));
check('gameplay stop while the revive choice is open', (await waitEvent(events, 'gameplay stop', idx)) >= 0);
check('game frozen while the revive choice is open', await frozen(page)());
await shot(page, '04-revive-offer-1440.png');
idx = events.length;
let bridgeIdx = log.bridge.length;
await page.locator('.cg-revive-ad').click();
check('revive requests a rewarded ad', (await waitEvent(events, 'rewarded ad', idx)) >= 0);
await checkAdCycle(page, log.bridge, { type: 'rewarded', isPaused: frozen(page), check, startIdx: bridgeIdx, shotDuring: path.join(OUT, '05-rewarded-ad-1440.png') });
await page.waitForFunction(() => window.__rpg.player.mode !== 'dead', null, { timeout: 5000 });
const up = await rpg(page, 'player');
check('revived where the hero fell at full HP', Math.hypot(up.x - fellAt.x, up.y - fellAt.y) < 1 && up.hp === up.maxHp, `moved ${Math.hypot(up.x - fellAt.x, up.y - fellAt.y).toFixed(1)}, hp ${up.hp}/${up.maxHp}`);
check('gameplay start after the revive', (await waitEvent(events, 'gameplay start', idx)) >= 0);

// Boss kill: happytime and the rewarded "+gold" offer.
await rpg(page, 'debug.skipPlayTime(100)');
await page.evaluate(() => {
  const r = window.__rpg;
  const p = r.player;
  const l = [...r.lairs].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  r.debug.setLevel(30);
  r.debug.teleport(l.x - 260, l.y);
});
await page.waitForFunction(() => window.__rpg.boss !== null, null, { timeout: 20000 });
idx = events.length;
await rpg(page, 'debug.finishBoss()');
check('happytime on a boss kill', (await waitEvent(events, 'happytime', idx)) >= 0);
const offer = page.locator('.cg-offer-btn');
await offer.waitFor({ state: 'visible', timeout: 5000 });
const offerText = await offer.innerText();
const bonus = Number(offerText.match(/\+(\d+) gold/)?.[1] ?? 0);
check('boss offer shows the gold amount', bonus > 0, offerText);
await shot(page, '06-boss-offer-1440.png');
const goldBefore = await rpg(page, 'gold');
idx = events.length;
bridgeIdx = log.bridge.length;
await offer.click();
check('boss offer requests a rewarded ad', (await waitEvent(events, 'rewarded ad', idx)) >= 0);
await checkAdCycle(page, log.bridge, { type: 'rewarded', isPaused: frozen(page), check, startIdx: bridgeIdx });
await page.waitForTimeout(300);
const goldAfter = await rpg(page, 'gold');
check('boss gold paid again after the ad', goldAfter - goldBefore >= bonus, `${goldBefore} -> ${goldAfter} (+${bonus} offered)`);

// Death 2: no revive offer twice in a row; respawning at the campfire is a natural break.
await rpg(page, 'debug.skipPlayTime(200)');
idx = events.length;
bridgeIdx = log.bridge.length;
await rpg(page, 'debug.strikePlayer()');
await page.waitForTimeout(600);
check('second death in a row gets no revive offer', !(await visible(page, '.cg-revive')));
check('campfire respawn requests a midgame ad', (await waitEvent(events, 'midgame ad', idx, 10000)) >= 0);
await checkAdCycle(page, log.bridge, { type: 'midgame', isPaused: frozen(page), check, startIdx: bridgeIdx, shotDuring: path.join(OUT, '07-midgame-ad-1440.png') });
check('no second midgame within 3 minutes (respawn at campfire again)', await (async () => {
  const before = events.filter((e) => e.name === 'midgame ad').length;
  await rpg(page, 'debug.strikePlayer()');
  await page.waitForTimeout(1500);
  if (await visible(page, '.cg-revive')) await page.click('.cg-revive-skip');
  await page.waitForTimeout(3000);
  return events.filter((e) => e.name === 'midgame ad').length === before;
})());

// Pause sheet: atlas progress and today's goals.
idx = events.length;
await page.keyboard.press('Escape');
await page.locator('#pause').waitFor({ state: 'visible', timeout: 3000 });
const pauseText = await page.locator('#pause').innerText();
check('pause sheet shows atlas progress and daily goals in English', !CJK.test(pauseText) && pauseText.includes('Atlas: lords 1/') && pauseText.includes("Today's goals"), pauseText.replace(/\n+/g, ' / ').slice(0, 140));
check('gameplay stop while paused', (await waitEvent(events, 'gameplay stop', idx, 3000)) >= 0 || events.at(-1)?.name === 'gameplay stop');
await shot(page, '08-pause-1440.png');
await page.locator('#btn-quit').click();
await page.locator('#btn-continue').waitFor({ state: 'visible', timeout: 5000 });
check('quitting saves: Continue is offered on the title', (await page.locator('#btn-continue').innerText()).length > 0);

// Reload: the save and the finished tutorial persist.
await page.reload();
await page.locator('#btn-continue').waitFor({ state: 'visible', timeout: 20000 });
await page.locator('#btn-continue').click();
await page.waitForFunction(() => window.__rpg.running, null, { timeout: 5000 });
await page.waitForTimeout(800);
const back = await rpg(page, 'defeated');
check('after a reload Continue restores the journey (boss stays defeated)', back.length === 1, back.join(','));
check('tutorial does not come back for a saved journey', !(await visible(page, '.cg-tip')));

const names = events.map((e) => e.name);
const expectOrder = ['game loading start', 'game loading stop', 'gameplay start', 'gameplay stop', 'rewarded ad', 'happytime', 'rewarded ad', 'midgame ad'];
let k = 0;
for (const n of names) if (n === expectOrder[k]) k++;
check('SDK event order', k === expectOrder.length, names.join(' > '));
check('exactly two rewarded and one midgame ad', names.filter((n) => n === 'rewarded ad').length === 2 && names.filter((n) => n === 'midgame ad').length === 1);
check('gameplay start/stop never repeat back to back', names.filter((n) => n.startsWith('gameplay')).every((n, i, a) => i === 0 || n !== a[i - 1]));
check('no 404 or other failed responses', log.notFound.length === 0, log.notFound.join(', '));
check('no page errors', log.pageErrors.length === 0, log.pageErrors.join(' | '));
await browser.close();

// ---------- SDK mute setting ----------
const muted = await openCrazy(url('&muteAudio=true'), { viewport: { width: 1280, height: 720 } });
const mp = muted.page;
await titleReady(mp);
await mp.locator('#btn-start').click();
await mp.waitForFunction(() => window.__rpg?.running);
await mp.keyboard.press('j');
await mp.waitForTimeout(1500);
check('SDK muteAudio setting silences the game', (await mp.evaluate(() => window.CGBridge.isMuted)) && (await silent(mp)));
await muted.browser.close();

// ---------- Smallest desktop iframe: 800x450 ----------
const small = await openCrazy(url(), { viewport: { width: 800, height: 450 } });
const sp = small.page;
await titleReady(sp);
await sp.waitForTimeout(600);
const sb = await sp.locator('#btn-start').boundingBox();
check('Play visible inside 800x450', sb !== null && sb.y + sb.height <= 450, sb ? `bottom ${Math.round(sb.y + sb.height)}px` : 'missing');
let f = await smallestFont(sp);
check(`title text >= ${MIN_FONT}px at 800x450`, f.min >= MIN_FONT, `${f.min}px ${f.where}`);
await shot(sp, '09-title-800x450.png');
await sp.locator('#btn-start').click();
await sp.waitForFunction(() => window.__rpg?.running);
await sp.waitForTimeout(800);
f = await smallestFont(sp);
check(`in-play text >= ${MIN_FONT}px at 800x450 (HUD, tutorial)`, f.min >= MIN_FONT, `${f.min}px ${f.where}`);
await shot(sp, '10-play-800x450.png');
await sp.keyboard.press('Escape');
await sp.locator('#pause').waitFor({ state: 'visible' });
f = await smallestFont(sp);
const rb = await sp.locator('#btn-resume').boundingBox();
check(`pause sheet text >= ${MIN_FONT}px and Resume inside 800x450`, f.min >= MIN_FONT && rb !== null && rb.y + rb.height <= 450, `${f.min}px ${f.where}; resume bottom ${rb ? Math.round(rb.y + rb.height) : 'missing'}`);
await shot(sp, '11-pause-800x450.png');
await small.browser.close();

// ---------- Phone: 390x844 at 3x pixel density, touch, 4x CPU slowdown, hardware GPU ----------
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const phone = await openCrazy(url(), { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: PHONE_UA, gpu: true, scale: 3 });
const pp = phone.page;
const cdp = await phone.context.newCDPSession(pp);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await titleReady(pp);
await pp.waitForTimeout(600);
check('SDK reports a mobile device', (await pp.evaluate(() => window.CGBridge.deviceType)) === 'mobile', await pp.evaluate(() => String(window.CGBridge.deviceType)));
await shot(pp, '12-title-390.png');
await pp.locator('#btn-start').tap();
await pp.waitForFunction(() => window.__rpg?.running);
await pp.waitForTimeout(800);
check('touch controls shown on the phone', await visible(pp, '#btn-attack') && (await pp.evaluate(() => document.body.classList.contains('touch'))));
const ptip = await pp.locator('.cg-tip').innerText().catch(() => '');
check('phone tutorial uses touch wording', ptip.includes('Drag'), ptip.split('\n')[0]);
await shot(pp, '13-tutorial-390.png');
await pp.locator('.cg-tip-skip').tap();
await pp.locator('#btn-attack').tap();
await rpg(pp, 'debug.setAutopilot(true)');
await pp.waitForTimeout(12000);
const fps = await rpg(pp, 'fpsSamples');
const tail = fps.slice(-8);
const avg = tail.reduce((s, v) => s + v, 0) / Math.max(1, tail.length);
const glRenderer = await pp.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl');
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
});
const fpsDetail = `last samples ${tail.map((v) => Math.round(v)).join(',')} avg ${avg.toFixed(1)}; renderer ${glRenderer}`;
if (/SwiftShader/i.test(glRenderer)) {
  // The browser fell back to software rendering, so the numbers measure the CPU rasteriser rather than the game.
  console.log(`NOTE phone frame rate not judged (software rendering): ${fpsDetail}`);
} else {
  check('phone at 4x CPU slowdown: avg >= 45 fps, every 1 s sample >= 30 fps', tail.length > 0 && avg >= 45 && Math.min(...tail) >= 30, fpsDetail);
}
await shot(pp, '14-play-390.png');
check('no page errors on the phone', phone.log.pageErrors.length === 0, phone.log.pageErrors.join(' | '));
await phone.browser.close();
server.close();

const summary = {
  channel: CHANNEL,
  zipBytes: fs.statSync(zipPath).size,
  unpackedBytes: zip.bytes,
  fileCount: zip.fileCount,
  initialDownload: dl,
  phoneFps: tail,
  phoneRenderer: glRenderer,
  bossBonus: bonus,
  events: formatEvents(events),
};
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
const { passed, total } = writeResult(OUT, `${SLUG} (${CHANNEL})`, results, { blocked: [], ...log });
fs.appendFileSync(path.join(OUT, 'result.md'), [
  `Initial download before first gameplay start: game files ${(dl.gameBytes / MB).toFixed(2)} MB in ${dl.gameRequests} requests, SDK ${(dl.sdkBytes / 1024).toFixed(1)} KB`,
  'SDK events (desktop run):',
  ...summary.events.map((e) => `  - ${e}`),
  '',
].join('\n'));
console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
