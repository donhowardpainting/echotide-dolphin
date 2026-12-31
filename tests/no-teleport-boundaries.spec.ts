import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** No edge of any sea is a wall, and none is a surprise: the way on is said first, and then swum or flown without a jump in the body or the lens. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_BOUNDARIES ?? '/workspace/shots/echotide-boundaries', SMALL = { width: 480, height: 300 }, HOME = 'caribbean', OPEN = 'open-ocean';
/** A shared machine can take seconds over one picture. */ test.describe.configure({ timeout: 600_000 });
let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /skipped a frame/.test(m.text())) errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const stats = (p: Page) => api(p, 'worldStats') as Promise<Snap>;
const open = async (p: Page, size = SMALL) => { await p.setViewportSize(size); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); await api(p, 'resume'); };
/** Be in a sea, in a body, with the cooldown of the last crossing long over. */
const put = async (p: Page, sea: string, form: string) => { await api(p, 'travelRegion', sea); if (form !== 'dolphin') await api(p, 'becomeForm', form); await api(p, 'step', 260); };
/** From somewhere exact (in the same breath, or the body would wander off first) go straight on, flat out, three steps of sea to each picture, writing everything down, until `sec` have passed or another sea has been reached and `more` seconds of it seen. */
const run = async (p: Page, at: readonly number[], sec: number, more = 2, ctl: Snap = { boost: true }, every = 1) => { /* the pictures in between bring steps of their own, which go by the keys */ if (ctl.boost) await p.keyboard.down('Shift'); const L = await (p.evaluate(async ([at, sec, more, ctl, every]) => {
  const e = (window as any).__echotide, from = e.worldStats().region, L: Snap[] = []; let left = Infinity; e.moveTo(...(at as number[]));
  for (let i = 0; i < (sec as number) * 20 && left-- > 0; i++) {
    e.step(3, ctl); /* the open sea on the way there needs few pictures */ if (i % 6 === 0 || (L[L.length - 1]?.heading && i % (every as number) === 0)) await new Promise((r) => requestAnimationFrame(r)); const s = e.worldStats(), h = document.querySelector('#heading-hint')!; if (s.region !== from && left === Infinity) left = (more as number) * 20;
    L.push({ region: s.region, form: e.form, to: s.crossing.to, haze: s.crossing.haze, heading: s.heading, hint: h.classList.contains('on') ? h.textContent : '', pos: e.position, v: e.velocity, yaw: e.heading, rate: e.movement.turnRate, speed: e.speed, cam: e.cameraOffset, camYaw: e.cameraYaw });
  } return L;
}, [at, sec, more, ctl, every] as const) as Promise<Snap[]>); if (ctl.boost) await p.keyboard.up('Shift'); return L; };
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), apart = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]));

/** Where each edge is approached from. The home reef's northern, eastern and southern ones lie beyond the wreck, the abyss and the kelp. */
const YAW = { N: 0, E: -Math.PI / 2, S: Math.PI, W: Math.PI / 2 } as const, NAMES: Record<string, string> = { chesapeake: 'Chesapeake', mediterranean: 'Mediterranean', antarctica: 'Antarctica', pacific: 'Pacific', arctic: 'Arctic', caribbean: 'Caribbean' };
const EDGES = [
  [HOME, 'N', 'chesapeake', [20, -6, -150]], [HOME, 'E', 'mediterranean', [130, -8, -20]], [HOME, 'S', 'antarctica', [14, -6, 78]], [HOME, 'W', 'pacific', [-34, -4, -96]],
  ['chesapeake', 'N', 'arctic', [14, -4, -76]], ['chesapeake', 'E', 'mediterranean', [66, -6, -22]], ['chesapeake', 'S', HOME, [14, -6, 32]], ['chesapeake', 'W', 'pacific', [-38, -6, -22]],
] as const;

