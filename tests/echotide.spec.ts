import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const DESK = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const CHECKPOINTS = { dolphin: 'dolphin', breach: 'dolphin', crab: 'crab', whale: 'whale', micro: 'micro', atom: 'atom', planet: 'planet', star: 'star' } as const;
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
    expect(s.form).toBe(form); expect(s.checkpoint).toBe(name); expect(s.isAboveWater).toBe(name === 'breach');
    const px = await pixels(page, await page.screenshot({ path: `shots/desktop-${name}.png`, timeout: 120_000 })); expect(px.dev).toBeGreaterThan(12); expect(px.mean).toBeGreaterThan(8);
  });
}

test('checkpoints are deterministic', async ({ page }) => {
  await page.setViewportSize(SMALL); const pick = (s: Snap) => ({ f: s.form, p: s.position, q: s.previousBodyPosition, l: s.logMeters, t: s.nearbyTarget, s: s.speed });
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
  await page.locator('.rung').nth(3).click(); expect((await settle(page)).form).toBe('dolphin'); await page.mouse.move(300, 200); await page.mouse.wheel(0, -120); expect((await settle(page)).form).toBe('crab');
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
