import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

/** Mycelium Hollow: the ways in and out, what grows there, the wood wide web, the slime mold, the fungi of the sea, and the codex. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_FUNGI ?? '/workspace/shots/echotide-fungi';
const DESKTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const TOTAL = 36, HOLLOW = ['prototaxites', 'glowing-mycena', 'ghost-fungus', 'fly-agaric', 'giant-puffball', 'birds-nest', 'veiled-lady', 'devils-fingers', 'wood-wide-web', 'slime-mold', 'armillaria'], MARINE = ['mangrove-fungi', 'whale-fall-fungi'];

let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /THREE|shader|WebGL: INVALID/i.test(m.text())) errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => { const o = (window as any).__echotide, [n, m] = (f as string).split('.'); return m ? o[n][m](...(a as unknown[])) : o[n](...(a as unknown[])); }, [f, a] as const);
const fungi = (p: Page, f: string, ...a: unknown[]) => api(p, `fungi.${f}`, ...a);
const stats = (p: Page) => fungi(p, 'stats') as Promise<Snap>;
const world = (p: Page) => api(p, 'worldStats') as Promise<Snap>;
const step = (p: Page, n: number, c = {}) => api(p, 'step', n, c);
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const frozen = async (p: Page, quality = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${quality}&checkpoint=dolphin`); await ready(p); };
const frames = async (p: Page, n = 3) => { const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 120_000 }); };
const shot = async (p: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await step(p, 1); await frames(p); await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 180_000 }); };
/** The card about the last thing found, out of the way of a picture. */
const quiet = (p: Page) => p.addStyleTag({ content: '#discovery-toast, .toast, #region-banner { display: none !important; }' });
const perf = (where: string, s: Snap) => console.log(`  ${where.padEnd(26)} ${s.calls} calls  ${(s.triangles / 1e3).toFixed(0)}k tris  ${s.instances} mushrooms  ${s.kinds} kinds  slime ${s.slime.msPerTick} ms/beat  ${s.fps} fps (software)`);
const inside = (p: Page, on: boolean) => expect.poll(async () => { await step(p, 4); return (await stats(p)).inside; }, { timeout: 90_000 }).toBe(on);

const CHROME = ['.id', '#menu-btn', '.rail-pill', '#hollow-goal', '#hollow-hint', '#hollow-pulse', '#hollow-oat', '#hollow-leave', '#region-pill', '#sonar-btn', '#depth-meter', '#discovery-toast', '#activity-pill', '.kit header', '.dsh', '.act', '.bec', '.rest', '#controls-bar'];
/** Everything on screen is inside the window, and nothing is on top of anything else. */
async function tidy(p: Page, must: string[]) {
  await p.waitForTimeout(500); const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width > 1 && r.height > 1 && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }), CHROME);
  const bad: string[] = []; expect(got.over, 'no sideways overflow').toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q);
  got.boxes.forEach((a, i) => { if (a.l < 0 || a.t < 0 || a.r > got.w || a.b > got.h) bad.push(`${a.q} leaves the window`); for (const b of got.boxes.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) bad.push(`${a.q} overlaps ${b.q}`); }); expect(bad, `${got.w}x${got.h}`).toEqual([]);
}
/** A line of oats that leads the slime mold round the light to every cup. */
const OATS: [number, number][] = [[-0.1, 0.42], [0.3, 0], [0.22, 0.66], [0.72, 0.05], [-0.12, -0.25], [0.05, -0.48], [-0.55, 0.2], [-0.62, -0.1]];
async function solve(p: Page) { for (const [u, v] of OATS) { await fungi(p, 'feed', u, v); await step(p, 170); } for (let i = 0; i < 12 && !(await stats(p)).slime.solved; i++) await step(p, 120); }

