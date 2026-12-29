import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const DESK = { width: 1440, height: 900 }, LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const SHOTS = process.env.SHOTS ?? 'shots';

/** A standard-mapping Xbox controller that starts unplugged. `plug` picks what kind of motor it has. */
const fake = (p: Page) => p.addInitScript(() => {
  const w = window as any; w.__RUMBLE__ = [];
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { type: 'dual-rumble', playEffect: (type: string, o: object) => { w.__RUMBLE__.push({ type, ...o }); return Promise.resolve('complete'); } } } as any;
  let plugged = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [plugged ? pad : null, null, null, null] });
  const tell = (t: string) => { const e = new Event(t) as any; e.gamepad = pad; w.dispatchEvent(e); };
  w.__PAD__ = pad; w.__plug = (event = true) => { plugged = true; if (event) tell('gamepadconnected'); }; w.__unplug = () => { plugged = false; tell('gamepaddisconnected'); };
});
let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); await fake(page); });
test.afterEach(() => expect(errors).toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__GAME_DEBUG__.snapshot()) as Promise<Snap>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__GAME_DEBUG__[f as string](...(a as unknown[])), [f, a] as const);
const step = (p: Page, n: number) => api(p, 'step', n);
const ready = async (p: Page, q: string) => { await p.goto(`/?${q}`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const frozen = (p: Page, cp: string, q = 'low') => ready(p, `review=1&seed=5612&freeze=1&quality=${q}&checkpoint=${cp}`);
/** Let the page draw at least n more frames, so the pad has been read. */
const frames = async (p: Page, n = 2) => { const f = (await snap(p)).frame; await p.waitForFunction((k) => (window as any).__GAME_DEBUG__.frame >= k, f + n, { timeout: 60_000 }); };
const settle = async (p: Page) => { for (let i = 0; i < 12; i++) { await step(p, 60); if (!(await snap(p)).transitioning) return snap(p); } throw new Error('transition never finished'); };
const plug = async (p: Page, event = true) => { await p.evaluate((e) => (window as any).__plug(e), event); await frames(p); };
const axes = async (p: Page, a: number[]) => { await p.evaluate((a) => { (window as any).__PAD__.axes = a; }, a); await frames(p); };
const set = async (p: Page, b: number, v: number) => { await p.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0.05, touched: v > 0, value: v }; }, [b, v]); await frames(p); };
const press = async (p: Page, b: number) => { await set(p, b, 1); await set(p, b, 0); };
/** A button pressed with LB held. */
const chord = async (p: Page, b: number) => { await set(p, LB, 1); await press(p, b); await set(p, LB, 0); };
/** v12: Menu opens the hub, and the map is a card in it: two rows down, two along. */
const openMap = async (p: Page) => { await press(p, MENU); await expect(p.locator('#pause-hub')).toBeVisible(); for (const b of [DOWN, DOWN, RIGHT, RIGHT]) await press(p, b); await expect(p.locator('#pause-hub .xfocus')).toHaveAttribute('data-hub', 'map'); await press(p, A); };
const feels = async (p: Page) => ((await snap(p)).gamepad.rumbles as any[]).map((r) => r.feel);
/** Pulses are timed by the clock and steps are not, so let a strong one finish before asking for the next. */
const rested = (p: Page) => p.waitForTimeout(700);
const flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** What is on screen now must be inside it and touch nothing else. */
const CHROME = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest [data-c=log]', '.crest .ver', '#activity-pill', '#tutorial', '#scale-rail', '.cf-zoom', '.cf-panel', '#wildlife-event', '#wild-voice', '.hint', '.kit', '.act', '.dsh', '.stk', '.bec', '.rest', '.toast', '.trick', '#field-guide', '.world', '.book', '.xtoast', '.xmap-card', '.ret.on'];
async function tidy(p: Page, must: string[] = [], settle = must.includes('.xtoast') ? 60 : 420) {
  await p.waitForTimeout(settle); const got = await p.evaluate((qs) => { const D = document.documentElement; return { w: innerWidth, h: innerHeight, over: Math.max(D.scrollWidth, document.body.scrollWidth) - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width && r.height && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }; }, CHROME);
  expect(got.over, 'horizontal overflow').toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q); const soft = new Set(['.ret.on']); // the reticle sits on an animal, which may swim behind the older HUD; new pieces still stay off it
  got.boxes.forEach((a, i) => { if (!soft.has(a.q)) { expect(a.l, a.q).toBeGreaterThanOrEqual(0); expect(a.r, a.q).toBeLessThanOrEqual(got.w); expect(a.t, a.q).toBeGreaterThanOrEqual(0); expect(a.b, a.q).toBeLessThanOrEqual(got.h); } for (const b of got.boxes.slice(i + 1)) { if (soft.has(b.q) && a.q !== '.xtoast') continue; expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `${a.q} overlaps ${b.q} at ${got.w}x${got.h}`).toBe(false); } });
}
/** Every badge drawn is its full size, inside its own row, and clear of the words beside it. */
const badges = (p: Page, root: string) => p.evaluate((root) => [...document.querySelectorAll<HTMLElement>(`${root} .xb`)].filter((k) => k.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((k) => { const r = k.getBoundingClientRect(); return { g: k.dataset.xb, w: Math.round(r.width), h: Math.round(r.height), spill: k.scrollWidth - k.clientWidth, out: (() => { const q = k.parentElement!.getBoundingClientRect(); return Math.max(q.left - r.left, r.right - q.right, q.top - r.top, r.bottom - q.bottom); })() }; }), root);

/** The notice fades in on the page's own clock, which a slow machine starves: wait until it can be seen before measuring it. */
const shown = (p: Page) => p.waitForFunction(() => { const e = document.querySelector('.xtoast'); return !!e?.classList.contains('on') && +getComputedStyle(e).opacity > 0.6; }, null, { timeout: 20_000, polling: 30 });

test('plugging in: a notice clear of the HUD, found by event or by polling, and gone again', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); expect((await snap(page)).gamepad).toMatchObject({ connected: false, device: 'keyboard', lastRumble: null });
  await plug(page); const t = page.locator('.xtoast'); await expect(t).toHaveText('Xbox Controller Connected'); await shown(page); await tidy(page, ['.xtoast', '.id', '#menu-btn', '.rail-pill']);
  const s = (await snap(page)).gamepad; expect(s).toMatchObject({ connected: true, name: 'Xbox Controller', mapping: 'standard', device: 'keyboard' }); // only being plugged in changes no prompts
  await expect(t).not.toHaveClass(/on/, { timeout: 15_000 });
  for (const v of [LAPTOP, PHONE, { width: 844, height: 390 }]) { await page.setViewportSize(v); await page.evaluate(() => (window as any).__unplug()); await expect(t).toHaveText('Xbox Controller Disconnected'); await shown(page); await tidy(page, ['.xtoast']); await plug(page, false); await expect(t).toHaveText('Xbox Controller Connected'); await shown(page); await tidy(page, ['.xtoast']); }
});

