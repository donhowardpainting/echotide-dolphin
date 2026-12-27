import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const DESK = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const CHECKPOINTS = { dolphin: 'dolphin', breach: 'dolphin', crab: 'crab', whale: 'whale', micro: 'micro', atom: 'atom', planet: 'planet', star: 'star', 'dolphin-flip': 'dolphin', orca: 'orca', bird: 'bird', insect: 'butterfly' } as const;
const COUNTRIES = ['bahamas', 'japan', 'norway', 'brazil', 'australia'] as const, IN_AIR = ['breach', 'dolphin-flip', 'bird', 'insect'];
const snap = (p: Page) => p.evaluate(() => (window as any).__GAME_DEBUG__.snapshot()) as Promise<Snap>;
const step = (p: Page, n: number, ctl = {}) => p.evaluate(([n, c]) => (window as any).__GAME_DEBUG__.step(n, c), [n, ctl] as const);
const open = async (p: Page, q: string) => { await p.goto(`/?${q}`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
/** Frozen review: real key presses, simulation advanced by exact frame counts. */
const frozen = (p: Page, cp: string, q = 'low') => open(p, `review=1&seed=5612&freeze=1&quality=${q}&checkpoint=${cp}`);
const settle = async (p: Page) => { for (let i = 0; i < 12; i++) { await step(p, 60); if (!(await snap(p)).transitioning) return snap(p); } throw new Error('transition never finished'); };
/** Contrast and mean difference of screenshots, measured in the page so no image library is needed. */
const pixels = (p: Page, a: Buffer, b?: Buffer) => p.evaluate(async ([a, b]) => {
  const get = async (s: string) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = 160; c.height = 100; const x = c.getContext('2d')!; x.drawImage(i, 0, 0, 160, 100); return x.getImageData(0, 0, 160, 100).data; };
  const A = await get(a), B = b ? await get(b) : A; let m = 0, v = 0, d = 0; const n = A.length / 4; for (let i = 0; i < A.length; i += 4) m += A[i + 1] / n; for (let i = 0; i < A.length; i += 4) { v += (A[i + 1] - m) ** 2 / n; d += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); }
  return { mean: m, dev: Math.sqrt(v), diff: d / n / 3 };
}, [a.toString('base64'), b?.toString('base64')] as const);

let errors: string[];
const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /THREE\.|INVALID_|shader/i.test(m.text())) errors.push(m.text().slice(0, 500)); }); };
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

for (const [name, form] of Object.entries(CHECKPOINTS)) {
  test(`desktop checkpoint: ${name}`, async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, name, 'high'); const s = await snap(page);
    expect(s.form).toBe(form); expect(s.checkpoint).toBe(name); expect(s.isAboveWater).toBe(IN_AIR.includes(name));
    const px = await pixels(page, await page.screenshot({ path: `shots/desktop-${name}.png`, timeout: 120_000 })); expect(px.dev).toBeGreaterThan(12); expect(px.mean).toBeGreaterThan(8);
  });
}

test('checkpoints are deterministic', async ({ page }) => {
  await page.setViewportSize(SMALL); const pick = (s: Snap) => ({ f: s.form, p: s.position, q: s.previousBodyPosition, l: s.logMeters, t: s.nearbyTarget, s: s.speed, c: s.country, k: s.trick });
  for (const name of Object.keys(CHECKPOINTS)) { await frozen(page, name); const a = pick(await snap(page)); await frozen(page, name); expect(pick(await snap(page)), name).toEqual(a); }
});