test('through the ring in the meadow, and back out to the same meadow', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'becomeForm', 'butterfly'); await api(page, 'resume'); await step(page, 3); const r = await fungi(page, 'ring'); expect(r.y, 'a ring grows on the island').toBeGreaterThan(0);
  await api(page, 'moveTo', r.x + 3, r.y + 0.9, r.z, Math.PI / 2); await inside(page, true); await expect(page.locator('#region-pill')).toContainText('Hollow'); await expect(page.locator('#hollow-goal')).toContainText('node'); await expect(page.locator('#sonar-btn')).toBeHidden(); expect((await world(page)).region, 'the sea it is under').toBe('caribbean');
  await fungi(page, 'moveTo', 0, 0.8, 5.4, Math.PI); await inside(page, false); /* by flying into the light */ const p = (await api(page, 'snapshot')) as Snap; expect(p.form).toBe('butterfly'); expect(Math.hypot(p.position[0] - r.x, p.position[2] - r.z), 'beside the ring').toBeLessThan(9); await expect(page.locator('#hollow-goal')).toBeHidden(); await expect(page.locator('#sonar-btn')).toBeVisible();
});

test('from the sea: under the mangroves, from the map, by the button, and by travelling away', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await api(page, 'resume'); await api(page, 'moveTo', 14 - 20, -3.4, -22 + 41 + 9, 0); await inside(page, true); await page.locator('#hollow-leave').click(); await inside(page, false); const p = (await api(page, 'snapshot')) as Snap; expect(p.form, 'a dolphin still').toBe('dolphin'); expect(p.position[1]).toBeLessThan(0);
  await api(page, 'openWorldMap', 'map'); await page.locator('.wm-card [data-swim="mycelium-hollow"]').click(); await inside(page, true); await page.keyboard.press('x'); await inside(page, false);
  await fungi(page, 'enter'); await api(page, 'travelRegion', 'pacific'); await step(page, 3); expect((await stats(page)).inside).toBe(false); expect((await world(page)).region).toBe('pacific'); await fungi(page, 'enter'); await step(page, 3); await fungi(page, 'leave'); await step(page, 3); expect((await world(page)).region, 'back in the sea you left').toBe('pacific');
  await fungi(page, 'enter'); await api(page, 'becomeForm', 'orca'); await step(page, 3); expect((await stats(page)).inside).toBe(false); expect(((await api(page, 'snapshot')) as Snap).form).toBe('orca');
});

test('a forest of fungi: many kinds, all instanced, and it answers to a touch', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'medium'); await fungi(page, 'enter'); await step(page, 5); await frames(page); const s = await stats(page); perf('Hollow, medium', s); expect(s.kinds).toBeGreaterThanOrEqual(10); expect(s.instances).toBeGreaterThan(400);
  for (const k of ['prototaxites', 'mycena', 'ghost', 'jack', 'bracket', 'puffball', 'coral', 'nest', 'agaric']) { const o = s.species.find((x: Snap) => x.id === k); expect(o.all, k).toBeGreaterThan(5); expect(o.near + o.far, `${k} drawn`).toBeLessThanOrEqual(o.all); } for (const k of ['veiled', 'fingers']) expect(s.species.find((x: Snap) => x.id === k).all, `${k} is asleep`).toBe(0);
  expect(s.calls).toBeLessThan(60); expect(s.triangles).toBeLessThan(420_000); expect(await api(page, 'auditPixels'), 'no bad pixels').toBeTruthy();
  await fungi(page, 'moveTo', 0, 1.5, 3, 0); const y0 = (await fungi(page, 'position'))[1]; await step(page, 60, { y: -1 }); expect((await fungi(page, 'position'))[1], 'you can fly down').toBeLessThan(y0 - 0.5);
  await fungi(page, 'moveTo', 3.5, 1.05, 5.4, 0); await step(page, 48, { y: -1 }); await step(page, 30); const b = await stats(page); expect((await fungi(page, 'position'))[1], 'thrown well above the cap').toBeGreaterThan(1.8); expect(b.bounces, 'a spring cap throws you back').toBeGreaterThan(0); expect(b.touched).toBeGreaterThan(0); expect(b.puffs).toBeGreaterThan(0);
  await fungi(page, 'moveTo', -1.9, 1.35, -2.4, 0); await step(page, 60); expect((await stats(page)).clouds, 'into a cloud of spores').toBeGreaterThan(0);
});