test('left stick: pulled back climbs for a swimmer, relative to the camera on foot, gentler for a lighter push, and nothing for drift', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  await axes(page, [0.09, -0.09, 0.05, 0]); let s = await snap(page); expect(s.gamepad.move).toEqual({ x: 0, y: 0 }); expect(s.gamepad.look).toEqual({ x: 0, y: 0 }); expect(s.gamepad.device).toBe('keyboard');
  for (const f of ['dolphin', 'octopus']) for (const [ax, ay] of [[0, -1], [0, 1], [1, 0], [-0.71, -0.71]]) { // the stick tips and turns the body itself, as in a plane
    await api(page, 'becomeForm', f); await axes(page, [0, 0, 0, 0]); await api(page, 'moveTo', 1.5, -7, 17, 0); await step(page, 30); const a = await snap(page); await axes(page, [ax, ay, 0, 0]); await step(page, 50); s = await snap(page); const rose = s.position[1] - a.position[1], turned = wrap(s.heading - a.heading), what = `${f} toward ${ax}, ${ay}`;
    if (ay) { expect(rose * Math.sign(ay), `${what} climbs or dives`).toBeGreaterThan(0.25); expect(s.pitch * Math.sign(ay), `${what} tips the nose`).toBeGreaterThan(0.12); } else expect(Math.abs(rose), `${what} stays level`).toBeLessThan(0.6);
    if (ax) expect(turned * -Math.sign(ax), `${what} turns`).toBeGreaterThan(0.3); else expect(Math.abs(turned), `${what} goes straight`).toBeLessThan(0.2);
  }
  for (const [ax, ay, turn] of [[0, -1, 0], [1, 0, -Math.PI / 2], [-0.71, -0.71, Math.PI / 4]]) {
    const f = 'crab'; await api(page, 'becomeForm', f); await axes(page, [0, 0, 0, 0]); await step(page, 30); const yaw = (await snap(page)).cameraYaw; await axes(page, [ax, ay, 0, 0]); await step(page, 70); s = await snap(page);
    const moved = Math.atan2(-s.velocity[0], -s.velocity[2]), off = moved - (yaw + turn); expect(Math.abs(wrap(off)), `${f} toward ${ax}, ${ay}`).toBeLessThan(0.95);
  }
  const pace = async (f: string, y: number) => { await axes(page, [0, 0, 0, 0]); await api(page, 'becomeForm', f); await axes(page, [0, y, 0, 0]); await step(page, 150); return (await snap(page)).speed; };
  for (const f of ['crab', 'lion', 'trex']) { const slow = await pace(f, -0.45), fast = await pace(f, -1); expect(slow, `${f} moves`).toBeGreaterThan(0.02); expect(slow, `${f} light push`).toBeLessThan(fast * 0.9); }
  const climb = async (y: number) => { await axes(page, [0, 0, 0, 0]); await api(page, 'becomeForm', 'dolphin'); await api(page, 'moveTo', 1.5, -9, 17, 0); await step(page, 40); await axes(page, [0, y, 0, 0]); await step(page, 40); return (await snap(page)).pitch; };
  const gentle = await climb(0.45), steep = await climb(1); expect(gentle, 'a light pull still climbs').toBeGreaterThan(0.05); expect(gentle, 'and less steeply').toBeLessThan(steep * 0.9);
});

