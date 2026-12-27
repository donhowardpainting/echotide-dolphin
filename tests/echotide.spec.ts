import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const DESK = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const CHECKPOINTS = { dolphin: 'dolphin', breach: 'dolphin', crab: 'crab', whale: 'whale', micro: 'micro', atom: 'atom', planet: 'planet', star: 'star', 'dolphin-flip': 'dolphin', orca: 'orca', bird: 'bird', insect: 'butterfly', octopus: 'octopus', squid: 'squid', 'giant-squid': 'giant-squid', 'shark-pod': 'shark' } as const;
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
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p); const all = ['.id', '.globe', '.score', '.ic', '.lad', '.act', '.bst', '.dsh', '.bec', '.rest'];
  await frozen(p, 'dolphin', 'mobile'); await apart(p, all); for (const q of ['.act', '.bst', '.bec', '.globe', '.rung', '[data-k=rise]', '[data-k=dive]']) { await expect(p.locator(q).first()).toBeVisible(); const b = (await p.locator(q).first().boundingBox())!; expect(Math.min(b.width, b.height), q).toBeGreaterThanOrEqual(q === '.rung' ? 28 : 40); }
  await expect(p.locator('.bec')).toContainText('Become'); const cdp = await c.newCDPSession(p), touch = (type: string, ...pts: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  // The stick appears centred under the thumb, wherever it lands on the left half.
  for (const [x, y] of [[70, 600], [150, 420]]) { await touch('touchStart', [x, y, 1]); await step(p, 1); await expect(p.locator('.stick')).toBeVisible(); const b = (await p.locator('.stick').boundingBox())!; expect(Math.abs(b.x + b.width / 2 - x)).toBeLessThan(3); expect(Math.abs(b.y + b.height / 2 - y)).toBeLessThan(3); await touch('touchMove', [x + 50, y, 1]); const h = (await snap(p)).heading; await step(p, 40); expect(Math.abs((await snap(p)).heading - h)).toBeGreaterThan(0.1); await touch('touchEnd'); }
  // Double-tap Boost leaps, and the ability button turns into Flip! while airborne.
  await expect(p.locator('.act')).not.toContainText('Flip!'); await p.locator('.bst').tap(); await p.locator('.bst').tap(); await until(p, 'breach', (s) => s.breaching); await step(p, 2); await expect(p.locator('.act')).toContainText('Flip!'); await p.locator('.act').tap(); await step(p, 6); expect((await snap(p)).trick).toBeTruthy(); await apart(p, ['.trick b', '.id', '.globe', '.score', '.ic', '.act', '.bst', '.rest']);
  await until(p, 'splashdown', (s) => !s.breaching); await p.locator('.globe').tap(); await expect(p.locator('.world')).toBeVisible(); await apart(p, ['.world', '.id', '.score', '.ic']); await p.locator('.land[data-country=australia]').tap(); await until(p, 'arrive in Australia', (s) => s.country === 'australia' && s.world === 'ocean' && !s.transitioning, {}, 30, 60);
  await frozen(p, 'planet', 'mobile'); await apart(p, [...COUNTRIES.map((c) => `[data-beacon=${c}]`), '.id', '.globe', '.lad', '.act', '.bst', '.bec', '.rest']); await p.setViewportSize({ width: 844, height: 390 }); await step(p, 2); await p.waitForTimeout(300); await apart(p, [...COUNTRIES.map((c) => `[data-beacon=${c}]`), '.id', '.globe', '.lad', '.act', '.bst', '.bec', '.rest']); await c.close();
});

/* ---- v3: camera-relative controls, dash, octopus and squids ---- */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Direction of travel on the screen: 0 is away from the camera, positive is to the right. */
const onScreen = (s: Snap) => wrap(s.cameraYaw - s.course);
const DIRS: [string[], number][] = [[['w'], 0], [['w', 'd'], Math.PI / 4], [['d'], Math.PI / 2], [['s', 'd'], Math.PI * 0.75], [['s'], Math.PI], [['s', 'a'], -Math.PI * 0.75], [['a'], -Math.PI / 2], [['w', 'a'], -Math.PI / 4]];

test('dolphin steering is camera-relative: every key swims the way it points on the screen', async ({ page }) => {
  await page.setViewportSize(SMALL);
  for (const [keys, want] of DIRS) {
    await frozen(page, 'dolphin'); for (const k of keys) await page.keyboard.down(k); await step(page, 80); const s = await snap(page); for (const k of keys) await page.keyboard.up(k);
    expect(Math.abs(wrap(onScreen(s) - want)), `${keys.join('+')} went ${onScreen(s).toFixed(2)}, wanted ${want.toFixed(2)}`).toBeLessThan(Math.abs(want) < 0.1 ? 0.15 : 0.65);
  }
});

test('dolphin steering answers at once, never snaps, settles without wobble and glides to an easy pace', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await step(page, 60, { y: 1 }); const a = await snap(page); let last = a.heading, rate = 0, jerk = 0; const turned: number[] = [];
  for (let i = 0; i < 30; i++) { await step(page, 1, { x: 1 }); const h = (await snap(page)).heading, r = wrap(h - last); jerk = Math.max(jerk, Math.abs(r - rate)); rate = r; last = h; turned.push(Math.abs(wrap(h - a.heading))); }
  expect(turned[14], 'visibly turning within a quarter second').toBeGreaterThan(0.12); expect(turned[29]).toBeGreaterThan(0.6); expect(jerk).toBeLessThan(0.012);
  await step(page, 90, { y: 1 }); const h1 = (await snap(page)).heading; await step(page, 45, { y: 1 }); const s = await snap(page); expect(Math.abs(wrap(s.heading - h1)), 'holds a line').toBeLessThan(0.05); expect(Math.abs(onScreen(s))).toBeLessThan(0.08);
  const v = s.speed; await step(page, 20); const v1 = (await snap(page)).speed; expect(v1).toBeLessThan(v); expect(v - v1, 'eases off rather than stopping').toBeLessThan(v * 0.6); await step(page, 180); const v2 = (await snap(page)).speed; expect(v2).toBeLessThan(v * 0.75); expect(v2).toBeGreaterThan(1);
});

test('dragging the view aims the swim, up and down as well as round, and Q and F dive and rise', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await step(page, 30, { y: 1 }); const a = await snap(page); await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(560, 560, { steps: 6 }); await step(page, 20); let s = await snap(page);
  expect(wrap(s.cameraYaw - a.cameraYaw), 'view turned left').toBeGreaterThan(0.3); expect(s.cameraPitch).toBeLessThan(-0.2); expect(s.form).toBe('dolphin'); await step(page, 60, { y: 1 }); await page.mouse.up(); s = await snap(page); expect(Math.abs(onScreen(s))).toBeLessThan(0.15); expect(s.velocity[1], 'swims down where it looks').toBeLessThan(-0.5);
  await frozen(page, 'dolphin'); await page.keyboard.down('q'); await step(page, 40); expect((await snap(page)).velocity[1]).toBeLessThan(-0.5); await page.keyboard.up('q'); await page.keyboard.down('f'); await step(page, 70); expect((await snap(page)).velocity[1]).toBeGreaterThan(0.5); await page.keyboard.up('f');
});