test('a pulse crosses the wood wide web, wakes what was asleep, and shows the way', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await fungi(page, 'enter'); await fungi(page, 'moveTo', 0, 0.6, 4.3, 0); await step(page, 2); expect((await stats(page)).network).toMatchObject({ pulses: 0, reached: 0, revealed: [] }); await frames(page); await page.keyboard.press('e'); await step(page, 40);
  const a = (await stats(page)).network; expect(a.pulses).toBe(1); expect(a.running).toBe(true); expect(a.reached).toBeGreaterThan(0); expect(a.reached, 'it takes time to arrive').toBeLessThan(a.nodes); for (let i = 0; i < 14 && (await stats(page)).network.running; i++) await step(page, 60); await step(page, 200);
  const s = await stats(page); expect(s.network.reached).toBe(s.network.nodes); expect(s.network.revealed.sort()).toEqual(['devils-fingers', 'veiled-lady']); expect(s.species.find((k: Snap) => k.id === 'veiled').all).toBeGreaterThan(2); expect((await world(page)).discoveredIds).toContain('wood-wide-web'); await frames(page); await expect(page.locator('#hollow-goal')).toContainText('slime mold');
  await fungi(page, 'moveTo', -7.4, 0.7, 3, 0); await step(page, 30); expect((await world(page)).discoveredIds, 'what it woke can now be found').toContain('veiled-lady');
});

test('the slime mold grows to what it is fed, joins every cup, and opens the grotto', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await fungi(page, 'enter'); await fungi(page, 'moveTo', -4.8, 1.4, -0.4, 0); await step(page, 200); const s0 = (await stats(page)).slime; expect(s0).toMatchObject({ cups: 5, linked: 0, solved: false, gate: false }); expect(s0.ticks).toBeGreaterThan(20);
  const far = await fungi(page, 'slimeGap', -0.1, 0.42); expect(far).toBeGreaterThan(0.08); expect(await fungi(page, 'feed', -0.1, 0.42)).toBe(true); expect(await fungi(page, 'feed', -0.36, -0.2), 'not in the light').toBe(false); await step(page, 260); const near = await fungi(page, 'slimeGap', -0.1, 0.42); console.log(`  slime to oat: ${far.toFixed(2)} before, ${near.toFixed(2)} after`); expect(near, 'it has crawled there').toBeLessThan(Math.min(0.05, far));
  await fungi(page, 'moveTo', 6, 1, 3, 0); const t = (await stats(page)).slime.ticks; await step(page, 60); expect((await stats(page)).slime.ticks, 'it rests while you are far off').toBe(t); await fungi(page, 'moveTo', -4.8, 1.4, -0.4, 0);
  await solve(page); const s = await stats(page); expect(s.slime).toMatchObject({ linked: 5, solved: true, gate: true }); expect(s.slime.msPerTick).toBeLessThan(12); expect((await world(page)).discoveredIds).toContain('slime-mold'); await step(page, 170); await fungi(page, 'moveTo', -7.4, 0.5, -3.6, Math.PI / 2); await step(page, 40); expect((await world(page)).discoveredIds, 'behind the roots').toContain('armillaria');
});

