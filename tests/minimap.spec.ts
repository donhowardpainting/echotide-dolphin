import { expect, test, type Page } from '@playwright/test';

/** The minimap: drawn from the ground that is really there, for the sea you are in, and never on top of anything. */
type Any = Record<string, any>;
const DESKTOP = { width: 1280, height: 720 }, TALL = { width: 390, height: 844 };
let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const mini = (p: Page) => p.evaluate(() => (window as any).__echotide.minimap) as Promise<Any>;
const open = async (p: Page) => { await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); await api(p, 'step', 5); };
/** A phone has no map until it is asked for: here with every other button too, and with the map alone. */
const every = (p: Page) => p.evaluate(() => { (window as any).__echotide.settings.set({ allHud: true }); }), alone = (p: Page) => p.evaluate(() => { (window as any).__echotide.settings.set({ minimap: true }); });
/** Wait until this sea's chart has been made and drawn. */
const charted = async (p: Page, region: string) => { await expect.poll(async () => (await mini(p)).region, { timeout: 60_000 }).toBe(region); const n = (await mini(p)).drawn; await expect.poll(async () => (await mini(p)).drawn, { timeout: 60_000 }).toBeGreaterThan(n + 1); };
const go = async (p: Page, region: string) => { await api(p, 'travelRegion', region); await api(p, 'step', 5); await charted(p, region); };
const picture = (p: Page) => p.locator('#minimap canvas').evaluate((c: HTMLCanvasElement) => { const s = document.createElement('canvas'); s.width = s.height = 32; const g = s.getContext('2d')!; g.drawImage(c, 0, 0, 32, 32); return [...g.getImageData(8, 8, 16, 16).data].filter((_, i) => i % 4 < 3); });
const apart = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

test('it is drawn from the real ground, and is a different picture in every sea', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await open(page); await charted(page, 'caribbean'); await expect(page.locator('#minimap .mm-map')).toBeVisible(); const seen: number[][] = [await picture(page)];
  for (const region of ['mariana-trench', 'antarctica', 'chesapeake']) {
    await go(page, region); const now = await picture(page); for (const was of seen) expect(apart(now, was), `${region} looks like itself`).toBeGreaterThan(15); seen.push(now);
  }
  // The deeper the ground the swimmers meet, the darker the chart: checked point by point, all across the trench.
  await go(page, 'mariana-trench'); const pts: { y: number; rgb: number[] }[] = []; for (let u = -80; u <= 80; u += 8) for (const v of [-60, 0, 50]) pts.push(await api(page, 'chartAt', 14 + u, -22 + v));
  const light = (o: { rgb: number[] }) => o.rgb[0] * 0.3 + o.rgb[1] * 0.59 + o.rgb[2] * 0.11, mean = (l: typeof pts) => l.reduce((s, o) => s + light(o), 0) / l.length, deep = pts.filter((o) => o.y < -120), high = pts.filter((o) => o.y > -45); expect(deep.length).toBeGreaterThan(5); expect(high.length).toBeGreaterThan(5); expect(mean(high)).toBeGreaterThan(mean(deep) * 2);
  const m = await mini(page); expect(m.deep).toBeGreaterThan(150); expect(m.shallow).toBeGreaterThan(15); await go(page, 'chesapeake'); expect((await mini(page)).deep).toBeLessThan(35);
  // Made once: swimming about redraws the marks and never the ground.
  const cost = (await mini(page)).chartMs; await api(page, 'step', 200); await charted(page, 'chesapeake'); expect((await mini(page)).chartMs).toBe(cost);
});