test('crab scuttles in eight screen directions, ramps up smoothly, stops cleanly and runs sideways', async ({ page }) => {
  await page.setViewportSize(SMALL);
  for (const [keys, want] of DIRS) {
    await frozen(page, 'crab'); const p = (await snap(page)).position; for (const k of keys) await page.keyboard.down(k); await step(page, 24); const s = await snap(page); for (const k of keys) await page.keyboard.up(k);
    expect(Math.abs(wrap(onScreen(s) - want)), keys.join('+')).toBeLessThan(0.35); expect(Math.hypot(s.position[0] - p[0], s.position[2] - p[2])).toBeGreaterThan(0.12);
  }
  await frozen(page, 'crab'); let last = (await snap(page)).speed, jump = 0; for (let i = 0; i < 40; i++) { await step(page, 1, { x: 0.7, y: 0.7 }); const v = (await snap(page)).speed; jump = Math.max(jump, Math.abs(v - last)); last = v; }
  const s = await snap(page); expect(jump, 'no sudden steps in speed').toBeLessThan(0.12); expect(s.speed).toBeGreaterThan(0.6); const side = Math.abs(wrap(s.heading - s.course)); expect(side, 'mostly sideways').toBeGreaterThan(0.8); expect(side).toBeLessThan(1.5); await step(page, 30); expect((await snap(page)).speed).toBeLessThan(0.05);
});

test('a camera left alone does not drift against the stick when swimming toward it', async ({ page }) => {
  await page.setViewportSize(SMALL); for (const cp of ['dolphin', 'crab']) { await frozen(page, cp); await step(page, 4, { y: -1 }); const a = (await snap(page)).cameraYaw; await step(page, 150, { y: -1 }); const s = await snap(page); expect(Math.abs(wrap(s.cameraYaw - a)), cp).toBeLessThan(0.35); expect(Math.abs(wrap(onScreen(s) - Math.PI)), cp).toBeLessThan(0.4); }
});

test('Shift dashes with a cooldown, Space dashes and uses the ability, and neither breaches by itself', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 }); await frozen(page, 'dolphin'); await step(page, 60); let s = await snap(page); const idle = s.speed; expect(s.dashReady).toBe(true); await expect(page.locator('.meter')).toHaveClass(/ready/);
  await page.keyboard.press('Shift'); await step(page, 12); s = await snap(page); expect(s.dashing).toBe(true); expect(s.speed).toBeGreaterThan(idle + 6); expect(s.dashReady).toBe(false); expect(s.dashCooldown).toBeGreaterThan(0.5); await expect(page.locator('.meter')).not.toHaveClass(/ready/);
  await page.waitForTimeout(400); await page.keyboard.press('Shift'); await step(page, 20); s = await snap(page); expect(s.dashes, 'still recharging').toBe(1); expect(s.dashing).toBe(false); expect(s.breaching).toBe(false);
  await step(page, 90); s = await snap(page); expect(s.dashReady).toBe(true); expect(s.dashes).toBe(1); expect(s.speed, 'settles again').toBeLessThan(idle + 2); await expect(page.locator('.meter')).toHaveClass(/ready/);
  await page.keyboard.press('Space'); await step(page, 4); s = await snap(page); expect(s.dashes).toBe(2); expect(s.dashing).toBe(true); expect(s.resonance).toContain('dolphin'); expect(s.breaches).toBe(0);
});

test('every ocean form can dash', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin');
  for (const f of ['whale', 'orca', 'shark', 'manta', 'turtle', 'fish', 'crab', 'octopus', 'squid', 'giant-squid', 'bird', 'butterfly', 'dragonfly', 'dolphin']) { expect(await api(page, 'becomeForm', f)).toBe(true); await step(page, 40); const { speed, dashes } = await snap(page); await page.waitForTimeout(350); await page.keyboard.press('Shift'); await step(page, 12); const s = await snap(page); expect(s.dashes, f).toBe(dashes + 1); expect(s.speed, f).toBeGreaterThan(speed * 1.25); expect(s.form).toBe(f); }
});

test('octopus: crawls the seabed, lets go to jet, lands again, and leaves a lingering ink cloud', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'octopus'); let s = await snap(page); expect(s.formName).toBe('Octopus'); expect(s.ability).toBe('Ink cloud'); expect(s.crawling).toBe(true); await expect(page.locator('.id h1')).toHaveText('Octopus'); const p = s.position;
  await page.keyboard.down('d'); await step(page, 60); await page.keyboard.up('d'); s = await snap(page); expect(s.crawling).toBe(true); expect(dist(s.position, p)).toBeGreaterThan(0.5); expect(s.position[1] - s.groundHeight, 'stays on the ground').toBeLessThan(0.6);
  await page.keyboard.down('f'); await page.keyboard.down('w'); await step(page, 70); s = await snap(page); expect(s.crawling).toBe(false); expect(s.position[1] - s.groundHeight, 'jets clear').toBeGreaterThan(0.5); await page.keyboard.up('f'); await page.keyboard.up('w'); s = await until(page, 'settles back on the seabed', (s) => s.crawling);
  expect(s.ink).toBe(0); await page.keyboard.press('Space'); await step(page, 30); s = await snap(page); expect(s.ink).toBeGreaterThan(30); expect(s.dashes).toBeGreaterThan(0); await step(page, 150); expect((await snap(page)).ink, 'the cloud lingers').toBeGreaterThan(20); await step(page, 600); expect((await snap(page)).ink, 'and clears').toBe(0);
});

for (const [form, label, faster] of [['squid', 'Colour flash', 3], ['giant-squid', 'Jet burst', 8]] as const) test(`${form}: jets in pulses, turns with the screen, and has its own ability`, async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, form); let s = await snap(page); expect(s.ability).toBe(label); expect(s.formsInhabited).toContain(form); const p = s.position, speeds: number[] = [];
  for (let i = 0; i < 40; i++) { await step(page, 6, { y: 1 }); speeds.push((await snap(page)).speed); } s = await snap(page); expect(dist(s.position, p)).toBeGreaterThan(6); expect(Math.abs(onScreen(s))).toBeLessThan(0.2); const late = speeds.slice(15); expect(Math.max(...late) - Math.min(...late), 'the jet pulses').toBeGreaterThan(0.2);
  await step(page, 90, { x: 1 }); s = await snap(page); expect(Math.abs(wrap(onScreen(s) - Math.PI / 2))).toBeLessThan(0.9); await page.keyboard.press('Space'); await step(page, 20); const t = await snap(page); expect(t.speed).toBeGreaterThan(s.speed + faster); expect(t.resonance.length).toBeGreaterThan(0); await expect(page.locator('.toast, .id h1').first()).toBeVisible();
});

