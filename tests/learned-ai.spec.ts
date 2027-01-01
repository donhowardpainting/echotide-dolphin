import { expect, test, type Page } from '@playwright/test';

/** The learned creature AI: off until it is asked for, one batch a scenario when it is on, and never in the way when it goes wrong. */
type Any = Record<string, any>;
const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 320, height: 568 };
const SHOTS = process.env.SHOTS ?? '/workspace/shots/echotide-ai', KEY = 'echotide.learnedAI', POLICIES = ['orca_pod', 'predator_prey', 'fish_schooling'];
test.describe.configure({ mode: 'serial' });

let errors: string[], noise: string[], asked: string[];
test.beforeEach(({ page }) => {
  errors = []; noise = []; asked = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') noise.push(m.text().slice(0, 400)); });
  page.on('request', (r) => { if (/onnx|ort[-.]wasm|\.wasm|ai\/policies/.test(r.url())) asked.push(r.url()); });
});
test.afterEach(() => expect(errors, 'no uncaught errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const ai = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotideAI[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const status = (p: Page) => ai(p, 'status') as Promise<Any>;
const saved = (p: Page) => p.evaluate((k) => localStorage.getItem(k), KEY);
const frames = async (p: Page, n = 2) => { const f = await get(p, 'frame'); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 90_000 }); };
const ready = async (p: Page) => { await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); await p.evaluate(() => { const e = (window as any).__echotide; e.resume(); e.freeze(); e.step(5); }); };
const open = async (p: Page, size = DESKTOP) => { await p.setViewportSize(size); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await ready(p); };
const reaches = (p: Page, s: string) => expect.poll(async () => (await status(p)).state, { timeout: 90_000 }).toBe(s);
const row = (p: Page) => p.locator('#settings-modal [data-ai=learned]'), badge = (p: Page) => row(p).locator('.lai-badge');
/** Let the sea move, and the policies answer, one step at a time. @returns the furthest anything went in a single step, and how far everybody went in all. */
const swim = (p: Page, n: number) => p.evaluate(async (n) => {
  const e = (window as any).__echotide, at = () => new Map<number, number[]>(e.wildlife.filter((c: any) => !c.eaten && !c.player).map((c: any) => [c.id, c.position])), gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const first = at(); let was = first, leap = 0, sane = true;
  for (let i = 0; i < n; i++) { e.step(1); await new Promise((r) => setTimeout(r, 0)); const now = at(); for (const [id, q] of now) { if (!q.every(Number.isFinite)) sane = false; const o = was.get(id); if (o) leap = Math.max(leap, gap(o, q)); } was = now; }
  let moved = 0, k = 0; for (const [id, q] of was) { const o = first.get(id); if (o) { moved += gap(o, q); k++; } } return { leap, moved: moved / Math.max(1, k), sane, school: e.schoolCentre as number[] };
}, n);
/** The fastest animal there is covers about half a metre in a step; anything much past that has been thrown. */
const LEAP = 1.5;

test('it is off until it is asked for, and until then nothing of it is fetched', async ({ page }) => {
  await open(page); expect(await saved(page)).toBeNull(); expect(await status(page)).toMatchObject({ enabled: false, state: 'off', fallbackReason: null, loadedPolicies: [], batchedAgentCount: 0, ticks: 0, tickHz: 15 });
  await api(page, 'openSettings'); await expect(row(page)).toBeVisible(); await expect(row(page)).toContainText('Learned creature AI (beta)'); await expect(row(page)).toContainText('Neural pod hunting, schooling & chase (ONNX WASM)'); await expect(row(page)).toHaveAttribute('aria-checked', 'false'); await expect(badge(page)).toHaveText('Off'); await api(page, 'closeMenus');
  const r = await swim(page, 90); expect(r.sane).toBe(true); expect(r.moved, 'the scripted sea is alive').toBeGreaterThan(0.3); expect(r.leap).toBeLessThan(LEAP); await frames(page);
  expect((await status(page)).ticks).toBe(0); expect(asked, 'no runtime, no WASM, no policies').toEqual([]); expect(noise).toEqual([]);
});