test('left stick works at every scale, on wings, and in the other eras', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page);
  for (const f of ['bird', 'butterfly', 'bat', 'pteranodon', 'mosasaurus', 'velociraptor']) { await axes(page, [0, 0, 0, 0]); await api(page, 'becomeForm', f); const a = await snap(page); await axes(page, [1, 0, 0, 0]); await step(page, 60); const b = await snap(page), d = b.heading - a.heading; expect(Math.atan2(Math.sin(d), Math.cos(d)), `${f} turns right`).toBeLessThan(-0.15); expect(flat(a.position, b.position), f).toBeGreaterThan(0.3); }
  for (const f of ['micro', 'atom', 'planet', 'star']) { // no body to measure, so compare the picture steered with the picture left alone
    const look = async (ax: number) => { await axes(page, [0, 0, 0, 0]); await api(page, 'seekCheckpoint', f); await axes(page, [ax, 0, 0, 0]); await step(page, 60); await frames(page); await axes(page, [0, 0, 0, 0]); return page.locator('#view').screenshot(); };
    expect(Buffer.compare(await look(1), await look(-1)), `${f} turns`).not.toBe(0);
  }
});

test('right stick orbits and pitches the camera at the same rate whatever the frame rate; R3 brings it back', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); await step(page, 20); const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const a = await snap(page); await axes(page, [0, 0, 1, 0]); await page.waitForTimeout(500); await step(page, 30); const b = await snap(page), turned = wrap(b.cameraYaw - a.cameraYaw); expect(turned, 'right turns right, by half a second of simulation and no more').toBeLessThan(-1.0); expect(turned).toBeGreaterThan(-1.9);
  await axes(page, [0, 0, 0, -1]); await step(page, 15); expect((await snap(page)).cameraPitch, 'up looks up').toBeGreaterThan(b.cameraPitch + 0.2);
  await axes(page, [0, 0, 0.5, 0]); const c = await snap(page); await step(page, 30); const gentle = Math.abs(wrap((await snap(page)).cameraYaw - c.cameraYaw)); expect(gentle).toBeGreaterThan(0.05); expect(gentle).toBeLessThan(Math.abs(turned) * 0.6);
  await axes(page, [0, 0, 0, 0]); await press(page, R3); await step(page, 45); const d = await snap(page); expect(Math.abs(wrap(d.heading - d.cameraYaw))).toBeLessThan(0.12); expect(Math.abs(d.cameraPitch)).toBeLessThan(0.1);
});