test('octopus, squid and giant squid are found by the reticle, become with E, and live on when left', async ({ page }) => {
  await page.setViewportSize(SMALL);
  for (const [cp, away] of [['octopus', '4'], ['squid', '4'], ['giant-squid', '3']] as const) {
    await frozen(page, cp); await page.keyboard.press(away); let s = await settle(page); expect(s.previousBodyForm).toBe(cp); const left = s.previousBodyPosition; let moved = 0; for (let i = 0; i < 12 && moved < 0.4; i++) { await step(page, 60); moved = dist((await snap(page)).previousBodyPosition, left); } expect(moved, `${cp} lives on`).toBeGreaterThan(0.4);
    await until(page, `${cp} in the reticle`, (s) => s.nearbyTarget === cp, { x: 0.7, y: 0.2 }, 8, 260); await page.keyboard.press('e'); s = await settle(page); expect(s.form).toBe(cp);
  }
  for (const id of COUNTRIES) { await api(page, 'setCountry', id); const { creatureCounts: c } = await snap(page); for (const f of ['octopus', 'squid', 'giant-squid']) expect(c[f], `${f} in ${id}`).toBeGreaterThan(0); }
});

test('hints name the controls, then get out of the way once you move', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await expect(page.locator('.hint')).toHaveClass(/on/); for (const t of ['WASD', 'dash', 'breach', 'dive, rise']) await expect(page.locator('.hint')).toContainText(t);
  await apart(page, ['.id', '.tr', '.lad', '.hint']); await page.keyboard.down('w'); await step(page, 10); await page.keyboard.up('w'); await expect(page.locator('.hint')).not.toHaveClass(/on/, { timeout: 8000 });
});

test('mobile Dash button: labelled, apart from everything, dashes, recharges, and works in landscape', async ({ browser }) => {
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p); await frozen(p, 'dolphin', 'mobile'); const D = p.locator('.dsh'); await expect(D).toBeVisible(); await expect(D).toHaveText('Dash'); await expect(D).toHaveClass(/ready/);
  const all = ['.id', '.globe', '.score', '.ic', '.lad', '.act', '.bst', '.dsh', '.bec', '.rest']; await expect(p.locator('.thint')).toHaveClass(/on/); await apart(p, [...all, '[data-k=thL]', '[data-k=thR]']); const b = (await D.boundingBox())!; expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(64);
  await step(p, 40); const v = (await snap(p)).speed; await D.tap(); await step(p, 12); let s = await snap(p); expect(s.dashing).toBe(true); expect(s.speed).toBeGreaterThan(v + 6); await expect(D).not.toHaveClass(/ready/); await D.tap(); await step(p, 30); expect((await snap(p)).dashes).toBe(1); await step(p, 80); await expect(D).toHaveClass(/ready/); s = await snap(p); expect(s.breaches).toBe(0);
  // Steering and dashing with two thumbs at once goes where the stick points.
  const cdp = await c.newCDPSession(p), touch = (type: string, ...pts: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }); await touch('touchStart', [90, 700, 1]); await touch('touchMove', [140, 700, 1]); await touch('touchStart', [140, 700, 1], [b.x + b.width / 2, b.y + b.height / 2, 2]); await step(p, 30); s = await snap(p); expect(s.dashes).toBe(2); expect(onScreen(s), 'to the right').toBeGreaterThan(0.4); await touch('touchEnd');
  // The right half of the screen turns the view.
  const y0 = (await snap(p)).cameraYaw; await touch('touchStart', [300, 560, 3]); await touch('touchMove', [240, 560, 3]); await step(p, 15); expect(wrap((await snap(p)).cameraYaw - y0)).toBeGreaterThan(0.25); await touch('touchEnd');
  for (const f of ['crab', 'octopus', 'squid', 'giant-squid']) { await api(p, 'becomeForm', f); await step(p, 2); await apart(p, all); for (const q of ['.act', '.dsh', '.bec']) { const o = await p.locator(q).evaluate((e) => e.scrollWidth - e.clientWidth); expect(o, `${f} ${q} label fits`).toBeLessThanOrEqual(1); } }
  await p.setViewportSize({ width: 844, height: 390 }); await step(p, 2); await apart(p, [...all, '[data-k=thL]', '[data-k=thR]']); await frozen(p, 'planet', 'mobile'); await expect(p.locator('.dsh')).toBeHidden(); await c.close();
});

// ------------------------------------------------------------ v4: creature history and living wildlife
/** The panel, the snapshot and the header must tell the same story. */
async function historyIs(p: Page, forms: string[], active: string) {
  const s = await snap(p); expect(s.creatureHistory).toEqual(forms); expect(s.historyCount).toBe(forms.length); const h = p.locator('#creature-history');
  await expect(h.locator('.ch-item')).toHaveCount(forms.length); expect((await h.locator('.ch-item').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.form))).sort()).toEqual([...forms].sort());
  await expect(h.locator('.ch-item[data-active="true"]')).toHaveCount(1); await expect(h.locator('.ch-item[data-active="true"]')).toHaveAttribute('data-form', active);
  await expect(h.locator('[data-history-count]')).toHaveAttribute('data-history-count', String(forms.length)); await expect(h.locator('[data-history-count]')).toContainText(new RegExp(`^\\s*${forms.length}\\s*/\\s*\\d+`));
}
const DESK_HUD = ['#creature-history', '.id', '.globe', '.score', '.ic', '.lad', '.hint'];

test('creature history: updates live for every way of becoming, marks the active form, and a click goes back', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); const h = page.locator('#creature-history'); await expect(h).toBeVisible(); await expect(h).toContainText('Creature history'); await historyIs(page, ['dolphin'], 'dolphin'); await apart(page, DESK_HUD);
  await api(page, 'becomeForm', 'shark'); await expect(h.locator('.ch-item[data-form=shark]')).toHaveClass(/new/); await historyIs(page, ['dolphin', 'shark'], 'shark');
  await api(page, 'becomeForm', 'octopus'); await historyIs(page, ['dolphin', 'shark', 'octopus'], 'octopus'); await api(page, 'becomeForm', 'orca'); await historyIs(page, ['dolphin', 'shark', 'octopus', 'orca'], 'orca');
  // A number key, and a form already known: listed once, only the highlight moves.
  await page.keyboard.press('5'); await settle(page); await historyIs(page, ['dolphin', 'shark', 'octopus', 'orca', 'crab'], 'crab'); await api(page, 'becomeForm', 'shark'); await historyIs(page, ['dolphin', 'shark', 'octopus', 'orca', 'crab'], 'shark');
  await h.locator('.ch-item[data-form=octopus]').click(); expect((await settle(page)).form).toBe('octopus'); await historyIs(page, ['dolphin', 'shark', 'octopus', 'orca', 'crab'], 'octopus');
  await step(page, 2); await expect(page.locator('.hint')).toHaveCount(1); await apart(page, DESK_HUD.slice(0, -1));
});

