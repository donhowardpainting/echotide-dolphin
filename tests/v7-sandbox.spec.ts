import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { VOICES, type VoiceName } from '../src/audio/voices';

type Snap = Record<string, any>;
const DESK = { width: 1440, height: 900 }, LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, WIDE = { width: 844, height: 390 }, SMALL = { width: 640, height: 400 };
const A = 0, B = 1, X = 2, Y = 3, LT = 6, RT = 7, L3 = 10, R3 = 11, LEFT = 14, RIGHT = 15, SHOTS = process.env.SHOTS ?? 'shots';

/** A standard Xbox controller, plugged in by `plug`. */
const fake = (p: Page) => p.addInitScript(() => {
  const w = window as any, pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { type: 'dual-rumble', playEffect: () => Promise.resolve('complete'), reset: () => Promise.resolve('complete') } };
  let plugged = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [plugged ? pad : null, null, null, null] }); w.__PAD__ = pad; w.__plug = () => { plugged = true; const e = new Event('gamepadconnected') as any; e.gamepad = pad; w.dispatchEvent(e); };
});
let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /THREE\.|INVALID_|shader/i.test(m.text())) errors.push(m.text().slice(0, 500)); }); await fake(page); });
test.afterEach(() => expect(errors, 'no console, page or shader errors').toEqual([]));

const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const frozen = async (p: Page, cp: string, q = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=${cp}`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const frames = async (p: Page, n = 2) => { const f = await get(p, 'frame'); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 }); };
const plug = async (p: Page) => { await p.evaluate(() => (window as any).__plug()); await frames(p); };
const set = async (p: Page, b: number, v: number) => { await p.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0.05, touched: v > 0, value: v }; }, [b, v]); await frames(p); };
const press = async (p: Page, b: number) => { await set(p, b, 1); await set(p, b, 0); };
const feels = async (p: Page) => ((await get(p, 'gamepad')).rumbles as any[]).map((r) => r.feel);
/** Go from wherever we are to a body, keeping what the other scales have done. */
const live = async (p: Page, form: string, n = 40) => { expect(await api(p, 'becomeForm', form)).toBe(true); await api(p, 'settleWorld'); await step(p, n); };
/** Call something dangerous down and step to a chosen moment of its wind-up. */
const threat = (p: Page, at: number) => p.evaluate((at) => { const d = (window as any).__echotide; for (let i = 0; i < 900; i++) { d.step(1); const t = d.combat.threat; if (t && t.phase === 'coil' && t.progress >= at) return t; } return null; }, at);
const windUp = async (p: Page, at: number) => { await api(p, 'setVigor', 1); expect(await api(p, 'spawnApex')).toBe(true); const t = await threat(p, at); expect(t, 'something winds up').not.toBeNull(); return t as Snap; };
/** Lose a fight, all in one go. */
const lose = (p: Page) => p.evaluate(() => { const d = (window as any).__echotide; d.spawnApex(); for (let i = 0; i < 900 && !d.echoBond.nemesis; i++) { d.setVigor(0.02); d.step(1); } d.setVigor(1); });

const CHROME = ['.id', '#biome-badge', '#lab-btn', '.score', '[data-k=mute]', '.god-btn', '.pad-btn', '.more', '.rail-pill', '#scale-rail', '.cf-zoom', '.cf-panel', '#wildlife-event', '#wild-voice', '.hint', '[data-k=thL]', '[data-k=thR]', '.act', '.dsh', '.stk', '.bec', '.rest', '.toast', '.trick', '#scale-deck', '#god-bar', '#world-badge', '.xtoast', '.beacon.on'];
/** Everything on show is on screen and touches nothing else. */
async function tidy(p: Page, label: string, must: string[] = [], soft: string[] = []) {
  await frames(p, 3); await p.waitForTimeout(700); const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, boxes: qs.flatMap((q) => [...document.querySelectorAll(q)].map((e, i, all) => { const r = e.getBoundingClientRect(); return r.width && r.height && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? { q: all.length > 1 ? `${q}#${i}` : q, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }).filter((b) => !!b)) }), CHROME) as { w: number; h: number; boxes: { q: string; l: number; t: number; r: number; b: number }[] };
  const at = got.boxes.filter((b) => !soft.includes(b.q)); for (const q of must) expect(at.map((b) => b.q), label).toContain(q); const bad: string[] = [];
  at.forEach((a, i) => { if (a.l < -0.5 || a.t < -0.5 || a.r > got.w + 0.5 || a.b > got.h + 0.5) bad.push(`${a.q} off screen`); for (const b of at.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) bad.push(`${a.q} over ${b.q}`); }); expect(bad, label).toEqual([]);
}
/** Let what was just drawn reach the glass. */
const shown = async (p: Page) => { await frames(p, 3); await p.waitForTimeout(500); };
/** Mean and spread of brightness, so a black or blank picture fails. */
const look = async (p: Page, shot: Buffer) => p.evaluate(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = 160; c.height = 100; const x = c.getContext('2d')!; x.drawImage(i, 0, 0, 160, 100); const d = x.getImageData(0, 0, 160, 100).data; let m = 0, v = 0; const n = d.length / 4; for (let k = 0; k < d.length; k += 4) m += (d[k] + d[k + 1] + d[k + 2]) / 3 / n; for (let k = 0; k < d.length; k += 4) v += ((d[k] + d[k + 1] + d[k + 2]) / 3 - m) ** 2 / n; return { mean: m, dev: Math.sqrt(v) }; }, shot.toString('base64'));