test('opens already swimming, with nothing in the way, and the canvas animates', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page, 'seed=5612'); const a = await snap(page); expect(a.form).toBe('dolphin'); expect(a.held).toBe(false); expect(a.audio).toBe('locked');
  expect(await page.evaluate(() => document.elementFromPoint(300, 200)?.id || document.elementFromPoint(300, 200)?.closest('.ret')?.className)).toMatch(/view|ret/);
  const canvas = page.locator('#view'), one = await canvas.screenshot(); await page.waitForFunction((z) => Math.abs((window as any).__GAME_DEBUG__.position[2] - z) > 2, a.position[2], { timeout: 60_000 }); const px = await pixels(page, one, await canvas.screenshot()); expect(px.dev).toBeGreaterThan(8); expect(px.diff).toBeGreaterThan(1);
  await page.keyboard.press('m'); const m = await snap(page); expect(m.muted).toBe(true); await expect.poll(async () => (await snap(page)).audio).toBe('running');
  const c = m.creatureCounts; expect(c.school).toBeGreaterThanOrEqual(250); for (const k of ['whale', 'dolphin', 'manta', 'turtle', 'fish', 'crab', 'jellyfish']) expect(c[k], k).toBeGreaterThan(0);
});

test('E becomes the crab, the dolphin lives on overhead, and E goes home again', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await page.keyboard.press('5'); let s = await snap(page); expect(s.form).toBe('crab'); expect(s.transitioning).toBe(true); expect(s.previousBodyForm).toBe('dolphin'); expect(s.formsInhabited).toEqual(expect.arrayContaining(['dolphin', 'crab'])); s = await settle(page);
  const before = s.previousBodyPosition; await step(page, 90); s = await snap(page); const d = Math.hypot(...before.map((v: number, i: number) => v - s.previousBodyPosition[i])); expect(d, 'previous body keeps swimming').toBeGreaterThan(2);
  await frozen(page, 'crab'); s = await snap(page); expect(s.nearbyTarget).toBe('dolphin'); expect(s.previousBodyPosition[1]).toBeGreaterThan(s.position[1] + 1); await expect(page.locator('.ret .tag')).toContainText('Become Dolphin');
  await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe('dolphin'); expect(s.previousBodyForm).toBe('crab');
});

test('the wheel changes scale even with the cursor resting on the reticle', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await expect(page.locator('.ret')).toHaveClass(/on/); await page.locator('.ret').hover({ force: true }); await page.mouse.wheel(0, -120); await expect.poll(async () => (await snap(page)).form).toBe('crab');
});

test('clicking a reticle possesses that creature', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); const t = (await snap(page)).nearbyTarget; expect(t).toBeTruthy(); await page.locator('.ret').click({ force: true }); const s = await settle(page); expect(s.form).toBe(t); expect(s.previousBodyForm).toBe('dolphin');
});

test('manta, turtle and reef fish are playable, each with its own ability', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const want = new Set(['manta', 'turtle', 'fish']);
  for (let i = 0; i < 90 && want.size; i++) { const s = await snap(page); if (want.has(s.nearbyTarget)) { const f = s.nearbyTarget; await page.keyboard.press('e'); const v = (await settle(page)); expect(v.form).toBe(f); await page.keyboard.press('Space'); await step(page, 40); expect((await snap(page)).speed).toBeGreaterThan(v.speed); want.delete(f); } else await step(page, 40, { x: i % 5 < 2 ? 0.7 : 0 }); }
  expect([...want]).toEqual([]);
});

test('Z and X walk the whole ladder continuously; 1 to 7 jump to any rung', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'star'); const down = [], up = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('z'); let last = (await snap(page)).logMeters, jump = 0; for (let k = 0; k < 40; k++) { await step(page, 4); const l = (await snap(page)).logMeters; jump = Math.max(jump, Math.abs(l - last)); last = l; } expect(jump).toBeLessThan(2.2); down.push((await settle(page)).form); } expect(down).toEqual(['planet', 'whale', 'dolphin', 'crab', 'micro', 'atom']);
  for (let i = 0; i < 6; i++) { await page.keyboard.press('x'); up.push((await settle(page)).form); } expect(up).toEqual(['micro', 'crab', 'dolphin', 'whale', 'planet', 'star']);
  const order = ['star', 'planet', 'whale', 'dolphin', 'crab', 'micro', 'atom']; for (const n of [7, 1, 4, 6, 3, 2, 5]) { await page.keyboard.press(String(n)); const s = await settle(page); expect(s.form).toBe(order[n - 1]); expect(s.scaleId).toBe(order[n - 1]); }
  await page.locator('.rung').nth(3).click(); expect((await settle(page)).form).toBe('dolphin'); await page.mouse.move(300, 200); await page.mouse.wheel(0, -120); await expect.poll(async () => (await snap(page)).form).toBe('crab'); await settle(page);
});

