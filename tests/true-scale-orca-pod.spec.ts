import { expect, test, type Page } from '@playwright/test';
import { ATTACKS, COMMANDS, DIFFICULTIES, HuntCore, phaseOf, simulateHuntFight, simulateHuntMatrix, telegraphSec, ZONES, zoneAt, type FightRow, type HuntTarget } from '../src/creatures/HuntCore';
import { computeGiantCameraPullback, computeHitboxRadius, computeSpawnSpacing, getScaleSpec, SCALE_IDS, SCALE_TABLE } from '../src/creatures/ScaleTable';
import { SpatialHash } from '../src/creatures/SpatialHash';

type Any = Record<string, any>;
const LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 };
let errors: string[] = [];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const stats = (p: Page) => api(p, 'podStats') as Promise<Any>;
const frames = async (p: Page, n = 2) => { const f = await get(p, 'frame'); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 90_000 }); };
const open = async (p: Page, size = LAPTOP) => { await p.setViewportSize(size); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
/** What is on the glass must be inside it, and nothing of the hunt may lie over anything else. */
const clear = (p: Page) => p.evaluate(() => {
  const mine = ['.hunt-m.sync', '.hunt-m.power', '.hunt-m.air', '.hunt-row button', '.hunt-foot button', '#hunt-boss'], rest = ['.id', '.more', '.rail-pill', '#scale-rail', '#biome-badge', '#boss-bar', '.kit-slot', '.act', '.dsh', '.stk', '.bec', '.rest', '.cf-zoom', '.menu-btn'];
  const box = (qs: string[]) => qs.flatMap((q) => [...document.querySelectorAll(q)].flatMap((e, i) => { const r = e.getBoundingClientRect(); return r.width && r.height && (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [{ q: `${q}#${i}`, l: r.left, t: r.top, r: r.right, b: r.bottom }] : []; }));
  const a = box(mine), b = box(rest), bad: string[] = []; a.forEach((x, i) => { if (x.l < 0 || x.t < 0 || x.r > innerWidth || x.b > innerHeight) bad.push(`${x.q} off screen`); for (const y of [...b, ...a.slice(i + 1)]) if (x.l < y.r - 0.5 && y.l < x.r - 0.5 && x.t < y.b - 0.5 && y.t < x.b - 0.5) bad.push(`${x.q} over ${y.q}`); }); return { shown: a.length, bad };
});

// ------------------------------------------------------------ the rules, with no browser in the way
test('scale table: true sizes, in the right order, and everything that follows from them grows with them', () => {
  const m = (id: string) => getScaleSpec(id).metres; expect([m('dolphin'), m('shark'), m('orca'), m('whale'), m('megalodon'), m('blue-whale')]).toEqual([2.8, 5.5, 7, 15, 17, 28]); expect([m('manta'), m('turtle'), m('giant-squid'), m('kraken'), m('leviathan'), m('crab'), m('fish')]).toEqual([5, 1.2, 12, 18, 24, 0.12, 0.4]);
  expect(m('blue-whale') / m('dolphin'), 'ten dolphins long').toBeCloseTo(10, 5); expect(Math.max(...SCALE_IDS.map(m))).toBe(28);
  const by = [...SCALE_IDS].sort((a, b) => m(a) - m(b)); by.slice(1).forEach((id, i) => { const a = by[i]; if (m(a) === m(id)) return; expect(computeHitboxRadius(id), `${id} is easier to hit than ${a}`).toBeGreaterThan(computeHitboxRadius(a)); expect(computeSpawnSpacing(id, id), `${id} wants more room than ${a}`).toBeGreaterThan(computeSpawnSpacing(a, a)); });
  for (const id of SCALE_IDS) { const s = SCALE_TABLE[id]; expect(s.bodyRadius, id).toBeLessThan(s.metres / 2); expect(s.hitboxRadius, id).toBeGreaterThanOrEqual(s.bodyRadius); expect(s.mass).toBeGreaterThan(0); expect(s.speedScale).toBeGreaterThan(0); } expect(computeSpawnSpacing('orca', 'dolphin')).toBe(computeSpawnSpacing('dolphin', 'orca'));
  const at = (x: number) => ({ x, y: 0, z: 0 }), back = (x: number) => computeGiantCameraPullback(at(0), [{ id: 'blue-whale', pos: at(x) }]); expect(back(10)).toBeGreaterThan(back(40)); expect(back(40)).toBeGreaterThan(back(70)); expect(back(200)).toBe(0); expect(computeGiantCameraPullback(at(0), [{ id: 'dolphin', pos: at(1) }])).toBe(0);
});

test('spatial hash: finds every neighbour a search of everybody would, and looks at far fewer', () => {
  const n = 80, h = new SpatialHash(n, 6), P = Array.from({ length: n }, (_, i) => [Math.sin(i * 12.9) * 45, Math.cos(i * 7.3) * 12, Math.sin(i * 3.7 + 1) * 45]), out = new Int32Array(n); P.forEach(([x, y, z], i) => h.insert(i, x, y, z)); expect(h.size).toBe(n);
  for (let i = 0; i < n; i++) { const [x, y, z] = P[i], c = h.query(x, y, z, 7, out), got = [...out.slice(0, c)].sort((a, b) => a - b), want = P.flatMap((q, k) => (Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= 7 ? [k] : [])); for (const k of want) expect(got, `near ${i}`).toContain(k); expect(c).toBeLessThan(n / 2); } h.clear(); expect(h.query(0, 0, 0, 50, out)).toBe(0);
});

test('orca combat rules: zones, stamina, breath, timing with the pod, and a warning you can answer', () => {
  expect([zoneAt(1, 0, 0), zoneAt(0, 1, 0), zoneAt(0, 0.2, -1), zoneAt(0, 0, 1), zoneAt(-0.9, 1, 0)]).toEqual(['head', 'flank', 'belly', 'back', 'tail']); expect(ZONES.flank).toEqual({ damage: 1.45, stagger: 1.5 }); expect(ZONES.head.damage).toBe(0.45); expect(ZONES.tail.damage).toBe(1);
  const solo = () => new HuntCore({ target: 'megalodon', difficulty: 'normal', podSize: 0 }), blow = (k: 'lunge' | 'bite' | 'tailslap' | 'breach', z: any) => solo().land(k, z); expect(blow('lunge', 'flank').damage / blow('lunge', 'tail').damage).toBeCloseTo(1.45, 5); expect(blow('lunge', 'head').damage / blow('lunge', 'tail').damage).toBeCloseTo(0.45, 5); expect(blow('tailslap', 'tail').stagger).toBeGreaterThan(blow('lunge', 'tail').stagger * 2); expect(blow('breach', 'back').damage).toBeGreaterThan(blow('lunge', 'back').damage * 2.5);
  for (const k of ['lunge', 'bite', 'tailslap', 'breach'] as const) { expect(ATTACKS[k].stop).toBeGreaterThanOrEqual(0.04); expect(ATTACKS[k].stop).toBeLessThanOrEqual(0.07); }
  const c = solo(); expect(c.begin('lunge')).toBe(true); expect(c.stamina).toBeCloseTo(1 - ATTACKS.lunge.stamina, 5); expect(c.begin('lunge'), 'not twice at once').toBe(false); const tired = c.stamina; for (let i = 0; i < 120; i++) c.step(1 / 60, { depth: 0.5, effort: 0, pod: 0 }); expect(c.stamina).toBeGreaterThan(tired);
  const deep = solo(), top = solo(); for (let i = 0; i < 1200; i++) { deep.step(1 / 60, { depth: 40, effort: 1, pod: 0 }); } expect(deep.oxygen).toBeLessThan(0.75); top.oxygen = 0.1; top.step(1 / 60, { depth: 9, effort: 0, pod: 0 }); expect(top.gasping).toBe(true); for (let i = 0; i < 150; i++) top.step(1 / 60, { depth: -1, effort: 0, pod: 0 }); expect(top.oxygen, 'one leap fills it').toBeGreaterThan(0.95);
  const slow = solo(), quick = solo(); slow.oxygen = 0.02; slow.stamina = quick.stamina = 0.2; for (let i = 0; i < 60; i++) { slow.step(1 / 60, { depth: 9, effort: 0, pod: 0 }); quick.step(1 / 60, { depth: 9, effort: 0, pod: 0 }); } expect(slow.stamina).toBeLessThan(quick.stamina); expect(slow.vigor, 'short of breath is not death').toBe(1);
  const pod = new HuntCore({ target: 'megalodon', difficulty: 'normal', podSize: 80 }); pod.order('wave'); expect(pod.land('lunge', 'tail').timed).toBe(true); expect(pod.sync).toBeGreaterThan(5); pod.order('surround'); expect(pod.land('lunge', 'tail').timed).toBe(false); expect(pod.land('lunge', 'flank').timed).toBe(true); pod.order('herd'); expect(pod.land('breach', 'back').timed).toBe(true);
  pod.move = 'shakeoff'; pod.warning = true; const was = pod.sync; pod.order('fallback'); expect(pod.sync).toBeGreaterThan(was); expect(pod.scatter('shakeoff', false), 'they were clear of it').toBe(0); pod.order('surround'); expect(pod.scatter('shakeoff', false)).toBeGreaterThan(0.2); expect(pod.morale).toBeLessThan(1);
  pod.sync = 95; pod.order('wave'); pod.land('lunge', 'flank'); expect(pod.primed).toBe(true); const b = pod.land('lunge', 'flank'); expect(b.sync).toBe(true); expect(pod.syncStrikes).toBe(1); expect([1, 0.66, 0.64, 0.31, 0.29].map(phaseOf)).toEqual([1, 1, 2, 2, 3]);
  for (const d of DIFFICULTIES) for (const p of [1, 2, 3] as const) { const s = telegraphSec(p, d); expect(s).toBeGreaterThanOrEqual(0.9); expect(s).toBeLessThanOrEqual(1.2); }
});

test('fight matrix: a pod beats an orca alone, more beat fewer, and each difficulty is harder than the last', () => {
  test.setTimeout(120_000); const rows = simulateHuntMatrix(), row = (t: HuntTarget, n: number, d: string) => rows.find((r) => r.target === t && r.podSize === n && r.difficulty === d)!; console.log(['target       mode  pod  difficulty  time   hp%  win   sync  phases dodges syncStrikes', ...rows.map((r: FightRow) => [r.target.padEnd(12), r.mode.padEnd(5), String(r.podSize).padEnd(4), r.difficulty.padEnd(11), `${r.timeToKillSec}s`.padEnd(7), String(r.playerHpPct).padEnd(4), String(r.winRate).padEnd(5), String(r.avgPodSync).padEnd(6), String(r.phasesCleared).padEnd(6), String(r.dodges).padEnd(6), r.syncStrikes].join(' '))].join('\n'));
  for (const t of ['megalodon', 'blue-whale'] as const) {
    for (const d of DIFFICULTIES) { const solo = row(t, 0, d), full = row(t, 80, d); expect(full.victory, `${t} ${d}`).toBe(true); expect(full.timeToKillSec, `${t} ${d}: many are quicker than one`).toBeLessThan(solo.timeToKillSec * 0.65); expect(full.timeToKillSec).toBeLessThan(row(t, 24, d).timeToKillSec); expect(full.playerHpPct).toBeGreaterThanOrEqual(solo.playerHpPct); expect(full.avgPodSync).toBeGreaterThan(5); expect(full.phasesCleared).toBe(3); expect(full.timeToKillSec, 'never over in a moment').toBeGreaterThan(25); }
    for (const n of [0, 24, 48, 80]) { expect(row(t, n, 'chill').timeToKillSec).toBeLessThan(row(t, n, 'normal').timeToKillSec); expect(row(t, n, 'normal').timeToKillSec).toBeLessThan(row(t, n, 'apex').timeToKillSec); expect(row(t, n, 'chill').playerHpPct).toBeGreaterThanOrEqual(row(t, n, 'apex').playerHpPct); }
  }
  expect(row('megalodon', 0, 'apex').playerHpPct, 'alone at the top it is a near thing').toBeLessThan(60); expect(rows.filter((r) => r.podSize === 80).some((r) => r.syncStrikes > 0)).toBe(true); expect(simulateHuntFight({ mode: 'pod', podSize: 40, difficulty: 'normal', target: 'megalodon', seed: 4 })).toEqual(simulateHuntFight({ mode: 'pod', podSize: 40, difficulty: 'normal', target: 'megalodon', seed: 4 }));
});

// ------------------------------------------------------------ and in the water
test('true scale in the sea: bodies are the size the table says, and a blue whale ten dolphins long comes by', async ({ page }) => {
  await open(page); expect(await get(page, 'scaleTable')).toMatchObject({ 'blue-whale': { metres: 28 }, orca: { metres: 7 } }); const size = await page.evaluate(() => (window as any).__echotide.apexSizes) as Record<string, number>; for (const [id, m] of [['dolphin', 2.8], ['shark', 5.5], ['whale', 15], ['manta', 5], ['turtle', 1.2]] as const) expect(size[id], id).toBeCloseTo(m, 1);
  const before = (await get(page, 'movement')).back; expect(await api(page, 'spawnBlueWhaleNearPlayer')).toBe(true); const w = await get(page, 'blueWhale'); expect(w).toMatchObject({ length: 28, mood: 'roam' }); expect(w.distance).toBeLessThan(40); await step(page, 240); await frames(page); const after = await get(page, 'blueWhale'), moved = Math.hypot(...[0, 1, 2].map((i) => after.position[i] - w.position[i])); expect(moved, 'it swims').toBeGreaterThan(5); expect(moved / 4, 'slowly').toBeLessThan(6); expect((await get(page, 'movement')).back, 'and the lens stands back for it').toBeGreaterThan(before + 1.5);
  expect((await get(page, 'hydrophone')).catalogue).toContain('blue-whale'); expect((await api(page, 'auditPixels')).final).toBe(0);
});

test('the pod: twenty, forty and eighty, with roles, orders, levels of detail, and an endurance worn down slowly', async ({ page }) => {
  await open(page); await api(page, 'becomeForm', 'orca');
  for (const n of [20, 40, 80]) {
    expect(await api(page, 'startOrcaPodHunt', n)).toBe(true); let s = await stats(page); expect(s).toMatchObject({ active: true, count: n, targetCount: n, stage: 'gather', playerJoined: true, command: 'surround', target: 'blue-whale' }); expect(s.roles.leader).toBe(1); expect(s.roles.leader + s.roles.flanker + s.roles.chaser + s.roles.diver).toBe(n); for (const [r, k] of [['flanker', 0.35], ['chaser', 0.35], ['diver', 0.3]] as const) expect(Math.abs(s.roles[r] / n - k), r).toBeLessThan(0.06);
    await step(page, 240); s = await stats(page); const a = s.whaleEndurance; expect(a).toBeLessThan(s.whaleMaxEndurance); expect(a, 'not in a moment').toBeGreaterThan(s.whaleMaxEndurance * 0.9); expect(s.lodCounts.near + s.lodCounts.mid + s.lodCounts.far).toBeGreaterThan(n * 0.9); expect(s.drawCalls).toBeLessThanOrEqual(3); await step(page, 300); s = await stats(page); expect(s.whaleEndurance).toBeLessThan(a); expect(s.podDealt).toBeGreaterThan(3);
  }
  for (const c of COMMANDS) { expect(await api(page, 'issuePodCommand', c)).toBe(true); expect((await stats(page)).command).toBe(c); } expect(await api(page, 'issuePodCommand', 'sing')).toBe(false);
  await api(page, 'issuePodCommand', 'wave'); await step(page, 480); expect((await stats(page)).rams, 'they go in').toBeGreaterThan(5); await api(page, 'issuePodCommand', 'herd'); await step(page, 420); const h = await stats(page); expect(h.lift).toBeGreaterThan(0.5); expect((await get(page, 'blueWhale')).position[1], 'up to the light').toBeGreaterThan(-9);
  for (const [q, n] of [['low', 24], ['medium', 48], ['high', 80]] as const) { expect(await api(page, 'setPodQuality', q)).toBe(true); const s = await stats(page); expect(s).toMatchObject({ quality: q, count: n, targetCount: n }); expect(s.roles.leader).toBe(1); } expect(await api(page, 'setPodQuality', 'ultra')).toBe(false); await api(page, 'startOrcaPodHunt'); expect((await stats(page)).count).toBe(80); await frames(page);
});

test('an orca strikes: ram, bite, tail slap, slam and roll, each its own; then the giant yields', async ({ page }) => {
  await open(page); await api(page, 'becomeForm', 'orca'); await api(page, 'startOrcaPodHunt', 24); await step(page, 60); let s = await stats(page);
  await api(page, 'huntPosition', 'flank', 3); expect(await api(page, 'orcaAttack', 'lunge')).toBe(true); expect(await api(page, 'orcaAttack', 'lunge'), 'one at a time').toBe(false); await step(page, 70); let t = await stats(page); expect(t.blows).toBe(s.blows + 1); expect(t.byZone.flank).toBe(s.byZone.flank + 1); expect(t.stamina).toBeLessThan(1); expect((await get(page, 'combat')).freezes).toBeGreaterThan(0); expect(t.podSync, 'with the ring').toBeGreaterThan(s.podSync);
  await step(page, 60); await api(page, 'huntPosition', 'belly', 2.5); expect(await api(page, 'orcaAttack', 'bite')).toBe(true); await step(page, 45); expect((await stats(page)).latched).toBe(true); await step(page, 90); s = await stats(page); expect(s.blows - t.blows).toBe(5); expect(s.latched).toBe(false); expect(s.byZone.belly).toBeGreaterThanOrEqual(4);
  await step(page, 60); await api(page, 'setHuntBreath', 1); await api(page, 'huntPosition', 'tail', 2); expect(await api(page, 'orcaAttack', 'tailslap')).toBe(true); await step(page, 60); t = await stats(page); expect(t.blows).toBe(s.blows + 1); expect(t.byZone.tail).toBe(1);
  await api(page, 'issuePodCommand', 'herd'); await step(page, 420); await api(page, 'setHuntBreath', 1); s = await stats(page); expect(await api(page, 'orcaAttack', 'breach')).toBe(true); expect(await get(page, 'airborne')).toBe(true); await step(page, 170); t = await stats(page); expect(t.byZone.back, 'down on its back').toBe(s.byZone.back + 1); expect(t.podSync).toBeGreaterThan(s.podSync); expect(t.oxygen, 'and a breath on the way').toBeGreaterThan(0.6);
  await step(page, 90); expect(await api(page, 'orcaAttack', 'dodge')).toBe(true); expect((await get(page, 'combat')).invulnerable).toBe(true); const x = (await get(page, 'position')) as number[]; await step(page, 30); const y = (await get(page, 'position')) as number[]; expect(Math.hypot(x[0] - y[0], x[2] - y[2])).toBeGreaterThan(2);
  await api(page, 'setHuntEndurance', 0.002); await api(page, 'issuePodCommand', 'wave'); for (let i = 0; i < 12 && (await stats(page)).stage !== 'tribute'; i++) await step(page, 60); expect((await stats(page)).stage).toBe('tribute'); expect(await get(page, 'blueWhale')).toMatchObject({ mood: 'yield' }); await step(page, 330); await frames(page); expect((await get(page, 'blueWhale')).position[1], 'it comes up to breathe').toBeGreaterThan(-7); await step(page, 660); expect((await stats(page)).active).toBe(false); expect((await get(page, 'blueWhale')).mood, 'and is let go').toMatch(/depart|roam/);
});

test('a dolphin can join, the keys and the glass both work, and none of it is there without a hunt', async ({ page }) => {
  await open(page); await frames(page); await expect(page.locator('#hunt-hud')).toBeHidden(); await api(page, 'startOrcaPodHunt', 24); expect(await get(page, 'form')).toBe('dolphin'); expect((await stats(page)).playerJoined).toBe(true); await step(page, 30); await api(page, 'resume'); await expect(page.locator('#hunt-hud')).toBeVisible(); await expect(page.locator('#hunt-boss')).toBeVisible(); await page.waitForTimeout(400); expect(await clear(page)).toEqual({ shown: 16, bad: [] });
  for (const [k, c] of [['2', 'wave'], ['3', 'herd'], ['4', 'fallback'], ['1', 'surround']] as const) { await page.keyboard.press(k); expect((await stats(page)).command).toBe(c); } expect(await get(page, 'form'), 'the ladder kept out of it').toBe('dolphin'); await page.locator('#hunt-hud [data-v=wave]').click(); expect((await stats(page)).command).toBe('wave');
  await api(page, 'freeze'); await api(page, 'huntPosition', 'flank', 3); await api(page, 'resume'); await page.keyboard.press('j'); expect((await stats(page)).stamina).toBeLessThan(0.95); await expect(page.locator('.book')).toBeHidden(); await page.locator('#hunt-hud [data-d=apex]').click(); expect((await stats(page)).difficulty).toBe('apex'); expect(await page.evaluate(() => localStorage.getItem('echotide.huntDifficulty.v1'))).toBe('apex'); await api(page, 'freeze');
  await api(page, 'stopOrcaPodHunt'); await frames(page); await expect(page.locator('#hunt-hud')).toBeHidden(); expect(await api(page, 'setHuntDifficulty', 'silly')).toBe(false); expect(await api(page, 'setHuntDifficulty', 'normal')).toBe(true);
});

test('the megalodon: a mouth that opens, three tempers, and an orca it cannot simply catch', async ({ page }) => {
  await open(page); expect(await api(page, 'inspectMegalodon')).toBe(true); await frames(page); let b = await get(page, 'boss'); expect(b).toMatchObject({ active: true, id: 'megalodon', jaw: 1 }); expect((await api(page, 'auditPixels')).final).toBe(0); await api(page, 'dismissBoss');
  await api(page, 'becomeForm', 'orca'); expect(await api(page, 'startOrcaPodHunt', 40, 'megalodon')).toBe(true); expect(await stats(page)).toMatchObject({ active: true, target: 'megalodon', count: 40, playerJoined: true }); expect((await get(page, 'boss')).tactile).toBe(true); const jaw: number[] = [], seen = new Set<string>(); let warned = 0, most = 0;
  for (let i = 0; i < 110; i++) { await step(page, 6); b = await get(page, 'boss'); jaw.push(b.jaw); if (b.phase === 'windup') { warned++; most = Math.max(most, warned); seen.add(b.move); } else warned = 0; } expect(Math.min(...jaw), 'shut while it circles').toBeLessThan(0.25); expect(Math.max(...jaw), 'wide before it bites').toBeGreaterThan(0.8); expect(seen.size).toBeGreaterThan(0); expect([...seen].every((m) => m === 'lunge' || m === 'bite')).toBe(true); expect(most * 0.1, 'about a second of warning').toBeLessThanOrEqual(1.5);
  await api(page, 'setHuntEndurance', 0.6); await step(page, 2); expect((await stats(page)).phase).toBe(2); expect((await get(page, 'boss')).level).toBe(2); const two = new Set<string>(); for (let i = 0; i < 160 && !(two.has('shakeoff') && two.has('dive')); i++) { await step(page, 10); const m = (await get(page, 'boss')).move; if (m) two.add(m); } expect([...two]).toEqual(expect.arrayContaining(['shakeoff', 'dive'])); await api(page, 'setHuntEndurance', 0.25); await step(page, 2); expect(await stats(page)).toMatchObject({ phase: 3, stage: 'final' });
  await api(page, 'setHuntEndurance', 0.004); for (let i = 0; i < 20 && (await stats(page)).stage !== 'tribute'; i++) await step(page, 30); expect((await stats(page)).stage).toBe('tribute'); await frames(page); expect((await get(page, 'boss')).phase).toBe('dying'); expect(await get(page, 'vigor'), 'nobody dies of it').toBeGreaterThan(0.05);
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });
  test('both hunts fit the glass, and the pills work under a thumb', async ({ page }) => {
    await open(page, PHONE); await api(page, 'becomeForm', 'orca'); for (const target of ['blue-whale', 'megalodon']) {
      await api(page, 'startOrcaPodHunt', 24, target); await step(page, 90); await frames(page); await expect(page.locator('#hunt-hud')).toBeVisible(); await page.waitForTimeout(500); const c = await clear(page); expect(c.bad, target).toEqual([]); expect(c.shown).toBeGreaterThan(13); await api(page, 'resume'); await page.locator('#hunt-hud [data-v=herd]').tap(); expect((await stats(page)).command).toBe('herd'); await page.locator('#hunt-hud [data-v=dodge]').tap(); expect((await stats(page)).stamina).toBeLessThan(0.95); await api(page, 'freeze'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
    }
  });
});
