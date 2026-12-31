import { expect, test, type Page } from '@playwright/test';

/** From one sea into another without a cut: built on the way there, changed behind haze in a single short frame, and never a veil or a stop. */
type Snap = Record<string, any>;
const OPEN = 'open-ocean';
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

/** One change of sea, written down from well before to well after. */
function unseen(L: Snap[], from: string, to: string) {
  const at = L.findIndex((f) => f.region === to), a = L[at - 1], b = L[at], sorted = L.slice(2).map((f) => f.ms).sort((x, y) => x - y); expect(at, `${from} to ${to}`).toBeGreaterThan(5);
  expect(L.some((f) => f.veil), 'nothing is drawn over the sea').toBe(false); expect(L.filter((f, i) => i && f.region !== L[i - 1].region).map((f) => f.region), 'over the edge once, and once only').toEqual([to]); expect(L.slice(0, at).every((f) => f.loaded[0] === from), 'the old sea stays until the new one is in').toBe(true);
  const begun = L.findIndex((f) => f.C.preparing === to), hazy = L.findIndex((f) => f.C.haze > 0); expect(begun).toBeGreaterThanOrEqual(0); expect(begun, 'begun on well before the haze').toBeLessThan(hazy - 5); expect(b.C.haze, 'changed out of sight').toBeGreaterThan(0.9);
  for (let i = 1; i < L.length; i++) expect(Math.abs(L[i].C.haze - L[i - 1].C.haze), 'the haze never jumps').toBeLessThan(0.12);
  /* the same stroke carries on: speed, heading and depth */ expect(b.speed).toBeGreaterThan(a.speed * 0.9); expect(Math.abs(b.yaw - a.yaw)).toBeLessThan(0.1); expect(Math.abs(b.pos[1] - a.pos[1])).toBeLessThan(1); expect(Math.min(...L.slice(3).map((f) => f.speed))).toBeGreaterThan(4);
  /* and the colour of the water is never seen to change */ const d = (p: number[], q: number[]) => Math.hypot(...p.map((x, i) => x - q[i])), whole = d(L[0].water, L[L.length - 1].water), most = Math.max(...L.slice(1).map((f, i) => d(f.water, L[i].water))); /* water is reported to four decimals; a neighbouring open sea can be nearly the same colour */ expect(most, `of ${whole.toFixed(3)} in all`).toBeLessThan(Math.max(whole * 0.2, 0.001));
  expect(b.C.took, 'the change itself, ms').toBeLessThan(120); console.log(`  ${from} to ${to}: change ${b.C.took} ms, longest step ${Math.max(...L.map((f) => f.C.longest))} ms, frame ${Math.round(b.ms)} ms, median ${Math.round(sorted[sorted.length >> 1])}, worst ${Math.round(sorted[sorted.length - 1])}`);
}
const reach = async (p: Page, to: string) => { await expect.poll(async () => (await stats(p)).region, { timeout: 150_000 }).toBe(to); if (to === OPEN) await expect(p.locator('#heading-hint')).toHaveClass(/on/); else await expect(p.locator('#region-banner')).toHaveClass(/on/); await idle(p); };

/* the open ocean lies between any two seas: over the edge into it, along the lane, and in at the far side. The middle of the lane is skipped, not the ends. */
for (const [from, to, u, v, yaw] of [['chesapeake', 'caribbean', 0, 50, Math.PI], ['pacific', 'great-barrier-reef', 0, 50, Math.PI], ['mediterranean', 'mariana-trench', 50, 0, -Math.PI / 2]] as const)
  test(`${from} to ${to}, swimming all the way`, async ({ page }) => {
    await setOff(page, from, u, v, yaw); await reach(page, OPEN); unseen(await log(page), from, OPEN); const V = (await stats(page)).voyage; expect(V.from).toBe(from); expect(V.to).toBe(to); expect(V.total, 'as far as it is on the Earth, km').toBeGreaterThan(1000);
    await api(page, 'sailOn', 1 - 200 / (V.metres + 1)); await page.waitForTimeout(500); await watch(page); await reach(page, to); await page.keyboard.up('Shift'); unseen(await log(page), OPEN, to); expect((await stats(page)).voyage).toBeNull();
  });

test('turning back at the edge calls it off', async ({ page }) => {
  await setOff(page, 'arctic', -80, 0, Math.PI / 2); await expect.poll(async () => (await stats(page)).crossing.haze, { timeout: 90_000 }).toBeGreaterThan(0.05); await api(page, 'moveTo', 14 - 40, -7, -22, -Math.PI / 2); await expect.poll(async () => { const C = (await stats(page)).crossing; return C.active; }, { timeout: 60_000 }).toBe(false); await page.keyboard.up('Shift'); expect((await stats(page)).region).toBe('arctic'); expect((await log(page)).every((f) => f.region === 'arctic')).toBe(true);
});