test('a boosted climb breaches, and the leap is scored and remembered', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await page.keyboard.down('Shift'); await step(page, 40); await page.keyboard.down('w'); let flew = false; for (let i = 0; i < 40 && !flew; i++) { await step(page, 6); flew = (await snap(page)).isAboveWater; } expect(flew).toBe(true); await page.keyboard.up('w'); await page.keyboard.down('d'); await step(page, 200); await page.keyboard.up('d'); await page.keyboard.up('Shift');
  const s = await snap(page); expect(s.breaches).toBeGreaterThanOrEqual(1); expect(s.score).toBeGreaterThan(60); await frozen(page, 'dolphin'); expect((await snap(page)).best).toBeGreaterThanOrEqual(s.score); await page.keyboard.press('r'); expect((await snap(page)).score).toBe(0);
});

test('seven abilities ring together, and energy crosses between scales', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'star'); await page.keyboard.press('Space'); await step(page, 160); expect((await snap(page)).aurora, 'flare lights the planet').toBeGreaterThan(0.8);
  for (const form of ['planet', 'whale', 'dolphin', 'crab', 'micro', 'atom']) { await page.keyboard.press('z'); expect((await settle(page)).form).toBe(form); if (form === 'whale') { await step(page, 60); expect((await snap(page)).reefEnergy, 'tides reach the reef').toBeGreaterThan(0.5); } await page.keyboard.press('Space'); await step(page, 90); }
  const s = await snap(page); expect(s.resonance).toHaveLength(7); expect(s.glow, 'the atom energises the body above').toBeGreaterThan(0.8); await expect(page.locator('.toast')).toContainText('Star to atom');
});

/** Every listed HUD element is inside the viewport and touches none of the others. */
async function apart(p: Page, list: string[]) {
  const { w, h } = await p.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const boxes = await p.evaluate((qs) => qs.map((q) => { const r = document.querySelector(q)!.getBoundingClientRect(); return { q, l: r.left, t: r.top, r: r.right, b: r.bottom }; }), list);
  boxes.forEach((a, i) => { expect(a.l, a.q).toBeGreaterThanOrEqual(0); expect(a.r, a.q).toBeLessThanOrEqual(w); expect(a.b, a.q).toBeLessThanOrEqual(h); for (const b of boxes.slice(i + 1)) expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `${a.q} overlaps ${b.q} at ${w}x${h}`).toBe(false); });
}

test('desktop: HUD stays clear of itself in large and small windows', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 }); await frozen(page, 'dolphin'); await expect(page.locator('.hint')).toHaveClass(/on/);
  for (const [width, height] of [[720, 450], [1024, 640], [1440, 900]]) { await page.setViewportSize({ width, height }); await step(page, 2); await apart(page, ['.id', '.score', '.ic', '.lad', '.hint']); if (width === 720) await page.screenshot({ path: 'shots/desktop-small.png', timeout: 120_000 }); }
});