test('A breaches, then throws the trick the stick points at, once a press; it all rumbles', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); await press(page, A); let s = await snap(page); for (let i = 0; i < 60 && !s.breaching; i++) { await step(page, 6); s = await snap(page); } expect(s.breaching).toBe(true);
  await rested(page); await axes(page, [0, 0.5, 0, 0]); await set(page, A, 1); s = await snap(page); expect(s.tricks).toEqual(['backflip']); await frames(page, 5); await step(page, 20); expect((await snap(page)).tricks, 'holding does not repeat').toEqual(['backflip']); await set(page, A, 0); await axes(page, [0, 0, 0, 0]);
  for (let i = 0; i < 60 && (await snap(page)).breaching; i++) await step(page, 6); s = await snap(page); expect(s.breaches).toBeGreaterThanOrEqual(1); const f = await feels(page); for (const k of ['breach', 'trick', 'splash']) expect(f, k).toContain(k);
  const calls = await page.evaluate(() => (window as any).__RUMBLE__ as any[]); expect(calls.length).toBeGreaterThanOrEqual(3); for (const c of calls) { expect(c.type).toBe('dual-rumble'); expect(c.duration).toBeGreaterThan(0); for (const m of [c.strongMagnitude, c.weakMagnitude]) { expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(1); } }
});

test('B dives and A rises while held; X pings; triggers are analog: LT holds back, RT is speed and then a dash', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); await api(page, 'moveTo', 1.5, -6, 17, 0); const y0 = (await snap(page)).position[1]; await set(page, B, 1); await step(page, 60); await set(page, B, 0); expect((await snap(page)).position[1]).toBeLessThan(y0 - 0.8);
  await api(page, 'becomeForm', 'turtle'); const t0 = (await snap(page)).position[1]; await set(page, A, 1); await page.waitForTimeout(400); await frames(page); await step(page, 70); await set(page, A, 0); expect((await snap(page)).position[1]).toBeGreaterThan(t0 + 0.3);
  await api(page, 'becomeForm', 'dolphin'); await step(page, 90); await rested(page); const cruise = (await snap(page)).speed; await set(page, LT, 1); await step(page, 60); let s = await snap(page); expect(s.steering.slow).toBeGreaterThan(0.9); expect(s.speed, 'LT holds back').toBeLessThan(cruise * 0.8); expect(await feels(page), 'and is not a ping').not.toContain('sonar'); await set(page, LT, 0);
  await rested(page); await press(page, X); s = await snap(page); expect(s.resonance).toContain('dolphin'); expect((s.gamepad.rumbles as any[]).find((r) => r.feel === 'sonar')).toMatchObject({ feel: 'sonar', type: 'dual-rumble' });
  const run = async (v: number) => { await set(page, RT, 0); await axes(page, [0, 0, 0, 0]); await api(page, 'moveTo', 1.5, -9, 17, 0); await step(page, 120); const n = (await snap(page)).dashes; /* it swims on by itself */ await set(page, RT, v); await step(page, 100); const s = await snap(page); return { speed: s.speed, dashes: s.dashes - n }; };
  const none = await run(0), half = await run(0.45), full = await run(1); expect(half.dashes).toBe(0); expect(full.dashes).toBe(1); expect(half.speed).toBeGreaterThan(none.speed * 1.1); expect(full.speed).toBeGreaterThan(half.speed * 1.1); expect(await feels(page)).toContain('dash');
});