test('fast travel swims in through haze, and nothing adds up', async ({ page }) => {
  await api(page, 'travelRegion', 'arctic'); await api(page, 'step', 5); await page.waitForTimeout(1500); const fresh = (await stats(page)).geometries; await api(page, 'travelRegion', 'chesapeake'); await api(page, 'resume'); await watch(page);
  await api(page, 'openWorldMap', 'map'); await page.locator('[data-pin=arctic] .hit').click(); await page.locator('.wm-go').click(); await expect(page.locator('#world-map')).toBeHidden(); await expect.poll(async () => (await stats(page)).region, { timeout: 120_000 }).toBe('arctic'); await idle(page);
  const L = await log(page), at = L.findIndex((f) => f.region === 'arctic'); expect(L[at].C.haze).toBeGreaterThan(0.9); expect(L[at].C.took).toBeLessThan(120); expect(L.some((f) => f.veil)).toBe(false); const s = await stats(page); expect(s.loadedRegions).toEqual(['arctic']); expect(Math.abs(s.geometries - fresh), 'everything of the old sea was given back').toBeLessThanOrEqual(8);
});

/** Run the sea on its own, a second at a time, and say where the body went. Frames go by in between, as in play. */
const drift = async (p: Page, seconds: number) => { const o: { region: string; r: number; x: number; z: number; to: string | null }[] = []; for (let i = 0; i < seconds; i++) o.push(await p.evaluate(() => { const e = (window as any).__echotide; e.step(60); const [x, , z] = e.position, s = e.worldStats(); return { region: s.region, r: Math.hypot(x - 14, z + 22), x, z, to: s.crossing.to }; })); return o; };

/** Metres inside the edge. The home reef is a circle with three places of its own reaching out of it: the kelp, the abyss and the wreck. */
const within = (sea: string, q: { r: number; x: number; z: number }) => sea !== 'caribbean' ? 108 - q.r : Math.max(118 - q.r, ...[[14, 90, 42], [132, -20, 56], [20, -150, 52]].map(([x, z, r]) => r - Math.hypot(q.x - x, q.z - z)));

test('left alone near an edge, nobody ever leaves their sea', async ({ page }) => {
  await api(page, 'resume'); for (const [sea, u, v, yaw] of [['chesapeake', 0, 100, Math.PI], ['great-barrier-reef', -96, 0, Math.PI / 2], ['caribbean', -80, 80, Math.PI * 0.75]] as const) {
    await api(page, 'travelRegion', sea); await api(page, 'step', 240); await api(page, 'moveTo', 14 + u, -7, -22 + v, yaw); const P = await drift(page, 60); console.log(`  alone in ${sea}: ${P.filter((_, i) => i % 6 === 0).map((q) => Math.round(within(sea, q))).join(' ')} m inside the edge`);
    expect(P.every((q) => q.region === sea && !q.to), `never out of ${sea}`).toBe(true); const left = P.map((q) => within(sea, q)); expect(Math.min(...left), 'never far over the edge').toBeGreaterThan(-12); expect(Math.min(...left.slice(15)), `and well inside it from then on: ${left.map(Math.round)}, last at ${Math.round(P[59].x)}, ${Math.round(P[59].z)}`).toBeGreaterThan(0); expect(Math.hypot(P[59].x - P[30].x, P[59].z - P[30].z), 'and still going places').toBeGreaterThan(5);
  }
});

test('nor do the other animals hang about an edge', async ({ page }) => {
  await api(page, 'resume'); await api(page, 'travelRegion', 'chesapeake'); await api(page, 'step', 60 * 45); const seen = new Map<string, number[]>(); for (let i = 0; i < 20; i++) { await api(page, 'step', 60); for (const c of (await page.evaluate(() => (window as any).__echotide.wildlife)) as Snap[]) seen.set(`${c.form} ${c.id}`, [...(seen.get(`${c.form} ${c.id}`) ?? []), Math.hypot(c.position[0] - 14, c.position[2] + 22)]); }
  for (const [id, r] of seen) { let over = 0; for (let i = 1; i < r.length; i++) if (r[i] > 108 !== r[i - 1] > 108) over++; expect(over, `${id}: ${r.map(Math.round)}`).toBeLessThan(2); }
});
