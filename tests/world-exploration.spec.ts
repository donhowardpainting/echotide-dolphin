import { mkdirSync } from 'node:fs'; import { basin } from '../src/core/voyage';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

/** Whole-Earth exploration: eight seas loaded one at a time, four depth zones, thirty-six discoveries, sonar and the World Map. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_WORLD ?? '/workspace/shots/echotide-world';
const DESKTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const IDS = ['caribbean', 'chesapeake', 'mediterranean', 'pacific', 'antarctica', 'arctic', 'great-barrier-reef', 'mariana-trench'];

let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const stats = (p: Page) => api(p, 'worldStats') as Promise<Snap>;
const step = (p: Page, n: number) => api(p, 'step', n);
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const frozen = async (p: Page, more = '') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin${more}`); await ready(p); };
const frames = async (p: Page, n = 3) => { const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 90_000 }); };
const shot = async (p: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await frames(p); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 120_000 }); };
const perf = (where: string, s: Snap) => console.log(`  ${where.padEnd(30)} ${s.drawCalls} calls  ${(s.triangles / 1e6).toFixed(2)}M tris  ${s.geometries} geometries  ${s.textures} textures  ${s.fps} fps (software)`);

/** Everything that can be on screen in play. Each must be inside the window and clear of all the others. */
const CHROME = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest [data-c=log]', '.crest .ver', '#activity-pill', '#controls-bar', '.thint span:first-child', '.thint span:last-child', '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.act', '.dsh', '.stk', '.bec', '#region-pill', '#sonar-btn', '#depth-meter', '#sonar-readout', '#discovery-toast', '#region-banner'];
async function tidy(p: Page, must: string[]) {
  await p.waitForTimeout(450); const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width > 1 && r.height > 1 && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }), CHROME);
  const bad: string[] = []; expect(got.over, 'no sideways overflow').toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q);
  got.boxes.forEach((a, i) => { if (a.l < 0 || a.t < 0 || a.r > got.w || a.b > got.h) bad.push(`${a.q} leaves the window`); for (const b of got.boxes.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) bad.push(`${a.q} overlaps ${b.q}`); }); expect(bad, `${got.w}x${got.h}`).toEqual([]);
}

test('eight seas, one loaded at a time, and nothing left behind', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await step(page, 5); await frames(page); const s0 = await stats(page); expect(s0).toMatchObject({ region: 'caribbean', loadedRegions: ['caribbean'], visitedRegions: ['caribbean'], totalDiscoveries: 36, discoveredCount: 0 });
  const seen: Record<string, number> = {};
  for (const id of [...IDS.slice(1), 'caribbean']) {
    expect(await api(page, 'travelRegion', id)).toBe(true); await step(page, 5); await frames(page); const s = await stats(page); perf(id, s); seen[id] = s.geometries;
    expect(s.region).toBe(id); expect(s.loadedRegions, 'only the sea you are in').toEqual([id]); expect(s.drawCalls).toBeLessThan(180); expect(s.geometries).toBeLessThan(s0.geometries + 60); expect(s.textures).toBeLessThanOrEqual(s0.textures + 4); await expect(page.locator('#region-pill')).toBeVisible();
  }
  // Round again: were anything not given back, the second visit would cost more than the first.
  for (const id of ['chesapeake', 'antarctica', 'mariana-trench', 'pacific', 'caribbean']) { await api(page, 'travelRegion', id); await step(page, 5); await frames(page); expect(Math.abs((await stats(page)).geometries - seen[id]), `${id} again`).toBeLessThanOrEqual(6); }
  const end = await stats(page); expect(end.visitedRegions.sort()).toEqual([...IDS].sort()); expect(await api(page, 'travelRegion', 'atlantis')).toBe(false);
});

test('swimming over the edge of a sea leads out into the open ocean, bound for the next, and home has edges too', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'resume'); // as in play: a held review never leaves its sea
  for (const from of ['mediterranean', 'caribbean']) {
    await api(page, 'travelRegion', from); await step(page, 200); await api(page, 'moveTo', 14 - (from === 'caribbean' ? 118 : 104), -6, -22, Math.PI / 2); const west = await page.evaluate(() => (window as any).__echotide.snapshot().position[0]); expect(west).toBeLessThan(-80);
    await page.keyboard.down('Shift'); /* four seconds of sea without one picture drawn: the current must not turn round whoever is on the way out */ expect(await page.evaluate(() => { const e = (window as any).__echotide; e.step(240); return e.snapshot().position[0]; }), 'still on the way out').toBeLessThan(west - 20);
    await expect.poll(async () => { await step(page, 20); return (await stats(page)).region; }, { timeout: 90_000 }).not.toBe(from); await page.keyboard.up('Shift');
    const s = await stats(page); expect(s.region).toBe('open-ocean'); expect(s.loadedRegions).toEqual([s.region]); expect(s.voyage.from).toBe(from); expect(s.voyage.way).toBe('W'); /* out in the open sea the heading keeps saying where the lane goes, which takes the banner's place */ const water = basin(s.voyage); await expect(page.locator('#region-pill')).toContainText(water.short); await expect(page.locator('#region-banner')).toContainText(water.name); console.log(`  west of ${from}: ${s.voyage.water}, bound for ${s.voyage.to}`);
  }
});

