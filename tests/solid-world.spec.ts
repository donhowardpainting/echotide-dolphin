import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Solid things: nobody swims through them, those who can leap go over, those with feet or flippers climb out on top, and the polar seas are full of ice. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_SOLID ?? '/workspace/shots/echotide-solid-world';
const SMALL = { width: 640, height: 400 }, DESK = { width: 1280, height: 720 };

let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /skipped a frame/.test(m.text())) errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => { const d = (window as any).__echotide, v = d[f as string]; return typeof v === 'function' ? v(...(a as unknown[])) : v; }, [f, a] as const);
const frozen = async (p: Page, region?: string, q = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=dolphin`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); if (region) expect(await api(p, 'travelRegion', region)).toBe(true); };
const frames = async (p: Page, n = 3) => { const f = await p.evaluate(() => { const d = (window as any).__echotide; d.step(1); return d.frame; }); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 }); };
const shot = async (p: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await frames(p); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };

/** Drive the body at a solid for a while, and write down the closest it came to being inside anything and the furthest it moved in one step. */
const ram = (p: Page, form: string, kind: string, o: { depth?: number; angle?: number; steps?: number; least?: number } = {}) => p.evaluate(([form, kind, o]) => {
  const d = (window as any).__echotide, { depth = 3, angle = 0, steps = 260, least = 3.5 } = o as Snap; d.become(form); const s = d.solidList(kind).find((k: Snap) => k.radius >= least), size = d.bodySize; d.faceSolid(s.id, size * 0.6 + 4, depth, angle);
  let worst = 9, middle = 9, jump = 0, touched = false, prev = d.position as number[], stuck = 0, longest = 0; const v = { x: Math.sin(angle), z: Math.cos(angle) };
  for (let i = 0; i < steps; i++) { d.step(1, { direct: true, boost: true }); const q = d.solidState, at = d.position as number[], moved = Math.hypot(...at.map((c, k) => c - prev[k])); worst = Math.min(worst, q.clearance); middle = Math.min(middle, q.distance); jump = Math.max(jump, moved); touched ||= q.touching; stuck = moved < 0.004 ? stuck + 1 : 0; longest = Math.max(longest, stuck); prev = at; }
  /* on the far side, straight behind it, is where it would be had it gone through */ return { form, kind, worst, middle, jump, touched, longest, top: d.movement.maxSpeed, through: Math.abs((prev[0] - s.x) * v.z - (prev[2] - s.z) * v.x) < 0.6 && (prev[0] - s.x) * v.x + (prev[2] - s.z) * v.z < -s.radius };
}, [form, kind, o] as const);
const solid = (r: Awaited<ReturnType<typeof ram>>) => { const who = `${r.form} into ${r.kind}`; expect(r.touched, `${who}: they met`).toBe(true); expect(r.middle, `${who}: its middle is never inside`).toBeGreaterThan(0); expect(r.worst, `${who}: nor its flanks`).toBeGreaterThan(-0.15); expect(r.jump, `${who}: no jump`).toBeLessThan(0.5); expect(r.longest, `${who}: never stuck fast`).toBeLessThan(45); expect(r.through, `${who}: not out of the other side`).toBe(false); };

test('icebergs, floes, stacks and rocks stop a swimmer, and turn it along their side', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'arctic');
  for (const f of ['dolphin', 'orca', 'shark', 'fish', 'whale']) for (const k of ['iceberg', 'sea-stack']) solid(await ram(page, f, k, { depth: f === 'whale' ? 5 : 3 }));
  for (const a of [0.8, 2.1, 3.6, 5]) solid(await ram(page, 'dolphin', 'iceberg', { angle: a, depth: 2 }));
  /* up under the pack ice: a roof is as hard as a wall */ const under = await page.evaluate(() => { const d = (window as any).__echotide, s = d.solidList('floe').find((k: Snap) => k.radius > 6); d.become('dolphin'); d.moveTo(s.x, -6, s.z, 0); let top = -99, least = 9; for (let i = 0; i < 90; i++) { d.step(1, { direct: true, y: 1 }); const p = d.position; if (Math.hypot(p[0] - s.x, p[2] - s.z) < s.radius * 0.6) { top = Math.max(top, p[1]); least = Math.min(least, d.solidState.distance); } } return { top, least, touched: d.solidState.contact?.id === s.id }; });
  expect(under.touched).toBe(true); expect(under.top, 'under the ice, not up through it').toBeLessThan(-0.4); expect(under.least).toBeGreaterThan(0);
});

test('coral, boulders and wrecks are just as solid', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page);
  const wreck = await page.evaluate(() => { const d = (window as any).__echotide; d.warpBiome('wreck'); d.become('dolphin'); const h = d.solidList('wreck')[0], yaw = 0.42, out: Snap[] = []; for (const side of [-1, 1]) for (const along of [-5, 3]) { /* square on to her planking, amidships, from either beam */ const ax = Math.cos(yaw), az = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw), at = (k: number) => [h.x + ax * side * k + fx * along, h.z + az * side * k + fz * along]; const [x, z] = at(13); d.moveTo(x, h.y - 1.5, z, Math.atan2(ax * side, az * side)); let least = 9, inside = false, touched = false, was = 9; for (let i = 0; i < 200; i++) { d.step(1, { direct: true, boost: true }); const s = d.solidState, p = d.position, across = ((p[0] - h.x) * ax + (p[2] - h.z) * az) * side; least = Math.min(least, s.distance); touched ||= s.touching && s.contact.kind === 'wreck'; /* she may be passed under, or round, but not through her side */ inside ||= was > 0 && across <= 0 && p[1] > h.y - 4 && p[1] < h.y - 0.5 && Math.abs((p[0] - h.x) * fx + (p[2] - h.z) * fz) < 9; was = across; } out.push({ side, along, least, inside, touched }); } return out; });
  for (const w of wreck) { expect(w.touched, JSON.stringify(w)).toBe(true); expect(w.inside, `through the hull ${JSON.stringify(w)}`).toBe(false); expect(w.least).toBeGreaterThan(-0.1); }
  const coral = await page.evaluate(() => { const d = (window as any).__echotide; d.warpBiome('shallows'); d.become('dolphin'); let hits = 0, least = 9; for (const s of d.solidList('coral').filter((k: Snap) => k.radius > 0.9 && k.y < -3).slice(0, 5)) for (const a of [0, 2]) { d.faceSolid(s.id, 3, -s.y - 0.1, a); for (let i = 0; i < 60; i++) { d.step(1, { direct: true }); const q = d.solidState; if (q.touching) hits++; least = Math.min(least, q.distance); } } return { hits, least }; }); expect(coral.hits, 'coral is met').toBeGreaterThan(5); expect(coral.least, 'and not entered').toBeGreaterThan(-0.05);
  await api(page, 'travelRegion', 'great-barrier-reef'); /* reef heads top out near 16 m down, so meet them at their own height */ solid(await ram(page, 'dolphin', 'coral', { depth: 18, least: 2.2 })); await api(page, 'travelRegion', 'pacific'); solid(await ram(page, 'orca', 'sea-stack', { depth: 4 }));
});

test('the wildlife keeps out of the ice too', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'arctic'); const r = await page.evaluate(() => { const d = (window as any).__echotide; d.step(240); let deep = 0, n = 0, who = ''; for (let k = 0; k < 40; k++) { d.step(30); for (const w of d.wildlife) { if (w.eaten || w.player) continue; n++; const q = d.solidDistance(...w.position); if (q < -deep) { deep = -q; who = `${w.form} ${q}`; } } } return { deep, n, who, ice: d.solidCounts }; });
  expect(r.n).toBeGreaterThan(400); expect(r.deep, `nobody has their middle in the ice: ${r.who}`).toBeLessThan(0.12);
});

test('a dolphin, an orca and a sea lion leap clean over an iceberg and a skerry', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'arctic');
  const leaps = await page.evaluate(() => { const d = (window as any).__echotide, out: Snap[] = [], low = (k: string, most: number) => d.solidList(k).filter((s: Snap) => s.peak < most).sort((a: Snap, b: Snap) => b.peak - a.peak)[0]; for (const form of ['dolphin', 'orca', 'sea-lion']) for (const s of [low('iceberg', 1), low('sea-stack', 2)]) {
    d.become(form); d.faceSolid(s.id, 9, 3, 0); let air = 0, peak = 0, least = 9, hit = false, over = false; for (let i = 0; i < 300; i++) { d.step(1, { direct: true, boost: true, y: air ? 0 : 1 }); const p = d.position; if (!d.breaching) { if (air) break; continue; } air++; peak = Math.max(peak, p[1]); const q = d.solidState; least = Math.min(least, q.distance); hit ||= q.touching; if (d.solidTop(s.id, p[0], p[2]) !== null && p[1] > d.solidTop(s.id, p[0], p[2])) over = true; } out.push({ form, kind: s.kind, top: s.peak, air, peak, least, hit, over, beyond: d.position[2] < s.z }); } return out; });
  console.log(leaps.map((l) => `  ${l.form} over ${l.kind} ${l.top.toFixed(1)} m: ${l.peak.toFixed(1)} m up, ${l.air} steps, ${l.least.toFixed(2)} m to spare`).join('\n'));
  for (const l of leaps) { const who = `${l.form} over ${l.kind}`; expect(l.air, `${who} is airborne`).toBeGreaterThan(20); expect(l.over, `${who}: right over the top of it`).toBe(true); expect(l.peak, who).toBeGreaterThan(l.top); expect(l.hit, `${who}: without touching`).toBe(false); expect(l.beyond, `${who}: down on the far side`).toBe(true); }
});

test('those who come down on the ice without legs slide off again', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'arctic'); const r = await page.evaluate(() => { const d = (window as any).__echotide, s = d.solidList('floe').find((k: Snap) => k.radius > 6); d.become('dolphin'); d.dropOn(s.id, 2); let n = 0; let least = 9; while (n < 900 && d.breaching) { d.step(1, {}); least = Math.min(least, d.solidState.distance); n++; } return { n, least, y: d.position[1], out: d.breaching }; });
  expect(r.least, 'on the ice and not in it').toBeGreaterThan(0); expect(r.out, 'back in the sea').toBe(false); expect(r.n).toBeGreaterThan(20);
});

const OUT: [form: string, kind: string, ctl: object][] = [['sea-lion', 'floe', { direct: true }], ['sea-lion', 'iceberg', { direct: true }], ['crab', 'floe', { y: 1 }], ['frog', 'floe', { direct: true }], ['chicken', 'floe', { y: 1 }], ['chicken', 'iceberg', { y: 1 }]];
test('sea lions, crabs, frogs and hens climb out onto the ice, rest there, and go back in', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'arctic');
  for (const [form, kind, ctl] of OUT) {
    const r = await page.evaluate(([form, kind, ctl]) => { const d = (window as any).__echotide; d.become(form); const s = d.solidList(kind).find((k: Snap) => k.peak < 2 && k.radius > 2.8); d.faceSolid(s.id, 2, 0.35, 0); let n = 0, jump = 0, climbed = false, prev = d.position; for (; n < 700 && !d.solidState.hauledOut; n++) { d.step(1, ctl); const p = d.position; jump = Math.max(jump, Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])); prev = p; climbed ||= d.solidState.climbing; } const at = d.solidState; d.step(240); return { n, jump, climbed, at, rest: d.solidState, y: d.position[1], region: d.worldStats().region }; }, [form, kind, ctl] as const), who = `${form} onto ${kind}`;
    expect(r.at.hauledOut, `${who} in ${r.n} steps`).toBe(true); expect(r.climbed, `${who} by climbing`).toBe(true); expect(r.jump, `${who} smoothly`).toBeLessThan(0.3); expect(r.rest.hauledOut, `${who} and stays`).toBe(true); expect(r.rest.on.kind).toBe(kind); expect(Math.abs(r.y - r.rest.deckHeight), `${who}: standing on it`).toBeLessThan(0.4); expect(r.region, 'still in the Arctic').toBe('arctic');
  }
  const back = await page.evaluate(() => { const d = (window as any).__echotide; d.become('sea-lion'); const s = d.solidList('floe').find((k: Snap) => k.peak < 2 && k.radius > 2.8 && k.radius < 6); d.standOn(s.id); d.step(30); const on = d.solidState.hauledOut; let n = 0; for (; n < 900 && !/swim|glide/.test(d.movement.verb); n++) d.step(1, { y: 1 }); d.step(60, { direct: true, y: -0.6 }); return { on, n, y: d.position[1], q: d.solidState }; }); expect(back.on).toBe(true); expect(back.n, 'off the edge').toBeLessThan(900); expect(back.y).toBeLessThan(0); expect(back.q.hauledOut).toBe(false);
});

test('a gull lands on an iceberg, folds its wings, and leaves when it likes', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'antarctica'); const r = await page.evaluate(() => { const d = (window as any).__echotide; d.become('bird'); const s = d.solidList('iceberg').find((k: Snap) => k.radius > 6); d.faceSolid(s.id, 14, -(s.peak + 3), 0); let n = 0; for (; n < 700 && !d.solidState.perched; n++) d.step(1, { direct: true, y: -0.4, slow: 1 }); const down = d.solidState; d.step(200); const rest = d.solidState, y = d.position[1], v = d.speed; d.step(60, { direct: true, y: 1, boost: true }); return { n, down, rest, y, v, after: d.solidState, up: d.position[1] }; });
  expect(r.down.perched, `down in ${r.n}`).toBe(true); expect(r.rest).toMatchObject({ perched: true, hauledOut: true, verb: 'perch' }); expect(r.v).toBeLessThan(0.1); expect(Math.abs(r.y - r.rest.deckHeight)).toBeLessThan(0.4); expect(r.after.perched).toBe(false); expect(r.up).toBeGreaterThan(r.y + 1);
});

test('at home, a hen and a crab get up on the rocks of the shore', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); for (const form of ['chicken', 'crab']) {
    const r = await page.evaluate((form) => { const d = (window as any).__echotide; d.become(form); let best: Snap | null = null; for (const s of d.solidList(form === 'crab' ? 'coral' : 'rock').filter((k: Snap) => k.radius > 0.5 && k.radius < 2.2)) for (const a of [0, 1.6, 3.1, 4.7]) { const x = s.x + Math.sin(a) * (s.radius + 0.5), z = s.z + Math.cos(a) * (s.radius + 0.5); d.moveTo(x, 40, z, a); const g = d.groundHeight; if (form === 'chicken' ? g < 0 : g < -20 || g > -1) continue; if (s.peak - g > 2.4 || s.peak - g < 0.3) continue; d.moveTo(x, g + 0.17, z, a); for (let n = 0; n < 420; n++) { d.step(1, { y: 1 }); const q = d.solidState; if (q.hauledOut && q.on.id === s.id && d.position[1] > s.peak - 0.25) return { ok: true, n, gain: d.position[1] - g }; } best = { g, peak: s.peak, q: d.solidState }; } return { ok: false, best }; }, form); expect(r.ok, `${form} ${JSON.stringify(r)}`).toBe(true);
  }
});

test('the polar seas are full of ice, drawn cheaply at every quality', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); const least: Record<string, Snap> = { antarctica: { iceberg: 22, floe: 20, 'sea-stack': 4 }, arctic: { iceberg: 18, floe: 55, 'sea-stack': 4 } };
  for (const [id, want] of Object.entries(least)) {
    await api(page, 'travelRegion', id); const c = await api(page, 'solidCounts') as Snap; for (const [k, n] of Object.entries(want)) expect(c[k], `${id} ${k}`).toBeGreaterThanOrEqual(n as number); const all = await api(page, 'solidList') as Snap[], at = await api(page, 'position') as number[]; expect(all.every((s) => Math.hypot(s.x - at[0], s.z - at[2]) > s.radius * 0.6), 'the way in is open').toBe(true);
    const low = all.filter((s) => s.kind === 'iceberg' && s.peak < 1.8).length; expect(low, 'some can be leapt').toBeGreaterThan(5); expect(all.filter((s) => s.kind === 'iceberg' && s.peak > 2.5).length, 'and some tower').toBeGreaterThan(3);
    const line: string[] = []; for (const q of ['auto', 'high', 'medium', 'low']) { await api(page, 'setQuality', q); await api(page, 'step', 5); await frames(page); const s = await api(page, 'worldStats') as Snap; expect(s.drawCalls, `${id} at ${q}`).toBeLessThan(180); expect((await api(page, 'solidCounts')), 'what is solid does not depend on the picture').toEqual(c); line.push(`${q} ${s.drawCalls} calls ${(s.triangles / 1e6).toFixed(2)}M`); } console.log(`  ${id}: ${line.join(', ')}`);
    const ms = await page.evaluate(() => { const d = (window as any).__echotide, t = performance.now(); d.step(120); return (performance.now() - t) / 120; }); console.log(`  ${id}: ${ms.toFixed(2)} ms a step`); expect(ms, 'a step is a small part of a frame').toBeLessThan(12);
  }
});

const CHROME = ['.id', '#menu-btn', '.rail-pill', '#region-pill', '#sonar-btn', '#depth-meter', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]', '.act', '.dsh', '.stk', '#minimap'];
/** Nothing off the side, and nothing on top of anything else. */
const tidy = async (p: Page, where: string) => expect(await p.evaluate((sel) => {
  const all = sel.flatMap((s) => [...document.querySelectorAll<HTMLElement>(s)]).filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), out: string[] = [], name = (e: Element) => e.id || e.className.toString(); if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide');
  for (const [i, a] of all.entries()) { const r = a.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) out.push(`${name(a)} runs off the side`); for (const b of all.slice(i + 1)) { if (a.contains(b) || b.contains(a)) continue; const q = b.getBoundingClientRect(); if (r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1) out.push(`${name(a)} over ${name(b)}`); } } return out;
}, CHROME), where).toEqual([]);
for (const [name, size, touch] of [['desktop', DESK, false], ['390', { width: 390, height: 844 }, true], ['320', { width: 320, height: 568 }, true]] as const)
  test.describe(name, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });
    test(`how it looks: ${name}`, async ({ page }) => {
      await frozen(page, 'antarctica', touch ? 'mobile' : 'high'); const set = (f: string) => page.evaluate(f); const D = 'const d = window.__echotide, L = (k, a, b) => d.solidList(k).filter((s) => s.radius > a && s.radius < b);';
      await set(`{ ${D} d.become('dolphin'); d.faceSolid(L('iceberg', 6, 99)[0].id, 7, 3, 0.3); d.step(20, { direct: true }); }`); await tidy(page, 'beside an iceberg'); await shot(page, `01-iceberg-under-water-${name}`);
      await set(`{ ${D} d.travelRegion('arctic'); const s = L('iceberg', 0, 99).filter((k) => k.peak < 1).sort((a, b) => b.peak - a.peak)[0]; d.faceSolid(s.id, 9, 3, 0); let over = false; for (let i = 0; i < 260 && !over; i++) { d.step(1, { direct: true, boost: true, y: d.breaching ? 0 : 1 }); const p = d.position; over = d.breaching && d.solidTop(s.id, p[0], p[2]) !== null; } }`); expect(await api(page, 'breaching')).toBe(true); await tidy(page, 'over an iceberg'); await shot(page, `02-leap-over-iceberg-${name}`);
      await set(`{ ${D} d.become('sea-lion'); d.standOn(L('floe', 4, 99)[0].id); d.step(40); }`); expect(await api(page, 'solidState')).toMatchObject({ hauledOut: true }); await frames(page, 4); await expect(page.locator('.id')).toContainText('On the ice'); await tidy(page, 'hauled out'); await shot(page, `03-sea-lion-hauled-out-${name}`);
      await set(`{ ${D} d.become('bird'); d.standOn(L('iceberg', 6, 99)[0].id); d.step(90); }`); expect(await api(page, 'solidState')).toMatchObject({ perched: true }); await tidy(page, 'perched'); await shot(page, `04-gull-on-iceberg-${name}`);
      await set(`{ ${D} d.faceSolid(L('sea-stack', 0, 99).sort((a, b) => b.peak - a.peak)[0].id, 22, -9, 0.6); d.step(4, { direct: true }); }`); await tidy(page, 'over the pack'); await shot(page, `05-arctic-stacks-and-floes-${name}`);
      if (!touch) { await set(`{ ${D} d.travelRegion('antarctica'); d.faceSolid(L('sea-stack', 0, 99)[0].id, 26, -12, 2.2); d.step(4, { direct: true }); }`); await shot(page, '06-antarctica-from-the-air-desktop'); await set(`{ ${D} d.travelRegion('great-barrier-reef'); d.become('dolphin'); d.faceSolid(L('sea-stack', 0, 99)[0].id, 7, 4, 0); d.step(10, { direct: true }); }`); await shot(page, '07-reef-stack-desktop'); }
    });
  });
