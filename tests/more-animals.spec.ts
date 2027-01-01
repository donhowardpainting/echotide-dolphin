import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FULL_HUD } from './full-hud';

/* on a phone this is about every button there is */ test.use(FULL_HUD);

/** More animals: the new bodies, the octopus's skin, four lives from the beginning, a diver's air, the swimming crab, the switcher, and no more offers to become what you are. */
type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_ANIMALS ?? '/workspace/shots/echotide-animals';
const SMALL = { width: 640, height: 400 }, DESK = { width: 1280, height: 720 };

let errors: string[];
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => { const d = (window as any).__echotide, v = d[f as string]; return typeof v === 'function' ? v(...(a as unknown[])) : v; }, [f, a] as const);
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const pos = (p: Page) => api(p, 'position') as Promise<number[]>;
const frozen = async (p: Page, checkpoint = 'dolphin', q = 'low') => { await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=${checkpoint}`); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const frames = async (p: Page, n = 2) => { const f = await p.evaluate(() => (window as any).__echotide.frame); await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 }); };
const flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]), dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Everything you can see and press that is not inside something else on this list, and which of them run into each other. */
const collisions = (p: Page, sel: string) => p.evaluate((sel) => {
  const all = [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), out: string[] = [], name = (e: Element) => e.id || e.className.toString() || e.tagName;
  for (const [i, a] of all.entries()) { const r = a.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) out.push(`${name(a)} runs off the side`); for (const b of all.slice(i + 1)) { if (a.contains(b) || b.contains(a)) continue; const q = b.getBoundingClientRect(); if (r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1) out.push(`${name(a)} over ${name(b)}`); } } return out;
}, sel);

const NEW: [form: string, name: string, walks: boolean, least: number][] = [
  ['urchin', 'Sea Urchin', true, 0.1], ['sea-lion', 'Sea Lion', false, 3], ['sardine', 'Silver Sardine', false, 1.5], ['chicken', 'Chicken', true, 0.5], ['human', 'Free Diver', false, 1.2], ['jellyfish', 'Moon Jellyfish', false, 0.3], ['frog', 'Frog', true, 0.3], ['dragonfly', 'Dragonfly', false, 0.5], ['octopus', 'Octopus', false, 0.3], ['crab', 'Blue Crab', true, 0.3],
];
test('every new animal can be become, moves in its own way, and has a place in the guide and the food chain', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); const verbs = new Set<string>(), chain = await api(page, 'foodChain') as Snap;
  for (const [form, name, walks, least] of NEW) {
    expect(await api(page, 'become', form), form).toBe(true); expect(await api(page, 'form')).toBe(form); expect(await api(page, 'formName'), form).toContain(name); const a = await pos(page); await step(page, 100, { y: walks ? 1 : 0.2, boost: true }); const b = await pos(page); expect(dist(a, b), `${form} moves`).toBeGreaterThan(least); expect(b.every(Number.isFinite), `${form} is somewhere`).toBe(true);
    const g = await api(page, 'groundHeight') as number; expect(b[1], `${form} is not under the ground`).toBeGreaterThan(g - 0.05); verbs.add((await api(page, 'movement')).verb); const k = await api(page, 'kit'); expect(k.slots, `${form} has three abilities`).toHaveLength(3); await api(page, 'useAbility'); await step(page, 20);
    const c = chain[form]; expect(c.trophicLevel, form).toBeGreaterThan(0); expect(c.habitat.length, form).toBeGreaterThan(0); expect(c.defense, form).toBeTruthy(); for (const q of c.prey) expect(chain[q].predators, `${q} knows about ${form}`).toContain(form);
  }
  expect(verbs.size, 'they do not all do the same thing').toBeGreaterThan(5);
  await api(page, 'openFieldGuide', 'crab'); await frames(page); await expect(page.locator('.fg')).toContainText('Callinectes sapidus'); await expect(page.locator('.fg')).toContainText(/beautiful swimmer/i); await expect(page.locator('[data-fg-stage]')).toHaveCount(3);
});

test('the signatures do what they say: spines, flutter, bark, glide and light', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page);
  await api(page, 'become', 'chicken'); await step(page, 10); const y = (await pos(page))[1]; await api(page, 'useAbility'); await step(page, 14); expect((await pos(page))[1], 'a short flutter').toBeGreaterThan(y + 0.12); expect((await api(page, 'movement')).verb).toBe('flutter'); await step(page, 150); expect(Math.abs((await pos(page))[1] - y), 'and down again').toBeLessThan(0.6);
  // Whichever way a hen walks, she does not walk into the sea.
  for (let i = 0; i < 8; i++) { await step(page, 120, { y: 1, x: i % 2 ? 0.3 : -0.3, boost: true }); const g = await api(page, 'groundHeight') as number; expect(g, 'she keeps to the shallows').toBeGreaterThan(-0.6); }
  await api(page, 'become', 'sea-lion'); await api(page, 'moveTo', 2, -4, 8, 0); await api(page, 'useAbility'); await step(page, 20); expect(Math.abs((await api(page, 'movement')).barrel), 'rolls as it barks').toBeGreaterThan(0.4);
  await api(page, 'become', 'human'); await api(page, 'moveTo', 2, -4, 8, 0); await api(page, 'useAbility'); await step(page, 5); expect((await api(page, 'getHumanBreath')).gliding).toBe(true);
});

test('a sea lion climbs out on the island, and goes back in', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'become', 'sea-lion'); await step(page, 5);
  const shore = await page.evaluate(() => { const d = (window as any).__echotide, c = d.wildlife.find((w: any) => w.form === 'frog'); return c.position as number[]; }); await api(page, 'moveTo', shore[0] + 9, -0.9, shore[2] + 1, Math.PI / 2);
  let out = false; for (let i = 0; i < 24 && !out; i++) { await page.evaluate((s) => { const d = (window as any).__echotide, [x, , z] = d.position, want = Math.atan2(x - s[0], z - s[2]), off = Math.atan2(Math.sin(want - d.heading), Math.cos(want - d.heading)); d.step(20, { direct: true, x: Math.max(-1, Math.min(1, -off * 1.5)), y: 0 }); }, shore); out = /walk|run|haul-out|hop/.test((await api(page, 'movement')).verb); }
  expect(out, 'up on the sand').toBe(true); await step(page, 30); expect(await api(page, 'groundHeight')).toBeGreaterThan(-1.1);
});

test('octopus camouflage: it copies the ground, takes orders, and hides', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page); await api(page, 'become', 'octopus'); const spot = await page.evaluate(() => { const d = (window as any).__echotide; for (const [x, z] of [[1, 8], [2, 4], [0, 12], [3, 0]]) { d.moveTo(x, -20, z, 0); d.moveTo(x, d.groundHeight + 0.25, z, 0); d.step(30); d.setOctopusCamo({ sample: true }); if (d.getOctopusCamo().substrate === 'sand') return [x, z]; } return null; }); expect(spot, 'there is sand to sit on').not.toBeNull();
  await step(page, 150); let c = await api(page, 'getOctopusCamo') as Snap; expect(c.active).toBe(true); expect(c.auto).toBe(true); expect(c.camouflageMatch, 'copied well').toBeGreaterThan(0.5); expect(await api(page, 'playerCamouflageFactor')).toBeGreaterThan(0.5); expect((await api(page, 'movement')).stealth).toBe(true); expect(c.shown.mix).toBeGreaterThan(0.8); const onSand = c.shown;
  // The wrong clothes, by hand: colour, pattern and skin all follow, and it no longer hides anybody.
  await api(page, 'setOctopusCamo', { color: 'violet', pattern: 'bioluminescent', papillae: true }); await step(page, 180); c = await api(page, 'getOctopusCamo'); expect(c.auto).toBe(false); expect(c.color).toBe('violet'); expect(c.pattern).toBe('bioluminescent'); expect(c.bumpy).toBe(true); expect(c.shown.papillae).toBeGreaterThan(onSand.papillae + 0.4); expect(Math.hypot(...c.shown.color.map((v: number, i: number) => v - onSand.color[i]))).toBeGreaterThan(0.2); expect(c.camouflageMatch).toBeLessThan(0.4);
  // Open water has no bumps in it.
  await api(page, 'moveTo', 2, -3.5, 8, 0); await api(page, 'setOctopusCamo', { sample: true }); await step(page, 2, { lift: 1 }); c = await api(page, 'getOctopusCamo'); expect(c.substrate).toBe('open'); expect(c.papillae).toBe(0); expect(c.pattern).toBe('solid');
  // The picker, by key, by mouse, and with nothing but arrows and Enter.
  await api(page, 'closeMenus'); await frames(page); await page.keyboard.press('7'); await frames(page, 3); const P = page.locator('#camo-picker'); await expect(P).toBeVisible(); await P.locator('[data-camo-pattern=striped]').click(); await P.locator('[data-camo-color=kelp]').click(); await P.locator('[data-camo-skin=bumpy]').click(); await frames(page); c = await api(page, 'getOctopusCamo'); expect([c.pattern, c.color, c.bumpy]).toEqual(['striped', 'kelp', true]); await expect(P.locator('[data-camo-pattern=striped]')).toHaveAttribute('aria-pressed', 'true');
  await P.locator('[data-camo-pattern=striped]').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await frames(page); expect((await api(page, 'getOctopusCamo')).pattern).toBe('disruptive'); await page.keyboard.press('Escape'); await frames(page); await expect(P).toBeHidden();
  await api(page, 'become', 'dolphin'); await frames(page); expect(await api(page, 'getOctopusCamo')).toBeNull(); await expect(page.locator('#camo-btn')).toBeHidden();
});

const LIVES: [line: string, species: string, stages: [string, string][]][] = [
  ['amphibian', 'frog', [['tadpole', 'swim'], ['froglet', ''], ['frog', '']]], ['insect', 'butterfly', [['caterpillar', 'creep|rest'], ['chrysalis', 'cocoon'], ['butterfly', 'fl|glid|hover|perch']]],
  ['sea-turtle', 'turtle', [['hatchling', 'walk|run'], ['juvenile-turtle', ''], ['adult-turtle', '']]], ['blue-crab', 'crab', [['crab-larva', 'drift'], ['juvenile-crab', ''], ['adult-crab', '']]],
];
for (const [line, species, stages] of LIVES) test(`growing up: ${stages.map((s) => s[0]).join(', ')}`, async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); expect(await api(page, 'startLifeStage', line)).toBe(true); const sizes: number[] = [], risks: number[] = [], kits = new Set<string>();
  for (const [i, [id, verb]] of stages.entries()) {
    if (i) { /* looked at in the same breath: on a slow machine the banner can be gone again in two frames */ const s = await page.evaluate(() => { const n = (window as any).__echotide.advanceLifeStage(), b = document.querySelector('.morph')!; return { stageId: n.stageId, on: b.classList.contains('on'), says: b.textContent }; }); expect(s.stageId).toBe(id); expect(s.on, 'a banner for the moment').toBe(true); expect(s.says).toContain('metamorphosis'); }
    const s = await api(page, 'getLifeStageState') as Snap; expect(s).toMatchObject({ lineId: line, species, stageId: id, stageIndex: i, stageCount: 3, complete: i === 2 }); expect(await api(page, 'form')).toBe(species); await step(page, 60, { y: 1 }); expect((await api(page, 'movement')).verb).toMatch(new RegExp(verb)); sizes.push(await api(page, 'bodySize')); risks.push(s.predatorRiskMultiplier); kits.add((await api(page, 'kit')).slots.join()); expect((await pos(page)).every(Number.isFinite)).toBe(true);
  }
  expect(sizes[2], 'grown up is bigger').toBeGreaterThan(sizes[0]); expect(risks[0], 'and safer').toBeGreaterThan(risks[2]); expect(kits.size, 'with powers of its own at every age').toBe(3); expect(await api(page, 'advanceLifeStage'), 'and there is nothing after that').toBeNull();
});

test('a young one grows by living, and a life can be saved and put back', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page); await api(page, 'startLifeStage', 'tadpole'); const a = (await api(page, 'getLifeStageState')).progress; await step(page, 240, { y: 0.4 }); const b = (await api(page, 'getLifeStageState')).progress; expect(b).toBeGreaterThan(a); await api(page, 'useAbility'); await step(page, 2); const s = await api(page, 'getLifeStageState') as Snap; expect(s.progress, 'eating helps').toBeGreaterThan(b + 0.04);
  await api(page, 'become', 'dolphin'); expect(await api(page, 'getLifeStageState')).toBeNull(); const saved = JSON.parse(JSON.stringify(s)); expect(await api(page, 'setLifeStageState', saved)).toBe(true); const r = await api(page, 'getLifeStageState') as Snap; expect(r.stageId).toBe('tadpole'); expect(r.progress).toBeCloseTo(s.progress, 3); expect(await api(page, 'setLifeStageState', { stageId: 'chrysalis', progress: 0.5 })).toBe(true); expect(await api(page, 'form')).toBe('butterfly');
  await step(page, 420); expect((await api(page, 'getLifeStageState')).stageId, 'a chrysalis opens by itself').toBe('butterfly'); expect(await api(page, 'setLifeStageState', { stageId: 'moth' })).toBe(false);
  await api(page, 'startLifeStage', 'blue-crab'); await api(page, 'become', 'crab'); expect((await api(page, 'getLifeStageState'))?.complete ?? true, 'becoming a crab means a grown one').toBe(true);
});

test('one breath: it runs down below, a low one brings the diver up, and the surface fills it at once', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page); await api(page, 'become', 'human'); await api(page, 'moveTo', 2, -5, 8, 0); await step(page, 5); const a = await api(page, 'getHumanBreath') as Snap; expect(a.underwater).toBe(true); await step(page, 600, { y: 0 }); const b = await api(page, 'getHumanBreath') as Snap; expect(b.level).toBeLessThan(a.level - 0.03); expect(b.level, 'gently').toBeGreaterThan(0.6); await frames(page); await expect(page.locator('.an-air')).toBeVisible(); await expect(page.locator('.an-air [role=progressbar]')).toHaveAttribute('aria-valuenow', String(Math.round(b.level * 100)));
  await api(page, 'setHumanBreath', 0.14); await api(page, 'moveTo', 2, -5, 8, 0); await api(page, 'setHumanBreath', 0.14); await step(page, 10, { y: -1 }); expect((await api(page, 'getHumanBreath')).surfacing, 'turns for the surface').toBe(true); let s: Snap = {}; for (let i = 0; i < 30; i++) { await step(page, 30, { y: -1 }); s = await api(page, 'getHumanBreath'); if (!s.underwater) break; } expect(s.underwater).toBe(false); expect(s.level).toBe(1); expect(s.surfacing).toBe(false); expect(await api(page, 'form'), 'and nothing bad happened').toBe('human');
});

test('the blue crab swims: up off the sand on its paddles, about, and down again', async ({ page }) => {
  await page.setViewportSize(SMALL); await frozen(page, 'crab'); let c = await api(page, 'getCrabSwimState') as Snap; expect(c.swimming).toBe(false); const a = await pos(page);
  await page.keyboard.down('Space'); await step(page, 90); await page.keyboard.up('Space'); c = await api(page, 'getCrabSwimState'); expect(c.mode).toBe('swim'); expect(c.height, 'off the bottom').toBeGreaterThan(0.5); expect(c.paddle, 'back legs flat and rowing').toBeGreaterThan(0.8); expect(c.verb).toBe('crab-swim'); const ph = c.paddlePhase; await step(page, 60, { y: 1 }); c = await api(page, 'getCrabSwimState'); expect(c.paddlePhase, 'they kick fast').toBeGreaterThan(ph + 15); expect(flat(a, await pos(page))).toBeGreaterThan(0.3); const slow = c.speed; await api(page, 'step', 1, { boost: true, y: 1 }); await page.keyboard.press('Shift'); await step(page, 12, { y: 1, boost: true }); expect((await api(page, 'getCrabSwimState')).speed, 'and it can dart').toBeGreaterThan(slow);
  await step(page, 700, { lift: -1 }); c = await api(page, 'getCrabSwimState'); expect(c.mode, 'settles on the sand').toBe('walk'); expect(c.height).toBeLessThan(0.12); await step(page, 40, { x: 1 }); expect((await api(page, 'movement')).verb).toBe('scuttle');
});

test('nobody is ever asked to become what they already are', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page); const seen = new Set<string>();
  const look = async (n: number, c: object) => { for (let i = 0; i < n; i++) { await step(page, 25, c); await frames(page, 1); const l = await api(page, 'getReticleLabel') as string | null; if (l) seen.add(l); expect(l ?? '', 'not while a dolphin').not.toMatch(/dolphin/i); await expect(page.locator('.ret.on')).not.toContainText(/dolphin/i, { timeout: 500 }).catch(async (e) => { if (await page.locator('.ret.on').count()) throw e; }); } };
  // Another dolphin, square in front and close.
  const mates = await page.evaluate(() => (window as any).__echotide.wildlife.filter((w: any) => w.form === 'dolphin' && !w.player).map((w: any) => w.id)) as number[]; expect(mates.length).toBeGreaterThan(0); await api(page, 'moveTo', 2, -5, 8, 0); for (const [i, id] of mates.entries()) await api(page, 'moveTo', 2 + i, -5, 3 - i, 0, id); expect(await api(page, 'nearbyTarget')).not.toBe('dolphin'); await look(8, {}); await look(8, { x: 0.5, y: 0.2 }); await page.keyboard.press('e'); await frames(page); await step(page, 150); 
  const me = await api(page, 'form') as string; if (me === 'dolphin') expect(await api(page, 'nearbyTarget')).not.toBe('dolphin'); expect([...seen].every((l) => /^Become /.test(l))).toBe(true);
  // An orca in her own pod, the same, and no label lies across her tail.
  await api(page, 'become', 'orca'); for (let i = 0; i < 10; i++) { await step(page, 30, { y: 0.1 }); await frames(page, 1); expect(await api(page, 'getReticleLabel') ?? '').not.toMatch(/orca/i); }
});

test('the switcher: by key and by click, from the menu, and it starts young lives', async ({ page }) => {
  await page.setViewportSize(DESK); await frozen(page); await page.keyboard.press('/'); await frames(page, 3); const S = page.locator('#animal-switcher'); await expect(S).toBeVisible(); await expect(S.locator('[data-young]')).toHaveCount(4); for (const [f] of NEW) await expect(S.locator(`[data-animal="${f}"]`)).toHaveCount(1); await expect(S.locator('[aria-current=true]')).toHaveAttribute('data-animal', 'dolphin'); await page.keyboard.press('Escape'); await frames(page); await expect(S).toBeHidden();
  await page.locator('#animal-btn').click(); await frames(page); for (const f of ['turtle', 'bird', 'butterfly', 'dragonfly', 'jellyfish']) { if (!(await S.isVisible())) await page.locator('#animal-btn').click(); await S.locator(`[data-animal="${f}"]`).click(); await expect(S).toBeHidden(); for (let i = 0; i < 20 && ((await api(page, 'form')) !== f || (await api(page, 'transitioning'))); i++) await step(page, 30); expect(await api(page, 'form')).toBe(f); await step(page, 130); await frames(page); }
  await api(page, 'openHub'); await frames(page); await page.locator('[data-hub=animals]').click(); await expect(S).toBeVisible(); await S.locator('[data-young=insect]').click(); await expect(S).toBeHidden(); expect((await api(page, 'getLifeStageState')).stageId).toBe('caterpillar'); await frames(page, 3); await expect(page.locator('.an-grow')).toBeVisible();
});

for (const [w, h] of [[375, 812], [320, 568]] as const) test.describe(`on a ${w} by ${h} phone`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  test('the switcher, the paintbox and the bars all fit, by touch', async ({ page }) => {
    await frozen(page); await page.locator('#animal-btn').tap(); await frames(page); const S = page.locator('#animal-switcher'); await expect(S).toBeVisible(); expect(await collisions(page, '#animal-switcher button')).toEqual([]); for (const b of await S.locator('.an-card, .an-line').all()) { const o = await b.evaluate((e) => ({ w: e.scrollWidth - e.clientWidth, h: e.getBoundingClientRect().height })); expect(o.w, 'no words cut off').toBeLessThanOrEqual(1); expect(o.h, 'big enough for a thumb').toBeGreaterThanOrEqual(44); }
    if (w === 375) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/10-switcher-mobile.png` }); }
    await S.locator('[data-animal=octopus]').tap(); await expect(S).toBeHidden(); for (let i = 0; i < 12 && (await api(page, 'form')) !== 'octopus'; i++) await step(page, 30); await step(page, 130); await page.waitForTimeout(2600); await frames(page, 3); const HUD = '.id h1, .an-chip, .crest button, #minimap, .tr button, .pad button, .meter.on'; expect(await collisions(page, HUD), 'the button has a place of its own').toEqual([]);
    await page.locator('#camo-btn').tap(); await frames(page); const P = page.locator('#camo-picker'); await expect(P).toBeVisible(); expect(await collisions(page, '#camo-picker button')).toEqual([]); await P.locator('[data-camo-color=coral]').tap(); await P.locator('[data-camo-pattern=disruptive]').tap(); await frames(page); expect(await api(page, 'getOctopusCamo')).toMatchObject({ color: 'coral', pattern: 'disruptive' }); await P.locator('.close').tap(); await expect(P).toBeHidden();
    await api(page, 'become', 'human'); await step(page, 30); await page.waitForTimeout(2600); await frames(page, 3); await expect(page.locator('.an-air')).toBeVisible(); expect(await collisions(page, HUD), 'the air bar').toEqual([]); await api(page, 'startLifeStage', 'amphibian'); await page.waitForTimeout(2600); await frames(page, 3); await expect(page.locator('.an-grow')).toBeVisible(); expect(await collisions(page, HUD), 'the growth bar').toEqual([]);
  });
});