test('a fresh world is untouched, and every checkpoint starts from it', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const w = await get(page, 'worldState'); expect(w).toMatchObject({ forged: { P: 0, Fe: 0, C: 0, Au: 0 }, moon: 0, hurricane: false, climate: 'temperate', rifts: 0, meteors: 0, flares: 0, supernovas: 0, cosmicRain: 0, rogueTides: false, effects: [] }); expect(w.swell).toBe(1); expect(w.speed).toBe(1);
  expect(await get(page, 'godMode')).toMatchObject({ on: false, invulnerable: false }); expect((await get(page, 'abyssal')).on).toBe(false); expect((await get(page, 'mutations')).every((m: Snap) => !m.earned && !m.active)).toBe(true); await expect(page.locator('#world-badge')).toBeHidden(); await expect(page.locator('#scale-deck')).toBeHidden();
  await api(page, 'seekCheckpoint', 'atom'); await api(page, 'forge', 'P', true); expect((await get(page, 'worldState')).forged.P).toBe(1); await api(page, 'seekCheckpoint', 'dolphin'); expect((await get(page, 'worldState')).forged.P).toBe(0);
});

test('atom: aim, pull, smash with hitstop, charge the forge, and forge by key and by click', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'atom'); await expect(page.locator('#scale-deck')).toBeVisible(); let f = await get(page, 'atomForge'); expect(f).toMatchObject({ charge: 0, smashes: 0 });
  await page.keyboard.press('e'); expect((await get(page, 'worldState')).forged.P, 'nothing is free').toBe(0);
  const a = (await get(page, 'atomForge')).electron; await step(page, 40, { x: 1 }); const b = (await get(page, 'atomForge')).electron; expect(Math.hypot(...a.map((v: number, i: number) => v - b[i])), 'the electron is steered').toBeGreaterThan(0.5);
  await page.keyboard.press('Space'); await step(page, 6); expect((await get(page, 'atomForge')).pull, 'magnetic pulse').toBeGreaterThan(0.1);
  await page.keyboard.press('f'); let stopped = false; for (let i = 0; i < 60 && !stopped; i++) { await step(page, 1); stopped = (await get(page, 'combat')).hitstop; } expect(stopped, 'a hit stops time').toBe(true); f = await get(page, 'atomForge'); expect(f.smashes).toBeGreaterThan(0); expect(f.charge).toBeGreaterThan(0); expect(f.sparks).toBeGreaterThan(20); expect(f.lastSmash.kinds.length).toBeGreaterThan(0); expect(await get(page, 'cameraShake')).toBeDefined();
  for (let i = 0; i < 24 && (await get(page, 'atomForge')).charge < 0.95; i++) { await api(page, 'smash'); await step(page, 24); } f = await get(page, 'atomForge'); expect(f.charge).toBeGreaterThanOrEqual(0.9);
  await page.keyboard.press('e'); let w = await get(page, 'worldState'); expect(w.forged.P).toBe(1); expect((await get(page, 'atomForge')).charge).toBeLessThan(f.charge); await expect(page.locator('#scale-deck')).toContainText('Neon night reef');
  await page.locator('#scale-deck [data-act=C]').click(); w = await get(page, 'worldState'); expect(w.forged.C).toBe(1); expect((await get(page, 'mutations')).find((m: Snap) => m.name === 'Quantum Bioluminescence')).toMatchObject({ earned: true, active: true });
});

