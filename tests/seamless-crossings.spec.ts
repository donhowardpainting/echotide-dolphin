import { expect, test, type Page } from '@playwright/test';

/** From one sea into another without a cut: built on the way there, changed behind haze in a single short frame, and never a veil or a stop. */
type Snap = Record<string, any>;
let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /skipped a frame/.test(m.text())) errors.push(m.text().slice(0, 400)); }); await page.setViewportSize({ width: 640, height: 400 }); await page.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const stats = (p: Page) => api(p, 'worldStats') as Promise<Snap>;
/** Write down every frame from now on. */
const watch = (p: Page) => p.evaluate(() => { const w = window as any, L: unknown[] = (w.__log = []); let last = performance.now(); const f = () => { if (w.__log !== L) return; const now = performance.now(), e = w.__echotide, s = e.worldStats(); L.push({ ms: now - last, region: s.region, loaded: s.loadedRegions, C: s.crossing, water: s.light.water, pos: e.position, speed: e.speed, yaw: e.heading, veil: !!document.querySelector('.warp.on') }); last = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const log = (p: Page) => p.evaluate(() => (window as any).__log) as Promise<Snap[]>;
const idle = (p: Page) => expect.poll(async () => { const { active, retiring, preparing } = (await stats(p)).crossing; return !active && !retiring && !preparing; }, { timeout: 120_000, message: 'the haze clears and the old sea is given back' }).toBe(true);
/** Off toward an edge at full speed. */
async function setOff(p: Page, from: string, u: number, v: number, yaw: number) { await api(p, 'resume'); await api(p, 'travelRegion', from); await api(p, 'step', 200); await api(p, 'moveTo', 14 + u, -7, -22 + v, yaw); await watch(p); await p.keyboard.down('Shift'); }

for (const [from, to, u, v, yaw] of [['chesapeake', 'caribbean', 0, 50, Math.PI], ['pacific', 'great-barrier-reef', 0, 50, Math.PI], ['mediterranean', 'mariana-trench', 50, 0, -Math.PI / 2]] as const)
  test(`${from} to ${to}, swimming all the way`, async ({ page }) => {
    await setOff(page, from, u, v, yaw); await expect.poll(async () => (await stats(page)).region, { timeout: 150_000 }).toBe(to); await expect(page.locator('#region-banner')).toHaveClass(/on/); await idle(page); await page.keyboard.up('Shift');
    const L = await log(page), at = L.findIndex((f) => f.region === to), a = L[at - 1], b = L[at], sorted = L.slice(2).map((f) => f.ms).sort((x, y) => x - y); expect(at).toBeGreaterThan(5);
    expect(L.some((f) => f.veil), 'nothing is drawn over the sea').toBe(false); expect(L.every((f) => f.region === from || f.region === to)).toBe(true); expect(L.slice(0, at).every((f) => f.loaded[0] === from), 'the old sea stays until the new one is in').toBe(true);
    const begun = L.findIndex((f) => f.C.preparing === to), hazy = L.findIndex((f) => f.C.haze > 0); expect(begun).toBeGreaterThanOrEqual(0); expect(begun, 'begun on well before the haze').toBeLessThan(hazy - 5); expect(b.C.haze, 'changed out of sight').toBeGreaterThan(0.9);
    for (let i = 1; i < L.length; i++) expect(Math.abs(L[i].C.haze - L[i - 1].C.haze), 'the haze never jumps').toBeLessThan(0.12);
    /* the same stroke carries on: speed, heading and depth */ expect(b.speed).toBeGreaterThan(a.speed * 0.9); expect(Math.abs(b.yaw - a.yaw)).toBeLessThan(0.1); expect(Math.abs(b.pos[1] - a.pos[1])).toBeLessThan(1); expect(Math.min(...L.slice(3).map((f) => f.speed))).toBeGreaterThan(4);
    /* and the colour of the water is never seen to change */ const d = (p: number[], q: number[]) => Math.hypot(...p.map((x, i) => x - q[i])), whole = d(L[0].water, L[L.length - 1].water), most = Math.max(...L.slice(1).map((f, i) => d(f.water, L[i].water))); expect(most, `of ${whole.toFixed(3)} in all`).toBeLessThan(whole * 0.2);
    expect(b.C.took, 'the change itself, ms').toBeLessThan(120); console.log(`  ${from} to ${to}: change ${b.C.took} ms, longest step ${Math.max(...L.map((f) => f.C.longest))} ms, frame ${Math.round(b.ms)} ms, median ${Math.round(sorted[sorted.length >> 1])}, worst ${Math.round(sorted[sorted.length - 1])}`);
  });

test('turning back at the edge calls it off', async ({ page }) => {
  await setOff(page, 'arctic', -80, 0, Math.PI / 2); await expect.poll(async () => (await stats(page)).crossing.haze, { timeout: 90_000 }).toBeGreaterThan(0.05); await api(page, 'moveTo', 14 - 40, -7, -22, -Math.PI / 2); await expect.poll(async () => { const C = (await stats(page)).crossing; return C.active; }, { timeout: 60_000 }).toBe(false); await page.keyboard.up('Shift'); expect((await stats(page)).region).toBe('arctic'); expect((await log(page)).every((f) => f.region === 'arctic')).toBe(true);
});

test('fast travel swims in through haze, and nothing adds up', async ({ page }) => {
  await api(page, 'travelRegion', 'arctic'); await api(page, 'step', 5); await page.waitForTimeout(1500); const fresh = (await stats(page)).geometries; await api(page, 'travelRegion', 'chesapeake'); await api(page, 'resume'); await watch(page);
  await api(page, 'openWorldMap', 'map'); await page.locator('[data-pin=arctic] .hit').click(); await page.locator('.wm-go').click(); await expect(page.locator('#world-map')).toBeHidden(); await expect.poll(async () => (await stats(page)).region, { timeout: 120_000 }).toBe('arctic'); await idle(page);
  const L = await log(page), at = L.findIndex((f) => f.region === 'arctic'); expect(L[at].C.haze).toBeGreaterThan(0.9); expect(L[at].C.took).toBeLessThan(120); expect(L.some((f) => f.veil)).toBe(false); const s = await stats(page); expect(s.loadedRegions).toEqual(['arctic']); expect(Math.abs(s.geometries - fresh), 'everything of the old sea was given back').toBeLessThanOrEqual(8);
});