test('X is the main action of each body, and Y becomes whoever the reticle holds', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); await press(page, X); await step(page, 5); let s = await snap(page); expect(s.resonance).toContain('dolphin'); expect(s.dashes).toBe(1);
  await api(page, 'becomeForm', 'octopus'); await step(page, 60); await press(page, X); await step(page, 10); expect((await snap(page)).ink).toBeGreaterThan(5);
  await api(page, 'becomeForm', 'shark'); await rested(page); await press(page, X); expect((await snap(page)).biting).toBe(true); expect(await feels(page)).toContain('strike');
  await api(page, 'becomeForm', 'velociraptor'); await press(page, A); await step(page, 6); expect((await snap(page)).airborne, 'a raptor jumps').toBe(true); await api(page, 'becomeForm', 'lion'); await step(page, 30); await press(page, B); await step(page, 40); expect((await snap(page)).stalking).toBe(true); await press(page, X); expect((await snap(page)).cameraShake).toBeGreaterThan(1);
  await frozen(page, 'dolphin'); await plug(page); const t = (await snap(page)).nearbyTarget; expect(t).toBeTruthy(); await press(page, Y); s = await settle(page); expect(s.form).toBe(t); expect(s.previousBodyForm).toBe('dolphin'); expect(await feels(page)).toContain('possess');
});

test('LB and RB walk the rail both ways, and keep up when pressed faster than the journey', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await plug(page); const { forms } = (await snap(page)).rail, i = forms.indexOf('dolphin'); expect(i).toBeGreaterThan(1);
  for (const next of [() => press(page, RB), () => chord(page, RB)]) { await next(); expect((await settle(page)).form).toBe(forms[i + 1]); await press(page, LB); expect((await settle(page)).form).toBe('dolphin'); await expect(page.locator('.rail-item[data-form=dolphin]')).toHaveAttribute('data-active', 'true'); }
  await set(page, LB, 1); await frames(page, 6); await set(page, LB, 0); await press(page, LB); await expect(page.locator('.rail-item.aimed')).toHaveAttribute('data-form', forms[i - 2]); await settle(page); expect((await settle(page)).form).toBe(forms[i - 2]); await frames(page, 1); /* a software renderer can owe several seconds of drawing here */ await expect(page.locator('.rail-item.aimed')).toHaveCount(0);
});

test('D-pad changes scale and feed, View opens the log, and the travel sheet is driven without a mouse', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await plug(page); await press(page, UP); expect((await settle(page)).form).toBe('whale'); expect(await feels(page)).toContain('possess'); await press(page, UP); expect((await settle(page)).form).toBe('planet'); expect(await feels(page)).toContain('morph'); await press(page, DOWN); await settle(page); await api(page, 'becomeForm', 'dolphin');
  const z = (await snap(page)).feed.zoom; await press(page, LEFT); expect((await snap(page)).feed.zoom).not.toBe(z);
  await press(page, VIEW); await expect(page.locator('#collection-log')).toBeVisible(); const y = (await snap(page)).position; await set(page, B, 1); await expect(page.locator('#collection-log')).toBeHidden(); expect((await snap(page)).gamepad.lift, 'closing is not diving').toBe(0); await set(page, B, 0); expect((await snap(page)).position).toEqual(y); await press(page, VIEW); await press(page, VIEW); await expect(page.locator('#collection-log')).toBeHidden();
  await press(page, RIGHT); const w = page.locator('.world'); await expect(w).toBeVisible(); await expect(w.locator('.xfocus')).toHaveCount(1); await tidy(page, ['.world']); const before = await snap(page); await axes(page, [0, 0, 1, 0]); await press(page, X); await press(page, LB); await press(page, RT); const after = await snap(page); expect(after.form).toBe(before.form); expect(after.dashes).toBe(before.dashes); expect(after.gamepad.look).toEqual({ x: 0, y: 0 }); await axes(page, [0, 0, 0, 0]); await press(page, B); await expect(w).toBeHidden();
  await press(page, RIGHT); for (let i = 0; i < 4 && (await w.locator('.xfocus').getAttribute('data-era')) !== 'savanna'; i++) await press(page, RIGHT); await expect(w.locator('.xfocus')).toHaveAttribute('data-era', 'savanna'); await press(page, A); await expect(w).toBeHidden(); expect((await settle(page)).era).toBe('savanna');
});