test('atom to ocean: phosphorus lights the reef and lengthens sonar, iron opens vents that lift and recharge, carbon grows the hunters in every era', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const before: Record<string, number> = await get(page, 'apexSizes'); expect((await get(page, 'worldState')).sonar).toBe(1);
  await api(page, 'becomeForm', 'atom'); for (const e of ['P', 'Fe', 'C']) expect(await api(page, 'forge', e, true), e).toBe(true); await live(page, 'dolphin'); const w = await get(page, 'worldState'); expect(w.fx).toMatchObject({ bio: 1, vents: 1, apex: 1 }); expect(w.sonar).toBeGreaterThan(1.3); expect(w.effects.map((e: Snap) => e.label)).toEqual(expect.arrayContaining(['Neon night reef', 'Seafloor vents', 'Giant apex']));
  const after: Record<string, number> = await get(page, 'apexSizes'); for (const k of ['shark', 'orca']) expect(after[k], k).toBeGreaterThan(before[k] * 1.08); expect(after.fish, 'prey stays its own size').toBeCloseTo(before.fish, 3);
  const v = await get(page, 'vents'); expect(v.places.length).toBeGreaterThan(2); const [x, y, z] = v.places[0]; await api(page, 'moveTo', x, y + 4, z); const y0 = (await get(page, 'position'))[1]; await step(page, 45); expect((await get(page, 'vents')).warmth, 'in the plume').toBeGreaterThan(0.2); expect((await get(page, 'position'))[1], 'thermal lift').toBeGreaterThan(y0 + 0.4);
  for (const [form, kind] of [['lion', 'lion'], ['velociraptor', 'trex']]) { await live(page, form, 10); expect((await get(page, 'apexSizes'))[kind], `${kind} grows too`).toBeGreaterThan(kind === 'trex' ? 12.5 : 2.6); }
});

test('planet: the moon, storm, meteor, plates and climate all reach the worlds below', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); const wave = async () => { let m = 0; for (let i = 0; i < 14; i++) { await step(page, 12); m = Math.max(m, Math.abs(await get(page, 'waveHeight'))); } return m; }; const calm = await wave();
  await api(page, 'becomeForm', 'planet'); await step(page, 5); const far = (await get(page, 'planetForge')).moonDistance; await page.keyboard.down('q'); await step(page, 90); await page.keyboard.up('q'); let w = await get(page, 'worldState'); expect(w.moon, 'Q hauls the Moon in').toBeGreaterThan(0.4); await api(page, 'setMoon', 1); await step(page, 200); expect((await get(page, 'planetForge')).moonDistance).toBeLessThan(far - 0.4); w = await get(page, 'worldState'); expect(w.rogueTides).toBe(true); expect(w.swell).toBeGreaterThan(1.8); expect((await get(page, 'mutations')).find((m: Snap) => m.name === 'Tidal Lock').earned).toBe(true);
  await page.locator('#scale-deck [data-act=storm]').click(); await page.locator('#scale-deck [data-act=meteor]').click(); expect((await get(page, 'planetForge')).falling).toBe(true); await step(page, 130); await page.locator('#scale-deck [data-act=crack]').click(); await page.locator('#scale-deck [data-act=ice]').click(); w = await get(page, 'worldState'); expect(w).toMatchObject({ hurricane: true, meteors: 1, rifts: 1, climate: 'ice' });
  await live(page, 'dolphin'); w = await get(page, 'worldState'); for (const k of ['moon', 'storm', 'ember', 'quake', 'ice', 'vents']) expect(w.fx[k], k).toBeGreaterThan(0.4); expect(await wave(), 'monster tides').toBeGreaterThan(calm * 1.7); await expect(page.locator('#world-badge')).toBeVisible(); await expect(page.locator('#world-badge')).toContainText('Rogue tides'); await expect(page.locator('#world-badge')).toContainText('Ice age');
  await api(page, 'becomeForm', 'planet'); await api(page, 'cast', 'tropic'); w = await get(page, 'worldState'); expect(w.climate, 'one climate at a time').toBe('tropical'); await api(page, 'cast', 'tropic'); expect((await get(page, 'worldState')).climate).toBe('temperate');
});

test('climate changes the picture in the ocean, the savanna and the cretaceous', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); const mean = async (f: string) => { await live(page, f, 6); const s = await page.locator('#view').screenshot(); return page.evaluate(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = 80; c.height = 50; const x = c.getContext('2d')!; x.drawImage(i, 0, 0, 80, 50); const d = x.getImageData(0, 0, 80, 50).data, o = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) for (let j = 0; j < 3; j++) o[j] += d[k + j] / 4000; return o; }, s.toString('base64')); };
  for (const f of ['bird', 'lion', 'trex']) { await api(page, 'seekCheckpoint', 'planet'); const plain = await mean(f); await api(page, 'becomeForm', 'planet'); await api(page, 'cast', 'ice'); const ice = await mean(f); expect(ice.reduce((s, v, i) => s + Math.abs(v - plain[i]), 0), `${f} under ice`).toBeGreaterThan(18); expect(ice[2] - ice[0], `${f} is colder`).toBeGreaterThan(plain[2] - plain[0]); }
});

