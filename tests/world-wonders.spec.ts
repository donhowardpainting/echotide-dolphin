import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

/** Ten real natural wonders in the eight seas: built near you and given back behind you, found, kept in the codex, and marked on both maps. */
type Any = Record<string, any>;
const SHOTS = process.env.SHOTS_WONDERS ?? '/workspace/shots/echotide-wonders';
const DESKTOP = { width: 1280, height: 720 }, SMALL = { width: 640, height: 400 };
const TEN: Record<string, [region: string, says: RegExp]> = {
  'mosquito-bay': ['caribbean', /Pyrodinium bahamense/], 'maldives-sea-of-stars': ['great-barrier-reef', /Maldives/], 'deep-sea-lights': ['mariana-trench', /photophores/],
  'yucatan-cenote': ['caribbean', /halocline/], 'great-blue-hole': ['caribbean', /125 metres deep/], 'mid-atlantic-ridge': ['arctic', /16,000 km/], 'hydrothermal-vents': ['mariana-trench', /Riftia/],
  'kelp-cathedral': ['pacific', /half a metre in one day/], 'coral-spawning': ['great-barrier-reef', /eggs and sperm/], 'glacial-ice-caves': ['antarctica', /Erebus/],
};

let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { /* the browser's remark on the timer below, which waits for a pixel on purpose */ if (/GPU stall due to ReadPixels/.test(m.text())) return; if (m.type() === 'error' || /WebGL|THREE\./.test(m.text())) errors.push(m.text().slice(0, 500)); }); });
test.afterEach(() => expect(errors, 'no WebGL, console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const stats = (p: Page) => api(p, 'worldStats') as Promise<Any>;
const wonders = (p: Page) => api(p, 'wonderStats') as Promise<Any>;
const open = async (p: Page, quality = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${quality}&checkpoint=dolphin`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const frames = async (p: Page, n = 3) => { const f = await get(p, 'frame'); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 120_000 }); };
/** From now on, note whether anything is ever laid over the picture. */
const watch = (p: Page) => p.evaluate(() => { const w = window as any; w.__veiled = 0; w.__ms = []; let last = performance.now(); const px = new Uint8Array(4), gl = [...document.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).find(Boolean); const f = () => { /* asking for a pixel waits until the picture is really drawn: otherwise only the queueing of it is timed */ if (w.__timing && gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const now = performance.now(); w.__ms.push(now - last); last = now; if (document.querySelector('.warp.on, .loading, #loading')) w.__veiled++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const seamless = async (p: Page) => expect(await p.evaluate(() => (window as any).__veiled), 'no loading screen at any time').toBe(0);
/** Middle and worst of the last few frames, drawn while the game runs. Chromium here draws with SwiftShader, on the processor: only good for comparing one place with another. */
async function pace(p: Page, where: string) {
  await api(p, 'resume'); await p.evaluate(() => { const w = window as any; w.__timing = true; w.__ms.length = 0; }); /* the first two clear whatever was waiting */ await p.waitForFunction(() => (window as any).__ms.length > 9, null, { timeout: 180_000 }); const ms = ((await p.evaluate(() => (window as any).__ms)) as number[]).slice(2, 10).sort((a, b) => a - b); await p.evaluate(() => { (window as any).__timing = false; }); await api(p, 'freeze'); const s = await stats(p), W = await wonders(p), a = W.active.map((k: Any) => `${k.id} ${k.points}p ${k.instances}i`).join(', ');
  console.log(`  ${where.padEnd(24)} frame ${Math.round(ms[ms.length >> 1])} ms (worst ${Math.round(ms[ms.length - 1])}, SwiftShader)  ${s.drawCalls} calls  ${(s.triangles / 1e6).toFixed(2)}M tris  ${s.geometries} geometries | ${a}`); return s;
}
/** How much of the middle of the picture is this colour. */
const share = async (p: Page, test_: 'blue' | 'fire' | 'pink') => { const png = (await p.screenshot({ timeout: 120_000 })).toString('base64'); return p.evaluate(async ([src, kind]) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = document.createElement('canvas'); c.width = 160; c.height = 100; const g = c.getContext('2d')!; g.drawImage(i, 0, 0, 160, 100); const d = g.getImageData(0, 0, 160, 100).data; let n = 0; for (let k = 0; k < d.length; k += 4) { const [r, e, b] = [d[k], d[k + 1], d[k + 2]]; if (kind === 'blue' ? b > 70 && b > r * 1.5 : kind === 'fire' ? r > 90 && r > b * 1.7 : r > 120 && r > e * 1.15 && b > 60) n++; } return n / (d.length / 4); }, [png, test_] as const); };

async function visit(p: Page, id: string, n: number) {
  const [region, says] = TEN[id]; expect(await api(p, 'visitWonder', id)).toBe(true); await api(p, 'step', 4); await frames(p); const s = await stats(p); expect(s.region).toBe(region); expect(s.loadedRegions).toEqual([region]); expect(s.discoveredIds).toContain(id); expect(s.discoveredCount).toBe(n); await expect(p.locator('#discovery-toast')).toContainText(says);
  const a = (await api(p, 'getActiveWonders') as Any[]).find((k) => k.id === id)!; expect(a, `${id} is alive`).toBeTruthy(); expect(a.state).toBe('ready'); expect(a.objects).toBeGreaterThan(1); expect(a.points + a.instances, 'and there is plenty in it').toBeGreaterThan(200); expect(s.drawCalls).toBeLessThan(180); return pace(p, id);
}

/* Every place here is drawn on the processor, and a busy machine takes its time. */ test.describe.configure({ timeout: 480_000 });
test('the list: ten wonders, each a discovery with a real place, depth and sea', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page); const L = await api(page, 'listWonders') as Any[]; expect(L.map((w) => w.id).sort()).toEqual(Object.keys(TEN).sort()); expect(await api(page, 'visitWonder', 'atlantis')).toBe(false); expect(await api(page, 'visitWonder', 'poseidon-temple'), 'a discovery, but no wonder').toBe(false);
  for (const w of L) { expect(w.region, w.id).toBe(TEN[w.id][0]); expect(w.depth).toBeGreaterThan(0); expect(Math.abs(w.lat)).toBeLessThanOrEqual(90); expect(Math.abs(w.lon)).toBeLessThanOrEqual(180); expect(w.place.length).toBeGreaterThan(5); expect(w.real.length).toBeGreaterThan(5); expect(w.found).toBe(false); expect(w.position[1]).toBe(-w.depth); } expect(L.find((w) => w.id === 'maldives-sea-of-stars')!.name).toBe('Maldives Sea of Stars');
});

test('the glowing ones: Mosquito Bay, the Maldives, and the lanterns of the deep', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page); await watch(page); await visit(page, 'mosquito-bay', 1); expect(await share(page, 'blue'), 'the bay is blue in the dark').toBeGreaterThan(0.3); await visit(page, 'maldives-sea-of-stars', 2); expect(await share(page, 'blue')).toBeGreaterThan(0.3); await visit(page, 'deep-sea-lights', 3); await seamless(page);
});
test('the caves: a Yucatán cenote and the Great Blue Hole', async ({ page }) => { await page.setViewportSize(SMALL); await open(page); await watch(page); await visit(page, 'yucatan-cenote', 1); await visit(page, 'great-blue-hole', 2); await seamless(page); });
test('the fires: the Mid-Atlantic Ridge and the black smokers', async ({ page }) => { await page.setViewportSize(SMALL); await open(page); await watch(page); await visit(page, 'mid-atlantic-ridge', 1); await visit(page, 'hydrothermal-vents', 2); expect(await share(page, 'fire'), 'red plumes and burning vents').toBeGreaterThan(0.04); await seamless(page); });
test('the icons: kelp, spawning coral and caves of ice', async ({ page }) => { await page.setViewportSize(SMALL); await open(page); await watch(page); await visit(page, 'kelp-cathedral', 1); await visit(page, 'coral-spawning', 2); await visit(page, 'glacial-ice-caves', 3); expect(await share(page, 'blue'), 'cobalt').toBeGreaterThan(0.4); await seamless(page); });

test('plankton lights up behind whoever swims in the bay, never more than the ring holds, and nowhere else', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page); await api(page, 'visitWonder', 'mosquito-bay'); await frames(page); const [x, , z] = (await api(page, 'listWonders') as Any[]).find((w) => w.id === 'mosquito-bay')!.position; let t = (await wonders(page)).trail; expect(t.glowing).toBe(true); expect(t.cap).toBeGreaterThan(0); expect(t.cap, 'phones and slow machines get a short ring').toBeLessThanOrEqual(360);
  const lap = async (keys: string[]) => { const was = (await wonders(page)).trail.lit; await api(page, 'moveTo', x + 8, -3, z + 8, 0.8); for (const k of keys) await page.keyboard.down(k); await api(page, 'step', 90); for (const k of keys) await page.keyboard.up(k); return (await wonders(page)).trail.lit - was; };
  const slow = await lap([]), fast = await lap(['Shift']); expect(slow).toBeGreaterThan(20); expect(fast, 'the harder you swim the brighter it burns').toBeGreaterThan(slow * 1.3); expect((await wonders(page)).trail.on).toBe(true); for (let i = 0; i < 6; i++) await lap(['Shift']); t = (await wonders(page)).trail; expect(t.lit, 'far more than fit').toBeGreaterThan(t.cap); await frames(page);
  const a = (await api(page, 'getActiveWonders') as Any[]).find((k) => k.id === 'mosquito-bay')!; expect(a.points).toBeLessThan(6000); await api(page, 'moveTo', 1.5, -6, 17, 0); await api(page, 'step', 5); const n = (await wonders(page)).trail; expect(n.glowing).toBe(false); await api(page, 'step', 60); expect((await wonders(page)).trail.lit, 'plain water stays dark').toBe(n.lit);
});

test('built a little at a time as you come near, given back when you go, with no stop and nothing left over', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page); await watch(page); await api(page, 'moveTo', 60, -6, -10, 0); await expect.poll(async () => (await api(page, 'getActiveWonders')).length, { timeout: 60_000 }).toBe(0); await frames(page); const bare = (await stats(page)).geometries, seen: number[] = [];
  for (let round = 0; round < 2; round++) {
    await api(page, 'moveTo', 2, -5, -50, 0); await expect.poll(async () => (await api(page, 'getActiveWonders') as Any[]).find((k) => k.id === 'great-blue-hole')?.state, { timeout: 90_000, message: 'got ready on its own, frame by frame' }).toBe('ready'); await expect.poll(async () => (await api(page, 'getActiveWonders') as Any[]).every((k) => k.state === 'ready'), { timeout: 90_000 }).toBe(true); await frames(page); seen.push((await stats(page)).geometries);
    await api(page, 'moveTo', 60, -6, -10, 0); await expect.poll(async () => (await api(page, 'getActiveWonders')).length, { timeout: 60_000 }).toBe(0); await frames(page); expect(Math.abs((await stats(page)).geometries - bare), 'all of it given back').toBeLessThanOrEqual(8);
  }
  expect(Math.abs(seen[1] - seen[0]), 'the second visit costs what the first did').toBeLessThanOrEqual(8); const w = await wonders(page); console.log(`  longest single step of building ${w.longest} ms, ${w.built} built, ${w.materials} materials kept`); expect(w.longest).toBeLessThan(120);
  await api(page, 'travelRegion', 'pacific'); await frames(page); for (const k of await api(page, 'getActiveWonders') as Any[]) expect(k.region, 'nothing of the last sea comes along').toBe('pacific'); await seamless(page);
});

test('rock is rock: nobody swims through the wall of a pit or the roof of the cenote', async ({ page }) => {
  await page.setViewportSize(SMALL); await open(page); const L = await api(page, 'listWonders') as Any[], at = (id: string) => L.find((w) => w.id === id)!.position as number[], pos = () => get(page, 'position') as Promise<number[]>;
  const [hx, , hz] = at('great-blue-hole'); for (const yaw of [0, 1.7, 3.4]) { await api(page, 'moveTo', hx, -27, hz, yaw); await page.keyboard.down('Shift'); await api(page, 'step', 240); await page.keyboard.up('Shift'); const [x, y, z] = await pos(); expect(Math.hypot(x - hx, z - hz), 'inside the hole').toBeLessThan(13.6); expect(y, 'and not carried up its wall').toBeLessThan(-12); }
  const [cx, , cz] = at('yucatan-cenote'); await api(page, 'moveTo', cx - 10, -9, cz, 1.6); await page.keyboard.down('Shift'); await page.keyboard.down('w'); await api(page, 'step', 200); await page.keyboard.up('w'); await page.keyboard.up('Shift'); const [x, y, z] = await pos(); expect(Math.hypot(x - cx, z - cz)).toBeLessThan(14.6); if (Math.hypot(x - cx, z - cz) > 6) expect(y, 'under the roof').toBeLessThan(-1.2);
});

test('the World Map shows each where it really is, tells of it, and takes you there without a cut', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await open(page); await watch(page); await api(page, 'openWorldMap', 'map'); const M = page.locator('#world-map'), card = M.locator('.wm-card'); await expect(M).toBeVisible(); await expect(M.locator('[data-wonder].wm-gem')).toHaveCount(10); await expect(M.locator('[data-pin]')).toHaveCount(8);
  const bad = await M.evaluate((e) => { const out: string[] = [], B = e.querySelector('.wm-sea')!.getBoundingClientRect(), box = (s: string) => [...e.querySelectorAll<SVGElement>(s)].map((g) => ({ id: g.closest<SVGElement>('[data-wonder],[data-pin]')!.dataset, r: g.getBoundingClientRect() })), gems = box('.wm-gem .cut'), rest = [...box('.wm-pin .ring')]; gems.forEach((a, i) => { if (a.r.left < B.left || a.r.right > B.right || a.r.top < B.top || a.r.bottom > B.bottom) out.push(`${a.id.wonder} is off the map`); for (const b of [...gems.slice(i + 1), ...rest]) if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) out.push(`${a.id.wonder} covers ${b.id.wonder ?? b.id.pin}`); }); return out; }); expect(bad).toEqual([]);
  for (const [id, [region]] of Object.entries(TEN)) { await M.locator(`.wm-gem[data-wonder="${id}"]`).click(); await expect(M.locator(`[data-pin="${region}"]`), id).toHaveClass(/chosen/); await expect(card.locator('.wm-about')).toBeVisible(); await expect(card.locator(`li.chosen[data-rare="${id}"]`)).toBeVisible(); await expect(card.locator('.wm-go')).toHaveAttribute('data-swim', id); }
  await M.locator('[data-pin=pacific] .hit').click(); await expect(card.locator('.wm-about')).toHaveCount(0); await expect(card.locator('.wm-go')).toHaveText(/Travel Here/); await M.locator('.wm-gem[data-wonder="glacial-ice-caves"]').click(); await expect(card).toContainText('Erebus Ice Tongue'); await expect(card).toContainText('77.7°S'); await expect(card.locator('.wm-go')).toHaveText('Swim to Glacial Ice Caves'); await card.locator('.wm-go').click(); await expect(M).toBeHidden();
  await expect.poll(async () => (await stats(page)).region, { timeout: 120_000 }).toBe('antarctica'); await api(page, 'resume'); await expect.poll(async () => (await stats(page)).discoveredIds, { timeout: 120_000, message: 'found by being there' }).toContain('glacial-ice-caves'); await expect.poll(async () => (await api(page, 'getActiveWonders') as Any[]).find((k) => k.id === 'glacial-ice-caves')?.state, { timeout: 120_000, message: 'and built in the haze on the way' }).toBe('ready'); await seamless(page);
});

test('codex and minimap: a secret until it is found, then its story, and a stone on the chart in every sea', async ({ page }) => {
  await page.setViewportSize(DESKTOP); await open(page); await api(page, 'openWorldMap', 'codex'); const e = page.locator('[data-entry="great-blue-hole"]'); await expect(e).toContainText('Undiscovered'); await expect(e).not.toContainText('Belize'); await e.locator('[data-wonder]').click(); await expect(page.locator('.wm-about')).toContainText('Great Blue Hole'); await api(page, 'closeWorldMap');
  await api(page, 'visitWonder', 'great-blue-hole'); await api(page, 'step', 3); await api(page, 'openWorldMap', 'codex'); await expect(page.locator('.wm-tabs [data-tab=codex] em')).toHaveText('1/36'); await expect(e).toContainText('Great Blue Hole, Belize'); await expect(e).toContainText('125 metres deep'); await expect(e.locator('[data-swim]')).toHaveText('Swim To'); await expect(page.locator('.wm-gem[data-wonder="great-blue-hole"]')).toHaveClass(/got/); await api(page, 'closeWorldMap');
  const by: Record<string, string[]> = {}; for (const [id, [r]] of Object.entries(TEN)) (by[r] ??= []).push(id); for (const [region, ids] of Object.entries(by)) { await api(page, 'travelRegion', region); await api(page, 'step', 3); await expect.poll(async () => { const m = await get(page, 'minimap'); return m.region === region ? [...m.wonders].sort() : []; }, { timeout: 90_000, message: region }).toEqual([...ids].sort()); }
  await page.reload(); await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); expect((await api(page, 'listWonders') as Any[]).filter((w) => w.found).map((w) => w.id), 'remembered').toEqual(['great-blue-hole']);
});

/** Everything that can be on screen in play, each to be inside the window and clear of the rest. */
const HUD = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest [data-c=log]', '#activity-pill', '.thint span:first-child', '.thint span:last-child', '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.act', '.dsh', '.stk', '.bec', '#region-pill', '#sonar-btn', '#depth-meter', '#sonar-readout', '#discovery-toast', '#region-banner', '.mm-map', '.mm-zoom'];
async function tidy(p: Page, what: string, must: string[]) {
  await p.waitForTimeout(700); const got = await p.evaluate((qs) => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth, boxes: qs.flatMap((q) => { const e = document.querySelector(q), r = e?.getBoundingClientRect(); return e && r && r.width > 1 && r.height > 1 && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }) }), HUD), bad: string[] = [];
  for (const q of must) expect(got.boxes.map((b) => b.q), what).toContain(q); expect(got.over, what).toBeLessThanOrEqual(0); got.boxes.forEach((a, i) => { if (a.l < -0.5 || a.t < -0.5 || a.r > got.w + 0.5 || a.b > got.h + 0.5) bad.push(`${a.q} leaves the window`); for (const b of got.boxes.slice(i + 1)) if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b && !(a.q === '.mm-map' && b.q === '.mm-zoom')) bad.push(`${a.q} overlaps ${b.q}`); }); expect(bad, what).toEqual([]);
}
test.describe('phones', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  for (const [width, height] of [[375, 812], [320, 568]]) test(`${width}x${height}: nothing on the screen collides, at a wonder or on the map of them`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await open(page); await watch(page);
    for (const id of ['mosquito-bay', 'glacial-ice-caves', 'hydrothermal-vents']) { await api(page, 'visitWonder', id); await api(page, 'step', 5); await frames(page); await tidy(page, `${id}, just found`, ['#discovery-toast']); await page.locator('#discovery-toast').waitFor({ state: 'hidden', timeout: 90_000 }); await expect(page.locator('#region-banner')).toBeHidden({ timeout: 60_000 }); await tidy(page, id, ['#region-pill', '#sonar-btn']); await pace(page, `${id} ${width}x${height}`); }
    await api(page, 'openWorldMap', 'map'); const M = page.locator('#world-map'); await expect(M.locator('.wm-gem')).toHaveCount(10); await M.locator('[data-pin=caribbean]').tap(); const row = M.locator('[data-rare="yucatan-cenote"]'); await row.scrollIntoViewIfNeeded(); await expect(row).toContainText('Yucatán Cenote');
    const spill = await M.evaluate((e) => [...e.querySelectorAll('.wm-card li, .wm-card h3, .wm-go, .wm-gem .cut')].filter((k) => { const r = k.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((k) => k.textContent || 'stone')); expect(spill, 'all of it fits across').toEqual([]); await row.locator('[data-swim]').tap(); await expect(M).toBeHidden(); await api(page, 'resume'); await expect.poll(async () => (await stats(page)).discoveredIds, { timeout: 120_000 }).toContain('yucatan-cenote'); await seamless(page);
  });
});

test.describe('pictures', () => {
  test.skip(process.env.NO_SHOTS === '1', 'asked not to'); test.setTimeout(3_000_000);
  const shoot = async (p: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await frames(p); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 180_000 }); };
  /** Swim a little, and wait for the news of it to pass, so that the place can be seen. */
  const scene = async (p: Page, id: string, steps: number, keys: string[] = []) => { await api(p, 'visitWonder', id); for (const k of keys) await p.keyboard.down(k); await api(p, 'step', steps); for (const k of keys) await p.keyboard.up(k); const told = p.locator('#discovery-toast'); await expect(told).toContainText(TEN[id][1], { timeout: 90_000 }); await expect(told).toHaveClass(/\bon\b/, { timeout: 90_000 }); await expect(told).not.toHaveClass(/\bon\b/, { timeout: 400_000 }); await told.waitFor({ state: 'hidden', timeout: 400_000 }); await expect(p.locator('#region-banner')).toBeHidden({ timeout: 200_000 }); await expect.poll(async () => (await get(p, 'minimap')).region, { timeout: 200_000 }).toBe(TEN[id][0]); await frames(p, 4); };
  test('desktop', async ({ page }) => {
    await page.setViewportSize(DESKTOP); await open(page, 'medium'); for (const [id, name, steps, keys] of [['mosquito-bay', '01-mosquito-bay-biolum', 90, ['a']], ['yucatan-cenote', '02-cenote-rays', 6, []], ['great-blue-hole', '03-great-blue-hole', 6, []], ['hydrothermal-vents', '04-hydrothermal-vents', 6, []], ['kelp-cathedral', '05-kelp-cathedral', 6, []], ['glacial-ice-caves', '06-antarctic-ice-cave', 6, []]] as [string, string, number, string[]][]) { await scene(page, id, steps, keys); await shoot(page, name); }
    for (const id of ['maldives-sea-of-stars', 'deep-sea-lights', 'mid-atlantic-ridge', 'coral-spawning']) { await scene(page, id, 6); await shoot(page, `extra-${id}`); } await api(page, 'openWorldMap', 'map'); await page.locator('.wm-gem[data-wonder="great-blue-hole"]').click(); await shoot(page, '07-world-map-wonders');
  });
  test.describe('phone', () => { test.use({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); test('phone', async ({ page }) => { await open(page); await scene(page, 'mosquito-bay', 90, ['a']); /* a finger on the glass brings the thumb buttons back */ await page.touchscreen.tap(190, 330); await shoot(page, '08-mobile-375'); }); });
});