test('fungi in the sea, the codex section, the counts, and all of it kept', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); for (const [id, region] of [['mangrove-fungi', 'caribbean'], ['whale-fall-fungi', 'mariana-trench']]) { await api(page, 'gotoDiscovery', id); await step(page, 3); await frames(page); const w = await world(page); expect(w.region).toBe(region); expect(w.discoveredIds).toContain(id); await expect(page.locator('#discovery-toast')).toContainText('Fungus discovered'); expect(w.drawCalls).toBeLessThan(180); console.log(`  ${id}: ${w.drawCalls} calls, ${(w.triangles / 1e6).toFixed(2)}M tris`); }
  for (const id of ['prototaxites', 'wood-wide-web', 'slime-mold']) { await fungi(page, 'goto', id); await step(page, 3); } const w = await world(page), n: number = w.discoveredCount; console.log(`  found: ${w.discoveredIds.join(', ')}`); expect(w.totalDiscoveries).toBe(TOTAL); expect(n).toBeGreaterThanOrEqual(5); expect(w.discoveredIds).toEqual(expect.arrayContaining([...MARINE, 'prototaxites', 'wood-wide-web', 'slime-mold']));
  const codex = async () => { await api(page, 'openWorldMap', 'codex'); await expect(page.locator('[data-tab=codex] em')).toHaveText(`${n}/${TOTAL}`); await page.locator('[data-filter=fungus]').click(); await expect(page.locator('[data-filter=fungus]')).toHaveText('Fungi & Slime Molds'); await expect(page.locator('[data-entry]')).toHaveCount(HOLLOW.length + MARINE.length); await expect(page.locator('[data-entry="slime-mold"]')).toContainText('one giant cell'); await expect(page.locator('[data-entry="slime-mold"]')).toContainText('Mycelium Hollow'); await expect(page.locator('[data-entry="birds-nest"]')).toContainText('Undiscovered'); };
  await codex(); await page.reload(); await ready(page); expect((await world(page)).discoveredCount).toBe(n); await codex(); await page.locator('[data-entry="slime-mold"] [data-swim]').click(); await api(page, 'resume'); await inside(page, true); const s = await stats(page); expect(s.slime, 'solved before, solved still').toMatchObject({ solved: true, gate: true }); expect(s.network.revealed.length).toBe(2); expect(s.found).toBe(n - MARINE.length);
});

/** The list scrolls, so a card may start below the fold; once scrolled to, all of it has to be on show. */
test('every codex card can be read whole, down to its button', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await fungi(page, 'goto', 'wood-wide-web'); await step(page, 3); await api(page, 'openWorldMap', 'codex');
  for (const size of [DESKTOP, PHONE, SMALL]) for (const filter of ['fungus', 'all']) {
    await page.setViewportSize(size); await page.locator(`[data-filter=${filter}]`).click(); await expect(page.locator('[data-entry]')).toHaveCount(filter === 'all' ? TOTAL : HOLLOW.length + MARINE.length);
    const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-entry]')].filter((li) => {
      li.scrollIntoView({ block: 'nearest' }); const c = li.getBoundingClientRect(); let top = 0, bottom = innerHeight;
      for (let e = li.parentElement; e; e = e.parentElement) if (getComputedStyle(e).overflowY !== 'visible') { const r = e.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
      return !li.querySelector('button') || c.top < top - 1 || c.bottom > bottom + 1 || [...li.querySelectorAll('b, small, p, button')].some((x) => x.getBoundingClientRect().bottom > c.bottom + 1);
    }).map((li) => li.dataset.entry));
    expect(cut, `cut off at ${size.width}x${size.height}, ${filter}`).toEqual([]);
  }
});