function smoothly(L: Snap[], to: string, what: string) {
  /* the open ocean is what lies over an edge, and `to` is where the lane across it leads */ const at = L.findIndex((f) => f.region === OPEN), way = (f: Snap) => f.heading?.kind === 'on' && f.heading.to === to; expect(at, `${what}: the open ocean is reached, and nowhere else; last seen ${JSON.stringify(L[L.length - 1])}`).toBeGreaterThan(0); expect(L.slice(0, at).every((f) => f.region === L[0].region)).toBe(true);
  /* told, and told in time */ const said = L.findIndex(way), hazy = L.findIndex((f) => f.haze > 0); expect(said, `${what}: the hint comes`).toBeGreaterThanOrEqual(0); expect(hazy - said, `${what}: in good time`).toBeGreaterThan(0); const room = Math.hypot(L[hazy].pos[0] - L[said].pos[0], L[hazy].pos[2] - L[said].pos[2]); expect(room, `${what}: metres swum between the first word and the first haze`).toBeGreaterThan(20); expect(L[hazy].hint).toContain('Heading to'); expect(L[hazy].hint).toContain(NAMES[to]);
  /* never stopped, slowed or turned */ const go = L.slice(20), pace = go[0].speed; for (const f of go) { expect(turn(f.yaw, L[0].yaw), `${what}: heading at ${f.pos.map(Math.round)}`).toBeLessThan(0.12); expect(f.speed, `${what}: pace at ${f.pos.map(Math.round)}`).toBeGreaterThan(pace * 0.8); }
  expect(L[at].haze, `${what}: changed out of sight`).toBeGreaterThan(0.9); expect(apart(L[at].v, L[at - 1].v), `${what}: the same stroke`).toBeLessThan(1.2);
  /* and the lens rides along: between any two pictures it moves about the body no more than a fraction of its arm */ const arm = Math.hypot(...(L[at].cam as number[])); let most = 0; for (let i = 21; i < L.length; i++) most = Math.max(most, apart(L[i].cam, L[i - 1].cam)); const here = apart(L[at].cam, L[at - 1].cam); expect(here, `${what}: the lens at the change, of ${arm.toFixed(1)} m`).toBeLessThan(arm * 0.05); expect(most, `${what}: the lens at its most hurried`).toBeLessThan(arm * 0.12); expect(turn(L[at].camYaw, L[at - 1].camYaw)).toBeLessThan(0.03);
  console.log(`  ${what}: told ${room.toFixed(0)} m before the haze, lens moved ${(here * 100).toFixed(1)} cm of ${arm.toFixed(1)} m at the change, ${(most * 100).toFixed(1)} at most`);
}

for (const form of ['dolphin', 'bird']) for (const [from, way, to, [x, y, z]] of EDGES) test(`${form}: straight over the ${way} edge of the ${from}`, async ({ page }) => {
  await open(page); await put(page, from, form); smoothly(await run(page, [x, form === 'bird' ? 16 : y, z, YAW[way]], 24, 1.5), to, `${form} ${way} of ${from}`);
});

test('the kelp, the abyss and the wreck are places, not edges', async ({ page }) => {
  await open(page); for (const [name, at, yaw, far] of [['wreck', [20, -8, -92], YAW.N, 60], ['abyss', [84, -10, -20], YAW.E, 60], ['kelp', [14, -6, 60], YAW.S, 42]] as const) {
    await put(page, HOME, 'dolphin'); const all = await run(page, [...at, yaw], 5), n = all.findIndex((f) => apart(f.pos, [...at]) > far), L = all.slice(0, n); expect(n, `right into the ${name}`).toBeGreaterThan(0); expect(L.every((f) => f.region === HOME && !f.to && f.haze === 0), `sprinting into the ${name} goes to the ${name}`).toBe(true);
  }
});

test('straight back over the edge just crossed: no wall while the way is still closed', async ({ page }) => {
  await open(page); await put(page, 'chesapeake', 'dolphin'); let L = await run(page, [14, -6, 60, Math.PI], 20, 0); expect(L[L.length - 1].region).toBe(OPEN); const [x, y, z] = L[L.length - 1].pos;
  L = await run(page, [x, y, z, 0], 24, 1); const at = L.findIndex((f) => f.region !== OPEN); expect(at).toBeGreaterThan(0); expect(L[at].region).toBe('chesapeake'); for (const f of L) expect(turn(f.yaw, 0), `heading at ${f.pos.map(Math.round)}`).toBeLessThan(0.12);
  /* abroad the edge is nearer: turn about on arrival and it is reached at once */ const p = L[L.length - 1].pos; const B = await run(page, [p[0], p[1], p[2], Math.PI], 24, 1); for (const f of B) expect(turn(f.yaw, Math.PI), `heading at ${f.pos.map(Math.round)}`).toBeLessThan(0.12); expect(B[B.length - 1].region).toBe(OPEN); expect(B.filter((f) => f.region === 'chesapeake').slice(4, -1).every((f) => f.heading?.kind === 'on' && f.hint.includes('Heading to')), 'and it says so all the way').toBe(true);
});

test('letting go near an edge is a drift with a reason, and small bodies are told, not swapped', async ({ page }) => {
  await open(page); await put(page, 'chesapeake', 'dolphin'); const L = await run(page, [14, -6, 62, Math.PI], 6, 0, {}); expect(L.every((f) => f.region === 'chesapeake')).toBe(true); expect(L.some((f) => f.hint.includes('Drifting back into'))).toBe(true); for (let i = 1; i < L.length; i++) { expect(Math.abs(L[i].rate), 'a wide, easy turn, rad/s').toBeLessThan(1.2); if (turn(L[i].yaw, L[0].yaw) > 0.3 && turn(L[i].yaw, L[0].yaw) < 2) expect(L[i].heading?.kind, 'never turned without a word').toBe('back'); }
  await put(page, HOME, 'butterfly'); const B = await run(page, [-104, 6, -22, Math.PI / 2], 9, 0, { boost: true }, 6); expect(B.every((f) => f.region === HOME && f.form === 'butterfly'), 'still a butterfly').toBe(true); expect(B.some((f) => /too wide for a .+/.test(f.hint))).toBe(true);
});