test('star: slingshot, a flare that supercharges the living, and a supernova whose gold falls into the atom and closes the loop', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'star'); await step(page, 30); expect((await get(page, 'starForge')).worlds).toBeGreaterThanOrEqual(4); await page.locator('#scale-deck [data-act=sling]').click(); await step(page, 30); let s = await get(page, 'starForge'); expect(s.slings).toBeGreaterThanOrEqual(1); expect(s.record).toBeGreaterThan(0.3); expect(s.pressure).toBeGreaterThan(0); expect(s.depth).toBeGreaterThan(0);
  await page.keyboard.press('Space'); await step(page, 200); let w = await get(page, 'worldState'); expect(w.flares).toBeGreaterThanOrEqual(1); expect(w.charged).toBe(true); expect(await get(page, 'aurora')).toBeGreaterThan(0.5); expect(w.speed).toBeGreaterThan(1); expect(w.recharge).toBeGreaterThan(1.2); expect(w.sonar).toBeGreaterThan(1.2);
  for (let i = 0; i < 4 && !(await get(page, 'starForge')).supernova; i++) { await api(page, 'cast', 'nova'); await step(page, 12); } s = await get(page, 'starForge'); expect(s.supernova).toBe(true); expect(s.sparks).toBeGreaterThan(300); w = await get(page, 'worldState'); expect(w.supernovas).toBe(1); expect(w.cosmicRain).toBeGreaterThan(5); expect((await get(page, 'combat')).freezes, 'the picture stops').toBeGreaterThan(0); expect((await get(page, 'mutations')).find((m: Snap) => m.name === 'Supernova Heart').earned).toBe(true);
  await api(page, 'becomeForm', 'atom'); await step(page, 200); expect((await get(page, 'atomForge')).falling, 'gold is falling here').toBeGreaterThan(0); for (let i = 0; i < 40 && (await get(page, 'worldState')).gold < 3; i++) { await api(page, 'smash'); await step(page, 26, { act: false }); } expect((await get(page, 'worldState')).gold).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < 30 && (await get(page, 'atomForge')).charge < 0.7; i++) { await api(page, 'smash'); await step(page, 24); } expect(await api(page, 'forge', 'Au')).toBe(true); expect((await get(page, 'worldState')).forged.Au).toBe(1); await live(page, 'dolphin'); await expect(page.locator('#world-badge')).toContainText('Cosmic relic');
});

test('combat: a visible wind-up, a perfect dodge that stops time, a counter, and an instant possession', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); const t = await windUp(page, 0.88); expect(t.kind).toBe('shark'); expect((await get(page, 'combat')).telegraphs).toBe(1); expect((await get(page, 'hydrophone')).recent.length).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Shift'); let c = await get(page, 'combat'); expect(c.dodges).toBe(1); expect(c.hitstop).toBe(true); expect(c.opening.kind).toBe('shark'); expect(c.invulnerable).toBe(true); await expect(page.locator('.trick')).toContainText('Perfect dodge'); expect(await get(page, 'cameraShake')).toBeGreaterThan(0.3); const at = await get(page, 'position'); await step(page, 3); const held = await get(page, 'position'); expect(Math.hypot(...at.map((v: number, i: number) => v - held[i])), 'time stands still').toBeLessThan(0.12);
  await step(page, 20); expect((await get(page, 'hitsTaken'))).toBe(0); await page.mouse.click(560, 300); c = await get(page, 'combat'); expect(c.counters).toBe(1); expect(c.opening).toBeNull(); await expect(page.locator('.trick')).toContainText('Counter-strike');
  await frozen(page, 'dolphin'); await windUp(page, 0.88); expect(await api(page, 'dodge')).toBe(true); await step(page, 12); await page.keyboard.press('p'); for (let i = 0; i < 12 && (await get(page, 'transitioning')); i++) await step(page, 60); expect(await get(page, 'form'), 'P takes the body that missed').toBe('shark');
  await frozen(page, 'dolphin'); await windUp(page, 0.1); expect(await api(page, 'dodge'), 'too early is only a dodge').toBe(false); expect((await get(page, 'combat')).dodges).toBe(0);
});

