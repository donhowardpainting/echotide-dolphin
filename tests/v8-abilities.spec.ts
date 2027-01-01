import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_V8 ?? '/workspace/opus-games-wave2/shots/echotide-v8';
const DESK = { width: 1440, height: 900 }, LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 640, height: 400 };
const X = 2, Y = 3, LB = 4, RB = 5, LT = 6;
const OCEAN = ['dolphin', 'whale', 'crab', 'manta', 'turtle', 'fish', 'orca', 'shark', 'bird', 'butterfly', 'dragonfly', 'octopus', 'squid', 'giant-squid'], SAVANNA = ['lion', 'bat'], CRETACEOUS = ['trex', 'velociraptor', 'pteranodon', 'mosasaurus'];

/** A standard-mapping Xbox controller, plugged in when asked. */
const fake = (p: Page) => p.addInitScript(() => {
  const w = window as any, pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { type: 'dual-rumble', playEffect: () => Promise.resolve('complete') } };
  let on = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [on ? pad : null, null, null, null] }); w.__PAD__ = pad; w.__plug = () => { on = true; const e = new Event('gamepadconnected') as any; e.gamepad = pad; w.dispatchEvent(e); };
});
let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); await fake(page); });
test.afterEach(() => expect(errors).toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__GAME_DEBUG__.snapshot()) as Promise<Snap>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__GAME_DEBUG__[f as string](...(a as unknown[])), [f, a] as const);
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const frozen = async (p: Page, cp = 'dolphin', q = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=${cp}`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const frames = async (p: Page, n = 2) => { const f = (await snap(p)).frame; await p.waitForFunction((k) => (window as any).__GAME_DEBUG__.frame >= k, f + n, { timeout: 60_000 }); };
const set = async (p: Page, b: number, v: number) => { await p.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0.05, touched: v > 0, value: v }; }, [b, v]); await frames(p); };
const press = async (p: Page, b: number) => { await set(p, b, 1); await set(p, b, 0); };
const settle = async (p: Page) => { for (let i = 0; i < 12; i++) { await step(p, 60); if (!(await snap(p)).transitioning) return; } throw new Error('transition never finished'); };
const bar = (p: Page) => p.evaluate(() => ({ names: [...document.querySelectorAll('.kit-slot b')].map((e) => e.textContent), icons: [...document.querySelectorAll('.kit-art')].map((e) => e.innerHTML.length), passive: document.querySelector('.kit-pass b')!.textContent, rank: document.querySelector('.kit-rank b')!.textContent, keys: [...document.querySelectorAll<HTMLElement>('.kit-slot kbd')].map((e) => e.dataset.xb ?? e.textContent) }));

/** What is on screen must be inside it and touch nothing else. */
const CHROME = ['.id', '#biome-badge', '#lab-btn', '.score', '[data-k=mute]', '.god-btn', '.pad-btn', '.more', '.rail-pill', '#scale-rail', '.cf-zoom', '.cf-panel', '#wildlife-event', '#wild-voice', '.hint', '.thint span:first-child', '.thint span:last-child', '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.act', '.dsh', '.stk', '.bec', '.rest', '.toast', '.trick', '#field-guide', '.world', '.book', '.xtoast'];
async function tidy(p: Page, must: string[] = []) {
  const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width && r.height && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }), CHROME);
  expect(got.over).toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q);
  got.boxes.forEach((a, i) => { expect(a.l, a.q).toBeGreaterThanOrEqual(0); expect(a.t, a.q).toBeGreaterThanOrEqual(0); expect(a.r, a.q).toBeLessThanOrEqual(got.w); expect(a.b, a.q).toBeLessThanOrEqual(got.h); for (const b of got.boxes.slice(i + 1)) expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `${a.q} ${JSON.stringify(a)} overlaps ${b.q} ${JSON.stringify(b)} at ${got.w}x${got.h}`).toBe(false); });
  // Nothing in the bar is cut off, and no name spills out of its button.
  expect(await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.kit-slot')].filter((b) => b.offsetWidth).flatMap((b) => { const o = b.getBoundingClientRect(); return [...b.querySelectorAll<HTMLElement>('b, kbd, .kit-ring')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > o.right + 0.5 || r.bottom > o.bottom + 0.5 || r.top < o.top - 0.5 || (e.tagName === 'B' && e.scrollWidth > e.clientWidth + 1)); }).map((e) => `${b.textContent}: ${e.tagName}`); }))).toEqual([]);
}
const BAR = ['.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]'];

test('every animal in every era has a bar of three named abilities and a passive of its own', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const seen = new Set<string>(), passives = new Set<string>();
  for (const f of [...OCEAN, ...SAVANNA, ...CRETACEOUS]) {
    await api(page, 'becomeForm', f); await frames(page); const s = await snap(page), b = await bar(page); expect(s.form).toBe(f); await expect(page.locator('.kit-slot')).toHaveCount(3); expect(b.names, f).toEqual(s.kit.slots); expect(b.names[0], f).toBe(s.ability); expect(b.passive, f).toBe(s.kit.passive.name); for (const n of b.icons) expect(n).toBeGreaterThan(60); expect(b.keys).toEqual(['Space', 'Q', 'R']);
    for (const n of b.names.slice(1)) { expect(seen.has(n!), `${n} belongs to one animal`).toBe(false); seen.add(n!); } passives.add(b.passive!); await tidy(page, BAR);
  }
  expect(seen.size).toBe(40); expect(passives.size).toBe(20);
  expect(await api(page, 'becomeForm', 'planet')).not.toBeNull(); await frames(page); await expect(page.locator('.kit')).toBeHidden(); expect((await snap(page)).kit.slots).toBeNull();
});

test('keyboard: Space, Q and R each go off once, cool down, do something, chain, and teach', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page);
  for (const f of ['dolphin', 'lion', 'trex']) {
    await api(page, 'becomeForm', f); await frames(page); const xp = (await snap(page)).mastery.xp, uses = (await snap(page)).kit.uses; let was = xp;
    for (const [i, k] of ['Space', 'q', 'r'].entries()) {
      await page.keyboard.press(k); await frames(page); const s = await snap(page); expect(s.kit.uses[i], `${f} ${k}`).toBe(uses[i] + 1); expect(s.kit.cooldowns[i], `${f} ${k} cools`).toBeGreaterThan(0.2); expect(s.kit.last).toMatchObject({ form: f, slot: i, name: s.kit.slots[i] }); expect(s.mastery.xp, `${f} ${k} teaches`).toBeGreaterThan(was); was = s.mastery.xp; await expect(page.locator(`.kit-slot[data-slot="${i + 1}"]`)).toHaveClass(/cooling/);
      await page.keyboard.press(k); await frames(page); expect((await snap(page)).kit.uses[i], 'not again until it is back').toBe(uses[i] + 1);
    }
    expect((await snap(page)).kit.chain).toBe(3); expect((await snap(page)).form).toBe(f); const c = (await snap(page)).kit.cooldowns[1]; await step(page, 60); expect((await snap(page)).kit.cooldowns[1]).toBeLessThan(c - 0.8);
  }
  await step(page, 900); const n = (await snap(page)).kit.uses[1]; await frames(page); await expect(page.locator('.kit-slot.cooling')).toHaveCount(0); await page.locator('.kit-slot[data-slot="2"]').click(); expect((await snap(page)).kit.uses[1], 'a click works too').toBe(n + 1);
});

test('Xbox: X, Y and RB are the three abilities, in every era, and each has its own rumble', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.evaluate(() => (window as any).__plug()); await frames(page);
  for (const f of ['octopus', 'lion', 'trex']) {
    await api(page, 'becomeForm', f); await api(page, 'step', 5); const a = await snap(page);
    if (f !== 'octopus') { await api(page, 'useAbility'); } else await press(page, X); // on land X bites when there is prey in reach, so ask for the roar itself
    await press(page, Y); await press(page, RB); const b = await snap(page); expect(b.form, 'Y no longer changes body by itself').toBe(f); for (const i of [0, 1, 2]) expect(b.kit.uses[i], `${f} slot ${i + 1}`).toBe(a.kit.uses[i] + 1); expect(b.kit.cooldowns[1]).toBeGreaterThan(3); expect(b.kit.cooldowns[2]).toBeGreaterThan(3); expect(b.mastery.xp).toBeGreaterThan(a.mastery.xp); expect((await bar(page)).keys).toEqual(['X', 'Y', 'RB']); await page.waitForTimeout(700);
  }
  const feels = (await snap(page)).gamepad.rumbles.map((r: any) => r.feel); for (const k of ['veil', 'rush']) expect(feels).toContain(k); await expect(page.locator('.kit-slot kbd.xb')).toHaveCount(3);
});

test('what is moved off Q, R, Y and RB is still in reach: N, Page Down, Backspace, and LB held', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'moveTo', 1.5, -8, 17, 0); const y = (await snap(page)).position[1];
  await page.keyboard.down('n'); await step(page, 60); await page.keyboard.up('n'); const y1 = (await snap(page)).position[1]; expect(y1, 'N dives').toBeLessThan(y - 0.6); await api(page, 'moveTo', 1.5, -5, 17, 0); await page.keyboard.down('PageDown'); await step(page, 60); await page.keyboard.up('PageDown'); expect((await snap(page)).position[1], 'and Page Down').toBeLessThan(-5.6);
  await api(page, 'becomeForm', 'lion'); await page.keyboard.press('n'); await step(page, 40); expect((await snap(page)).stalking).toBe(true);
  await page.evaluate(() => (window as any).__plug()); await frozen(page); await page.evaluate(() => (window as any).__plug()); await frames(page); const t = (await snap(page)).nearbyTarget; expect(t).toBeTruthy(); await set(page, LB, 1); await press(page, Y); await set(page, LB, 0); await settle(page); expect((await snap(page)).form).toBe(t);
  const { forms } = (await snap(page)).rail, i = forms.indexOf(t); if (forms[i + 1]) { await set(page, LB, 1); await press(page, RB); await set(page, LB, 0); await settle(page); expect((await snap(page)).form).toBe(forms[i + 1]); }
  await page.keyboard.press('Backspace'); await frames(page); expect((await snap(page)).form).toBe('dolphin'); expect((await snap(page)).kit.uses).toEqual([0, 0, 0]);
});

test('the effects are real: stuns hold, shields hold, camouflage hides', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page);
  // A shark close by covers far less water once it is stunned.
  const swum = async (use: boolean) => { await frozen(page); await step(page, 30); const s = await snap(page), id = (s.wildlife as any[]).find((w) => w.form === 'shark').id, [x, y, z] = s.position, at = async () => ((await snap(page)).wildlife as any[]).find((w) => w.id === id).position as number[]; await api(page, 'moveTo', x + 6, y, z - 4, 0, id); if (use) { expect(await api(page, 'useSlot', 2)).toBe(true); expect((await snap(page)).kit.last.hits).toBeGreaterThan(0); expect((await snap(page)).kit.held).toBeGreaterThan(0); } await step(page, 40); const a = await at(); await step(page, 50); const b = await at(); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  const free = await swum(false), stunned = await swum(true); expect(stunned, `stunned, against ${free.toFixed(2)} m free`).toBeLessThan(free * 0.5);
  await api(page, 'becomeForm', 'octopus'); await api(page, 'useSlot', 2); await step(page, 90); let s = await snap(page); expect(s.kit.veiled).toBe(true); expect(s.kit.camouflage).toBeGreaterThan(0.9); await step(page, 480); s = await snap(page); expect(s.kit.veiled).toBe(false); expect(s.kit.camouflage).toBeLessThan(0.1);
  const ink = s.ink; await api(page, 'useSlot', 3); await step(page, 5); s = await snap(page); expect(s.ink).toBeGreaterThan(ink + 5); expect(s.dashing).toBe(true);
  await api(page, 'becomeForm', 'turtle'); await api(page, 'useSlot', 2); expect((await snap(page)).kit.shielded).toBe(true);
  await api(page, 'becomeForm', 'shark'); await api(page, 'useSlot', 2); await step(page, 5); s = await snap(page); expect(s.kit.revealed).toBeGreaterThan(3); expect(s.kit.last.hits).toBe(s.kit.revealed);
  await api(page, 'becomeForm', 'trex'); await api(page, 'useSlot', 2); s = await snap(page); expect(s.kit.cracks).toBe(true); expect(s.cameraShake).toBeGreaterThan(2);
  await api(page, 'becomeForm', 'pteranodon'); await step(page, 10); const h = (await snap(page)).position[1]; await api(page, 'useSlot', 3); await step(page, 100); expect((await snap(page)).position[1]).toBeGreaterThan(h + 6);
  await api(page, 'becomeForm', 'dolphin'); await api(page, 'useSlot', 3); let up = false; for (let i = 0; i < 80 && !up; i++) { await step(page, 6); up = (await snap(page)).breaching; } expect(up, 'Breach Slam leaves the water').toBe(true); for (let i = 0; i < 80 && (await snap(page)).kit.slamming; i++) await step(page, 6); expect((await snap(page)).kit.slamming, 'and comes down').toBe(false);
});

test('switching species swaps all three abilities, the passive and the cooldowns, and lab animals build a kit from their parts', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await api(page, 'useSlot', 2); await frames(page); const a = await bar(page); expect((await snap(page)).kit.cooldowns[1]).toBeGreaterThan(5);
  await api(page, 'becomeForm', 'octopus'); await frames(page); const b = await bar(page); a.names.forEach((n, i) => expect(b.names[i]).not.toBe(n)); expect(b.passive).not.toBe(a.passive); expect((await snap(page)).kit).toMatchObject({ cooldowns: [0, 0, 0], veiled: false, held: 0 }); await expect(page.locator('.kit-slot.cooling')).toHaveCount(0);
  await api(page, 'becomeForm', 'dolphin'); expect((await snap(page)).kit.cooldowns[1], 'hopping away and back is no shortcut').toBeGreaterThan(4);
  const made: string[] = []; for (const g of [{ plan: 'flyer', limbs: 'wings', coat: ['glow'] }, { plan: 'biped', limbs: 'claws', coat: ['armor'] }]) { await api(page, 'setLabConfig', g); await api(page, 'dropLabCreature', g.plan === 'biped' ? 'cretaceous' : 'modern-ocean'); await frames(page); const s = await snap(page); expect(s.form).toBe('custom'); const c = await bar(page); expect(c.names).toEqual(s.kit.slots); for (const n of [2, 3]) expect(await api(page, 'useSlot', n)).toBe(true); made.push([...c.names.slice(1), c.passive].join()); await tidy(page, BAR); }
  expect(made).toEqual(['Wing Buffet,Sky Lift,Lure Light', 'Rending Claws,Titan Stomp,Living Plate']);
});

test('mastery: experience becomes ranks, ranks shorten cooldowns and add a sheen, and both are remembered', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); expect((await snap(page)).mastery).toMatchObject({ form: 'dolphin', rank: 1, xp: 0 }); await api(page, 'useSlot', 2); const slow = (await snap(page)).kit.cooldowns[1];
  await api(page, 'grantXp', 60); await expect(page.locator('.toast')).toContainText('mastery, rank 2'); await api(page, 'grantXp', 900); expect((await snap(page)).mastery.rank).toBe(5); await step(page, 600); expect(await api(page, 'useSlot', 2)).toBe(true); expect((await snap(page)).kit.cooldowns[1]).toBeLessThan(slow * 0.8); expect((await snap(page)).kit.sheen).toBeGreaterThan(0.5); await frames(page); expect((await bar(page)).rank).toBe('Rank 5');
  await page.keyboard.press('i'); const g = page.locator('#field-guide'); await expect(g.locator('[data-fg-mastery="5"]')).toBeVisible(); await expect(g).toContainText('Sonic Stun'); await expect(g).toContainText('Breach Slam'); await expect(g).toContainText('Pod Slipstream'); await page.waitForTimeout(450); await tidy(page, ['#field-guide', ...BAR]); await page.keyboard.press('i');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('echotide.mastery')!).dolphin)).toBeGreaterThan(900); await frozen(page); expect((await snap(page)).mastery.rank).toBe(5); expect((await api(page, 'masteryOf', 'shark')).rank).toBe(1);
});

test('nothing overlaps, on a laptop or a phone, the moment the size or the prompts change', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.evaluate(() => (window as any).__plug()); await frames(page); await expect(page.locator('.xtoast')).not.toHaveClass(/on/, { timeout: 15_000 });
  for (const f of ['dolphin', 'giant-squid', 'lion', 'trex', 'mosasaurus']) {
    await page.setViewportSize(LAPTOP); await api(page, 'becomeForm', f); await frames(page);
    for (const v of [LAPTOP, PHONE, LAPTOP]) { await page.setViewportSize(v); await frames(page); // no waiting for anything to fade
      await page.keyboard.press('Shift'); await frames(page); await tidy(page, BAR); await press(page, LT); await frames(page); expect((await bar(page)).keys).toEqual(['X', 'Y', 'RB']); await tidy(page, BAR); await api(page, 'useSlot', 2); await frames(page); await tidy(page, BAR); await page.keyboard.press('Shift'); await frames(page, 1); await tidy(page, BAR); }
  }
});

test.describe('on glass', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: PHONE });
  test('a thumb can reach all three, clear of the other buttons', async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true }); await frozen(page, 'dolphin', 'high'); await step(page, 10); await frames(page); await tidy(page, [...BAR, '.act', '.dsh', '.rest', '.id']); await page.locator('.kit-slot[data-slot="2"]').tap(); await frames(page); expect((await snap(page)).kit.uses[1]).toBe(1); for (const b of await page.locator('.kit-slot').all()) { const r = (await b.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
    await step(page, 24); await page.waitForTimeout(500); await tidy(page, BAR); await page.screenshot({ path: `${SHOTS}/mobile-ability-hud.png`, timeout: 120_000 });
    for (const f of ['shark', 'lion', 'trex']) { await api(page, 'becomeForm', f); await frames(page); await tidy(page, [...BAR, '.stk', '.act']); } await page.setViewportSize({ width: 844, height: 390 }); await frames(page, 4); await tidy(page, BAR);
  });
});

test('screenshots', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true }); await page.setViewportSize(DESK); await frozen(page, 'dolphin', 'high'); const shot = async (n: string) => { await frames(page, 3); await page.waitForTimeout(450); await tidy(page, BAR); await page.screenshot({ path: `${SHOTS}/${n}.png`, timeout: 120_000 }); };
  await api(page, 'grantXp', 200); await api(page, 'step', 20); await api(page, 'useSlot', 2); await api(page, 'step', 30); await shot('dolphin-ability-kit');
  await api(page, 'seekCheckpoint', 'octopus'); await api(page, 'step', 10); expect(await api(page, 'useSlot', 2)).toBe(true); await api(page, 'step', 70); await api(page, 'useAbility'); await api(page, 'step', 24); expect((await snap(page)).kit.camouflage).toBeGreaterThan(0.9); expect((await snap(page)).ink).toBeGreaterThan(5); await shot('octopus-camouflage-ink');
  await api(page, 'becomeForm', 'trex'); await api(page, 'step', 40); await api(page, 'useSlot', 2); await api(page, 'step', 16); expect((await snap(page)).kit.chain, 'a combo does not follow you into another body').toBe(1); await shot('trex-earthshaker-kit');
});