test('creature history: E adds what the reticle caught, and the reticle and its label never run under the panel', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); const t = (await snap(page)).nearbyTarget; await page.keyboard.press('e'); await settle(page); await historyIs(page, ['dolphin', t], t);
  for (const f of ['manta', 'whale', 'bird', 'jellyfish', 'squid', 'giant-squid', 'orca', 'fish']) await api(page, 'becomeForm', f);
  for (let i = 0; i < 24; i++) { await step(page, 15, { x: i % 6 < 3 ? 0.8 : -0.4, y: 0.5 }); if (await page.locator('.ret.on').count()) { await page.waitForTimeout(40); await apart(page, ['#creature-history', '.ret .tag', '.lad']); } }
});

test('creature history fits every window size, and long lists scroll inside it', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); for (const f of ['shark', 'octopus', 'orca', 'whale', 'crab', 'manta', 'turtle', 'fish', 'bird', 'butterfly', 'squid', 'giant-squid', 'jellyfish']) await api(page, 'becomeForm', f); await api(page, 'becomeForm', 'dolphin');
  for (const [width, height] of [[1440, 900], [1024, 640], [720, 450], [640, 400]]) { await page.setViewportSize({ width, height }); await step(page, 2); await page.waitForTimeout(150); await apart(page, ['#creature-history', '.id', '.globe', '.score', '.ic', '.lad']); }
});

test('mobile 390x844: history is a pill that opens, clear of the stick and every button, with a Bite button for hunters', async ({ browser }) => {
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p); await frozen(p, 'dolphin', 'mobile'); const h = p.locator('#creature-history'), all = ['#creature-history', '.id', '.globe', '.score', '.ic', '.lad', '.act', '.bst', '.dsh', '.bec', '.rest'];
  await expect(h).toBeVisible(); await expect(h).toContainText('Dolphin'); await apart(p, all); await expect(h.locator('.ch-item').first()).toBeHidden(); await expect(p.locator('.stk')).toBeHidden();
  for (const f of ['shark', 'octopus', 'orca']) await api(p, 'becomeForm', f); await step(p, 2); await expect(h.locator('[data-history-count]')).toContainText('4'); await expect(p.locator('.stk')).toBeVisible(); await apart(p, [...all, '.stk']); const s = (await p.locator('.stk').boundingBox())!; expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(48);
  await h.locator('.ch-head').tap(); await expect(h.locator('.ch-item').first()).toBeVisible(); await apart(p, ['#creature-history', '.act', '.bst', '.dsh', '.bec', '.stk', '.rest', '.globe', '.score', '.ic']); await historyIs(p, ['dolphin', 'shark', 'octopus', 'orca'], 'orca');
  await h.locator('.ch-item[data-form=shark]').tap(); expect((await settle(p)).form).toBe('shark'); await historyIs(p, ['dolphin', 'shark', 'octopus', 'orca'], 'shark'); await expect(h.locator('.ch-item').first()).toBeHidden(); await p.locator('.stk').tap(); await step(p, 1); expect((await snap(p)).biting).toBe(true);
  await p.setViewportSize({ width: 844, height: 390 }); await step(p, 2); await p.waitForTimeout(150); await apart(p, [...all, '.stk']); await c.close();
});

const STATES = ['cruising', 'foraging', 'schooling', 'stalking', 'hunting', 'scattering', 'fleeing', 'defending', 'counter-attacking'];
test('wildlife lives its own life: hunts come and go, prey runs, and nothing breaks', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const seen = new Set<string>(); let busy = 0, calm = 0, most = 0;
  for (let i = 0; i < 180; i++) { await step(page, 30); const w = (await snap(page)).wildlife as { form: string; state: string; position: number[] }[]; for (const c of w) { expect(STATES).toContain(c.state); expect(c.position.every(Number.isFinite), c.form).toBe(true); seen.add(c.state); } const n = w.filter((c) => c.state === 'hunting' || c.state === 'stalking').length; most = Math.max(most, n); if (n) busy++; else calm++; }
  const s = await snap(page); expect(s.hunts.started).toBeGreaterThan(0); expect(s.hunts.started).toBeLessThan(12); expect(busy, 'they do hunt').toBeGreaterThan(5); expect(calm, 'but not all the time').toBeGreaterThan(20); expect(most).toBeLessThanOrEqual(4);
  expect([...seen]).toEqual(expect.arrayContaining(['stalking', 'hunting'])); expect(['fleeing', 'scattering'].some((k) => seen.has(k)) || s.wildlifeSeen.some((k: string) => /fleeing|scattering/.test(k))).toBe(true);
});

test('a hungry shark stalks, then commits, then goes back to cruising', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); expect(await api(page, 'startHunt', 'shark')).toBe(true); const sharks = (s: Snap) => s.wildlife.filter((c: any) => c.form === 'shark').map((c: any) => c.state) as string[];
  let s = await snap(page); expect(sharks(s)).toContain('stalking'); await until(page, 'a charge', (s) => sharks(s).includes('hunting'), {}, 10, 200); s = await until(page, 'the end of the hunt', (s) => s.hunts.caught + s.hunts.escaped > 0, {}, 20, 200); await until(page, 'calm', (s) => sharks(s).every((k) => k === 'cruising' || k === 'foraging'), {}, 30, 100); expect(s.wildlifeLog.length).toBeGreaterThan(0);
});

test('the food web itself is seeded: the same reef has the same day twice', async ({ page }) => {
  await page.setViewportSize(SMALL); const day = async () => { await frozen(page, 'dolphin'); await step(page, 1500); const s = await snap(page); return { l: s.wildlifeLog, h: s.hunts, w: s.wildlife }; }; const a = await day(); expect(await day()).toEqual(a);
});