test('keys and a controller zoom it; a click opens the World Map; the setting puts it away and is remembered', async ({ page }) => {
  await page.addInitScript(() => { const pad = { id: 'Xbox Wireless Controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; (window as any).__pad = pad; navigator.getGamepads = () => ((window as any).__padOn ? [pad] : []) as any; });
  await page.setViewportSize(DESKTOP); await open(page); await charted(page, 'caribbean'); const map = page.locator('#minimap'), label = page.locator('.mm-zoom'), zoom = async () => (await mini(page)).zoom;
  expect(await zoom()).toBe(1); await page.keyboard.press("'"); expect(await zoom()).toBe(2); await expect(label).toHaveText('2.5×'); for (let i = 0; i < 4; i++) await page.keyboard.press(';'); expect(await zoom()).toBe(0); await expect(label).toHaveText('1×'); await label.click(); expect(await zoom()).toBe(1);

  const hold = async (b: number, on: boolean) => { await page.evaluate(([b, on]) => { (window as any).__padOn = true; const k = (window as any).__pad.buttons[b as number]; k.pressed = on; k.value = on ? 1 : 0; }, [b, on] as const); const f = await page.evaluate(() => (window as any).__echotide.frame); await page.waitForFunction((n) => (window as any).__echotide.frame > n + 1, f); };
  const form = () => page.evaluate(() => (window as any).__echotide.form), was = await form(); await hold(4, true); await hold(12, true); await hold(12, false); await hold(4, false); expect(await zoom(), 'LB and up').toBe(2); await hold(4, true); await hold(13, true); await hold(13, false); await hold(4, false); expect(await zoom(), 'LB and down').toBe(1); expect(await form(), 'and nothing else happened').toBe(was);

  await page.locator('.mm-map').click(); await expect(page.locator('#world-map')).toBeVisible(); await expect(map).toBeHidden(); await page.keyboard.press("'"); expect(await zoom(), 'not from behind a menu').toBe(1); await page.keyboard.press('Escape'); await expect(map).toBeVisible();
  await page.keyboard.press('9'); await expect(map, 'not in Photo Mode').toBeHidden(); await page.keyboard.press('Escape'); await expect(map).toBeVisible();
  await api(page, 'openSettings'); const row = page.locator('[data-set=minimap]'); await expect(row).toHaveAttribute('aria-checked', 'true'); await row.click(); await expect(row).toHaveAttribute('aria-checked', 'false'); await api(page, 'closeMenus'); await expect(map).toBeHidden();
  await open(page); await expect(page.locator('#region-pill')).toBeVisible(); await expect(map, 'still away after a reload').toBeHidden(); await page.evaluate(() => (window as any).__echotide.settings.set({ minimap: true })); await expect(map).toBeVisible();
});

/** Everything the map must keep clear of. */
const REST = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest button', '#activity-pill', '#controls-bar', '.thint span', '.kit header p', '.kit-slot', '.act', '.dsh', '.stk', '.bec', '.rest', '#region-pill', '#sonar-btn', '#depth-meter', '#sonar-readout', '#discovery-toast', '#region-banner', '.cf-line.on', '.cf-zoom', '.toast.on', '.trick.on', '.hunt-m', '.hunt-row button', '.hunt-foot button', '.hunt-say.on', '#hunt-boss', '#boss-bar'];
async function clear(p: Page, what: string, shown = true) {
  await p.waitForTimeout(600); const r = await p.evaluate((qs) => { const box = (q: string) => [...document.querySelectorAll(q)].flatMap((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: b.left, t: b.top, r: b.right, b: b.bottom }] : []; }), mine = ['.mm-map', '.mm-way', '.mm-zoom'].flatMap(box), bad: string[] = []; for (const m of mine) { if (m.l < 0 || m.t < 0 || m.r > innerWidth || m.b > innerHeight) bad.push(`${m.q} leaves the window`); for (const o of qs.flatMap(box)) if (m.l < o.r && o.l < m.r && m.t < o.b && o.t < m.b) bad.push(`${m.q} overlaps ${o.q}`); } return { bad, shown: mine.some((m) => m.q === '.mm-map') }; }, REST);
  expect(r.bad, what).toEqual([]); if (shown) expect(r.shown, `${what}: it is there`).toBe(true);
}
test('desktop: clear of the HUD, with the rail in or out, and in a hunt', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await open(page); await charted(page, 'caribbean'); await clear(page, 'at home'); await page.keyboard.press('h'); await expect(page.locator('.rail')).toBeVisible(); await clear(page, 'beside the rail'); await page.keyboard.press('h');
  await api(page, 'becomeForm', 'orca'); await api(page, 'startOrcaPodHunt', 40); await api(page, 'step', 240); await expect.poll(async () => (await mini(page)).orcas, { timeout: 60_000 }).toBeGreaterThanOrEqual(40); await clear(page, 'in a hunt');
});
test.describe('phones', () => {
  test.use({ viewport: TALL, hasTouch: true, isMobile: true });
  for (const [width, height] of [[390, 844], [320, 640], [844, 390], [667, 375]]) test(`${width}x${height}: clear of the HUD, the thumbs and the hunt`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await open(page); await every(page); await charted(page, 'caribbean'); await clear(page, 'at home'); await go(page, 'antarctica'); await expect(page.locator('#region-banner')).toBeHidden({ timeout: 60_000 }); await clear(page, 'abroad'); await api(page, 'triggerSonar'); await expect(page.locator('#sonar-readout')).toBeVisible(); await clear(page, 'sonar'); await api(page, 'gotoDiscovery', 'polar-schooner'); await expect(page.locator('#discovery-toast')).toBeVisible(); await clear(page, 'a discovery', height < 480);
    await page.locator('#discovery-toast').waitFor({ state: 'hidden', timeout: 60_000 }); await page.locator('.mm-map').tap(); await expect(page.locator('#world-map')).toBeVisible(); await api(page, 'closeWorldMap');
    await api(page, 'travelRegion', 'caribbean'); await api(page, 'becomeForm', 'orca'); await api(page, 'startOrcaPodHunt', 24); await api(page, 'step', 240); await charted(page, 'caribbean'); await expect(page.locator('#region-banner')).toBeHidden({ timeout: 60_000 }); await clear(page, 'in a hunt');
  });
  test('320px wide: the map, the name of the sea, the aim frame and the rest keep apart, and the name is whole', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 }); await open(page); await every(page);
    for (const region of ['caribbean', 'chesapeake', 'mariana-trench']) {
      if (region !== 'caribbean') await go(page, region); await charted(page, region); await expect(page.locator('#region-banner')).toBeHidden({ timeout: 60_000 }); await expect(page.locator('.ret'), `${region}: something is aimed at`).toHaveClass(/\bon\b/, { timeout: 60_000 }); await expect(page.locator('.ret')).toHaveCSS('opacity', '1', { timeout: 60_000 }); await clear(page, region);
      const bad = await page.evaluate((qs) => { const seen = (q: string) => [...document.querySelectorAll(q)].filter((e) => (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => ({ q, b: e.getBoundingClientRect() })).filter((o) => o.b.width > 1), out: string[] = []; for (const q of ['.ret', '#region-pill', '#sonar-btn']) { const mine = seen(q); if (!mine.length) out.push(`${q} is missing`); for (const { b: m } of mine) { if (m.left < 0 || m.right > innerWidth) out.push(`${q} leaves the window`); for (const { q: o, b } of qs.filter((o) => o !== q).flatMap(seen)) if (m.left < b.right && b.left < m.right && m.top < b.bottom && b.top < m.bottom) out.push(`${q} overlaps ${o}`); } } const n = document.querySelector('#region-pill b')!; if (n.scrollWidth > n.clientWidth) out.push(`${n.textContent} is cut short`); return out; }, [...REST, '.mm-map', '.mm-zoom']);
      expect(bad, region).toEqual([]);
    }
  });
  test('a thumb that lands on the map and drags swims; only a tap opens the World Map', async ({ page }) => {
    await open(page); await alone(page); await charted(page, 'caribbean'); await api(page, 'moveTo', 1.5, -8, 17, 0); await api(page, 'step', 30); const b = (await page.locator('.mm-map').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
    const cdp = await page.context().newCDPSession(page), touch = (type: string, ...at: number[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: at.length ? [{ x: at[0], y: at[1] }] : [] }), high = async () => (await api(page, 'snapshot')).position[1] as number;
    const from = await high(); await touch('touchStart', x, y); await touch('touchMove', x, y - 50); await api(page, 'step', 50); expect(await high() - from, 'it swims up').toBeGreaterThan(1); await touch('touchEnd'); await page.waitForTimeout(500); await expect(page.locator('#world-map')).toBeHidden();
    await page.locator('.mm-map').tap(); await expect(page.locator('#world-map')).toBeVisible();
  });
});
