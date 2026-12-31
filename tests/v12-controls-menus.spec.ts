import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Version 12: up is up on keys, mouse and thumb, a controller's left stick flies like a plane, the settings that change it, one menu for everything, and the lesson. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_V12 ?? '/workspace/opus-games-wave2/shots/echotide-v12';
const LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const A = 0, B = 1, X = 2, LT = 6, RT = 7, VIEW = 8, MENU = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

let errors: string[];
const watch = (p: Page) => { p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); };
/** A standard-mapping Xbox controller that starts unplugged. */
const fake = (p: Page) => p.addInitScript(() => {
  const w = window as any; w.__RUMBLE__ = 0;
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { type: 'dual-rumble', playEffect: () => { w.__RUMBLE__++; return Promise.resolve('complete'); } } };
  let plugged = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [plugged ? pad : null, null, null, null] }); w.__PAD__ = pad; w.__plug = () => { plugged = true; };
});
test.beforeEach(async ({ page }) => { errors = []; watch(page); await fake(page); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__echotide.snapshot()) as Promise<Snap>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const frozen = async (p: Page, more = '', q = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=dolphin${more}`); await ready(p); };
const frames = async (p: Page, n = 2) => { const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 }); };
const plug = async (p: Page) => { await p.evaluate(() => (window as any).__plug()); await frames(p); };
const axes = async (p: Page, a: number[]) => { await p.evaluate((a) => { (window as any).__PAD__.axes = a; }, a); await frames(p); };
const set = async (p: Page, b: number, v: number) => { await p.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0.05, touched: v > 0, value: v }; }, [b, v]); await frames(p); };
const press = async (p: Page, b: number) => { await set(p, b, 1); await set(p, b, 0); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('echotide.settings.v1') ?? 'null')) as Promise<Snap>;
const settings = (p: Page, o: object) => p.evaluate((o) => { (window as any).__echotide.settings.set(o); }, o);
const openMenu = (p: Page) => p.evaluate(() => (window as any).__echotide.menus.open as string | null);

/** From the same open water every time, do something for n steps and say what came of it. */
async function swim(p: Page, n: number, act: () => Promise<unknown>, undo: () => Promise<unknown>) {
  await api(p, 'moveTo', 1.5, -8, 17, 0); await step(p, 30); const a = await snap(p); await act(); await step(p, n); const b = await snap(p); await undo(); return { rose: b.position[1] - a.position[1], pitch: b.pitch as number, turned: wrap(b.heading - a.heading), moved: Math.hypot(b.position[0] - a.position[0], b.position[2] - a.position[2]) };
}
const hold = (p: Page, n: number, ...k: string[]) => swim(p, n, async () => { for (const c of k) await p.keyboard.down(c); }, async () => { for (const c of k) await p.keyboard.up(c); });
const push = (p: Page, n: number, x: number, y: number) => swim(p, n, () => axes(p, [x, y, 0, 0]), () => axes(p, [0, 0, 0, 0]));

/** Every piece of the HUD that can be on screen in play. Each must be inside the window and clear of all the others. */
const CHROME = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest [data-c=log]', '.crest .ver', '#activity-pill', '#controls-bar', '.thint span:first-child', '.thint span:last-child', '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.cf-zoom', '.cf-panel', '#tutorial', '.act', '.dsh', '.stk', '.bec', '.rest', '.wbadge', '.gbar'];
async function tidy(p: Page, must: string[]) {
  await p.waitForTimeout(450); const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width > 1 && r.height > 1 && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }), CHROME);
  const bad: string[] = []; expect(got.over, 'no sideways overflow').toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q);
  got.boxes.forEach((a, i) => { if (a.l < 0 || a.t < 0 || a.r > got.w || a.b > got.h) bad.push(`${a.q} leaves the window`); for (const b of got.boxes.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) bad.push(`${a.q} overlaps ${b.q}`); }); expect(bad, `${got.w}x${got.h}`).toEqual([]);
}
/** The one control the menu is pointing at, with a ring that can be seen. */
async function ring(p: Page, root: string) {
  const f = p.locator(`${root} .pad-focus`); await expect(f).toHaveCount(1); await expect(f).toBeVisible(); const s = await f.evaluate((e) => { const c = getComputedStyle(e); return { w: parseFloat(c.outlineWidth), style: c.outlineStyle, color: c.outlineColor }; }); expect(s).toEqual({ w: 3, style: 'solid', color: 'rgb(255, 255, 255)' }); return f;
}

test('keyboard: Up climbs, Down dives, and both axes work at once', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); expect((await snap(page)).settings).toMatchObject({ preset: 'simple', invertY: false, invertPitch: true });
  for (const k of ['ArrowUp', 'KeyW']) { const r = await hold(page, 50, k); expect(r.rose, `${k} climbs`).toBeGreaterThan(1); expect(r.pitch, `${k} lifts the nose`).toBeGreaterThan(0.3); expect(r.moved, 'and swims on').toBeGreaterThan(0.5); expect(Math.abs(r.turned)).toBeLessThan(0.1); }
  for (const k of ['ArrowDown', 'KeyS']) { const r = await hold(page, 30, k); expect(r.rose, `${k} dives`).toBeLessThan(-0.4); expect(r.pitch).toBeLessThan(-0.2); }
  const both = await hold(page, 50, 'ArrowUp', 'ArrowRight'); expect(both.rose).toBeGreaterThan(0.8); expect(both.pitch).toBeGreaterThan(0.25); expect(both.turned, 'right turns right').toBeLessThan(-0.4);
  // Smoothly: no step of the turn or the climb jumps.
  await api(page, 'moveTo', 1.5, -8, 17, 0); await step(page, 30); await page.keyboard.down('KeyW'); await page.keyboard.down('KeyD'); let was = await snap(page); for (let i = 0; i < 24; i++) { await step(page, 2); const s = await snap(page); expect(Math.abs(wrap(s.heading - was.heading))).toBeLessThan(0.16); expect(Math.abs(s.pitch - was.pitch)).toBeLessThan(0.16); expect(s.pitch).toBeLessThanOrEqual(1.2); was = s; } await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD');
  await step(page, 150); expect(Math.abs((await snap(page)).pitch), 'let go, it levels out').toBeLessThan(0.15);
  const never = await hold(page, 90, 'KeyS'); expect(never.pitch, 'never over on its back').toBeGreaterThanOrEqual(-1.2);
  const rise = await hold(page, 40, 'PageUp'); expect(rise.rose, 'rise').toBeGreaterThan(0.4); const dive = await hold(page, 40, 'KeyC'); expect(dive.rose, 'C dives').toBeLessThan(-0.4);
  await settings(page, { invertY: true }); const inv = await hold(page, 30, 'KeyW'); expect(inv.rose, 'inverted, Up dives').toBeLessThan(-0.4);
});

test('Space breaches from near the surface, and everything that swims or flies climbs on Up', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'moveTo', 1.5, -5, 17, 0); await step(page, 20); await page.keyboard.press('Space'); let s = await snap(page); for (let i = 0; i < 60 && !s.breaching; i++) { await step(page, 6); s = await snap(page); } expect(s.breaching).toBe(true);
  for (const f of ['shark', 'turtle', 'octopus', 'whale', 'bird', 'bat', 'pteranodon', 'mosasaurus']) {
    expect(await api(page, 'becomeForm', f)).toBe(true); await step(page, 30); const a = await snap(page); await page.keyboard.down('ArrowUp'); await step(page, f === 'whale' ? 75 : 50); /* thirty tonnes take a moment longer */ await page.keyboard.up('ArrowUp'); s = await snap(page); expect(s.steering.direct, f).toBe(true); expect(s.position[1] - a.position[1], `${f} climbs`).toBeGreaterThan(0.15); expect(s.pitch, f).toBeGreaterThan(0.1);
  }
  await api(page, 'becomeForm', 'lion'); await step(page, 20); const a = await snap(page); await page.keyboard.down('KeyW'); await step(page, 60); await page.keyboard.up('KeyW'); s = await snap(page); expect(s.steering.direct).toBe(false); const go = Math.atan2(-(s.position[0] - a.position[0]), -(s.position[2] - a.position[2])); expect(Math.abs(wrap(go - a.cameraYaw)), 'on land W is forward').toBeLessThan(0.7);
});

test('mouse: a drag steers both axes, faster or slower or upside down as asked', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page);
  const drag = (dx: number, dy: number) => swim(page, 40, async () => { await page.mouse.move(700, 330); await page.mouse.down(); await page.mouse.move(700 + dx, 330 + dy, { steps: 4 }); }, () => page.mouse.up());
  const up = await drag(100, -90); expect(up.pitch, 'up is up').toBeGreaterThan(0.1); expect(up.rose).toBeGreaterThan(0.1); expect(up.turned, 'right is right').toBeLessThan(-0.15);
  await settings(page, { mouseSensitivity: 2.5 }); expect((await drag(100, 0)).turned, 'more sensitive').toBeLessThan(up.turned * 1.4); await settings(page, { mouseSensitivity: 1, invertY: true }); expect((await drag(0, -90)).pitch, 'inverted').toBeLessThan(-0.1);
});

test('Xbox: the left stick pulled back climbs, Invert pitch off puts it back, both axes together, and the triggers and faces do as they say', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await plug(page);
  const back = await push(page, 50, 0, 1); expect(back.rose, 'stick down climbs').toBeGreaterThan(1); expect(back.pitch).toBeGreaterThan(0.3); const fore = await push(page, 30, 0, -1); expect(fore.rose, 'stick up dives').toBeLessThan(-0.4); expect(fore.pitch).toBeLessThan(-0.2); const both = await push(page, 50, 0.8, 0.8); expect(both.rose).toBeGreaterThan(0.6); expect(both.turned).toBeLessThan(-0.3);
  await settings(page, { invertY: true }); expect((await push(page, 50, 0, 1)).rose, 'Invert Y is for the other devices').toBeGreaterThan(1); await settings(page, { invertY: false, invertPitch: false }); const old = await push(page, 50, 0, -1); expect(old.rose, 'off, stick up climbs').toBeGreaterThan(1); expect(old.pitch).toBeGreaterThan(0.3); expect((await push(page, 30, 0, 1)).rose, 'off, stick down dives').toBeLessThan(-0.4); expect((await hold(page, 40, 'KeyW')).rose, 'keys are as they were').toBeGreaterThan(0.6); await settings(page, { invertPitch: true });
  expect((await swim(page, 40, () => set(page, B, 1), () => set(page, B, 0))).rose, 'B dives').toBeLessThan(-0.4); await step(page, 90);
  const pace = async (b: number, v: number) => { await swim(page, 80, () => set(page, b, v), async () => {}); const v2 = (await snap(page)).speed; await set(page, b, 0); await step(page, 60); return v2; }; const calm = await pace(LT, 0), slow = await pace(LT, 1), fast = await pace(RT, 1); expect(slow, 'LT slows').toBeLessThan(calm * 0.8); expect(fast, 'RT boosts').toBeGreaterThan(calm * 1.1);
  const rumbles = () => page.evaluate(() => (window as any).__RUMBLE__ as number); await step(page, 60); await page.waitForTimeout(700); let n = await rumbles(); await press(page, X); expect(await rumbles(), 'rumble').toBeGreaterThan(n); await step(page, 120); await settings(page, { vibration: false }); await page.waitForTimeout(700); n = await rumbles(); await press(page, X); expect(await rumbles(), 'and none when it is off').toBe(n);
});

test('settings: every choice is kept at once and after a reload, and changes how it plays', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.locator('#menu-btn').click(); await page.locator('[data-hub=settings]').click(); const m = page.locator('#settings-modal'); await expect(m).toBeVisible(); await expect(m.locator('[data-preset=simple]')).toHaveAttribute('aria-pressed', 'true');
  await m.locator('[data-set=invertY]').click(); expect(await saved(page)).toMatchObject({ invertY: true }); await m.locator('[data-set=vibration]').click(); expect(await saved(page)).toMatchObject({ vibration: false }); await m.locator('[data-set=pointerLock]').click(); expect(await saved(page)).toMatchObject({ pointerLock: true });
  await m.locator('[data-camera=wide]').click(); expect(await saved(page)).toMatchObject({ cameraDistance: 'wide' }); await m.locator('[data-set=mouseSensitivity]').fill('1.8'); expect(await saved(page)).toMatchObject({ mouseSensitivity: 1.8 });
  // A key: Esc leaves it as it was, another key takes it, and a key that was taken is swapped.
  const boost = m.locator('[data-bind=boost]'); await boost.click(); await page.keyboard.press('Escape'); await expect(m).toBeVisible(); expect((await saved(page)).bindings.boost).toBe('ShiftLeft'); await boost.click(); await page.keyboard.press('KeyF'); expect((await saved(page)).bindings.boost).toBe('KeyF'); await expect(boost).toContainText('F');
  await m.locator('[data-bind=up]').click(); await page.keyboard.press('KeyS'); expect((await saved(page)).bindings).toMatchObject({ up: 'KeyS', down: 'KeyW' }); await m.locator('[data-preset=classic]').click(); expect(await saved(page)).toMatchObject({ preset: 'classic' });
  await page.reload(); await ready(page); expect((await snap(page)).settings).toMatchObject({ preset: 'classic', invertY: true, vibration: false, pointerLock: true, cameraDistance: 'wide', mouseSensitivity: 1.8, bindings: { boost: 'KeyF', up: 'KeyS', down: 'KeyW' } });
  await api(page, 'openSettings'); await expect(m.locator('[data-preset=classic]')).toHaveAttribute('aria-pressed', 'true'); await m.locator('[data-reset]').click(); expect((await saved(page)).bindings).toMatchObject({ boost: 'ShiftLeft', up: 'KeyW', down: 'KeyS' }); await page.keyboard.press('Escape'); await expect(m).toBeHidden();
  // Classic is version 11: W swims where the camera looks and does not climb, a drag turns the camera, and N dives.
  await settings(page, { invertY: false, pointerLock: false, mouseSensitivity: 1 }); const w = await hold(page, 40, 'KeyW'); expect((await snap(page)).steering.direct).toBe(false); expect(Math.abs(w.rose), 'W stays level').toBeLessThan(0.5); expect(w.moved).toBeGreaterThan(1); expect((await hold(page, 40, 'KeyN')).rose, 'N dives').toBeLessThan(-0.4);
  await api(page, 'moveTo', 1.5, -8, 17, 0); await step(page, 20); const a = await snap(page); await page.mouse.move(700, 330); await page.mouse.down(); await page.mouse.move(860, 330, { steps: 4 }); await step(page, 20); const b = await snap(page); await page.mouse.up(); expect(Math.abs(wrap(b.cameraYaw - a.cameraYaw)), 'the camera orbits').toBeGreaterThan(0.3); expect(Math.abs(wrap(b.heading - a.heading)), 'the body does not').toBeLessThan(0.25);
  // And a key that has been moved moves the body, and is what the prompts show.
  await settings(page, { preset: 'simple', bindings: { up: 'KeyO' } }); expect((await hold(page, 40, 'KeyO')).rose, 'O climbs').toBeGreaterThan(0.6); await frames(page); await expect(page.locator('#controls-bar kbd').first()).toHaveText('O');
});

test('flight style reaches everything with a pitch, and nothing without one', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await plug(page);
  // Becoming a whale again finds the same whale, still climbing from the last time, so every try starts level: in open water with room above and below, or where it is in an era.
  const level = async (f: string) => { const { position: [x, y, z], era } = await snap(page); expect(await (era === 'modern-ocean' ? api(page, 'moveTo', 94, f === 'bird' ? 12 : -12, 14, 0) : api(page, 'placeAt', x, y, z, 0)), `${f} placed`).toBe(true); };
  for (const invertPitch of [true, false]) for (const f of ['shark', 'turtle', 'octopus', 'whale', 'bird', 'bat', 'pteranodon', 'mosasaurus']) {
    await settings(page, { invertPitch }); expect(await api(page, 'becomeForm', f)).toBe(true);
    for (const y of [1, -1]) {
      await axes(page, [0, 0, 0, 0]); await level(f); await step(page, 30); const a = await snap(page); await axes(page, [0, y, 0, 0]); await step(page, f === 'whale' ? 75 : 50); const b = await snap(page);
      const way = invertPitch ? y : -y, did = `${f}, stick ${y > 0 ? 'down' : 'up'}, flight ${invertPitch}`; expect((b.position[1] - a.position[1]) * way, did).toBeGreaterThan(0.15); expect(b.pitch * way, did).toBeGreaterThan(0.1);
    }
  }
  await settings(page, { invertPitch: true }); await axes(page, [0, 0, 0, 0]); await api(page, 'becomeForm', 'lion'); await step(page, 20); const a = await snap(page); await axes(page, [0, -1, 0, 0]); await step(page, 60); const b = await snap(page); await axes(page, [0, 0, 0, 0]);
  expect(Math.abs(wrap(Math.atan2(-(b.position[0] - a.position[0]), -(b.position[2] - a.position[2])) - a.cameraYaw)), 'on land stick up is still forward').toBeLessThan(0.7);
});

test('flight style: on for a save from before it, worked and kept from the controller, and every prompt follows', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('echotide.settings.v1')) localStorage.setItem('echotide.settings.v1', JSON.stringify({ preset: 'simple', invertY: false, mouseSensitivity: 1.4, cameraDistance: 'wide', pointerLock: false, vibration: true, bindings: {} })); });
  await page.setViewportSize(LAPTOP); await frozen(page, '&tutorial=1'); expect((await snap(page)).settings).toMatchObject({ invertPitch: true, mouseSensitivity: 1.4, cameraDistance: 'wide' });
  await plug(page); await axes(page, [0, 0, 0.6, 0]); await axes(page, [0, 0, 0, 0]); const how = page.locator('#tutorial'), bar = page.locator('#controls-bar'); await expect(how).toContainText('left stick down'); await expect(how).toContainText('pull back to climb'); await expect(bar).toContainText('swim, down climbs');
  expect((await push(page, 50, 0, 1)).rose, 'an old save flies').toBeGreaterThan(1);
  await press(page, MENU); await press(page, RIGHT); await press(page, A); const m = page.locator('#settings-modal'), t = m.locator('[data-set=invertPitch]'); await expect(m).toBeVisible(); await expect(t).toHaveAttribute('aria-checked', 'true'); await expect(t).toContainText('down climbs, up dives'); await expect(m.locator('[data-action=up] i')).toHaveAttribute('data-way', '↓');
  await axes(page, [0, 1, 0, 0]); await axes(page, [0, 0, 0, 0]); await expect(await ring(page, '#settings-modal'), 'stick down is still down in a menu').toHaveAttribute('data-set', 'invertPitch'); await axes(page, [0, -1, 0, 0]); await axes(page, [0, 0, 0, 0]); await expect(await ring(page, '#settings-modal')).toHaveAttribute('data-preset', 'simple'); await press(page, DOWN);
  await press(page, A); await expect(t).toHaveAttribute('aria-checked', 'false'); await expect(t).toContainText('up climbs, down dives'); await expect(m.locator('[data-action=up] i')).toHaveAttribute('data-way', '↑'); expect(await saved(page)).toMatchObject({ invertPitch: false, mouseSensitivity: 1.4 });
  await press(page, B); await press(page, B); await expect(page.locator('#pause-hub')).toBeHidden(); await expect(bar).toContainText('swim, up climbs'); await expect(how).toContainText(/left stick up|left stick down, or hold/); expect((await push(page, 50, 0, -1)).rose, 'off, stick up climbs').toBeGreaterThan(1);
  await frozen(page); expect((await snap(page)).settings.invertPitch, 'and it is remembered').toBe(false);
});

test('camera distance is close, normal or wide', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); const size: number[] = [];
  for (const cameraDistance of ['close', 'normal', 'wide']) { await settings(page, { cameraDistance }); await api(page, 'moveTo', 1.5, -8, 17, 0); await step(page, 60); size.push(await page.evaluate(() => (window as any).__echotide.movement.back)); }
  expect(size[0] / size[1]).toBeCloseTo(0.8, 2); expect(size[2] / size[1]).toBeCloseTo(1.28, 2);
});

test('a drag that begins on the reticle steers, and only a click there becomes', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const middle = async () => { await frames(page, 3); const r = (await page.locator('.ret.on').boundingBox())!; return [r.x + r.width / 2, r.y + r.height / 2]; }; const target = (await snap(page)).nearbyTarget; expect(target).toBeTruthy();
  for (const preset of ['simple', 'classic']) { await settings(page, { preset }); const [x, y] = await middle(), a = await snap(page); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 120, y, { steps: 4 }); await step(page, 20); const b = await snap(page); await page.mouse.up(); expect(b.form, preset).toBe('dolphin'); expect(b.transitioning).toBe(false); expect(wrap(b.cameraYaw - a.cameraYaw), `${preset}: it still turns`).toBeLessThan(-0.05); }
  await frozen(page); const [x, y] = await middle(); await page.mouse.click(x, y); for (let i = 0; i < 12 && (await snap(page)).form === 'dolphin'; i++) await step(page, 60); expect((await snap(page)).form).toBe(target);
});

/** Each card, and the sheet it leads to. */
const SHEETS = [['settings', '#settings-modal'], ['log', '#collection-log'], ['trophies', '#trophy-reef'], ['news', '#whats-new'], ['map', '#controller-map'], ['guide', '#field-guide'], ['travel', '.world'], ['lab', '#creature-lab'], ['animals', '#animal-switcher']] as const;

test('pause hub on the keyboard: Escape opens it, arrows, Tab, Enter and Space work it, and Escape leaves every menu', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const hub = page.locator('#pause-hub'); await page.keyboard.press('Escape'); await expect(hub).toBeVisible(); await expect(await ring(page, '#pause-hub')).toHaveAttribute('data-hub', 'resume'); await expect(page.locator('[data-hub-pct]')).toHaveText(/^\d+%$/); await expect(hub.locator('[data-hub]')).toHaveCount(15);
  for (const [k, at] of [['ArrowRight', 'settings'], ['ArrowDown', 'photo'], ['ArrowLeft', 'trophies'], ['ArrowUp', 'resume'], ['Tab', 'settings'], ['Shift+Tab', 'resume']]) { await page.keyboard.press(k); await expect(await ring(page, '#pause-hub'), k).toHaveAttribute('data-hub', at); }
  const y = (await snap(page)).position; await page.keyboard.press('KeyZ'); expect((await snap(page)).position, 'the sea waits').toEqual(y); await page.keyboard.press('Space'); await expect(hub, 'Space resumes').toBeHidden();
  for (const [card, sheet] of SHEETS) {
    await page.keyboard.press('Escape'); await expect(hub).toBeVisible(); const c = page.locator(`[data-hub=${card}]`); for (let i = 0; i < 14 && !(await c.evaluate((e) => e.classList.contains('pad-focus'))); i++) await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    await expect(page.locator(sheet), card).toBeVisible(); await expect(hub).toBeHidden(); await page.keyboard.press('Tab'); await frames(page); await expect(page.locator(`${sheet} .pad-focus`), `${card} shows where you are`).toHaveCount(1);
    await page.keyboard.press('Escape'); await expect(page.locator(sheet), `Escape closes ${card}`).toBeHidden(); await expect(hub, 'and goes back to the menu').toBeVisible(); await page.keyboard.press('Escape'); await expect(hub).toBeHidden(); expect(await openMenu(page)).toBeNull();
  }
  await page.keyboard.press('Escape'); await page.locator('[data-hub=photo]').click(); await expect.poll(async () => (await snap(page)).photo.open).toBe(true); await page.keyboard.press('Escape'); await expect.poll(async () => (await snap(page)).photo.open).toBe(false); await api(page, 'closeMenus'); await expect(hub).toBeHidden();
  await api(page, 'setGod', true); await frames(page); await page.keyboard.press('Escape'); await expect.poll(async () => (await snap(page)).godMode.on, { message: 'Escape leaves God mode' }).toBe(false); await expect(hub).toBeHidden();
});

test('pause hub on a controller: Start opens it, D-pad and A work it, and B leaves every menu', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await plug(page); const hub = page.locator('#pause-hub'); await press(page, MENU); await expect(hub).toBeVisible(); await expect(await ring(page, '#pause-hub')).toHaveAttribute('data-hub', 'resume');
  for (const [b, at] of [[RIGHT, 'settings'], [DOWN, 'photo'], [LEFT, 'trophies'], [UP, 'resume']] as const) { await press(page, b); await expect(await ring(page, '#pause-hub')).toHaveAttribute('data-hub', at); } await press(page, A); await expect(hub, 'A resumes').toBeHidden(); await press(page, MENU); await press(page, MENU); await expect(hub, 'Start closes it too').toBeHidden();
  const at: Record<string, [number, number]> = { settings: [0, 1], log: [0, 2], trophies: [1, 0], guide: [1, 2], lab: [2, 0], travel: [2, 1], map: [2, 2], news: [3, 0], animals: [4, 1] };
  for (const [card, sheet] of SHEETS) {
    await press(page, MENU); await expect(hub).toBeVisible(); for (let i = 0; i < at[card][0]; i++) await press(page, DOWN); for (let i = 0; i < at[card][1]; i++) await press(page, RIGHT); await expect(await ring(page, '#pause-hub')).toHaveAttribute('data-hub', card); await press(page, A); await expect(page.locator(sheet), card).toBeVisible();
    const was = (await snap(page)).position; await press(page, B); await expect(page.locator(sheet), `B closes ${card}`).toBeHidden(); await expect(hub).toBeVisible(); await press(page, B); await expect(hub).toBeHidden(); expect((await snap(page)).position, 'closing is not diving').toEqual(was);
  }
  await press(page, VIEW); await expect(page.locator('#collection-log'), 'View is the log').toBeVisible(); await press(page, B); await expect(page.locator('#collection-log')).toBeHidden(); await expect(hub, 'opened on its own, it closes to the sea').toBeHidden(); await api(page, 'setGod', true); await frames(page); await press(page, B); await expect.poll(async () => (await snap(page)).godMode.on, { message: 'B leaves God mode' }).toBe(false);
});

test('the controls bar shows the device in hand', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const bar = page.locator('#controls-bar'); await expect(bar).toBeVisible(); await expect(bar.locator('kbd').first()).toHaveText('W'); await expect(bar.locator('.xb')).toHaveCount(0); await tidy(page, ['#controls-bar', '#menu-btn', '#activity-pill', '.id']);
  await plug(page); await axes(page, [0, -1, 0, 0]); await axes(page, [0, 0, 0, 0]); for (const g of ['LS', 'RS', 'A', 'B', 'X', 'Y', 'RT', 'view', 'menu']) await expect(bar.locator(`[data-xb="${g}"]`), g).toBeVisible(); await expect(bar.locator('kbd:not(.xb):visible')).toHaveCount(0); await tidy(page, ['#controls-bar', '#menu-btn', '#activity-pill', '.id']);
  await page.keyboard.press('KeyW'); await frames(page); await expect(bar.locator('.xb')).toHaveCount(0); await expect(bar.locator('kbd').first()).toHaveText('W'); await tidy(page, ['#controls-bar']);
});

test('the goal tracker names the nearest hidden thing, how far and which way', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await step(page, 20); await frames(page); const way = page.locator('#activity-pill .feat-way'); await expect(way).toBeVisible(); await expect(way.locator('em')).toHaveText(/^[\d,.]+ k?m$/); const c = (await snap(page)).collection.compass; expect(c).toBeTruthy();
  const first = await way.locator('svg').evaluate((e) => (e.closest('[style]') as HTMLElement | null)?.getAttribute('style') ?? ''); await api(page, 'moveTo', 1.5, -8, 17, 2.4); await step(page, 30); await frames(page); expect(await way.locator('svg').evaluate((e) => (e.closest('[style]') as HTMLElement | null)?.getAttribute('style') ?? ''), 'the arrow turns as you do').not.toBe(first);
});

test('tutorial: only when it is wanted, each step learned by doing it, and Skip or Escape sends it away', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const t = page.locator('#tutorial'); await frames(page, 4); await expect(t, 'not on a review link').toBeHidden();
  await frozen(page, '&tutorial=1'); await expect(t).toBeVisible(); await expect(t).toHaveAttribute('data-step', '1'); await expect(t).toContainText('Swim up'); await expect(t.locator('kbd').first()).toHaveText('W'); await expect(t.getByRole('button', { name: 'Skip' })).toBeVisible(); await tidy(page, ['#tutorial', '#controls-bar', '#menu-btn', '#activity-pill']);
  await api(page, 'moveTo', 1.5, -8, 17, 0);
  /* Hold a key and let both the sea and the page move until the card turns over. */ const until = async (n: string, ...k: string[]) => { for (const c of k) await page.keyboard.down(c); for (let i = 0; i < 40 && (await t.getAttribute('data-step')) !== n; i++) { await step(page, 8); await frames(page, 2); } for (const c of k) await page.keyboard.up(c); await expect(t).toHaveAttribute('data-step', n); };
  await until('2', 'KeyW'); await until('3', 'KeyS'); await plug(page); await axes(page, [0, 0, 0.6, 0]); await axes(page, [0, 0, 0, 0]); await expect(t.locator('[data-xb=RT]'), 'it speaks Xbox too').toBeVisible(); await until('4', 'ShiftLeft'); await api(page, 'moveTo', 1.5, -4, 17, 0); await page.keyboard.press('Space'); await until('5'); await page.keyboard.press('KeyG'); await expect(page.locator('#collection-log')).toBeVisible(); await expect.poll(() => page.evaluate(() => localStorage.getItem('echotide.tutorial.v1')), { timeout: 40_000 }).toBe('done'); await page.keyboard.press('Escape'); await expect(t).toBeHidden();
  await page.evaluate(() => localStorage.removeItem('echotide.tutorial.v1')); await frozen(page, '&tutorial=1'); await expect(t).toBeVisible(); await t.getByRole('button', { name: 'Skip' }).click(); await expect(t).toBeHidden(); expect(await page.evaluate(() => localStorage.getItem('echotide.tutorial.v1'))).toBe('skipped');
  await page.keyboard.press('Escape'); await page.locator('[data-hub=tutorial]').click(); await expect(page.locator('#pause-hub')).toBeHidden(); await expect(t, 'played again from the menu').toHaveAttribute('data-step', '1'); await expect(t).toBeVisible(); await page.keyboard.press('Escape'); await expect(t).toBeHidden(); await expect(page.locator('#pause-hub'), 'Escape spent on the lesson').toBeHidden();
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });
  test('the left thumb swims up, the right looks round, and nothing overlaps', async ({ page }) => {
    await frozen(page); const cdp = await page.context().newCDPSession(page), touch = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] });
    const thumb = (dx: number, dy: number, n = 50) => swim(page, n, async () => { await touch('touchStart', 90, 420); await touch('touchMove', 90 + dx, 420 + dy); }, () => touch('touchEnd'));
    const up = await thumb(0, -50); expect(up.rose, 'thumb up swims up').toBeGreaterThan(1); expect(up.pitch).toBeGreaterThan(0.3); const down = await thumb(0, 50, 30); expect(down.rose).toBeLessThan(-0.4); const both = await thumb(36, -36); expect(both.rose).toBeGreaterThan(0.6); expect(both.turned).toBeLessThan(-0.3);
    await api(page, 'moveTo', 1.5, -8, 17, 0); await step(page, 60); const a = await snap(page); /* the camera has come to rest */ await touch('touchStart', 300, 300); await touch('touchMove', 220, 300); await step(page, 20); expect(Math.abs(wrap((await snap(page)).cameraYaw - a.cameraYaw)), 'the right half looks').toBeGreaterThan(0.2); await touch('touchEnd');
    await expect(page.locator('#hud')).toHaveAttribute('data-device', 'touch'); await frozen(page, '&tutorial=1'); await expect(page.locator('#tutorial')).toContainText('left thumb'); await tidy(page, ['.id', '#menu-btn', '.rail-pill', '#activity-pill', '#tutorial']); await page.locator('#tutorial [data-t=skip]').tap(); await tidy(page, ['.id', '#menu-btn', '.rail-pill', '#activity-pill']);
    await page.locator('#menu-btn').tap(); const hub = page.locator('#pause-hub'); await expect(hub).toBeVisible(); expect(await hub.locator('.sheet-card').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0); const small = await hub.locator('button').evaluateAll((L) => L.filter((b) => b.getBoundingClientRect().height < 38).length); expect(small, 'every card fits a thumb').toBe(0); await page.locator('[data-hub=settings]').tap(); const m = page.locator('#settings-modal'); await expect(m).toBeVisible(); expect(await m.locator('.sheet-card').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0); await m.locator('.close').tap(); await expect(m).toBeHidden();
  });

  test('screenshots: phone', async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true }); await frozen(page, '', 'medium'); await step(page, 30, { y: 0.3 }); await frames(page, 3); await tidy(page, ['.id', '#menu-btn', '#activity-pill']); await page.screenshot({ path: `${SHOTS}/06-mobile-hud.png`, timeout: 120_000 }); await page.locator('#menu-btn').tap(); await expect(page.locator('#pause-hub')).toBeVisible(); await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/07-mobile-pause-hub.png`, timeout: 120_000 });
  });
});