test('shark-pod: biting the calf brings the whole pod down on you', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'shark-pod'); let s = await snap(page); const pod = s.wildlife.filter((c: any) => c.form === 'orca'), calf = pod.find((c: any) => c.isCalf); expect(calf).toBeTruthy(); expect(pod.filter((c: any) => !c.isCalf).length).toBeGreaterThanOrEqual(2); expect(new Set(pod.map((c: any) => c.podId)).size).toBe(1); expect(calf.podId).toBeTruthy(); expect(s.podDefense.active).toBe(false); await expect(page.locator('.hint')).toContainText(/bite/i);
  for (let i = 0; i < 40 && !(s = await snap(page)).strikes; i++) { if (i % 8 === 0) await page.keyboard.press('f'); await step(page, 6, { x: 0, y: 1 }); } expect(s.strikes, 'the bite lands').toBeGreaterThan(0);
  expect(s.podDefense).toMatchObject({ active: true, attacker: 'shark', attackerIsPlayer: true, calf: 'fleeing' }); expect(s.wildlifeEvent).toBe('Orca pod defending calf!'); await expect(page.locator('#wildlife-event')).toBeVisible(); await expect(page.locator('#wildlife-event')).toContainText('Orca pod defending calf!'); for (const a of s.podDefense.adults) expect(['defending', 'counter-attacking']).toContain(a);
  await apart(page, ['#wildlife-event', '#creature-history', '.id', '.globe', '.score', '.ic', '.lad', '.hint']);
  // They charge, connect, and it costs you.
  let angry = false, shove = 0, stunned = false; for (let i = 0; i < 300 && !(s.hitsTaken > 0 && angry); i++) { await step(page, 3); s = await snap(page); angry ||= s.podDefense.adults.includes('counter-attacking'); shove = Math.max(shove, s.knockback); stunned ||= s.staggered; }
  expect(angry, 'an adult counter-attacks').toBe(true); expect(s.hitsTaken).toBeGreaterThan(0); expect(shove, 'knocked back').toBeGreaterThan(2); expect(stunned).toBe(true); expect(s.vigor).toBeLessThan(1); await expect(page.locator('#stamina')).toBeVisible(); await page.screenshot({ path: 'shots/desktop-pod-defense.png', timeout: 120_000 });
  // It ends, and the family settles.
  s = await until(page, 'the pod to stand down', (s) => !s.podDefense.active, {}, 60, 60); s = await until(page, 'peace', (s) => s.wildlife.filter((c: any) => c.form === 'orca').every((c: any) => c.state !== 'defending' && c.state !== 'counter-attacking'), {}, 30, 60);
});

test('a dash carries the bite too, and only hunters have one', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'shark-pod'); let s = await snap(page); expect(s.predator).toBe(true); for (let i = 0; i < 40 && !(s = await snap(page)).strikes; i++) { if (i % 16 === 0) { await page.waitForTimeout(450); await page.keyboard.press('Shift'); } await step(page, 6, { x: 0, y: 1 }); } expect(s.strikes, 'the dash connects').toBeGreaterThan(0); expect(s.podDefense.active).toBe(true);
  await frozen(page, 'dolphin'); expect((await snap(page)).predator).toBe(false); expect(await api(page, 'strike')).toBe(false);
  for (const f of ['orca', 'giant-squid', 'shark']) { await api(page, 'becomeForm', f); expect((await snap(page)).predator, f).toBe(true); }
});

test('the window.__ECHOTIDE__ handle is the same live state', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const s = await page.evaluate(() => (window as any).__ECHOTIDE__.snapshot()); for (const k of ['creatureHistory', 'historyCount', 'wildlife', 'wildlifeStates', 'podDefense', 'wildlifeEvent', 'schoolState']) expect(s, k).toHaveProperty(k);
});

/* ---- v5: savanna and Cretaceous, the field guide, the Creature Lab ---- */
const ERA_POINTS = { 'savanna-lion': ['lion', 'savanna'], 'savanna-bat': ['bat', 'savanna'], 'cretaceous-trex': ['trex', 'cretaceous'], 'cretaceous-raptor': ['velociraptor', 'cretaceous'], 'cretaceous-pteranodon': ['pteranodon', 'cretaceous'], 'cretaceous-mosasaurus': ['mosasaurus', 'cretaceous'] } as const;
const TOP = ['#creature-history', '.id', '.globe', '#lab-btn', '.score', '.ic', '.lad'], nearest = (s: Snap, species: string) => s.eraWildlife.filter((b: any) => b.species === species && !b.player && !b.away).sort((a: any, b: any) => a.distance - b.distance)[0];
/** Stand `gap` metres behind the nearest animal of a kind, facing it. */
const behind = async (p: Page, species: string, gap: number) => { const [x, y, z] = nearest(await snap(p), species).position; expect(await api(p, 'placeAt', x, y, z + gap, 0)).toBe(true); };

for (const [name, [form, era]] of Object.entries(ERA_POINTS)) {
  test(`desktop era checkpoint: ${name}`, async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, name, 'high'); const s = await snap(page); expect(s).toMatchObject({ form, era, checkpoint: name, world: era }); await historyIs(page, ['dolphin', form], form);
    const px = await pixels(page, await page.screenshot({ path: `shots/desktop-${name}.png`, timeout: 120_000 })); expect(px.dev).toBeGreaterThan(12); expect(px.mean).toBeGreaterThan(8); await apart(page, [...TOP, '.hint']);
  });
}

test('era checkpoints are deterministic', async ({ page }) => {
  await page.setViewportSize(SMALL); const pick = (s: Snap) => ({ p: s.position, w: s.eraWildlife, e: s.wildlifeEvent, n: s.eraCounts }); for (const name of ['savanna-lion', 'cretaceous-raptor']) { await frozen(page, name); await step(page, 240); const a = pick(await snap(page)); await frozen(page, name); await step(page, 240); expect(pick(await snap(page)), name).toEqual(a); }
});

test('the era switcher travels to the savanna, the Cretaceous and home, by tap and by key', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await page.keyboard.press('c'); const sw = page.locator('#era-switcher'); await expect(sw).toBeVisible(); await expect(sw.locator('[data-era]')).toHaveCount(3); await expect(sw.locator('[data-era=modern-ocean]')).toHaveAttribute('aria-current', 'true'); await expect(page.locator('.lad')).toBeHidden(); await apart(page, ['.world', '.id', '.globe', '#lab-btn', '.score', '.ic']);
  await sw.locator('[data-era=savanna]').click(); let s = await settle(page); expect(s).toMatchObject({ era: 'savanna', form: 'lion' }); await expect(page.locator('.globe')).toContainText('Savanna'); expect(s.eraCounts).toMatchObject({ lion: 1, lioness: 3 }); expect(s.eraCounts.gazelle).toBeGreaterThan(6); expect(s.eraCounts.hyena).toBeGreaterThan(2);
  await page.keyboard.press('c'); await page.keyboard.press('7'); s = await settle(page); expect(s).toMatchObject({ era: 'cretaceous', form: 'trex' }); for (const k of ['trex', 'velociraptor', 'pteranodon', 'mosasaurus', 'hadrosaur', 'triceratops']) expect(s.eraCounts[k], k).toBeGreaterThan(0); await historyIs(page, ['dolphin', 'lion', 'trex'], 'trex');
  await page.keyboard.press('c'); await page.locator('.land[data-country=norway]').click(); s = await until(page, 'Norway', (s) => s.era === 'modern-ocean' && s.country === 'norway' && !s.transitioning, {}, 30); expect(s.eraWildlife).toBeNull();
  // The history crosses time as well.
  await page.locator('.ch-item[data-form=lion]').click(); s = await settle(page); expect(s).toMatchObject({ era: 'savanna', form: 'lion' }); await page.locator('.ch-item[data-form=dolphin]').click(); s = await settle(page); expect(s).toMatchObject({ era: 'modern-ocean', form: 'dolphin' });
  for (const e of ['savanna', 'cretaceous', 'modern-ocean']) { expect(await api(page, 'setEra', e)).toBe(true); expect((await snap(page)).era).toBe(e); } expect(await api(page, 'setEra', 'jurassic')).toBe(false);
});