test('switched on it loads three policies, thinks in batches fifteen times a second, and switches off clean', async ({ page }) => {
  await open(page); await api(page, 'openSettings'); await row(page).click(); await expect(row(page)).toHaveAttribute('aria-checked', 'true'); expect(await saved(page)).toBe('true'); await reaches(page, 'active'); await expect(badge(page)).toHaveText('Active');
  const s0 = await status(page); expect([...s0.loadedPolicies].sort()).toEqual([...POLICIES].sort()); expect(s0.fallbackReason).toBeNull(); for (const n of POLICIES) expect(asked.some((u) => u.endsWith(`/ai/policies/${n}.onnx`)), n).toBe(true);
  const wasm = asked.filter((u) => /\.wasm(\?|$)/.test(u)); expect(wasm.length, 'the WASM itself').toBeGreaterThan(0); const home = new URL(page.url()).origin; expect(asked.every((u) => new URL(u).origin === home), 'all of it our own').toBe(true); await api(page, 'closeMenus');

  // The school is always there; a hungry shark and a pod on a hunt bring in the other two.
  await api(page, 'startHunt', 'shark'); const met = new Set<string>(); for (let i = 0; i < 12 && !met.has('predator_prey'); i++) { await swim(page, 10); const b = (await status(page)).runs; /* a shark after fish has a policy of its own once that has loaded */ if (b.shark_hunt > 0) met.add('predator_prey'); for (const n of POLICIES) if (b[n] > 0) met.add(n); }
  expect([...met]).toEqual(expect.arrayContaining(['predator_prey', 'fish_schooling'])); expect(await api(page, 'startOrcaPodHunt', 12)).toBe(true); const was = await status(page), r = await swim(page, 120), s = await status(page); expect(r.sane).toBe(true); expect(r.leap, 'nobody is thrown about').toBeLessThan(LEAP);
  expect(s.state).toBe('active'); expect(s.batches.orca_pod).toBeGreaterThanOrEqual(12); expect(s.batches.fish_schooling).toBeGreaterThan(20); expect(s.batchedAgentCount).toBeGreaterThan(32); const ticks = s.ticks - was.ticks; expect(ticks, '15 Hz of a game that runs at 60').toBeGreaterThan(20); expect(ticks).toBeLessThanOrEqual(31);
  expect(s.runs.fish_schooling - was.runs.fish_schooling, 'the whole batch in one call').toBe(ticks); expect(s.lastInferenceMs).toBeGreaterThan(0); expect(s.avgInferenceMs).toBeLessThanOrEqual(12);
  for (const n of ['orca_pod', 'fish_schooling']) {
    const agents = (await ai(page, 'agents', n)) as { goal: number[]; now: number[]; hold: number }[], seen = (await ai(page, 'observations', n)) as number[][]; expect(agents.length).toBeGreaterThan(0); expect(agents.every((a) => [...a.goal, ...a.now].every((v) => Number.isFinite(v) && Math.abs(v) <= 1) && a.hold > 0 && a.hold <= 1), `${n} steers within bounds`).toBe(true);
    expect(seen.length).toBe(s.batches[n]); expect(seen.every((o) => o.length === 32 && o.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)), `${n} is told the truth`).toBe(true);
  }
  // Between two decisions the steering closes on the newer one, a part of the way each step.
  const eased = await page.evaluate(async () => {
    const e = (window as any).__echotide, A = (window as any).__echotideAI, at = () => new Map<number, any>(A.agents('fish_schooling').map((a: any) => [a.key, a])); let worst = 0, closing = 0, n = 0, was = at();
    for (let i = 0; i < 24; i++) { e.step(1); const now = at(); for (const [k, a] of now) { const o = was.get(k); if (!o || o.hold < 1) continue; for (let j = 0; j < 4; j++) { const d = Math.abs(o.goal[j] - o.now[j]); if (d < 1e-3) continue; const u = Math.abs(a.now[j] - o.now[j]) / d; worst = Math.max(worst, u); closing += Math.abs(o.goal[j] - a.now[j]) < d ? 1 : 0; n++; } } await new Promise((r) => setTimeout(r, 0)); was = at(); }
    return { worst, closing, n };
  }); expect(eased.n).toBeGreaterThan(0); expect(eased.closing).toBe(eased.n); expect(eased.worst, 'never all the way at once').toBeLessThan(0.5);
  await api(page, 'stopOrcaPodHunt');

  // Remembered, and as easily forgotten.
  await page.reload(); await ready(page); await reaches(page, 'active'); await api(page, 'openSettings'); await expect(row(page)).toHaveAttribute('aria-checked', 'true'); await row(page).click(); await expect(badge(page)).toHaveText('Off'); await expect(row(page)).toHaveAttribute('aria-checked', 'false'); expect(await saved(page)).toBe('false'); await api(page, 'closeMenus');
  const after = await swim(page, 60); expect(after.moved).toBeGreaterThan(0.2); expect(after.leap).toBeLessThan(LEAP); expect(await status(page)).toMatchObject({ enabled: false, state: 'off', ticks: 0, batchedAgentCount: 0 }); expect(noise).toEqual([]);
});

test('skill follows the mode, the difficulty and, one day, the level', async ({ page }) => {
  await open(page); expect((await status(page)).skill).toBeCloseTo(0.55); for (const [d, k] of [['chill', 0.3], ['normal', 0.62], ['apex', 0.95]] as const) { await page.evaluate((d) => (window as any).__echotide.settings.set({ gameMode: 'survival', difficulty: d }), d); expect((await status(page)).skill, d).toBeCloseTo(k); }
  const at = (level: number) => page.evaluate((level) => (window as any).__echotideAI.skillFor({ mode: 'survival', difficulty: 'normal', level }), level) as Promise<number>; expect(await at(1)).toBeLessThan(await at(50)); expect(await at(50)).toBeLessThan(await at(100)); expect(await at(100)).toBeLessThanOrEqual(1);
});