test('mobile: touch stick, buttons and ladder work with no overlap', async ({ browser }) => {
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p);
  await frozen(p, 'dolphin', 'mobile'); await p.screenshot({ path: 'shots/mobile-dolphin.png', timeout: 120_000 }); expect((await snap(p)).nearbyTarget).toBeTruthy();
  await apart(p, ['.id', '.score', '.ic', '.lad', '.act', '.bst', '.bec', '.rest', '.toast']);
  await p.setViewportSize({ width: 844, height: 390 }); await step(p, 2); await apart(p, ['.id', '.score', '.ic', '.lad', '.act', '.bst', '.bec', '.rest']);
  await p.locator('.score').tap(); await expect(p.locator('.book')).toBeVisible(); await apart(p, ['.book', '.id', '.score', '.ic', '.lad', '.act', '.bst', '.bec']); await p.screenshot({ path: 'shots/mobile-landscape.png', timeout: 120_000 }); await p.locator('.score').tap(); await p.setViewportSize(PHONE); await step(p, 2);
  await expect(p.locator('.bec')).toBeVisible(); await p.locator('.bec').tap(); const s = await settle(p); expect(s.previousBodyForm).toBe('dolphin'); expect(s.form).not.toBe('dolphin');
  await p.locator('.rung').nth(4).tap(); expect((await settle(p)).form).toBe('crab'); const cdp = await c.newCDPSession(p), a = (await snap(p)).position;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 760, id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 80, y: 700, id: 1 }] }); await expect(p.locator('.stick')).toBeVisible(); await step(p, 90); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const b = (await snap(p)).position; expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeGreaterThan(0.3); await p.locator('.act').tap(); await expect.poll(async () => (await snap(p)).resonance).toContain('crab'); await p.locator('[data-k=dive]').tap(); expect((await settle(p)).form).toBe('micro'); await c.close();
});

/* ---- v2: tricks, orcas and sharks, the coast, countries, phone controls ---- */
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__GAME_DEBUG__[f as string](...(a as unknown[])), [f, a] as const);
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Step until something is true, or fail saying what never happened. */
const until = async (p: Page, what: string, ok: (s: Snap) => boolean, ctl = {}, n = 6, tries = 100) => { for (let i = 0; i < tries; i++) { const s = await snap(p); if (ok(s)) return s; await step(p, n, ctl); } throw new Error(`never happened: ${what}`); };

test('double-tap Shift breaches; Space flips in the air, chains, and the landing is scored', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await page.keyboard.press('Shift'); await page.keyboard.press('Shift'); let s = await until(page, 'breach', (s) => s.breaching); expect(s.airborne).toBe(true); expect(s.trick).toBeNull(); const { score } = s;
  await page.keyboard.press('Space'); await step(page, 6); s = await snap(page); expect(s.trick).toBe('backflip'); expect(s.trickProgress).toBeGreaterThan(0); await expect(page.locator('.trick')).toHaveClass(/on/); await expect(page.locator('.trick')).toContainText(/backflip!/i);
  await page.keyboard.down('d'); await page.keyboard.press('Space'); await until(page, 'second trick', (s) => s.tricks.length >= 2 || !s.breaching, {}, 3); await page.keyboard.up('d'); s = await snap(page); expect(s.tricks.slice(0, 2)).toEqual(['backflip', 'barrel']);
  s = await until(page, 'splashdown', (s) => !s.breaching); expect(s.tricksLanded).toBeGreaterThanOrEqual(2); expect(s.score).toBeGreaterThan(score + 60); await step(page, 90); s = await snap(page); expect(s.depth).toBeGreaterThan(0); expect(s.form).toBe('dolphin');
});

test('each direction throws its own trick, and orca, whale and manta can do them too', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin');
  for (const [key, trick] of [['w', 'backflip'], ['s', 'frontflip'], ['d', 'barrel']]) { await frozen(page, 'dolphin'); await page.keyboard.press('Shift'); await page.keyboard.press('Shift'); await until(page, 'breach', (s) => s.breaching); await page.keyboard.down(key); await page.keyboard.press('Space'); await step(page, 3); expect((await snap(page)).trick, key).toBe(trick); await page.keyboard.up(key); }
  for (const form of ['orca', 'whale', 'manta', 'dolphin']) { expect(await api(page, 'becomeForm', form)).toBe(true); expect(await api(page, 'triggerFlip', 'corkscrew'), form).toBe('corkscrew'); const s = await snap(page); expect(s.form).toBe(form); expect(s.breaching).toBe(true); await until(page, `${form} lands`, (s) => !s.breaching, {}, 12); }
});