test('four depth zones, dived for real, from sunlight to the glow of the abyss', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await api(page, 'travelRegion', 'mariana-trench'); const dark: number[] = [], bio: number[] = [];
  for (const [m, id, name] of [[5, 'sunlit', 'Sunlit Zone'], [35, 'twilight', 'Twilight Zone'], [75, 'midnight', 'Midnight Zone'], [130, 'abyssal', 'Abyssal Trench']] as const) {
    await api(page, 'diveTo', m); await step(page, 3); await frames(page); const s = await stats(page); expect(Math.abs(s.depth - m), `${m} m`).toBeLessThan(2); expect(s.depthZone).toContain(id); expect(s.depthZoneName).toBe(name);
    await expect(page.locator('#depth-meter .xp-m')).toHaveText(`${Math.round(s.depth)}m`); await expect(page.locator('#depth-meter .xp-zone')).toHaveText(name); dark.push(s.light.night); bio.push(s.light.bio); perf(`Mariana ${m} m`, s); if (m === 130) { expect(s.light.night).toBeGreaterThan(0.8); expect(s.light.bio).toBeGreaterThan(0.15); expect(s.light.lamp, 'the headlamp is lit').toBeGreaterThan(0.9); expect(s.light.beams, 'no sunbeam reaches here').toBeLessThan(0.05); }
  }
  for (const l of [dark, bio]) for (let i = 1; i < l.length; i++) expect(l[i]).toBeGreaterThan(l[i - 1]);
  await api(page, 'gotoDiscovery', 'hydrothermal-vents'); await step(page, 5); await shot(page, '02-abyss-vents-desktop');
});

test('sonar finds what has not been found, and what is found stays found', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await api(page, 'travelRegion', 'pacific'); await step(page, 5);
  const ping = await api(page, 'triggerSonar'); expect(ping).toMatchObject({ found: false }); expect(['yonaguni-pyramid', 'kelp-cathedral']).toContain(ping.id); await expect(page.locator('#sonar-readout')).toBeVisible(); await expect(page.locator('#sonar-readout')).toContainText(ping.name); await expect(page.locator('#sonar-readout')).toContainText(/\d+\s?m\s+[NSEW]{1,2}/);
  await api(page, 'gotoDiscovery', ping.id, false); expect((await stats(page)).discoveredCount, 'near is not found').toBe(0);
  const toast = page.locator('#discovery-toast'), shots: Record<string, string> = { 'yonaguni-pyramid': '03-sunken-pyramid-desktop', 'megalodon-tooth': '04-megalodon-fossil-desktop' }; let n = 0;
  for (const [id, name] of [['yonaguni-pyramid', 'Yonaguni'], ['megalodon-tooth', 'Megalodon'], ['hydrothermal-vents', 'Black Smoker'], ['ichthyosaur-skeleton', 'Ichthyosaur']]) {
    await api(page, 'gotoDiscovery', id); await step(page, 3); const s = await stats(page); expect(s.discoveredCount).toBe(++n); expect(s.discoveredIds).toContain(id); await expect(toast).toBeVisible(); await expect(toast).toContainText(name); await expect(page.locator('#region-pill')).toContainText(`${n}/36`); if (shots[id]) await shot(page, shots[id]);
  }
  await expect(toast, 'and it leaves by itself').toBeHidden({ timeout: 40_000 });
  await page.keyboard.press('p'); await expect(page.locator('#sonar-readout'), 'P sends a ping').toBeVisible(); await expect(page.locator('#sonar-readout')).not.toContainText('Ichthyosaur');
  const codex = async () => { await api(page, 'openWorldMap', 'codex'); const e = page.locator('[data-entry="megalodon-tooth"]'); await expect(e).toContainText('Calvert Cliffs'); await expect(e.locator('[data-swim]')).toBeVisible(); await expect(page.locator('[data-entry="giant-ammonite"]')).toContainText('Undiscovered'); };
  await codex(); await page.reload(); await ready(page); const s = await stats(page); expect(s.discoveredCount).toBe(4); expect(s.visitedRegions).toEqual(expect.arrayContaining(['pacific', 'chesapeake', 'mariana-trench', 'antarctica'])); await codex();
  await page.locator('[data-entry="megalodon-tooth"] [data-swim]').click(); await expect.poll(async () => (await stats(page)).region).toBe('chesapeake'); expect(await page.evaluate(() => (window as any).__echotide.worldMapOpen)).toBe(false);
});