test('combat: every era has a hunter that winds up', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); for (const [form, kind] of [['lion', 'hyena'], ['velociraptor', 'trex'], ['mosasaurus', 'mosasaurus']]) { await live(page, form, 20); expect((await windUp(page, 0.3)).kind, form).toBe(kind); }
});

test('echo bond: a defeat makes a named nemesis, the whistle brings the pod, and winning takes the mark back', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); await lose(page);
  let b = await get(page, 'echoBond'); expect(b.nemesis).toMatchObject({ name: 'Scarfin', kind: 'shark', world: 'ocean', hits: 0 }); await expect(page.locator('.trick')).toContainText('Scarfin'); await api(page, 'setVigor', 1);
  await page.keyboard.down('c'); await page.waitForFunction(() => (window as any).__echotide.echoBond.rallies > 0, null, { timeout: 30_000 }); await page.keyboard.up('c'); b = await get(page, 'echoBond'); expect(b.rallies).toBe(1); expect(b.allies).toBeGreaterThan(0); expect(b.bonded).toBeGreaterThan(0); await expect(page.locator('#country-picker, .world').first()).not.toHaveClass(/\bon\b/); // holding C calls; it does not open Travel
  await step(page, 30); expect((await get(page, 'wildlife')).filter((k: Snap) => k.form === 'dolphin' && !k.player && k.foe === 'shark').length, 'the pod goes for it').toBeGreaterThan(0);
  for (let i = 0; i < 8 && (await get(page, 'echoBond')).nemesis; i++) { await page.evaluate(() => { const d = (window as any).__echotide; d.setVigor(1); d.step(90); }); if ((await threat(page, 0.88)) && (await api(page, 'dodge'))) { await step(page, 14); expect(await api(page, 'counter')).toBe(true); } } // dodge it, hit it, three times over
  b = await get(page, 'echoBond'); expect(b.nemesis).toBeNull(); expect(b.reclaimed).toBe(1); expect((await get(page, 'mutations')).find((m: Snap) => m.name === 'Apex Pack').earned).toBe(true);
});

test('abyssal mode: darkness, and pings that draw the world in light', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); const lit = await look(page, await page.locator('#view').screenshot()); await page.keyboard.press('b'); await api(page, 'settleWorld'); await step(page, 420); /* turning it on sends one ping; let that fade */ await shown(page); let a = await get(page, 'abyssal'); expect(a).toMatchObject({ on: true, darkness: 1 }); const dark = await look(page, await page.locator('#view').screenshot()); expect(dark.mean).toBeLessThan(lit.mean * 0.3);
  await page.keyboard.press('Space'); await step(page, 30); a = await get(page, 'abyssal'); expect(a.pings).toBeGreaterThan(0); expect(a.radius).toBeGreaterThan(3); await shown(page); const ping = await look(page, await page.locator('#view').screenshot()); expect(ping.mean, 'the ping shows the reef').toBeGreaterThan(dark.mean + 6); const n = a.pings; await page.keyboard.press('f'); await step(page, 10); expect((await get(page, 'abyssal')).pings, 'F pings too').toBeGreaterThanOrEqual(n);
  for (const f of ['lion', 'trex']) { await live(page, f, 10); await api(page, 'useAbility'); await step(page, 20); expect((await get(page, 'abyssal')).pings, f).toBeGreaterThan(n); } await page.keyboard.press('b'); expect((await get(page, 'abyssal')).on).toBe(false);
});

test('god mode: one key frees every mutation, and the bar does everything', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); await page.keyboard.press('`'); expect((await get(page, 'godMode')).on).toBe(true); expect((await get(page, 'mutations')).every((m: Snap) => m.active)).toBe(true); await expect(page.locator('#god-bar')).toBeVisible(); await expect(page.locator('#god-bar button')).toHaveCount(10);
  const hit = (id: string) => page.locator(`#god-bar [data-act=${id}]`).click(); await hit('apex'); expect((await get(page, 'wildlife')).some((k: Snap) => k.form === 'shark' && k.foe === 'dolphin')).toBe(true); await hit('meteor'); await hit('flare'); await hit('nova'); await hit('tides'); await hit('ice'); let w = await get(page, 'worldState'); expect(w).toMatchObject({ rogueTides: true, climate: 'ice', supernovas: 1 }); expect(w.meteors).toBeGreaterThanOrEqual(1); expect(w.flares).toBeGreaterThanOrEqual(1);
  await hit('tropic'); expect((await get(page, 'worldState')).climate).toBe('tropical'); await hit('abyss'); expect((await get(page, 'abyssal')).on).toBe(true); await hit('abyss'); await hit('turbo'); expect(await get(page, 'godMode')).toMatchObject({ turbo: true, invulnerable: true }); expect((await get(page, 'worldState')).speed).toBeGreaterThan(1.3); await api(page, 'setVigor', 1); await step(page, 400); expect(await get(page, 'hitsTaken'), 'nothing can hurt you').toBe(0);
  await page.keyboard.press('.'); const c = (await get(page, 'godMode')).cursor; await page.keyboard.press('.'); expect((await get(page, 'godMode')).cursor).not.toBe(c); await hit('exit'); expect((await get(page, 'godMode')).on).toBe(false); await expect(page.locator('#god-bar')).toBeHidden(); expect((await get(page, 'mutations')).some((m: Snap) => m.active && !m.earned)).toBe(false);
});