test('an orca pod with a calf swims in formation, sharks patrol, and both can be possessed with E', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); let s = await snap(page); expect(s.creatures.shark.count).toBeGreaterThanOrEqual(2);
  const check = (s: Snap) => { const calf = s.pod.filter((o: any) => o.calf), adults = s.pod.filter((o: any) => !o.calf); expect(calf).toHaveLength(1); expect(adults.length).toBeGreaterThanOrEqual(2); expect(Math.min(...adults.map((a: any) => dist(a.position, calf[0].position))), 'calf keeps beside an adult').toBeLessThan(9); };
  check(s); await step(page, 900); check(await snap(page));
  await frozen(page, 'orca'); s = await snap(page); check(s); await page.keyboard.press('Space'); await step(page, 30); s = await until(page, 'a shark in the reticle', (s) => s.nearbyTarget === 'shark', { x: 0.6 }, 10, 150); await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe('shark'); expect(s.formName).toBe('Reef Shark'); const v = s.speed; expect(s.previousBodyForm).toBe('orca'); const left = s.previousBodyPosition; await page.keyboard.press('Space'); await step(page, 20); s = await snap(page); expect(s.speed, 'burst').toBeGreaterThan(v); expect(dist(s.previousBodyPosition, left), 'the orca left behind swims on').toBeGreaterThan(0.5);
  await until(page, 'an orca in the reticle', (s) => s.nearbyTarget === 'orca', { x: 0.6 }, 10, 150); await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe('orca'); expect(s.previousBodyForm).toBe('shark');
});

test('a seabird flies over the island, climbs on a wingbeat, dives, and hands over to another', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'bird'); let s = await snap(page); expect(s.airborne).toBe(true); expect(s.breaching).toBe(false); expect(s.formName).toBe('Scarlet Macaw'); const start = s.position; let overLand = 0;
  for (let i = 0; i < 40; i++) { await step(page, 12); s = await snap(page); if (s.groundHeight > 0.5) overLand++; expect(s.position[1], 'never through the ground').toBeGreaterThan(Math.max(0, s.groundHeight)); } expect(overLand).toBeGreaterThan(5); expect(dist(s.position, start)).toBeGreaterThan(20);
  await frozen(page, 'bird'); let y = (await snap(page)).position[1]; await page.keyboard.press('Space'); await step(page, 45, { y: 1 }); s = await snap(page); expect(s.position[1]).toBeGreaterThan(y + 1); y = s.position[1]; await step(page, 90, { y: -1 }); expect((await snap(page)).position[1]).toBeLessThan(y);
  await frozen(page, 'bird'); expect((await snap(page)).nearbyTarget).toBe('bird'); await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe('bird'); expect(s.previousBodyForm).toBe('bird');
  await page.keyboard.press('4'); s = await settle(page); expect(s.form).toBe('dolphin'); expect(s.previousBodyForm).toBe('bird'); const b = s.previousBodyPosition; await step(page, 60); s = await snap(page); expect(dist(s.previousBodyPosition, b)).toBeGreaterThan(2); expect(s.previousBodyPosition[1]).toBeGreaterThan(0);
});

test('butterfly and dragonfly are playable in the island meadow, and the ladder runs from there', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'insect'); let s = await snap(page); expect(s.form).toBe('butterfly'); expect(s.country).toBe('brazil'); expect(s.groundHeight, 'on dry land').toBeGreaterThan(0.5); const a = s.position; await step(page, 90, { x: 0.2 }); s = await snap(page); expect(dist(s.position, a)).toBeGreaterThan(0.5); expect(s.position[1]).toBeGreaterThan(s.groundHeight);
  s = await until(page, 'an insect in the reticle', (s) => ['butterfly', 'dragonfly'].includes(s.nearbyTarget), { x: 0.5 }, 10, 150); const want = s.nearbyTarget; await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe(want); expect(s.previousBodyForm).toBe('butterfly');
  expect(await api(page, 'becomeForm', 'dragonfly')).toBe(true); s = await snap(page); expect(s.form).toBe('dragonfly'); await page.keyboard.press('Space'); await step(page, 15); expect((await snap(page)).speed).toBeGreaterThan(s.speed); await page.keyboard.press('z'); expect((await settle(page)).form).toBe('micro'); await page.keyboard.press('x'); expect((await settle(page)).world).toBe('ocean');
});