test('prompts turn into Xbox buttons on the first press, and back into keys on the first key', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page, 'dolphin'); await expect(page.locator('.tag kbd')).toHaveText('E'); await expect(page.locator('.xb:visible')).toHaveCount(0); await plug(page); await axes(page, [0, 0, 0.7, 0]); await axes(page, [0, 0, 0, 0]);
  expect((await snap(page)).gamepad.device).toBe('gamepad'); await expect(page.locator('#hud')).toHaveClass(/xbox/); await expect(page.locator('.tag kbd')).toHaveAttribute('data-xb', 'Y'); await expect(page.locator('.hint')).toHaveClass(/on/); for (const g of ['LS', 'RS', 'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'view', 'menu']) await expect(page.locator(`.hint [data-xb="${g}"]`)).toBeVisible(); await expect(page.locator('kbd:not(.xb):visible')).toHaveCount(0);
  expect(await page.locator('.hint .xb-a').evaluate((e) => getComputedStyle(e).backgroundImage)).toContain('gradient'); for (const b of await badges(page, '#hud')) { expect(b.w, b.g).toBeGreaterThanOrEqual(20); expect(b.h, b.g).toBeGreaterThanOrEqual(20); expect(b.spill, b.g).toBeLessThanOrEqual(0); }
  for (const v of [DESK, LAPTOP, PHONE]) { await page.setViewportSize(v); await step(page, 1); await expect(page.locator('.xtoast')).not.toHaveClass(/on/, { timeout: 15_000 }); await tidy(page, ['.hint', '.id']); for (const b of await badges(page, '#hud')) { expect(b.w, b.g).toBeGreaterThanOrEqual(20); expect(b.out, `${b.g} stays inside its button`).toBeLessThanOrEqual(1); } }
  await page.setViewportSize(DESK); await page.keyboard.press('Shift'); await frames(page); expect((await snap(page)).gamepad.device).toBe('keyboard'); await expect(page.locator('#hud')).not.toHaveClass(/xbox/); await expect(page.locator('.tag kbd')).toHaveText('E'); await expect(page.locator('.hint')).toContainText('WSup, down'); await expect(page.locator('.hint')).toContainText('Escmenu'); await expect(page.locator('[data-k=rise] kbd')).toHaveText('X'); await expect(page.locator('.xb:visible')).toHaveCount(0);
  await press(page, X); await expect(page.locator('.tag kbd')).toHaveAttribute('data-xb', 'Y'); await rested(page); /* sonar is two pulses */ const n = (await feels(page)).length; await page.keyboard.press('Space'); await step(page, 10); expect((await feels(page)).length, 'no rumble while on the keyboard').toBe(n);
});