test('the HUD stays clear at every size: deck, God bar and world badge', async ({ page }) => {
  for (const v of [DESK, LAPTOP, PHONE, WIDE, SMALL]) {
    const n = `${v.width}x${v.height}`; await page.setViewportSize(v); await frozen(page, 'atom'); await tidy(page, `${n} atom`, ['#scale-deck']); await api(page, 'seekCheckpoint', 'planet'); await api(page, 'setMoon', 1); await api(page, 'cast', 'storm'); await step(page, 4); await tidy(page, `${n} planet`, ['#scale-deck']); await api(page, 'setGod', true); await step(page, 2); await tidy(page, `${n} planet, god`, ['#scale-deck', '#god-bar']); await api(page, 'setGod', false);
    await live(page, 'dolphin', 4); await page.waitForTimeout(2400); await tidy(page, `${n} badge`, ['#world-badge']); await api(page, 'setGod', true); await step(page, 2); await tidy(page, `${n} badge, god`, ['#world-badge', '#god-bar']);
  }
});

// ------------------------------------------------------------------ sound
/** Share of a sound's energy between two frequencies, by plain DFT over a slice from the loudest part. */
function band(d: Float32Array, sr: number, lo: number, hi: number, of: [number, number] = [20, 14000]) {
  const N = 8192; let best = 0, at = 0; for (let s = 0; s + N < d.length; s += N / 4) { let e = 0; for (let i = 0; i < N; i++) e += d[s + i] ** 2; if (e > best) { best = e; at = s; } } const re = (f: number) => { let a = 0, b = 0; for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N), p = (2 * Math.PI * f * i) / sr; a += (d[at + i] ?? 0) * w * Math.cos(p); b += (d[at + i] ?? 0) * w * Math.sin(p); } return a * a + b * b; };
  let all = 0, some = 0; for (let f = of[0]; f < of[1]; f += f < 600 ? 4 : 40) { const e = re(f) * (f < 600 ? 4 : 40); all += e; if (f >= lo && f <= hi) some += e; } return some / all;
}
test('voices are built like throats: every source is sound, and each sits where that animal does', () => {
  const sr = 32000, names = Object.keys(VOICES) as VoiceName[]; expect(names.length).toBeGreaterThanOrEqual(16);
  for (const n of names) for (const part of VOICES[n](1)) { const d = part.make(sr); let m = 0; for (const v of d) { if (!Number.isFinite(v)) throw new Error(`${n} is not finite`); m = Math.max(m, Math.abs(v)); } expect(m, n).toBeGreaterThan(0.5); expect(m, n).toBeLessThanOrEqual(1); expect(part.t.gain, n).toBeGreaterThan(0); expect(part.t.formants.length + (part.t.body ? 1 : 0), `${n} has a throat`).toBeGreaterThan(0); }
  const src = (n: VoiceName, i = 0) => VOICES[n](1)[i].make(sr); expect(band(src('lion'), sr, 40, 420), 'a lion lives low').toBeGreaterThan(0.45); expect(band(src('trex', 1), sr, 25, 160), 'T-Rex sub-bass').toBeGreaterThan(0.8); expect(band(src('whale'), sr, 40, 700), 'whale song').toBeGreaterThan(0.8); expect(band(src('whistle'), sr, 3000, 14000), 'dolphin whistle').toBeGreaterThan(0.8); expect(band(src('clicks'), sr, 4000, 14000), 'dolphin clicks').toBeGreaterThan(0.5); expect(VOICES.lion(1).length, 'a roar, then grunts').toBeGreaterThan(4); expect(VOICES.lion(1)[0].t.formants.length).toBeGreaterThanOrEqual(2);
});

