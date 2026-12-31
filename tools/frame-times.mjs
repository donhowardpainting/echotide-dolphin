/**
 * Milliseconds a frame on the same views, for one build or two side by side.
 *   node tools/frame-times.mjs http://localhost:4192 [http://localhost:4193]
 * Each view is staged the same way in both, left to run, and N pictures (12 unless set) are timed from first to last, each finished before the next is begun: the mean is printed.
 * On a machine without a graphics card that is a software renderer, so compare the columns and not the numbers with a real phone.
 */
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache/ms-playwright'), found = existsSync(cache) ? readdirSync(cache).sort().reverse().flatMap((d) => [join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell'), join(cache, d, 'chrome-linux64/chrome')]).find(existsSync) : undefined;
const VIEWS = [['reef', 'caribbean', null], ['chesapeake', 'chesapeake', null], ['above the reef', 'caribbean', [-26, 13, 6, 1.42]], ['open ocean', null, null]];
const SCREENS = [['phone 390x844, Auto', { width: 390, height: 844 }, 'mobile', 'auto'], ['phone 390x844, High', { width: 390, height: 844 }, 'mobile', 'high'], ['desktop 1280x720, High', { width: 1280, height: 720 }, 'high', 'high'], ['desktop 1280x720, Medium', { width: 1280, height: 720 }, 'high', 'medium'], ['desktop 1280x720, Low', { width: 1280, height: 720 }, 'high', 'low']];
const only = process.env.ONLY, N = Number(process.env.N ?? 12), b = await chromium.launch({ executablePath: existsSync(chromium.executablePath()) ? undefined : found, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [screen, viewport, tier, quality] of SCREENS) {
  if (only && !screen.includes(only)) continue; const row = {};
  for (const [i, url] of process.argv.slice(2).entries()) {
    const p = await b.newPage({ viewport }); p.on('console', (m) => { if (m.type() === 'error' || /skipped a frame/.test(m.text())) console.log('  !', m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log('  !', String(e)));
    await p.goto(`${url}/?review=1&seed=5612&freeze=1&quality=${tier}&checkpoint=dolphin`); await p.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 240_000 }); await p.evaluate((q) => window.__echotide.setQuality(q), quality);
    for (const [name, sea, at] of VIEWS) {
      const ms = await p.evaluate(async ([sea, at, n]) => {
        const e = window.__echotide, tick = () => new Promise((r) => requestAnimationFrame(r)); if (e.form !== 'dolphin') e.becomeForm('dolphin'); if (sea) e.travelRegion(sea); else { if (!e.sailTo) return null; e.resume(); e.sailTo('chesapeake'); const t = performance.now(); while (!e.worldStats().voyage && performance.now() - t < 120_000) await tick(); while (e.worldStats().crossing.active && performance.now() - t < 120_000) await tick(); e.sailOn(0.5); }
        if (at) { e.becomeForm('bird'); e.moveTo(...at); } e.step(40); e.resume(); for (let i = 0; i < 2; i++) await tick(); /* asking for one pixel back makes the renderer finish everything it was given */ const gl = document.querySelector('canvas').getContext('webgl2'), px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); done(); const t = performance.now(); for (let i = 0; i < n; i++) { await tick(); done(); } const ms = (performance.now() - t) / n; e.freeze(); await tick(); return ms;
      }, [sea, at, N]); (row[name] ??= [])[i] = ms; if (process.env.DETAIL) console.error(i, screen, name, JSON.stringify(await p.evaluate(() => window.__echotide.worldStats().detail)));
      if (process.env.SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.SHOTS}/${i}-${screen.replace(/\W+/g, '-')}-${name.replace(/\W+/g, '-')}.png`, timeout: 240_000 }); }
    } await p.close();
  }
  for (const [name, v] of Object.entries(row)) console.log(`| ${screen} | ${name} | ${v.map((x) => (x === null ? '–' : x.toFixed(0))).join(' | ')} |`);
}
await b.close();