test('controller map: the menu leads to it, every binding is listed, it fits, it pauses, and B, Esc, Menu and the HUD button work it', async ({ page }) => {
  await page.setViewportSize(DESK); await ready(page, 'seed=5612&quality=low'); await plug(page); await openMap(page); const m = page.locator('#controller-map'), hub = page.locator('#pause-hub'); await expect(m).toBeVisible(); expect((await snap(page)).gamepad.mapOpen).toBe(true);
  for (const g of ['LS', 'RS', 'R3', 'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'view', 'menu', 'updown', 'left', 'right']) await expect(m.locator(`li [data-xb="${g}"]`), g).toHaveCount(1); await expect(m.locator('li')).toHaveCount(16); await expect(m).toContainText('Xbox Controller connected'); await expect(m).toContainText('Dash + sonar'); await expect(m).toContainText('Swim, down climbs');
  const at = (await snap(page)).position; await axes(page, [0, -1, 0, 0]); await frames(page, 6); expect((await snap(page)).position, 'the game waits').toEqual(at); await axes(page, [0, 0, 0, 0]); await expect(m.locator('.xfocus')).toHaveCount(1);
  for (const v of [DESK, LAPTOP, PHONE]) {
    await page.setViewportSize(v); await tidy(page, ['.xmap-card']); for (const b of await badges(page, '#controller-map')) { expect(b.w, b.g).toBeGreaterThanOrEqual(22); expect(b.spill, b.g).toBeLessThanOrEqual(0); }
    const bad = await m.evaluate((e) => { const c = e.querySelector('.xmap-card')!, L = [...e.querySelectorAll<HTMLElement>('li, .xmap-go button, .xnav, h2, .xmap-state, .close')].map((n) => ({ n: n.textContent!.trim(), r: n.getBoundingClientRect(), s: n.scrollWidth - n.clientWidth })), out: string[] = []; if (c.scrollWidth > c.clientWidth) out.push('card overflows'); L.forEach((a, i) => { if (a.s > 0) out.push(`${a.n} spills`); for (const b of L.slice(i + 1)) if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) out.push(`${a.n} / ${b.n}`); }); return out; }); expect(bad, `${v.width}x${v.height}`).toEqual([]);
    expect(await m.locator('.xmap-card').evaluate((e) => e.scrollHeight - e.clientHeight), 'nothing to scroll').toBeLessThanOrEqual(1);
  }
  await page.setViewportSize(DESK); await press(page, B); await expect(m).toBeHidden(); await expect(hub, 'back to where it was opened from').toBeVisible(); await press(page, B); await expect(hub).toBeHidden(); await page.waitForFunction((z) => Math.abs((window as any).__GAME_DEBUG__.position[2] - z) > 0.3, at[2], { timeout: 30_000 });
  await openMap(page); await expect(m).toBeVisible(); await press(page, MENU); await expect(m).toBeHidden(); await expect(hub).toBeHidden(); await page.locator('#menu-btn').click(); await page.locator('[data-hub=map]').click(); await expect(m).toBeVisible(); await page.keyboard.press('Escape'); await expect(m).toBeHidden(); await page.keyboard.press('Escape'); await expect(hub).toBeHidden();
  await openMap(page); await press(page, RIGHT); await press(page, A); await expect(page.locator('#creature-lab')).toBeVisible(); await expect(m).toBeHidden(); await expect(page.locator('#creature-lab .xfocus')).toHaveCount(1); await press(page, DOWN); await press(page, A); await press(page, B); await expect(page.locator('#creature-lab')).toBeHidden();
});

test('no motor, an old motor, or one that throws: never an error', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await page.evaluate(() => { (window as any).__PAD__.vibrationActuator = null; }); await plug(page); await press(page, X); expect((await snap(page)).gamepad.lastRumble).toBeNull();
  await page.evaluate(() => { const w = window as any; w.__PULSE__ = []; w.__PAD__.hapticActuators = [{ pulse: (v: number, ms: number) => { w.__PULSE__.push([v, ms]); return Promise.resolve(true); } }]; }); await step(page, 90); await press(page, X); expect(await page.evaluate(() => (window as any).__PULSE__.length)).toBeGreaterThan(0);
  await page.evaluate(() => { (window as any).__PAD__.vibrationActuator = { playEffect: () => { throw new Error('gone'); } }; }); await step(page, 90); await press(page, X); await page.evaluate(() => { (window as any).__PAD__.vibrationActuator = { playEffect: () => Promise.reject(new Error('busy')) }; }); await step(page, 90); await press(page, X); expect((await snap(page)).gamepad.device).toBe('gamepad');
});

test('screenshots: Xbox prompts in play, and the controller map', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true }); await page.setViewportSize(DESK); await frozen(page, 'dolphin', 'high'); await plug(page); await expect(page.locator('.xtoast')).not.toHaveClass(/on/, { timeout: 30_000 }); await axes(page, [0, 0, 0.7, 0]); await axes(page, [0, 0, 0, 0]); await expect(page.locator('.hint')).toHaveClass(/on/); await page.waitForTimeout(900);
  await tidy(page, ['.hint', '.ret.on']); await page.screenshot({ path: `${SHOTS}/gamepad-prompts-desktop.png`, timeout: 120_000 }); await openMap(page); await expect(page.locator('#controller-map')).toBeVisible(); await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/controller-map-desktop.png`, timeout: 120_000 });
});