test('the Globe sheet travels to all five countries, and each one changes the world', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin-flip'); const landmarks = new Set<string>(), views: Buffer[] = [];
  for (const id of ['japan', 'norway', 'brazil', 'australia', 'bahamas']) {
    await page.locator('.globe').click(); await expect(page.locator('.world')).toBeVisible(); await expect(page.locator('.land')).toHaveCount(5); await page.locator(`.land[data-country=${id}]`).click(); await expect(page.locator('.world')).toBeHidden();
    const s = await until(page, `arrive in ${id}`, (s) => s.country === id && s.world === 'ocean' && !s.transitioning, {}, 30, 60); expect(s.form).toBe('dolphin'); landmarks.add(s.landmark); await expect(page.locator('.globe')).toContainText(s.countryName);
  }
  expect(landmarks.size).toBe(5); expect((await snap(page)).countriesVisited.sort()).toEqual([...COUNTRIES].sort());
  for (const id of ['bahamas', 'norway', 'brazil'] as const) { await open(page, `review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin-flip&country=${id}`); expect((await snap(page)).country).toBe(id); views.push(await page.locator('#view').screenshot({ timeout: 120_000 })); }
  expect((await pixels(page, views[0], views[1])).diff).toBeGreaterThan(12); expect((await pixels(page, views[1], views[2])).diff).toBeGreaterThan(12);
});

test('C then a digit is quick travel, Escape closes, and it works from a tiny scale', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'micro'); await page.keyboard.press('c'); await expect(page.locator('.world')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.world')).toBeHidden(); expect((await snap(page)).country).toBe('bahamas');
  await page.keyboard.press('c'); await page.keyboard.press('3'); let s = await until(page, 'arrive in Norway', (s) => s.country === 'norway' && s.world === 'ocean' && !s.transitioning, {}, 30, 60); expect(s.creatureCounts.orca).toBeGreaterThanOrEqual(4);
  for (const id of COUNTRIES) { expect(await api(page, 'setCountry', id)).toBe(true); s = await snap(page); expect(s.country).toBe(id); for (const f of ['orca', 'shark', 'bird', 'butterfly', 'dragonfly', 'crab', 'turtle', 'manta', 'whale']) expect(s.creatureCounts[f], `${f} in ${id}`).toBeGreaterThan(0); } expect(await api(page, 'setCountry', 'atlantis')).toBe(false);
});

test('beacons on the ocean planet: click one to descend, or turn the globe and dive', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'planet'); await expect(page.locator('.beacon.on')).toHaveCount(5); await apart(page, [...COUNTRIES.map((c) => `[data-beacon=${c}]`), '.id', '.tr', '.lad', '.hint']);
  await page.locator('[data-beacon=japan]').click(); let s = await until(page, 'land in Japan', (s) => s.country === 'japan' && s.world === 'ocean' && !s.transitioning, {}, 30, 60); expect(s.form).toBe('dolphin'); await page.keyboard.press('2'); expect((await settle(page)).form).toBe('planet');
  await expect(page.locator('.beacon.focus')).toHaveAttribute('data-beacon', 'japan'); for (let i = 0; i < 60 && (await page.locator('.beacon.focus').getAttribute('data-beacon')) === 'japan'; i++) { await step(page, 10, { x: 1 }); await page.waitForTimeout(60); }
  const id = await page.locator('.beacon.focus').getAttribute('data-beacon'); expect(id).not.toBe('japan'); await page.keyboard.press('z'); s = await settle(page); expect(s.country).toBe(id); expect(s.world).toBe('ocean');
});