test('tidy on a desktop and on a phone, with thumbs', async ({ browser, page, baseURL }) => {
  await page.setViewportSize(DESKTOP); await frozen(page); await fungi(page, 'enter'); await step(page, 5); await frames(page); await page.waitForTimeout(3400); await tidy(page, ['#hollow-goal', '#hollow-pulse', '#hollow-oat', '#hollow-leave', '#region-pill', '#menu-btn']); await fungi(page, 'goto', 'ghost-fungus'); await step(page, 3); await frames(page); await tidy(page, ['#discovery-toast', '#hollow-goal']);
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await frozen(p); /* a thumb on open water, clear of the minimap, where a tap opens the World Map */ await p.touchscreen.tap(200, 330); await fungi(p, 'enter'); await fungi(p, 'moveTo', 0, 0.6, 4.3, 0); await step(p, 3); await frames(p); await p.waitForTimeout(3400); await tidy(p, ['#hollow-goal', '#hollow-hint', '#hollow-pulse', '#hollow-oat', '#hollow-leave', '#region-pill', '.dsh']); await p.locator('#hollow-pulse').tap(); expect((await stats(p)).network.pulses).toBe(1);
  await fungi(p, 'moveTo', -4.8, 1.2, -0.9, 0); await step(p, 3); await frames(p); await p.locator('#hollow-oat').tap(); expect((await stats(p)).slime.flakes, 'dropped with a thumb').toBe(1); await fungi(p, 'goto', 'fly-agaric'); await step(p, 3); await frames(p); await tidy(p, ['#discovery-toast', '#hollow-goal']); await c.close();
});

test('pictures', async ({ browser, page, baseURL }) => {
  test.setTimeout(900_000); await page.setViewportSize(DESKTOP); await frozen(page, 'high'); await quiet(page); await fungi(page, 'enter'); await fungi(page, 'moveTo', 0.5, 1.5, 7.2, 0.02, -0.02); await step(page, 30); await shot(page, '01-fungi-forest-desktop'); perf('forest, high', await stats(page));
  await fungi(page, 'goto', 'glowing-mycena'); await step(page, 12); await shot(page, '03-bioluminescence-desktop'); await fungi(page, 'moveTo', -0.6, 1.7, 6.4, 0.08, -0.22); await step(page, 2); await fungi(page, 'pulse'); await step(page, 62); await shot(page, '04-wood-wide-web-pulse-desktop'); perf('pulse, high', await stats(page)); await step(page, 500);
  await fungi(page, 'moveTo', -4.0, 1.75, 1.3, 0.38, -0.5); for (const [u, v] of OATS.slice(0, 6)) { await fungi(page, 'feed', u, v); await step(page, 150); } await fungi(page, 'feed', -0.55, 0.2); await fungi(page, 'moveTo', -4.0, 1.75, 1.3, 0.38, -0.5); await step(page, 14); await shot(page, '02-slime-mold-desktop'); perf('slime, high', await stats(page));
  await api(page, 'gotoDiscovery', 'whale-fall-fungi'); await step(page, 4); await page.waitForTimeout(200); await step(page, 150); await api(page, 'gotoDiscovery', 'whale-fall-fungi', false); await api(page, 'gotoDiscovery', 'whale-fall-fungi'); await step(page, 200); await api(page, 'gotoDiscovery', 'whale-fall-fungi'); await shot(page, '06-marine-fungi-desktop');
  await api(page, 'openWorldMap', 'codex'); await page.locator('[data-filter=fungus]').click(); await shot(page, '05-codex-fungi-desktop'); await api(page, 'closeWorldMap');
  await api(page, 'travelRegion', 'caribbean'); await api(page, 'becomeForm', 'butterfly'); await page.evaluate(() => { const e = (window as any).__echotide; e.resume(); e.step(2); e.freeze(); }); const r = await fungi(page, 'ring'); await api(page, 'moveTo', r.x + 3.6, r.y + 1.1, r.z + 1.2, 1.25); await step(page, 3); await shot(page, '08-entrance-desktop');
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL }), p = await c.newPage(); await frozen(p, 'mobile'); await p.touchscreen.tap(100, 420); await quiet(p); await fungi(p, 'enter'); await fungi(p, 'moveTo', 0, 1.1, 5.7, -0.12, -0.04); await step(p, 20); await shot(p, '07-phone-fungi'); perf('phone, mobile', await stats(p)); await c.close();
});