test('the World Map: from the menu, by M, from the pill; tabs, travel and graphics', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await api(page, 'gotoDiscovery', 'coral-cathedral'); await api(page, 'gotoDiscovery', 'polar-schooner'); await step(page, 3); const M = page.locator('#world-map'), tab = (t: string) => page.locator(`[data-tab="${t}"][role=tab]`);
  await page.keyboard.press('m'); await expect(M).toBeVisible(); await page.keyboard.press('m'); await expect(M).toBeHidden(); await page.locator('#region-pill').click(); await expect(M).toBeVisible(); await page.keyboard.press('Escape'); await expect(M).toBeHidden();
  await page.locator('#menu-btn').click(); await page.locator('[data-hub=worldmap]').click(); await expect(M).toBeVisible(); await expect(page.locator('#pause-hub')).toBeHidden(); await expect(M.locator('[data-pin]')).toHaveCount(8); await expect(M.locator('[data-pin=antarctica]')).toContainText('1/4');
  const spill = await M.evaluate((e) => { const b = e.querySelector('.wm-sea')!.getBoundingClientRect(); return [...e.querySelectorAll('.wm-pin .ring, .wm-pin text')].filter((t) => { const r = t.getBoundingClientRect(); return r.width > 0 && (r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom); }).map((t) => t.textContent || 'pin'); }); expect(spill, 'every pin and label is on the map').toEqual([]);
  await tab('codex').click(); await expect(M.locator('[data-entry]:visible')).toHaveCount(36); await M.locator('[data-filter=wreck]').click(); await expect(M.locator('[data-entry]:visible')).toHaveCount(3); await M.locator('[data-filter=wonder]').click(); await expect(M.locator('[data-entry]:visible')).toHaveCount(13);
  for (const q of ['high', 'medium', 'low']) { await M.locator(`[data-quality=${q}]`).click(); await expect(M.locator(`[data-quality=${q}]`)).toHaveAttribute('aria-pressed', 'true'); expect((await stats(page)).qualityTier).toBe(q); }
  await tab('map').click(); await M.locator('[data-pin=pacific] .hit').click(); await expect(M.locator('.wm-card')).toContainText('Pacific'); await expect(M.locator('.wm-go')).toHaveText(/Travel Here/); await shot(page, '05-world-map-desktop');
  await M.locator('.wm-go').click(); await expect(M).toBeHidden(); await expect.poll(async () => (await stats(page)).region).toBe('pacific'); expect((await stats(page)).loadedRegions).toEqual(['pacific']); await page.reload(); await ready(page); expect((await stats(page)).qualityTier, 'graphics are remembered').toBe('low');
});

test('desktop: a clean HUD in every sea', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await step(page, 5); await frames(page); await tidy(page, ['#region-pill', '#sonar-btn', '#depth-meter']);
  for (const id of ['antarctica', 'mariana-trench', 'great-barrier-reef']) { await api(page, 'travelRegion', id); await step(page, 5); await frames(page); await tidy(page, ['#region-pill', '#depth-meter']); perf(`${id} 1280x720`, await stats(page)); }
  await api(page, 'travelRegion', 'arctic'); await step(page, 5); await api(page, 'triggerSonar'); await frames(page); await tidy(page, ['#region-pill', '#sonar-readout', '#depth-meter']); await api(page, 'gotoDiscovery', 'trilobite-bed'); await frames(page); await tidy(page, ['#discovery-toast', '#region-pill', '#depth-meter']);
  await api(page, 'gotoDiscovery', 'under-ice-cathedral'); await step(page, 5); await shot(page, '01-antarctica-desktop');
});

test.describe('phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });
  test('phone: the same HUD fits, and the map works by touch', async ({ page }) => {
    await frozen(page); await step(page, 5); await frames(page); await tidy(page, ['#region-pill', '#sonar-btn', '#depth-meter']); await api(page, 'travelRegion', 'great-barrier-reef'); await step(page, 5); await frames(page); await tidy(page, ['#region-pill', '#depth-meter']); perf('great-barrier-reef 390x844', await stats(page));
    await page.locator('#sonar-btn').tap(); await expect(page.locator('#sonar-readout')).toBeVisible(); await tidy(page, ['#sonar-readout', '#region-pill']); await api(page, 'gotoDiscovery', 'coral-cathedral'); await step(page, 5); await frames(page, 2); await tidy(page, ['#discovery-toast']); await shot(page, '06-mobile-exploration'); await expect(page.locator('#discovery-toast')).toBeHidden({ timeout: 40_000 });
    await page.locator('#region-pill').tap(); const card = page.locator('#world-map .sheet-card'); await expect(card).toBeVisible(); const b = (await card.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(PHONE.width); expect(b.y + b.height).toBeLessThanOrEqual(PHONE.height);
    await page.locator('[data-pin=chesapeake]').tap(); await page.locator('.wm-go').tap(); await expect.poll(async () => (await stats(page)).region).toBe('chesapeake');
  });
});