test('the hydrophone: muffled and resonant under water, open in the air, and every animal can be heard', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await page.mouse.click(320, 120); await expect.poll(async () => (await get(page, 'hydrophone')).context).toBe('running'); await expect.poll(async () => (await get(page, 'hydrophone')).immersion).toBe(1); const under = await get(page, 'hydrophone'); expect(under.submerged).toBe(true); expect(under.cutoff).toBeLessThan(4000); expect(under.resonance).toBeGreaterThan(5);
  for (const [f, air] of [['bird', true], ['dolphin', false], ['lion', true], ['mosasaurus', false], ['trex', true]] as const) { await api(page, 'becomeForm', f); await expect.poll(async () => (await get(page, 'hydrophone')).immersion, { message: f, timeout: 30_000 }).toBe(air ? 0 : 1); const h = await get(page, 'hydrophone'); if (air) { expect(h.cutoff).toBeGreaterThan(15000); expect(h.resonance).toBe(0); } else expect(h.cutoff).toBeLessThan(4000); }
  for (const v of under.catalogue) { expect(await api(page, 'voice', v), v).toBe(v); expect((await get(page, 'hydrophone')).recent.slice(-4), 'the wild may speak in between').toContain(v); } expect(await api(page, 'voice', 'unicorn')).toBeNull();
  for (const [f, v] of [['whale', 'whale'], ['orca', 'orca'], ['lion', 'lion'], ['trex', 'trex'], ['dolphin', 'dolphin']]) { await live(page, f, 5); await api(page, 'useAbility'); expect((await get(page, 'hydrophone')).recent, `${f} speaks`).toContain(v); }
});

// ------------------------------------------------------------------ controller
test('xbox: forge, terraform and slingshot from the pad, each with its own rumble', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'atom'); await plug(page); await press(page, X); for (let i = 0; i < 20 && !(await get(page, 'atomForge')).smashes; i++) await step(page, 3); expect((await get(page, 'atomForge')).smashes, 'X smashes').toBeGreaterThan(0); expect((await feels(page)).some((f) => f === 'smash' || f === 'forge')).toBe(true); const n = (await get(page, 'atomForge')).smashes; await step(page, 20); await set(page, RT, 1); await step(page, 40); await set(page, RT, 0); expect((await get(page, 'atomForge')).smashes, 'RT smashes').toBeGreaterThan(n); await press(page, A); await step(page, 4); expect((await get(page, 'atomForge')).pull, 'A pulls').toBeGreaterThan(0);
  const sel = (await get(page, 'atomForge')).selected; await press(page, R3); expect((await get(page, 'atomForge')).selected, 'R3 chooses').not.toBe(sel); for (let i = 0; i < 24 && (await get(page, 'atomForge')).charge < 0.9; i++) { await api(page, 'smash'); await step(page, 24); } await press(page, Y); expect(Object.values((await get(page, 'worldState')).forged).reduce((a: number, b: any) => a + b, 0), 'Y forges').toBe(1); expect(await feels(page)).toContain('forge'); await expect(page.locator('#scale-deck .xb').first()).toBeVisible();
  await api(page, 'seekCheckpoint', 'planet'); await set(page, RT, 1); await step(page, 60); await set(page, RT, 0); const rt = (await get(page, 'worldState')).moon; await set(page, LT, 1); await step(page, 60); await set(page, LT, 0); const lt = (await get(page, 'worldState')).moon; expect(Math.abs(rt - lt), 'the triggers haul the Moon both ways').toBeGreaterThan(0.2); await page.waitForTimeout(700); await press(page, X); expect((await get(page, 'worldState')).effects.length + (await get(page, 'worldState')).moon, 'X uses the chosen power').toBeGreaterThan(0);
  await api(page, 'seekCheckpoint', 'star'); await press(page, X); await step(page, 220); expect((await get(page, 'worldState')).flares + (await get(page, 'starForge')).slings).toBeGreaterThan(0);
});

test('xbox: B dodges, X counters, LT held whistles, L3 opens God mode and the D-pad works the bar', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page, 'dolphin'); await plug(page); await press(page, R3); await api(page, 'spawnApex'); await page.waitForTimeout(1200); /* its arrival is felt first, on the real clock */ expect(await threat(page, 0.88)).not.toBeNull(); expect(await feels(page), 'you feel it coming').toContain('telegraph'); await press(page, B); expect((await get(page, 'combat')).dodges).toBe(1); expect(await feels(page)).toContain('dodge'); await step(page, 20); await page.waitForTimeout(500); await press(page, X); expect((await get(page, 'combat')).counters).toBe(1); expect(await feels(page)).toContain('counter');
  await set(page, LT, 1); await page.waitForFunction(() => (window as any).__echotide.echoBond.rallies > 0, null, { timeout: 30_000 }); await set(page, LT, 0); expect((await get(page, 'echoBond')).allies).toBeGreaterThan(0);
  await press(page, L3); expect((await get(page, 'godMode')).on).toBe(true); const c = (await get(page, 'godMode')).cursor; await press(page, RIGHT); expect((await get(page, 'godMode')).cursor).not.toBe(c); await press(page, LEFT); expect((await get(page, 'godMode')).cursor).toBe(c); for (let i = 0; i < 12 && (await get(page, 'godMode')).cursor !== 'ice'; i++) await press(page, RIGHT); await press(page, L3); expect((await get(page, 'worldState')).climate, 'L3 fires it').toBe('ice');
});