test('screenshots: desktop', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true }); await page.setViewportSize(LAPTOP); await frozen(page, '', 'high'); const shot = async (n: string) => { await page.waitForTimeout(600); await frames(page); await page.screenshot({ path: `${SHOTS}/${n}.png`, timeout: 120_000 }); };
  await step(page, 30, { y: 0.35, x: 0.2 }); await frames(page, 3); await tidy(page, ['#controls-bar']); await shot('01-desktop-hud-keyboard'); await page.keyboard.press('Escape'); await page.keyboard.press('ArrowRight'); await expect(page.locator('#pause-hub')).toBeVisible(); await shot('03-desktop-pause-hub'); await page.keyboard.press('Enter'); await expect(page.locator('#settings-modal')).toBeVisible(); await shot('04-desktop-settings'); await api(page, 'closeMenus');
  await plug(page); await expect(page.locator('.xtoast')).not.toHaveClass(/on/, { timeout: 40_000 }); await axes(page, [0, 0, 0.5, 0]); await axes(page, [0, 0, 0, 0]); await expect(page.locator('#hud')).toHaveClass(/xbox/); await tidy(page, ['#controls-bar']); await shot('02-desktop-xbox-glyphs'); await frozen(page, '&tutorial=1', 'high'); await expect(page.locator('#tutorial')).toBeVisible(); await tidy(page, ['#tutorial']); await shot('05-desktop-tutorial');
});