test('when it cannot load, or cannot keep up, the scripted AI carries on and nobody is the wiser', async ({ page }) => {
  await page.route('**/ai/policies/*.onnx', (r) => r.fulfill({ status: 500, body: 'no' })); await open(page); await api(page, 'openSettings'); await row(page).click(); await reaches(page, 'fallback'); await expect(badge(page)).toHaveText('Fallback'); await expect(row(page)).toContainText('Classic AI is in charge'); await expect(row(page)).toHaveAttribute('aria-checked', 'true');
  expect((await status(page)).fallbackReason).toContain('500'); await api(page, 'closeMenus'); let r = await swim(page, 90); expect(r.sane).toBe(true); expect(r.moved).toBeGreaterThan(0.3); expect(r.leap).toBeLessThan(LEAP); expect(await status(page)).toMatchObject({ state: 'fallback', ticks: 0, batchedAgentCount: 0 });

  // The server is well again: off and on is all it takes. Then the machine falls behind.
  await page.unroute('**/ai/policies/*.onnx'); await ai(page, 'setEnabled', false); await ai(page, 'setEnabled', true); await reaches(page, 'active'); await swim(page, 60); expect((await status(page)).state).toBe('active'); await ai(page, 'simulateSlowInference', 40);
  r = await swim(page, 90); expect(await status(page)).toMatchObject({ state: 'fallback', enabled: true }); expect((await status(page)).fallbackReason).toMatch(/too slow/i); expect(r.sane).toBe(true); expect(r.leap, 'no lurch as it lets go').toBeLessThan(LEAP); r = await swim(page, 60); expect(r.moved).toBeGreaterThan(0.2); expect(r.leap).toBeLessThan(LEAP);

  await ai(page, 'clearSimulations'); await ai(page, 'simulateLoadFailure', 'Simulated load failure'); await reaches(page, 'fallback'); expect((await status(page)).fallbackReason).toBe('Simulated load failure');
});

/** The sheet is as wide as its window allows and no wider, and every button in it is whole. */
const tidy = (p: Page) => p.evaluate(() => {
  const m = document.querySelector('#settings-modal')!, card = m.querySelector('.sheet-card')!, c = card.getBoundingClientRect(), bad: string[] = []; if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways'); if (card.scrollWidth > card.clientWidth) bad.push('the sheet scrolls sideways'); if (c.left < 0 || c.right > innerWidth || c.top < 0 || c.bottom > innerHeight) bad.push('the sheet leaves the window');
  for (const b of m.querySelectorAll<HTMLElement>('button, input, .set-row')) { const r = b.getBoundingClientRect(); if (!r.width) continue; const n = b.dataset.ai ?? b.dataset.set ?? b.textContent!.slice(0, 20); if (r.left < c.left - 0.5 || r.right > c.right + 0.5) bad.push(`${n} is cut off`); if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) bad.push(`${n} overflows`); }
  const e = m.querySelector('[data-ai=learned]')!, R = e.getBoundingClientRect(), sw = e.querySelector('i')!.getBoundingClientRect(); for (const q of ['b', 'small', '.lai-badge']) { const r = e.querySelector(q)!.getBoundingClientRect(); if (r.right > sw.left + 0.5) bad.push(`${q} runs under the switch`); if (r.top < R.top || r.bottom > R.bottom) bad.push(`${q} leaves its row`); } return bad;
});
/** Bring the row into view, look at it, and take its picture. */
const look = async (p: Page, name: string) => { /* a menu goes to its first control on the frame after it opens */ await frames(p, 2); await row(p).evaluate((e) => e.scrollIntoView({ block: 'center' })); await expect(row(p)).toBeInViewport({ ratio: 1 }); expect(await tidy(p), name).toEqual([]); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };

test('it fits: the settings and the sea, on a desktop and on two phones', async ({ page }) => {
  await open(page); await api(page, 'openSettings'); await look(page, 'desktop-settings-off'); await row(page).click(); await reaches(page, 'active'); await look(page, 'desktop-settings-on'); await api(page, 'closeMenus');
  await api(page, 'startOrcaPodHunt', 12); await swim(page, 90); await frames(page, 3); expect((await status(page)).batchedAgentCount).toBeGreaterThan(0); await page.screenshot({ path: `${SHOTS}/desktop-hud-active.png` }); await api(page, 'stopOrcaPodHunt');
  for (const [size, w] of [[PHONE, 390], [SMALL, 320]] as const) {
    await page.setViewportSize(size); await frames(page, 3); await api(page, 'openSettings'); await look(page, `mobile-${w}-settings`);
    /* the longest thing it can say */ await ai(page, 'simulateLoadFailure', 'Policy fish_schooling failed to load (HTTP 500)'); await reaches(page, 'fallback'); expect(await tidy(page), `fallback at ${w}`).toEqual([]); await ai(page, 'clearSimulations'); await ai(page, 'setEnabled', false); await ai(page, 'setEnabled', true); await reaches(page, 'active'); await api(page, 'closeMenus');
  }
  await swim(page, 40); await frames(page, 3); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); const menu = await page.locator('#menu-btn').boundingBox(); expect(menu && menu.x >= 0 && menu.x + menu.width <= 320 && menu.y >= 0).toBe(true); await page.screenshot({ path: `${SHOTS}/mobile-320-hud.png` }); expect(noise).toEqual([]);
});