test('xbox: Y takes the body that missed', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'dolphin'); await plug(page); await windUp(page, 0.88); await press(page, B); await step(page, 14); await press(page, Y); for (let i = 0; i < 12 && (await get(page, 'transitioning')); i++) await step(page, 60); expect(await get(page, 'form')).toBe('shark');
});

// ------------------------------------------------------------------ pictures
test.describe('screenshots', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));
  const take = async (p: Page, name: string, must: string[], soft: string[] = []) => { await tidy(p, name, must, soft); const px = await look(p, await p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 200_000 })); expect(px.dev, name).toBeGreaterThan(14); expect(px.mean, name).toBeGreaterThan(9); };
  test('atom-quantum-forge', async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, 'star', 'high'); await api(page, 'cast', 'flare'); for (let i = 0; i < 4 && !(await get(page, 'worldState')).supernovas; i++) { await api(page, 'cast', 'nova'); await step(page, 12); } await step(page, 60); await api(page, 'becomeForm', 'atom'); await api(page, 'forge', 'P', true); await api(page, 'forge', 'Fe', true); await step(page, 170); await api(page, 'smash'); let n = (await get(page, 'atomForge')).smashes; for (let i = 0; i < 60 && (await get(page, 'atomForge')).smashes === n; i++) await step(page, 1); await step(page, 9); await take(page, 'atom-quantum-forge', ['#scale-deck']);
  });
  test('planet-god-mode', async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, 'planet', 'high'); await api(page, 'setGod', true); await api(page, 'setMoon', 1); await api(page, 'cast', 'storm'); await api(page, 'cast', 'crack'); await step(page, 150); await api(page, 'settleWorld'); await api(page, 'cast', 'meteor'); await step(page, 128); await take(page, 'planet-god-mode', ['#scale-deck', '#god-bar']);
  });
  test('star-supernova', async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, 'star', 'high'); await step(page, 40); await api(page, 'cast', 'sling'); await step(page, 40); for (let i = 0; i < 4 && !(await get(page, 'starForge')).supernova; i++) { await api(page, 'cast', 'nova'); await step(page, 12); } await step(page, 92); await take(page, 'star-supernova', ['#scale-deck']);
  });
  test('abyssal-sonar-mode', async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, 'atom', 'high'); await api(page, 'forge', 'Fe', true); await api(page, 'becomeForm', 'dolphin'); await api(page, 'setAbyss', true); await api(page, 'settleWorld'); await step(page, 40); await api(page, 'useAbility'); await step(page, 42); await take(page, 'abyssal-sonar-mode', ['#world-badge']);
  });
  test('echo-bond-combat', async ({ page }) => {
    await page.setViewportSize(DESK); await frozen(page, 'dolphin', 'high'); await lose(page);
    // A real wind-up, dodge and rally; only where everyone stands has been arranged, so all of them are in the picture.
    const dodged = await page.evaluate(() => { const d = (window as any).__echotide, n = d.echoBond.nemesis.id; let set = false; for (let i = 0; i < 1500; i++) { d.step(1); const t = d.combat.threat; if (!t || t.phase !== 'coil') continue; if (!set && t.progress > 0.45) { set = true; d.moveTo(0, -5, 8, 0); d.moveTo(3.1, -4.9, 3.6, Math.PI, n); d.wildlife.filter((w: any) => w.form === 'dolphin' && !w.player).slice(0, 2).forEach((w: any, k: number) => d.moveTo(k ? 5.6 : -4, -3.4 - k * 0.5, 5 - k * 3, 0, w.id)); d.whistle(); } if (set && t.progress >= 0.83) return d.dodge(); } return null; });
    expect(dodged).toBe(true); expect(await get(page, 'echoBond')).toMatchObject({ nemesis: { name: 'Scarfin' } }); await step(page, 5); await page.waitForTimeout(2600); await take(page, 'echo-bond-combat', ['.trick']);
  });
});