/** Everything that can be on screen in play. Each must be inside the window, and the hint clear of all the others. */
const REST = ['.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest button', '#activity-pill', '#controls-bar', '.thint span', '.kit header p', '.kit-slot', '.act', '.dsh', '.stk', '.bec', '.rest', '.ret', '#region-pill', '#sonar-btn', '#depth-meter', '#sonar-readout', '#discovery-toast', '#region-banner', '.cf-line.on', '.cf-zoom', '.toast.on', '.trick.on', '.mm-map', '.mm-way', '.mm-zoom'];
async function clear(p: Page, what: string) {
  await expect(p.locator('#heading-hint'), what).toBeVisible({ timeout: 90_000 }); await p.waitForTimeout(700); const bad = await p.evaluate((qs) => { const seen = (q: string) => [...document.querySelectorAll(q)].filter((e) => (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => ({ q, b: e.getBoundingClientRect() })).filter((o) => o.b.width > 1 && o.b.height > 1), out: string[] = [], e = document.querySelector('#heading-hint')!, m = e.getBoundingClientRect(); if (m.left < 0 || m.top < 0 || m.right > innerWidth || m.bottom > innerHeight) out.push('it leaves the window'); if (e.scrollWidth > e.clientWidth + 1) out.push('it is cut short'); for (const { q, b } of qs.flatMap(seen)) if (m.left < b.right && b.left < m.right && m.top < b.bottom && b.top < m.bottom) out.push(`it overlaps ${q}`); return out; }, REST); expect(bad, what).toEqual([]);
}
const WEST = [-34, -4, -96, Math.PI / 2] as const;
/** Swim on until the hint is up, then hold everything still. */
const upTo = async (p: Page, at: readonly number[], metres: number) => { await p.evaluate(([at, m]) => { const e = (window as any).__echotide; e.moveTo(...(at as number[])); for (let i = 0; i < 400; i++) { e.step(3, { boost: true }); const h = e.worldStats().heading; if (h?.kind === 'on' && h.metres <= (m as number)) break; } e.freeze(); }, [at, metres] as const); const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + 3, { timeout: 180_000 }); };
const shot = async (p: Page, name: string) => { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png`, timeout: 120_000 }); };

test('desktop: the hint, the crossing and the far side', async ({ page }) => {
  await open(page, { width: 1280, height: 720 }); await put(page, HOME, 'dolphin'); await upTo(page, WEST, 32); await clear(page, 'at home'); await expect(page.locator('#heading-hint')).toContainText('Heading to Pacific Open Ocean'); await shot(page, '01-edge-hint-desktop');
  await api(page, 'resume'); await page.evaluate(async () => { const e = (window as any).__echotide; for (let i = 0; i < 600 && e.worldStats().crossing.haze < 0.55; i++) { e.step(2, { boost: true }); await new Promise((r) => requestAnimationFrame(r)); } e.freeze(); }); expect((await stats(page)).region).toBe(HOME); await shot(page, '02-mid-crossing');
  if ((await stats(page)).region === HOME) { const now = await api(page, 'snapshot') as Snap, L = await run(page, [...now.position, now.heading], 20, 0.2); expect(L[L.length - 1].region).toBe(OPEN); } else { expect((await stats(page)).region).toBe(OPEN); } await api(page, 'resume'); await expect(page.locator('#region-pill')).toContainText(/ocean|sea|gulf/i); expect((await stats(page)).voyage.to).toBe('pacific'); await expect.poll(async () => (await stats(page)).crossing.active, { timeout: 60_000 }).toBe(false); await api(page, 'freeze'); await shot(page, '03-after-crossing');
});
test.describe('phones', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const [width, height] of [[375, 812], [320, 568], [320, 640], [812, 375]]) test(`${width}x${height}: the hint keeps clear of everything`, async ({ page }) => {
    await open(page, { width, height }); await put(page, HOME, 'dolphin'); await upTo(page, WEST, 34); await clear(page, 'at home'); if (width === 375) await shot(page, '04-mobile-375');
    await api(page, 'resume'); await put(page, 'arctic', 'dolphin'); await upTo(page, [66, -14, -22, -Math.PI / 2], 34); await expect(page.locator('#heading-hint')).toContainText('Mariana Trench', { timeout: 90_000 }); await expect(page.locator('#region-banner')).toBeHidden({ timeout: 60_000 }); await clear(page, 'abroad, the longest name');
  });
});