test('lion: stalks low and slow, pounces onto a gazelle, and the roar moves the plain', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'savanna-lion'); await step(page, 300); await page.keyboard.press('q'); await step(page, 40, { x: 0, y: 1 }); let s = await snap(page); expect(s.stalking).toBe(true); const slow = s.speed; await page.keyboard.press('q'); await step(page, 50, { x: 0, y: 1 }); s = await snap(page); expect(s.stalking).toBe(false); expect(s.speed).toBeGreaterThan(slow * 1.5);
  await behind(page, 'gazelle', 3.5); await page.keyboard.press('f'); await step(page, 1); const y = (await snap(page)).position[1]; let up = 0; for (let i = 0; i < 12 && !(s = await snap(page)).strikes; i++) { await step(page, 4); up = Math.max(up, (await snap(page)).position[1] - y); }
  expect(s.strikes, 'the pounce lands').toBeGreaterThan(0); expect(up, 'it leaves the ground').toBeGreaterThan(0.1); expect(s.wildlifeEvent).toBe('You brought down a gazelle'); await expect(page.locator('#wildlife-event')).toContainText('gazelle'); expect(s.cameraShake).toBeGreaterThan(0.2);
  await step(page, 120); await page.keyboard.press('Space'); await step(page, 6); s = await snap(page); expect(s.cameraShake, 'the roar is felt').toBeGreaterThan(0.4); await step(page, 30); s = await snap(page); expect(s.eraWildlife.filter((b: any) => b.species === 'gazelle' && b.state === 'fleeing').length, 'prey bolts').toBeGreaterThan(0); expect(s.eraWildlife.some((b: any) => b.species === 'lioness' && b.state === 'defending'), 'the pride answers').toBe(true); expect(s.wildlifeLog.join()).toContain('Pride');
});

test('the pride hunts for itself and fights hyenas', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'savanna-lion'); expect(await api(page, 'startHunt', 'lioness')).toBe(true); await step(page, 60); let s = await snap(page); expect(s.eraWildlife.filter((b: any) => b.species === 'lioness' && b.state === 'hunting').length).toBeGreaterThanOrEqual(2); await until(page, 'gazelles run from her', (s) => s.eraWildlife.some((b: any) => b.species === 'gazelle' && b.state === 'fleeing'), {}, 30, 40);
  await frozen(page, 'savanna-lion'); expect(await api(page, 'startChallenge')).toBe(true); await until(page, 'the pride turns on the hyenas', (s) => s.eraWildlife.some((b: any) => b.species === 'lioness' && ['defending', 'counter-attacking'].includes(b.state) && b.foe === 'hyena'), {}, 30, 60);
});

test('bat: every echo lights the cave and its moths, and a lit moth can be caught', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'savanna-bat'); await step(page, 600, { y: 0 }); let s = await snap(page); expect(s.echo.active).toBe(false); const dark = await page.locator('#view').screenshot(), n = s.echo.pings;
  await page.keyboard.press('f'); await step(page, 20); s = await snap(page); expect(s.echo).toMatchObject({ pings: n + 1, active: true }); const r = s.echo.radius; expect(r).toBeGreaterThan(3); expect(s.echo.mothsLit).toBeGreaterThan(0); expect((await pixels(page, dark, await page.locator('#view').screenshot())).diff, 'the pulse is visible').toBeGreaterThan(2);
  await step(page, 20); expect((await snap(page)).echo.radius, 'the front travels').toBeGreaterThan(r + 5); await step(page, 90); await page.keyboard.press('q'); expect((await snap(page)).echo.pings).toBe(n + 2); expect(await api(page, 'triggerSonar')).toBeGreaterThan(0);
  const m = (await snap(page)).echo.nearestMoth; await api(page, 'placeAt', m[0], m[1], m[2] + 1.2, 0); s = await until(page, 'a moth caught', (s) => s.echo.mothsCaught > 0, {}, 5, 30); expect(s.fieldNotes.unlocked).toContain('bat:echo-catch');
});

test('T-Rex: heavy stride, crushing bite, and a roar that empties the clearing', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'cretaceous-trex'); const f = (await snap(page)).footfalls; let shook = 0; for (let i = 0; i < 40; i++) { await step(page, 5, { x: 0, y: 1 }); shook = Math.max(shook, (await snap(page)).cameraShake); } let s = await snap(page); expect(s.footfalls).toBeGreaterThan(f + 2); expect(shook, 'each step lands').toBeGreaterThan(0.03);
  await page.keyboard.press('Space'); await step(page, 5); s = await snap(page); expect(s.cameraShake).toBeGreaterThan(0.6); await behind(page, 'hadrosaur', 8); await page.keyboard.press('f'); for (let i = 0; i < 15 && !(s = await snap(page)).strikes; i++) await step(page, 6, { x: 0, y: 1 }); expect(s.strikes).toBeGreaterThan(0); await historyIs(page, ['dolphin', 'trex'], 'trex');
});

test('Velociraptor: leaps clear of the ground and the pack joins the hunt', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'cretaceous-raptor'); await step(page, 240); await behind(page, 'hadrosaur', 6); await page.keyboard.press('f'); let s = await snap(page), air = false; for (let i = 0; i < 15 && !(s.strikes && air); i++) { await step(page, 4); s = await snap(page); air ||= s.airborne; } expect(air).toBe(true); expect(s.strikes).toBeGreaterThan(0);
  await step(page, 60); await page.keyboard.press('Space'); await step(page, 60); s = await snap(page); expect(s.eraWildlife.filter((b: any) => b.species === 'velociraptor' && b.state === 'hunting').length, 'packmates hunting').toBeGreaterThanOrEqual(2); expect(s.wildlifeEvent).toMatch(/pack/i); expect(s.fieldNotes.unlocked).toEqual(expect.arrayContaining(['velociraptor:strike', 'velociraptor:pack']));
});

