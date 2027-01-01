import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_V10 ?? '/workspace/opus-games-wave2/shots/echotide-v10';
const LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 };
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, VIEW = 8, MENU = 9, R3 = 11, DOWN = 13, RIGHT = 15;
const BIOMES = { shallows: ['Sunlit Coral Shallows', 'Coral Shallows'], kelp: ['Kelp Forest Canyon', 'Kelp Canyon'], abyss: ['Bioluminescent Abyss', 'Glowing Abyss'], wreck: ['Sunken Shipwreck Trench', 'Shipwreck Trench'] } as const;
const BOSSES = { kraken: 'Colossal Kraken', megalodon: 'Ancient Megalodon', leviathan: 'Abyssal Leviathan' } as const;

/** A standard-mapping Xbox controller, plugged in when asked. */
const fake = (p: Page) => p.addInitScript(() => {
  const w = window as any, pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { type: 'dual-rumble', playEffect: () => Promise.resolve('complete') } };
  let on = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [on ? pad : null, null, null, null] }); w.__PAD__ = pad; w.__plug = () => { on = true; const e = new Event('gamepadconnected') as any; e.gamepad = pad; w.dispatchEvent(e); };
});
let errors: string[];
const watch = (page: Page) => { page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); };
test.beforeEach(async ({ page }) => { errors = []; watch(page); await fake(page); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__echotide.snapshot()) as Promise<Snap>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const frozen = async (p: Page, q = 'low', more = '') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=dolphin${more}`); await ready(p); };
const frames = async (p: Page, n = 2) => { const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 }); };
const set = async (p: Page, b: number, v: number) => { await p.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0.05, touched: v > 0, value: v }; }, [b, v]); await frames(p); };
const press = async (p: Page, b: number) => { await set(p, b, 1); await set(p, b, 0); };
const settle = async (p: Page) => { for (let i = 0; i < 12; i++) { await step(p, 60); if (!(await snap(p)).transitioning) return; } throw new Error('transition never finished'); };

/** Everything the HUD can show. What is on screen must be inside it and touch nothing else. */
const CHROME = ['.id', '#biome-badge', '#lab-btn', '.score', '[data-k=mute]', '.god-btn', '.pad-btn', '.more', '.rail-pill', '#scale-rail', '.gbar', '.wbadge', '#biome-badge', '.crest [data-c=cam]', '.crest [data-c=log]', '.crest [data-c=log]', '#activity-pill', '.crest .ver', '#boss-bar', '.cf-zoom', '.cf-panel', '#wildlife-event', '#wild-voice', '.hint', '.thint span:first-child', '.thint span:last-child', '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.act', '.dsh', '.stk', '.bec', '.rest', '.toast', '.trick', '#field-guide', '.world', '.book', '.xtoast'];
const BAR = ['.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]'];
async function tidy(p: Page, must: string[] = [], qs = CHROME) {
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || (a.effect?.getComputedTiming().iterations ?? 1) === Infinity), null, { timeout: 20_000 }); // where things come to rest
  const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => [...document.querySelectorAll(q)].flatMap((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; })) }), qs);
  expect(got.over).toBeLessThanOrEqual(0); for (const q of must) expect(got.boxes.map((b) => b.q)).toContain(q);
  got.boxes.forEach((a, i) => { expect(a.l, a.q).toBeGreaterThanOrEqual(0); expect(a.t, a.q).toBeGreaterThanOrEqual(0); expect(a.r, a.q).toBeLessThanOrEqual(got.w); expect(a.b, a.q).toBeLessThanOrEqual(got.h); for (const b of got.boxes.slice(i + 1)) expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `${a.q} ${JSON.stringify(a)} overlaps ${b.q} ${JSON.stringify(b)} at ${got.w}x${got.h}`).toBe(false); });
}
/** No sheet may spill out of the window or cut its own buttons off sideways. */
const fits = (p: Page, card: string) => p.evaluate((q) => { const e = document.querySelector(q)!, r = e.getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, wide: e.scrollWidth <= e.clientWidth, tall: e.scrollHeight <= e.clientHeight + 1 }; }, card);

test('four biomes: each has its own water, light, badge and name, and the HUD stays clear in all of them', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const water = new Set<string>();
  for (const [id, [name, short]] of Object.entries(BIOMES)) {
    expect(await api(page, 'warpBiome', id)).toBe(true); await frames(page); await expect(page.locator('.toast')).toContainText(name); await step(page, 30); await frames(page, 3); const s = (await snap(page)).biome;
    expect(s.here).toBe(id); expect(s.name).toBe(name); expect(s.weights[id]).toBeGreaterThan(0.95); water.add(s.water.flat().map((v: number) => v.toFixed(2)).join()); await expect(page.locator('#biome-badge')).toHaveText(short); await expect(page.locator('#biome-badge')).toHaveAttribute('data-biome', id); await tidy(page, [...BAR, '#biome-badge', '.toast']); expect((await api(page, 'auditPixels') as any).final).toBe(0);
  }
  expect(water.size, 'no two look alike').toBe(4); expect((await snap(page)).trophies.biomes.sort()).toEqual(['abyss', 'kelp', 'shallows', 'wreck']); expect(await api(page, 'warpBiome', 'nowhere')).toBe(false);
});

test('biomes blend as you swim: over the edge of the kelp the colour turns by degrees, and the badge follows', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await api(page, 'moveTo', 14, -9, 46, Math.PI); await step(page, 5); await frames(page); const seen: number[] = [(await snap(page)).biome.weights.kelp]; expect((await snap(page)).biome.here).toBe('shallows');
  for (let i = 0; i < 80 && seen.at(-1)! < 0.98; i++) { await step(page, 15, { y: 1, boost: true }); await frames(page); seen.push((await snap(page)).biome.weights.kelp); } expect(seen.filter((v) => v > 0.05 && v < 0.95).length, 'there is an in-between').toBeGreaterThan(1); expect(seen.at(-1)).toBeGreaterThan(0.95); expect((await snap(page)).biome.here).toBe('kelp'); await expect(page.locator('#biome-badge')).toHaveText('Kelp Canyon');
});

test('each biome does something: currents carry, vents lift and restore, crates and crystals burst into experience', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page);
  await api(page, 'moveTo', 14 + 6 * Math.sin(-10 * 0.07) + 3.2, -11.5, 80, Math.PI); let a = await snap(page); await step(page, 60); let b = await snap(page); expect(b.biome.riding).toBe('current'); expect(b.position[2] - a.position[2], 'carried down the canyon').toBeGreaterThan(6);
  await api(page, 'warpBiome', 'abyss'); await page.keyboard.press('q'); await api(page, 'setVigor', 0.3); const vents = [112, -16]; await api(page, 'moveTo', vents[0], -48, vents[1], 0); a = await snap(page); expect(a.kit.cooldowns[1]).toBeGreaterThan(3); await step(page, 60); b = await snap(page); expect(b.biome.riding).toBe('vent'); expect(b.position[1] - a.position[1], 'lifted').toBeGreaterThan(4); expect(b.vigor).toBeGreaterThan(a.vigor + 0.15); expect(a.kit.cooldowns[1] - b.kit.cooldowns[1], 'four seconds back in one').toBeGreaterThan(3);
  await api(page, 'warpBiome', 'wreck'); const n = (await snap(page)).biome.crates; for (const [x, z] of [[20, -138], [32, -150], [8, -150], [20, -164]]) { await step(page, 900); await api(page, 'moveTo', x, -27, z, 0); await page.keyboard.press('r'); if ((await snap(page)).biome.crates < n) break; } a = await snap(page); expect(a.biome.broken).toBeGreaterThan(0); expect(a.biome.orbs).toBeGreaterThan(0); await step(page, 420); b = await snap(page); expect(b.biome.collected).toBeGreaterThan(0); expect(b.mastery.xp).toBeGreaterThan(a.mastery.xp);
});

test('travel: the badge opens the sheet, a biome is one press away, and it works from another era', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await page.goto('/?seed=5612&quality=low'); await ready(page); await page.locator('#biome-badge').click(); await expect(page.locator('.world')).toBeVisible(); await expect(page.locator('#biome-switcher button')).toHaveCount(4); await expect(page.locator('#biome-switcher .here')).toHaveAttribute('data-biome', 'shallows'); await page.locator('[data-biome=wreck]:not(#biome-badge)').click(); await expect.poll(async () => (await snap(page)).biome.here).toBe('wreck'); await expect(page.locator('.world')).toBeHidden();
  await api(page, 'setEra', 'savanna'); await frames(page); await expect(page.locator('#biome-badge')).toBeHidden(); await expect(page.locator('.crest [data-c=log]')).toBeVisible(); await page.keyboard.press('n'); await page.locator('#biome-switcher [data-biome=kelp]').click(); await settle(page); await expect.poll(async () => { await step(page, 30); return (await snap(page)).biome.here; }).toBe('kelp');
});

test('Leviathans: each one warns, can be countered by any ability, and has its bar clear of everything', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const home = { kraken: 'wreck', megalodon: 'shallows', leviathan: 'abyss' } as const;
  for (const [i, [id, name]] of Object.entries(BOSSES).entries()) {
    await api(page, 'warpBiome', home[id as keyof typeof home]); await expect(page.locator('#boss-bar')).toBeHidden(); expect(await api(page, 'spawnBoss', id)).toBe(true); await frames(page); await expect(page.locator('#boss-bar')).toBeVisible(); await expect(page.locator('#boss-bar b')).toHaveText(name); await expect(page.locator('.trick')).toContainText(name); await tidy(page, [...BAR, '#boss-bar', '#biome-badge']);
    for (let k = 0; k < 30 && (await snap(page)).boss.phase !== 'windup'; k++) await step(page, 30); let s = (await snap(page)).boss; expect(s.phase, 'it gets there by itself').toBe('windup'); expect(s.open).toBe(true); expect(s.nodes).toHaveLength(3); await frames(page); await expect(page.locator('#boss-bar')).toHaveAttribute('data-phase', 'windup'); await expect(page.locator('#boss-bar')).toContainText('incoming'); await expect(page.locator('#boss-bar')).toContainText('Hit a glowing weak point');
    const hp = s.hp, stops = (await snap(page)).combat.freezes, key = ['Space', 'q', 'r'][i]; await page.keyboard.press(key); s = await snap(page); expect(s.boss.hp, `${key} hurts it`).toBeLessThan(hp - 10); expect(s.boss.counters).toBe(i + 1); expect(s.boss.phase).toBe('stagger'); expect(s.combat.freezes, 'time stops for a moment').toBeGreaterThan(stops); expect(s.cameraShake).toBeGreaterThan(0.5); await expect(page.locator('.trick')).toContainText('Counter'); await tidy(page, [...BAR, '#boss-bar', '.trick']); await step(page, 900);
  }
});

test('Leviathans: a blow left alone lands, a dash slips it, a weak point is harder hit than hide, and one goes home if left', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await api(page, 'spawnBoss', 'megalodon'); await step(page, 200); await api(page, 'bossPhase', 'circle'); let a = (await snap(page)).boss.hp; expect(await api(page, 'hitBoss', 1)).toBe(1); const hide = a - (await snap(page)).boss.hp; await api(page, 'bossPhase', 'windup'); a = (await snap(page)).boss.hp; await api(page, 'hitBoss', 1); expect(a - (await snap(page)).boss.hp).toBeGreaterThan(hide * 2);
  await step(page, 200); const aim = async () => { await page.keyboard.press('u'); return (await snap(page)).boss.lock; }; const locks = [await aim(), await aim(), await aim(), await aim()]; expect(locks.filter((l) => l >= 0).length).toBeGreaterThan(1); expect(locks).toContain(-1);
  let hurt = false; for (let i = 0; i < 40 && !hurt; i++) { await api(page, 'setVigor', 1); await api(page, 'bossPhase', 'windup'); await step(page, 200); hurt = (await snap(page)).vigor < 0.95; } expect(hurt).toBe(true); expect((await snap(page)).vigor, 'it never finishes you').toBeGreaterThan(0.05);
  await api(page, 'moveTo', -40, -6, 20, 0); await api(page, 'moveTo', 130, -20, -20, 0); for (let i = 0; i < 40 && (await snap(page)).boss.active; i++) { await step(page, 60); await api(page, 'moveTo', i % 2 ? 130 : -30, -8, i % 2 ? -20 : 90, 0); } expect((await snap(page)).boss.active).toBe(false);
});

test('a Leviathan beaten: experience, a count that lasts, a banner, and something new to wear', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.keyboard.press('y'); await expect.poll(async () => (await snap(page)).boss.active).toBe(true); await step(page, 200); expect((await snap(page)).trophies.unlocked).not.toContain('title:slayer'); const xp = (await snap(page)).mastery.xp; await api(page, 'setBossHealth', 0.02); await api(page, 'bossPhase', 'windup'); await page.keyboard.press('q'); let s = await snap(page); expect(s.boss.phase).toBe('dying'); expect(s.trophies.leviathans).toBe(1); expect(s.mastery.xp - xp).toBeGreaterThan(135); expect(s.trophies.unlocked).toEqual(expect.arrayContaining(['title:slayer', 'aura:ember'])); await expect(page.locator('.toast')).toContainText('defeated'); await frames(page); await tidy(page, BAR);
  await step(page, 300); expect((await snap(page)).boss.active).toBe(false); await frames(page); await expect(page.locator('#boss-bar')).toBeHidden(); await expect(page.locator('.toast')).toContainText('Trophy', { timeout: 20_000 }); await page.reload(); await ready(page); s = await snap(page); expect(s.trophies.leviathans).toBe(1); expect(s.trophies.unlocked).toContain('title:slayer');
});

test('Trophy Reef: opens from the HUD, a key, the Lab and the guide; locked stays locked; what you wear is kept', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.keyboard.press('k'); const P = page.locator('#trophy-reef'); await expect(P).toBeVisible(); await expect(P.locator('.wear button')).toHaveCount(24); await expect(P.locator('.cup')).toHaveCount(8); await expect(page.locator('.kit')).toBeHidden(); expect(await fits(page, '#trophy-reef .sheet-card')).toEqual({ in: true, wide: true, tall: true });
  await P.locator('[data-item=ember]').click(); expect((await snap(page)).trophies.worn.aura).toBe('none'); await expect(P.locator('.reefs-tip')).toContainText('Defeat a Leviathan'); await P.locator('[data-item=tidal]').click(); await P.locator('[data-item=cyan]').click(); expect((await snap(page)).trophies.worn).toMatchObject({ aura: 'tidal', trail: 'cyan' }); await expect(P.locator('[data-item=tidal]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await expect(P).toBeHidden(); await step(page, 60, { y: 1 }); await frames(page); let s = (await snap(page)).trophies; expect(s.aura, 'it is on the skin').toBe(1); expect(s.motes, 'and in the water').toBeGreaterThan(10);
  await api(page, 'unlockCosmetic', 'crown', 'halo'); expect(await api(page, 'equipCosmetic', 'crown', 'halo')).toBe(true); expect(await api(page, 'equipCosmetic', 'crown', 'horns'), 'still locked').toBe(false); await step(page, 2); await frames(page); expect((await snap(page)).trophies.crown).toBe('halo'); expect(JSON.parse((await page.evaluate(() => localStorage.getItem('echotide.trophies')))!).worn).toMatchObject({ aura: 'tidal', trail: 'cyan', crown: 'halo' });
  await page.reload(); await ready(page); await step(page, 2); await frames(page); s = (await snap(page)).trophies; expect(s.worn).toMatchObject({ aura: 'tidal', trail: 'cyan', crown: 'halo' }); expect(s.crown).toBe('halo');
  await page.keyboard.press('k'); await expect(P).toBeVisible(); await page.keyboard.press('k'); await expect(P).toBeHidden(); await api(page, 'openLab'); await page.locator('.lab-cups').click(); await expect(P).toBeVisible(); expect((await snap(page)).labOpen).toBe(false); await P.locator('.close').click(); await page.keyboard.press('i'); await page.locator('.fg-cups').click(); await expect(P).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.kit')).toBeVisible();
});

test('milestones count: abilities, ranks, photos and biomes', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await api(page, 'grantXp', 5000); expect((await snap(page)).trophies).toMatchObject({ rank: 5 }); expect((await snap(page)).trophies.unlocked).toEqual(expect.arrayContaining(['aura:starlight', 'crown:horns'])); await api(page, 'spawnBoss', 'megalodon'); await step(page, 200); await api(page, 'setBossHealth', 1); await page.keyboard.press('q'); expect((await snap(page)).trophies.abilities).toBeGreaterThan(0); await api(page, 'warpBiome', 'kelp'); expect((await snap(page)).trophies.unlocked).toContain('title:kelp');
});

test('Photo Mode: time stops, the camera goes round, five looks, a signed PNG, and out again just as it was', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await step(page, 30); const before = await snap(page); await page.keyboard.press('9'); const bar = page.locator('.photo-bar'); await expect(bar).toBeVisible(); await expect(page.locator('.id')).toBeHidden(); await expect(page.locator('.kit')).toBeHidden(); await tidy(page, ['.photo-bar'], [...CHROME, '.photo-bar']); await tidy(page, [], ['.photo-looks button', '.photo-acts button', '.photo-help']);
  const look = () => page.evaluate(() => { const g = document.querySelector('canvas')!, c = document.createElement('canvas'); c.width = 32; c.height = 18; void (window as any).__echotide.auditPixels(); const x = c.getContext('2d')!; x.drawImage(g, 0, 0, 32, 18); return [...x.getImageData(0, 0, 32, 18).data].filter((_, i) => i % 4 < 3).reduce((s, v, i) => ((s[i % 3] += v / 576), s), [0, 0, 0]).map(Math.round).join(); }), seen = new Set<string>();
  for (const [i, f] of ['natural', 'vivid', 'golden', 'noir', 'neon'].entries()) { await page.keyboard.press(String(i + 1)); expect((await snap(page)).photo.filter).toBe(f); await expect(page.locator(`[data-look="${i}"]`)).toHaveAttribute('aria-checked', 'true'); seen.add(await look()); } expect(seen.size, 'every look is its own').toBe(5);
  const p0 = (await snap(page)).photo; await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(840, 340, { steps: 5 }); await page.mouse.up(); await expect.poll(async () => Math.abs((await snap(page)).photo.yaw - p0.yaw)).toBeGreaterThan(0.6); await page.mouse.wheel(0, 300); await expect.poll(async () => (await snap(page)).photo.distance).toBeGreaterThan(p0.distance * 1.2); await page.keyboard.down('d'); const y = (await snap(page)).photo.yaw; await expect.poll(async () => (await snap(page)).photo.yaw).toBeGreaterThan(y + 0.2); await page.keyboard.up('d');
  await page.keyboard.press('h'); await expect(bar).toBeHidden(); await page.keyboard.press('h'); await expect(bar).toBeVisible(); const got = page.waitForEvent('download'); await page.locator('[data-do=snap]').click(); const d = await got; expect(d.suggestedFilename()).toMatch(/^echotide-dolphin-neon-01\.png$/); const png = readFileSync((await d.path())!); expect(png.subarray(1, 4).toString()).toBe('PNG'); expect(png.length).toBeGreaterThan(20_000); expect(png.readUInt32BE(16)).toBe((await snap(page)).photo.last.width); await expect(page.locator('.photo-note')).toContainText('Saved'); expect((await snap(page)).trophies).toMatchObject({ photos: 1 });
  const ink = await page.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); const w = Math.round(i.width * 0.22), h = Math.round(i.height * 0.07), D = x.getImageData(i.width - w, i.height - h, w, h).data; let n = 0; for (let k = 0; k < D.length; k += 4) if (D[k] > 225 && D[k + 1] > 225 && D[k + 2] > 225) n++; return n; }, png.toString('base64')); expect(ink, 'the name is in the corner').toBeGreaterThan(60);
  await page.keyboard.press('Escape'); await expect(bar).toBeHidden(); await expect(page.locator('.kit')).toBeVisible(); await frames(page); const after = await snap(page); expect(after.position).toEqual(before.position); expect(after.photo.open).toBe(false); expect(after.photo.camera.map((v: number) => v.toFixed(3))).toEqual(before.photo.camera.map((v: number) => v.toFixed(3))); await step(page, 30, { y: 1 }); expect((await snap(page)).position).not.toEqual(before.position); await page.locator('.crest [data-c=cam]').click(); await expect(bar).toBeVisible(); await page.locator('[data-do=exit]').click(); await expect(bar).toBeHidden();
});

test("sound off is remembered, and What's New shows itself once and closes every way it can", async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); const N = page.locator('#whats-new'), M = page.locator('[data-k=mute]'); await expect(N, 'never in the way of a test').toBeHidden(); expect((await snap(page)).muted).toBe(false); await page.keyboard.press('0'); await expect(M).toHaveAttribute('aria-pressed', 'true'); await page.reload(); await ready(page); expect((await snap(page)).muted).toBe(true); await expect(M).toHaveAttribute('aria-pressed', 'true'); await M.click(); expect((await snap(page)).muted).toBe(false); expect(await page.evaluate(() => localStorage.getItem('echotide.muted'))).toBe('0');
  await page.locator('.crest .ver').click(); await expect(N).toBeVisible(); await expect(N.locator('h2')).toHaveText("What's New in ECHOTIDE v11"); expect(await fits(page, '#whats-new .sheet-card')).toEqual({ in: true, wide: true, tall: true }); await page.keyboard.press('Escape'); await expect(N).toBeHidden(); await page.keyboard.press('o'); await expect(N).toBeVisible(); await N.locator('.go').click(); await expect(N).toBeHidden(); await page.keyboard.press('o'); await N.click({ position: { x: 8, y: 8 } }); await expect(N).toBeHidden();
  // An ordinary browser, seen for the first time.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false })); await page.evaluate(() => localStorage.removeItem('echotide.news')); await page.goto('/?quality=low'); await ready(page); await expect(N).toBeVisible(); await page.keyboard.press('Enter'); await expect(N).toBeHidden(); await page.reload(); await ready(page); await frames(page, 4); await expect(N, 'only once').toBeHidden();
});

test('Xbox: camera, trophies, mute, aim and the news are all on the pad', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await page.evaluate(() => (window as any).__plug()); await frames(page); const axes = (v: number[]) => page.evaluate((v) => { (window as any).__PAD__.axes = v; }, v), s = () => snap(page);
  await press(page, VIEW); expect((await s()).fieldGuide, 'a tap is the guide').toBe('dolphin'); await press(page, VIEW); expect((await s()).fieldGuide).toBeNull(); await set(page, VIEW, 1); await expect.poll(async () => (await s()).photo.open).toBe(true); await set(page, VIEW, 0); expect((await s()).photo.open).toBe(true); await expect(page.locator('.photo-help .x')).toBeVisible();
  const p0 = (await s()).photo; await axes([0, 0, 1, 0]); await expect.poll(async () => Math.abs((await s()).photo.yaw - p0.yaw)).toBeGreaterThan(0.3); await axes([0, 1, 0, 0]); await expect.poll(async () => (await s()).photo.distance).toBeGreaterThan(p0.distance * 1.1); await axes([0, 0, 0, 0]); await press(page, RB); expect((await s()).photo.filter).toBe('vivid'); await press(page, LB); expect((await s()).photo.filter).toBe('natural'); await press(page, Y); await expect(page.locator('.photo-bar')).toBeHidden(); await press(page, Y); const got = page.waitForEvent('download'); await press(page, X); await got; const uses = (await s()).kit.uses; await press(page, B); expect((await s()).photo.open).toBe(false); expect((await s()).kit.uses, 'none of it reached the animal').toEqual(uses);
  await set(page, LB, 1); await press(page, VIEW); await set(page, LB, 0); expect((await s()).trophies.open).toBe(true); expect((await s()).form, 'and LB did not change the body').toBe('dolphin'); await press(page, RIGHT); await press(page, A); expect((await s()).trophies.worn.trail).toBe('cyan'); await press(page, DOWN); await press(page, A); expect((await s()).trophies.worn.aura).toBe('tidal'); await press(page, B); expect((await s()).trophies.open).toBe(false);
  await set(page, LB, 1); await press(page, MENU); await set(page, LB, 0); expect((await s()).muted).toBe(true); expect((await s()).gamepad.mapOpen).toBe(false); await press(page, MENU); expect((await s()).gamepad.mapOpen).toBe(true); expect(await fits(page, '.xmap-card')).toEqual({ in: true, wide: true, tall: true }); await page.locator('[data-go=boss]').click(); await expect.poll(async () => (await s()).boss.active).toBe(true); await step(page, 200); await press(page, R3); expect((await s()).boss.lock).toBe(0); await press(page, Y); expect((await s()).kit.uses[1]).toBe(uses[1] + 1);
  for (const b of [A, B]) { await api(page, 'openNews'); await frames(page); await press(page, b); expect((await s()).newsOpen).toBe(false); }
});

test('desktop windows of every size: crest, boss bar, messages, God mode and the guide never meet', async ({ page }) => {
  await page.setViewportSize(LAPTOP); await frozen(page); await api(page, 'spawnBoss', 'leviathan'); await step(page, 60);
  for (const [w, h] of [[1280, 720], [1440, 900], [1160, 640], [1024, 640], [800, 600], [720, 450]] as const) for (const god of [false, true]) {
    await page.setViewportSize({ width: w, height: h }); await api(page, 'setGod', god); await api(page, 'bossPhase', 'windup'); await frames(page, 3); await tidy(page, ['#boss-bar']); await api(page, 'hitBoss', 1); await frames(page); await tidy(page, ['#boss-bar']); await api(page, 'warpBiome', 'wreck'); await frames(page, 3); await tidy(page, ['#biome-badge']); await api(page, 'warpBiome', 'shallows'); await api(page, 'spawnBoss', 'leviathan'); await step(page, 60);
  }
  await api(page, 'setGod', false); await page.setViewportSize(LAPTOP); await api(page, 'openFieldGuide'); await frames(page, 3); await tidy(page, ['#field-guide', '#boss-bar']);
});

test.describe('on glass', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: PHONE });
  test('390x844 and other phones: biome badge, boss bar, abilities and thumbs all have room of their own', async ({ page }) => {
    await frozen(page); const TOUCH = ['.act', '.dsh', '.bec', ...BAR];
    for (const id of Object.keys(BIOMES)) { await api(page, 'warpBiome', id); await step(page, 5); await frames(page, 3); await tidy(page, ['#biome-badge', '.toast', ...BAR]); }
    for (const [w, h] of [[390, 844], [375, 667], [844, 390], [640, 360]] as const) {
      await page.setViewportSize({ width: w, height: h }); await api(page, 'spawnBoss', 'kraken'); await frames(page, 3); await tidy(page, ['#boss-bar', ...BAR]); await step(page, 120); await api(page, 'bossPhase', 'windup'); await frames(page, 3); await tidy(page, ['#boss-bar', '#biome-badge', ...TOUCH.filter((q) => q !== '.bec')]); await page.locator('.kit-slot[data-slot="2"]').tap(); await frames(page, 2); await tidy(page, ['#boss-bar', ...BAR]); await step(page, 900); await api(page, 'dismissBoss');
    }
    await page.setViewportSize(PHONE); await frames(page, 3); await page.locator('#biome-badge').tap(); await expect(page.locator('.world')).toBeVisible(); await page.keyboard.press('Escape'); await page.locator('.crest [data-c=log]').tap(); expect(await fits(page, '#trophy-reef .sheet-card')).toMatchObject({ in: true, wide: true }); await page.locator('[data-item=tidal]').tap(); expect((await snap(page)).trophies.worn.aura).toBe('tidal'); await page.locator('#trophy-reef .close').tap(); await page.locator('.crest .ver').tap(); expect(await fits(page, '#whats-new .sheet-card')).toMatchObject({ in: true, wide: true }); await page.locator('#whats-new .go').tap(); await page.locator('.crest [data-c=cam]').tap(); await tidy(page, ['.photo-bar'], ['.photo-bar']); await tidy(page, [], ['.photo-looks button', '.photo-acts button', '.photo-help']); await page.locator('[data-look="3"]').tap(); expect((await snap(page)).photo.filter).toBe('noir'); await page.locator('[data-do=exit]').tap(); await expect(page.locator('.photo-bar')).toBeHidden();
  });
});

test.describe('screenshots', () => {
  test.beforeAll(() => { mkdirSync(SHOTS, { recursive: true }); }); test.setTimeout(420_000); const shot = (p: Page, n: string) => p.screenshot({ path: `${SHOTS}/${n}.png`, timeout: 180_000 });
  test('desktop', async ({ page }) => {
    await page.setViewportSize(LAPTOP); await frozen(page, 'mobile'); await api(page, 'warpBiome', 'abyss'); await step(page, 90, { y: 0.5 }); await frames(page, 3); await page.waitForTimeout(600); await tidy(page, [...BAR, '#biome-badge']); await shot(page, '01-biome-bioluminescent-abyss');
    await api(page, 'spawnBoss', 'leviathan'); await step(page, 200); await api(page, 'bossPhase', 'windup'); await api(page, 'aimBoss'); await step(page, 40); await frames(page, 3); await tidy(page, [...BAR, '#biome-badge', '#boss-bar']); await page.waitForTimeout(1500); await shot(page, '02-leviathan-boss-desktop'); await api(page, 'dismissBoss');
    await api(page, 'warpBiome', 'kelp'); await api(page, 'warpBiome', 'wreck'); await api(page, 'warpBiome', 'shallows'); await api(page, 'unlockCosmetic', 'crown', 'coral'); await api(page, 'equipCosmetic', 'trail', 'cyan'); await api(page, 'equipCosmetic', 'aura', 'tidal'); await step(page, 90, { y: 0.4 }); await api(page, 'openTrophies'); await page.waitForTimeout(900); await shot(page, '03-trophy-reef-cosmetics'); await api(page, 'closeTrophies');
    await api(page, 'openPhoto'); await api(page, 'setPhotoFilter', 'vivid'); await api(page, 'swingPhoto', 0.9, 0.05, 0.8); await page.waitForTimeout(1500); await shot(page, '04-photo-mode-desktop');
  });
  test.describe('phone', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: PHONE });
    test('mobile', async ({ page }) => { await frozen(page, 'mobile'); await api(page, 'warpBiome', 'abyss'); await api(page, 'spawnBoss', 'leviathan'); await step(page, 200); await api(page, 'bossPhase', 'windup'); await api(page, 'aimBoss'); await step(page, 40); await frames(page, 3); await tidy(page, [...BAR, '#biome-badge', '#boss-bar', '.act', '.dsh']); await page.waitForTimeout(1500); await shot(page, '05-mobile-hud-boss'); });
  });
});