test('steering is smooth: heading eases in, never snaps, and the magnetic reticle finds what is ahead', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); let last = (await snap(page)).heading, rate = 0, peak = 0; const rates: number[] = [];
  for (let i = 0; i < 40; i++) { await step(page, 1, { x: 1 }); const h = (await snap(page)).heading; const r = Math.abs(h - last); peak = Math.max(peak, Math.abs(r - rate)); rate = r; last = h; rates.push(r); } expect(rates[0]).toBeLessThan(rates[30] * 0.5); expect(peak, 'turn rate changes gradually').toBeLessThan(0.012);
  let seen = 0; for (let i = 0; i < 30; i++) { await step(page, 20, { boost: true, x: 0.6 }); const s = await snap(page); if (s.nearbyTarget) { seen++; expect(s.nearbyDistance).toBeGreaterThan(0); } } expect(seen, 'something to become, even at speed').toBeGreaterThan(10);
});

test('mobile 390x844: every control is visible, apart, big enough to press, and works', async ({ browser }) => {
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p); const all = ['.id', '.globe', '.score', '.ic', '.lad', '.act', '.bst', '.bec', '.rest'];
  await frozen(p, 'dolphin', 'mobile'); await apart(p, all); for (const q of ['.act', '.bst', '.bec', '.globe', '.rung', '[data-k=rise]', '[data-k=dive]']) { await expect(p.locator(q).first()).toBeVisible(); const b = (await p.locator(q).first().boundingBox())!; expect(Math.min(b.width, b.height), q).toBeGreaterThanOrEqual(q === '.rung' ? 28 : 40); }
  await expect(p.locator('.bec')).toContainText('Become'); const cdp = await c.newCDPSession(p), touch = (type: string, ...pts: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  // The stick appears centred under the thumb, wherever it lands on the left half.
  for (const [x, y] of [[70, 600], [150, 420]]) { await touch('touchStart', [x, y, 1]); await step(p, 1); await expect(p.locator('.stick')).toBeVisible(); const b = (await p.locator('.stick').boundingBox())!; expect(Math.abs(b.x + b.width / 2 - x)).toBeLessThan(3); expect(Math.abs(b.y + b.height / 2 - y)).toBeLessThan(3); await touch('touchMove', [x + 50, y, 1]); const h = (await snap(p)).heading; await step(p, 40); expect(Math.abs((await snap(p)).heading - h)).toBeGreaterThan(0.1); await touch('touchEnd'); }
  // Double-tap Boost leaps, and the ability button turns into Flip! while airborne.
  await expect(p.locator('.act')).not.toContainText('Flip!'); await p.locator('.bst').tap(); await p.locator('.bst').tap(); await until(p, 'breach', (s) => s.breaching); await step(p, 2); await expect(p.locator('.act')).toContainText('Flip!'); await p.locator('.act').tap(); await step(p, 6); expect((await snap(p)).trick).toBeTruthy(); await apart(p, ['.trick b', '.id', '.globe', '.score', '.ic', '.act', '.bst', '.rest']);
  await until(p, 'splashdown', (s) => !s.breaching); await p.locator('.globe').tap(); await expect(p.locator('.world')).toBeVisible(); await apart(p, ['.world', '.id', '.score', '.ic']); await p.locator('.land[data-country=australia]').tap(); await until(p, 'arrive in Australia', (s) => s.country === 'australia' && s.world === 'ocean' && !s.transitioning, {}, 30, 60);
  await frozen(p, 'planet', 'mobile'); await apart(p, [...COUNTRIES.map((c) => `[data-beacon=${c}]`), '.id', '.globe', '.lad', '.act', '.bst', '.bec', '.rest']); await p.setViewportSize({ width: 844, height: 390 }); await step(p, 2); await p.waitForTimeout(300); await apart(p, [...COUNTRIES.map((c) => `[data-beacon=${c}]`), '.id', '.globe', '.lad', '.act', '.bst', '.bec', '.rest']); await c.close();
});