test('Pteranodon folds its wings and falls; Mosasaurus takes a fish at speed', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'cretaceous-pteranodon'); let s = await snap(page); expect(s.isAboveWater).toBe(true); const [x, y, z] = s.position; await api(page, 'placeAt', x, y + 25, z, 0); await page.keyboard.press('Space'); await step(page, 110); s = await snap(page); expect(y + 25 - s.position[1], 'metres fallen').toBeGreaterThan(12); expect(s.speed).toBeGreaterThan(17);
  await frozen(page, 'cretaceous-mosasaurus'); s = await snap(page); expect(s.isAboveWater).toBe(false); await behind(page, 'xiphactinus', 8); await page.keyboard.press('f'); for (let i = 0; i < 20 && !(s = await snap(page)).strikes; i++) await step(page, 5, { x: 0, y: 1 }); expect(s.strikes).toBeGreaterThan(0); await historyIs(page, ['dolphin', 'mosasaurus'], 'mosasaurus');
  for (const f of ['lion', 'bat', 'trex', 'velociraptor', 'pteranodon', 'mosasaurus', 'dolphin']) { expect(await api(page, 'becomeForm', f), f).toBe(true); expect((await snap(page)).form).toBe(f); } expect((await snap(page)).historyCount).toBe(7);
});

test('field guide: I, the history tab and each row open it; facts, era, power, and notes that unlock by doing', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); const g = page.locator('#field-guide'); await expect(g).toBeHidden(); await page.keyboard.press('i'); await expect(g).toBeVisible(); await expect(g.locator('[data-fg-species=dolphin]')).toBeVisible(); await expect(g.locator('[data-fg-era]')).toContainText('Modern'); await expect(g.locator('[data-fg-power]')).not.toBeEmpty(); await expect(g).toContainText('Why it evolved this way'); for (const t of ['Habitat', 'Diet']) await expect(g).toContainText(t);
  await apart(page, [...TOP, '#field-guide', '.hint']); const before = await g.locator('[data-fg-notes]').getAttribute('data-fg-notes'); expect(before).toBe('1/3'); await page.keyboard.press('Space'); await step(page, 5); await expect(g.locator('[data-fg-notes]')).toHaveAttribute('data-fg-notes', '2/3'); expect((await snap(page)).fieldNotes.unlocked).toContain('dolphin:ability'); await page.keyboard.press('i'); await expect(g).toBeHidden();
  await api(page, 'becomeForm', 'trex'); await step(page, 2); await page.locator('#fg-btn').click(); await expect(g.locator('[data-fg-species=trex]')).toBeVisible(); await expect(g.locator('[data-fg-era]')).toContainText('Late Cretaceous'); await expect(g).toContainText('Bone-Crushing'); await page.locator('.ch-info[data-info=dolphin]').click(); await expect(g.locator('[data-fg-species=dolphin]')).toBeVisible(); expect((await snap(page)).form, 'reading is not becoming').toBe('trex'); await page.keyboard.press('Escape'); await expect(g).toBeHidden();
  // Every species has a full page.
  await api(page, 'dropLabCreature', 'savanna'); for (const f of ['lion', 'bat', 'velociraptor', 'pteranodon', 'mosasaurus', 'orca', 'crab', 'octopus', 'squid', 'giant-squid', 'shark', 'whale', 'manta', 'turtle', 'fish', 'bird', 'butterfly', 'dragonfly', 'micro', 'atom', 'planet', 'star', 'custom']) { expect(await api(page, 'openFieldGuide', f), f).toBe(true); await step(page, 1); await expect(g.locator(`[data-fg-species="${f}"]`)).toBeVisible(); for (const q of ['[data-fg-era]', '[data-fg-power]', '.fg-stats dd', '.fg-why p']) expect((await g.locator(q).first().textContent())!.length, `${f} ${q}`).toBeGreaterThan(1); }
  await api(page, 'closeFieldGuide'); expect((await snap(page)).fieldGuide).toBeNull(); expect(await api(page, 'openFieldGuide', 'unicorn')).toBe(false);
});

test('Creature Lab: choices move the numbers, and what you drop is what you become', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); const lab = page.locator('#creature-lab'), val = async (q: string) => Number(await lab.locator(q).getAttribute('data-value')); await expect(lab).toBeHidden(); await page.keyboard.press('l'); await expect(lab).toBeVisible(); expect((await snap(page)).labOpen).toBe(true); await page.keyboard.press('l'); await expect(lab).toBeHidden(); await page.locator('#lab-btn').click(); await expect(lab).toBeVisible();
  await lab.locator('[data-lab-plan=swimmer]').click(); await lab.locator('[data-lab-limbs=fins]').click(); const sea = await val('[data-lab-fit=modern-ocean]'), soft = await val('[data-lab-stat=armor]'), quick = await val('[data-lab-stat=speed]'); expect(sea).toBeGreaterThan(await val('[data-lab-fit=savanna]') + 30); await lab.locator('[data-lab-coat=armor]').click(); expect(await val('[data-lab-stat=armor]')).toBeGreaterThan(soft + 15); expect(await val('[data-lab-stat=speed]')).toBeLessThan(quick);
  await lab.locator('[data-lab-plan=biped]').click(); await lab.locator('[data-lab-limbs=tail]').click(); await lab.locator('[data-lab-ability=roar]').click(); await lab.locator('[data-lab-coat=glow]').click(); await lab.locator('[data-lab-color]').nth(5).click(); expect(await val('[data-lab-fit=modern-ocean]')).toBeLessThan(sea - 30); const eat = await val('[data-lab-stat=energy]'); await lab.locator('input[type=range]').fill('1.7'); expect(await val('[data-lab-stat=energy]')).toBeGreaterThan(eat); await expect(lab.locator('[data-lab-niche]')).not.toBeEmpty();
  for (const k of ['speed', 'agility', 'armor', 'energy']) { const v = await val(`[data-lab-stat=${k}]`); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); } await lab.locator('input[type=text]').fill('Lab Rex'); await expect(lab.locator('[data-lab-title]')).toHaveText('Lab Rex'); expect((await snap(page)).labOpen, 'typing an L does not close it').toBe(true);
  await lab.locator('[data-lab-biome=cretaceous]').click(); await page.locator('#lab-drop-btn').click(); await expect(lab).toBeHidden(); let s = await settle(page); expect(s).toMatchObject({ form: 'custom', formName: 'Lab Rex', era: 'cretaceous', labOpen: false }); expect(s.customCreature).toMatchObject({ name: 'Lab Rex', plan: 'biped', limbs: 'tail', ability: 'roar', size: 1.7, active: true, era: 'cretaceous' }); await historyIs(page, ['dolphin', 'custom'], 'custom'); await expect(page.locator('.ch-item[data-form=custom]')).toContainText('Lab Rex');
  const a = s.position; await step(page, 60, { x: 0, y: 1 }); s = await snap(page); expect(dist(a, s.position)).toBeGreaterThan(1); const d = s.dashes; await page.keyboard.press('Shift'); await step(page, 5); expect((await snap(page)).dashes).toBe(d + 1); await step(page, 60); await page.keyboard.press('Space'); await step(page, 10); s = await snap(page); expect(s.cameraShake).toBeGreaterThan(0.2); expect(s.fieldNotes.unlocked).toContain('custom:ability');
  await page.keyboard.press('i'); await expect(page.locator('#field-guide [data-fg-species=custom]')).toHaveText('Lab Rex'); await api(page, 'closeFieldGuide'); await api(page, 'becomeForm', 'dolphin'); await page.locator('.ch-item[data-form=custom]').click(); expect((await settle(page))).toMatchObject({ form: 'custom', era: 'cretaceous' });
});

test('wild animals judge a design: the big one is fled, and it works in all three biomes', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await api(page, 'setLabConfig', { plan: 'quadruped', limbs: 'claws', coat: ['armor'], ability: 'roar', size: 2 }); expect(await api(page, 'dropLabCreature', 'savanna')).toBeTruthy(); let s = await settle(page); expect(s.era).toBe('savanna'); await behind(page, 'gazelle', 12); s = await until(page, 'gazelles run from the giant', (s) => s.eraWildlife.filter((b: any) => b.species === 'gazelle' && b.state === 'fleeing').length > 2, { x: 0, y: 1 }, 10, 40);
  for (const [plan, limbs, ability, era] of [['swimmer', 'fins', 'ink', 'modern-ocean'], ['swimmer', 'tail', 'electroreception', 'cretaceous'], ['flyer', 'wings', 'echolocation', 'savanna'], ['quadruped', 'tail', 'venom', 'cretaceous'], ['flyer', 'claws', 'dash', 'modern-ocean'], ['biped', 'wings', 'roar', 'modern-ocean']]) {
    await api(page, 'setLabConfig', { plan, limbs, ability, coat: ['scales'], size: 1 }); await api(page, 'dropLabCreature', era); s = await settle(page); expect(s, `${plan} in ${era}`).toMatchObject({ form: 'custom', era }); expect(s.customCreature).toMatchObject({ plan, limbs, ability }); const a = s.position; await step(page, 60, { x: 0, y: 1 }); await api(page, 'useAbility'); await step(page, 20, { x: 0, y: 1 }); s = await snap(page); expect(dist(a, s.position), `${plan} moves in ${era}`).toBeGreaterThan(0.8); expect(s.position.every(Number.isFinite)).toBe(true);
  }
  await api(page, 'setLabConfig', { plan: 'dragon', size: 99, color: 'url(x)' }); expect((await snap(page)).labConfig).toMatchObject({ plan: 'biped', size: 2 });
});

test('v5 layout at 1440x900: nothing overlaps, in any era, with the guide open, or in the Lab', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'savanna-lion'); for (const f of ['lion', 'bat', 'trex', 'pteranodon', 'mosasaurus', 'dolphin']) { await api(page, 'becomeForm', f); await step(page, 3); await apart(page, TOP); await api(page, 'openFieldGuide'); await step(page, 1); await apart(page, [...TOP, '#field-guide']); await api(page, 'closeFieldGuide'); }
  await page.keyboard.press('c'); await expect(page.locator('.lad')).toBeHidden(); await apart(page, ['.world', '.id', '.globe', '#lab-btn', '.score', '.ic']); await page.keyboard.press('Escape'); await api(page, 'openLab'); for (const [width, height] of [[1440, 900], [1024, 700]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(150); await apart(page, ['.lab-head', '.lab-scroll > .lab-opts', '.lab-stats', '.lab-out', '.lab-drop'].map((q) => (q.startsWith('.lab-scroll') ? '.lab-opts' : q))); for (const q of ['#lab-drop-btn', '[data-lab-plan=swimmer]', '[data-lab-stat=speed]']) await expect(page.locator(q)).toBeInViewport({ ratio: 1 }); }
});

test('v5 layout at 390x844: eras, Lab, guide, history and touch controls are apart and tappable', async ({ browser }) => {
  const c = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), p = await c.newPage(); watch(p); const all = ['.id', '.globe', '#lab-btn', '#info-btn', '.score', '.ic', '.lad', '#creature-history', '.act', '.bst', '.dsh', '.rest'];
  await frozen(p, 'savanna-lion', 'mobile'); for (const f of ['lion', 'bat', 'trex', 'velociraptor', 'pteranodon', 'mosasaurus', 'dolphin']) { await api(p, 'becomeForm', f); await step(p, 3); await p.waitForTimeout(80); await apart(p, [...all, ...((await p.locator('.stk').isVisible()) ? ['.stk'] : []), ...((await p.locator('.bec').isVisible()) ? ['.bec'] : [])]); }
  for (const q of ['#lab-btn', '#info-btn', '.globe']) { const b = (await p.locator(q).boundingBox())!; expect(Math.min(b.width, b.height), q).toBeGreaterThanOrEqual(40); }
  await p.locator('.globe').tap(); await expect(p.locator('#era-switcher')).toBeVisible(); await apart(p, ['.world', '.id', '.score', '.ic']); await p.locator('[data-era=cretaceous]').tap(); expect((await settle(p)).era).toBe('cretaceous'); await p.locator('#info-btn').tap(); await expect(p.locator('#field-guide')).toBeVisible(); await apart(p, ['#field-guide', ...all]); await p.locator('#field-guide .close').tap(); await expect(p.locator('#field-guide')).toBeHidden();
  const roar = (await snap(p)).fieldNotes.count; await p.locator('.act').tap(); await step(p, 5); expect((await snap(p)).fieldNotes.count).toBeGreaterThan(roar - 1); await p.locator('#lab-btn').tap(); await expect(p.locator('#creature-lab')).toBeVisible(); await apart(p, ['.lab-head', '.lab-stats', '.lab-scroll', '.lab-drop']); await expect(p.locator('#lab-drop-btn')).toBeInViewport({ ratio: 1 });
  await p.locator('[data-lab-plan=flyer]').tap(); await p.locator('[data-lab-biome=savanna]').tap(); await p.locator('#lab-drop-btn').tap(); const s = await settle(p); expect(s).toMatchObject({ form: 'custom', era: 'savanna' }); await step(p, 3); await p.waitForTimeout(80); await apart(p, all); await p.setViewportSize({ width: 844, height: 390 }); await step(p, 3); await p.waitForTimeout(200); await apart(p, all); await c.close();
});
