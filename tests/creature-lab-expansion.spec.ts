import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
/** Where to put pictures, if they are wanted. */ const SHOTS = process.env.SHOTS_LAB;
let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors).toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__GAME_DEBUG__.snapshot()) as Promise<Snap>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__GAME_DEBUG__[k], k) as Promise<any>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__GAME_DEBUG__[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const open = async (p: Page, w = 1440, h = 900) => { await p.setViewportSize({ width: w, height: h }); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const settle = async (p: Page) => { for (let i = 0; i < 12; i++) { await step(p, 30); if (!(await snap(p)).transitioning) return snap(p); } throw new Error('transition never finished'); };
const shot = async (p: Page, name: string) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(1200); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
const drop = async (p: Page, c: object, era: string) => { await api(p, 'setLabConfig', { species: '', parts: [], breath: null, coat: [], size: 1, name: '', ...c }); expect(await api(p, 'dropLabCreature', era)).toBeTruthy(); return settle(p); };

/** Panels keep apart and on the screen, and no button's words are cut off or spill out. */
async function tidy(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, out: string[] = [], lab = document.querySelector('#creature-lab')!, wide = innerWidth > 799, boxes = ['.lab-head', '.lab-stage', '.lab-stats', '.lab-tabs', ...(wide ? ['.lab-opts', '.lab-out'] : ['.lab-scroll']), '.lab-drop'].map((q) => ({ q, r: lab.querySelector(q)!.getBoundingClientRect() }));
    boxes.forEach((a, i) => { if (a.r.left < -0.5 || a.r.top < -0.5 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) out.push(`${a.q} is off the screen`); for (const b of boxes.slice(i + 1)) if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) out.push(`${a.q} touches ${b.q}`); });
    for (const b of lab.querySelectorAll<HTMLElement>('button')) if (seen(b) && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)) out.push(`cut off: ${b.textContent || b.getAttribute('aria-label')}`);
    const s = lab.querySelector('.lab-stage')!.getBoundingClientRect(); for (const q of ['.lab-stage p', '.lab-chips', '.lab-view']) { const r = lab.querySelector(q)!.getBoundingClientRect(); if (r.left < s.left - 0.5 || r.right > s.right + 0.5 || r.bottom > s.bottom + 0.5) out.push(`${q} leaves the stage`); }
    if (lab.querySelector('.lab-view')!.getBoundingClientRect().height < 60) out.push('no room for the animal'); if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways'); return out;
  });
  expect(bad, where).toEqual([]);
}

test('tree of life: from a class down to a species, and on to a hybrid of your own', async ({ page }) => {
  await open(page); await api(page, 'openLab'); const lab = page.locator('#creature-lab'), title = lab.locator('[data-lab-title]'); await lab.locator('[data-lab-tab=species]').click(); await expect(lab.locator('.lab-twigs [data-lab-twig]')).toHaveCount(9);
  await lab.locator('[data-lab-twig=mammal]').click(); await lab.locator('[data-lab-twig=Carnivora]').click(); await lab.locator('[data-lab-twig=Felidae]').click(); await expect(lab.locator('.lab-crumbs button')).toHaveText(['All life', 'Mammals', 'Carnivora', 'Felidae', 'Panthera']); await lab.locator('[data-lab-twig=tiger]').click();
  await expect(lab.locator('[data-lab-codex=tiger]')).toContainText('Panthera tigris'); await expect(title).toHaveText('Tiger'); expect((await get(page, 'labConfig')).species, 'looking is not yet choosing').toBe(''); await shot(page, 'desktop-species');
  await lab.locator('.lab-crumbs button').first().click(); await lab.locator('[data-lab-species=atlantic-puffin]').click(); await expect(lab.locator('[data-lab-mode]')).toHaveText(['Fly', 'Swim', 'Walk', 'Dive', 'Glide']); await lab.locator('[data-lab-begin]').click(); await expect(lab.locator('[data-lab-tab=build]')).toHaveAttribute('aria-selected', 'true'); await expect(lab.locator('[data-lab-part=flippers]')).toHaveAttribute('aria-pressed', 'true');
  const speed = async () => Number(await lab.locator('[data-lab-stat=speed]').getAttribute('data-value')), was = await speed(), builds = (await get(page, 'labStudio')).builds; await lab.locator('[data-lab-part=fins]').click(); expect(await speed()).toBeLessThan(was); await expect(title).not.toHaveText('Atlantic Puffin'); await expect.poll(async () => (await get(page, 'labStudio')).builds).toBeGreaterThan(builds); await tidy(page, 'desktop build'); await shot(page, 'desktop-build');
});

test('every species is sound: taxonomy, balance, and what it can really do', async ({ page }) => {
  await open(page, 640, 400); const all = await page.evaluate(() => { const D = (window as any).__GAME_DEBUG__; D.openLab(); const ids: string[] = []; D.labTab('species'); const walk = (path: number[]) => { const go = () => { (document.querySelector('.lab-crumbs button') as HTMLElement).click(); for (const i of path) (document.querySelectorAll('.lab-twigs [data-lab-twig]')[i] as HTMLElement).click(); }; go(); const card = document.querySelector<HTMLElement>('[data-lab-codex]'); if (card) { ids.push(card.dataset.labCodex!); return; } const n = document.querySelectorAll('.lab-twigs [data-lab-twig]').length; for (let i = 0; i < n; i++) walk([...path, i]); }; walk([]); return ids.map((id) => { D.labSpecies(id); const s = D.labShown; return { id, title: s.title, modes: s.profile.modes, tier: s.profile.tier, power: s.profile.power, breath: s.profile.breath, stats: s.profile.stats, latin: document.querySelector('.lab-codex em')!.textContent }; }); });
  expect(all.length).toBeGreaterThanOrEqual(45); expect(new Set(all.map((s) => s.id)).size).toBe(all.length); const of = (id: string) => all.find((s) => s.id === id)!; for (const s of all) { expect(s.latin, s.id).toMatch(/^[A-Z][a-z]+ [a-z]+$/); expect(s.modes.length, s.id).toBeGreaterThan(0); expect(s.power).toBeGreaterThan(2); expect(s.power).toBeLessThan(12); }
  expect(of('atlantic-puffin').modes).toEqual(expect.arrayContaining(['fly', 'swim', 'walk'])); expect(of('diving-beetle').modes).toEqual(expect.arrayContaining(['fly', 'swim'])); for (const id of ['flying-fish', 'flying-dragon', 'wallace-frog', 'flying-squid', 'reef-manta']) { expect(of(id).modes, id).toContain('glide'); expect(of(id).modes, id).not.toContain('fly'); } expect(of('emperor-penguin').modes).not.toContain('fly'); expect(of('ostrich').modes).not.toContain('fly'); expect(of('mudskipper')).toMatchObject({ breath: 'both' }); expect(of('great-white')).toMatchObject({ breath: 'gills' });
  expect(new Set(all.map((s) => s.tier)).size, 'tiers spread out').toBeGreaterThanOrEqual(3);
});

test('hybrids in the world: fly, dive in, swim, come out, land and walk', async ({ page }) => {
  await open(page, 640, 400); let s = await drop(page, { plan: 'flyer', limbs: 'wings', parts: ['flippers', 'legs'], ability: 'dash' }, 'modern-ocean'); expect(s).toMatchObject({ form: 'custom', era: 'modern-ocean' }); expect(await get(page, 'customTraits')).toMatchObject({ flies: true, swims: true, walks: true });
  expect(s.position[1]).toBeGreaterThan(1); for (let i = 0; i < 40 && !(await api(page, 'getDive'))?.underwater; i++) await step(page, 15, { y: -1 }); expect(await api(page, 'getDive')).toMatchObject({ underwater: true }); await step(page, 120, { y: -0.2 }); const down = await api(page, 'getDive'); expect(down.underwater, 'longer than a seabird has').toBe(true); expect(down.breath).toBeGreaterThan(0.8);
  for (let i = 0; i < 40 && (await api(page, 'getDive'))?.underwater; i++) await step(page, 15, { y: 1, boost: true }); expect((await api(page, 'getDive')).underwater).toBe(false);
  // In the Cretaceous the same body goes from the air into the sea, and a four-legged one wades in and swims.
  s = await drop(page, { plan: 'quadruped', limbs: 'fins', parts: ['flippers'], ability: 'dash' }, 'cretaceous'); expect(s.era).toBe('cretaceous'); const sea = await page.evaluate(() => { const D = (window as any).__GAME_DEBUG__; for (let r = 20; r < 150; r += 6) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.cos(a) * r, z = -58 + Math.sin(a) * r; D.placeAt(x, 0, z, 0); if (D.snapshot().position[1] < -3) return true; } return false; }); expect(sea, 'there is sea to swim in').toBe(true); await step(page, 90, { y: 1 }); const a = (await snap(page)).position; await step(page, 60, { y: 1, boost: true }); const b = (await snap(page)).position; expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(1.5);
  // A swimmer with gills and wings leaps and glides; it cannot fly.
  await drop(page, { plan: 'swimmer', limbs: 'fins', parts: ['wings'], ability: 'dash' }, 'modern-ocean'); expect(await get(page, 'customTraits')).toMatchObject({ flies: false, glides: true });
});

test('parts are earned, and the design decides the odds', async ({ page }) => {
  await open(page); await api(page, 'openLab'); const lab = page.locator('#creature-lab'), go = page.locator('#lab-drop-btn'); await lab.locator('[data-lab-part=shell]').click(); await expect(go).toContainText('Player level 2'); await go.click(); await expect(lab).toBeVisible(); await expect(lab.locator('.lab-note')).toContainText('Shell'); await lab.locator('[data-lab-part=shell]').click(); await expect(go).toContainText('Drop into Wild');
  await lab.locator('[data-lab-tab=species]').click(); await api(page, 'labSpecies', 'green-turtle'); await expect(go, 'a real turtle is born with its shell').toContainText('Drop into Wild'); await api(page, 'labSpecies', 'tyrannosaurus'); await expect(go).toContainText('Player level 5');
  const ctx = { predator: 'shark', prey: 'custom', distance: 6, altitude: -5, hunger: 1, preySize: 2, speed: 0.8 }, plain = (await api(page, 'evaluatePredation', ctx)).chance, tough = (await api(page, 'evaluatePredation', { ...ctx, guard: 0.7 })).chance; expect(tough).toBeLessThan(plain);
  await api(page, 'setLabConfig', { species: '', plan: 'swimmer', parts: ['shell'], breath: null }); const armored = (await get(page, 'labShown')).profile; await api(page, 'setLabConfig', { parts: [] }); const bare = (await get(page, 'labShown')).profile; expect(armored.guard).toBeLessThan(bare.guard); expect(armored.stats.speed).toBeLessThan(bare.stats.speed);
});

test('paint, name, slots, codes and saves, with anything unsafe left out', async ({ page }) => {
  await open(page); await api(page, 'openLab'); const lab = page.locator('#creature-lab'); await lab.locator('[data-lab-tab=paint]').click(); await lab.locator('[data-lab-pattern=disruptive]').click(); await lab.locator('[data-paint-body=violet]').click(); await lab.locator('[data-paint-mark=pearl]').click(); expect(await get(page, 'labConfig')).toMatchObject({ color: '#8B62D6', paint: { pattern: 'disruptive', mark: '#EDE8DD' } }); await tidy(page, 'desktop paint'); await shot(page, 'desktop-paint');
  await api(page, 'setLabConfig', { name: 'Violet Wanderer' }); await lab.locator('[data-lab-tab=saved]').click(); await lab.locator('[data-lab-keep="0"]').click(); await expect(lab.locator('[data-lab-slot="0"]')).toContainText('Violet Wanderer'); await lab.locator('[data-lab-keep="0"]').click(); await expect(lab.locator('[data-lab-keep="0"]'), 'it asks first').toHaveText('Replace?'); await tidy(page, 'desktop saved'); await shot(page, 'desktop-saved');
  const code = await api(page, 'creatureCode'); await api(page, 'setLabConfig', { name: '', color: '#101010', paint: { pattern: 'solid' } }); const box = lab.locator('input[type=search]'), said = lab.locator('.lab-said'); await box.fill(`${code.slice(0, -2)}zz`); await lab.locator('[data-lab-import]').click(); await expect(said).toContainText('damaged'); await box.fill('hello'); await lab.locator('[data-lab-import]').click(); await expect(said).toContainText('not a creature code'); await box.fill(code); await lab.locator('[data-lab-import]').click(); expect(await get(page, 'labConfig')).toMatchObject({ name: 'Violet Wanderer', color: '#8B62D6', paint: { pattern: 'disruptive' } });
  await api(page, 'setLabConfig', { parts: ['wings', 'wings', 'jetpack', 'legs'], breath: 'helium', paint: { pattern: 'plaid', mark: 'url(x)' }, species: '<b>' }); expect(await get(page, 'labConfig')).toMatchObject({ parts: ['wings', 'legs'], breath: null, species: '', paint: { pattern: 'disruptive', mark: '#EDE8DD' } });
  // Out into the world, and there and back in a Save Code; one from before any of this still loads.
  await api(page, 'dropLabCreature', 'modern-ocean'); await settle(page); const trip = await page.evaluate(() => { const D = (window as any).__GAME_DEBUG__, S = D.saves ?? D; const f = S.exportSave ?? S.export; return typeof f === 'function' ? f.call(S) : null; }); if (trip) expect(String(trip)).toMatch(/^ECHO1\./);
  await page.reload(); await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); expect((await get(page, 'labShelf'))[0]).toMatchObject({ name: 'Violet Wanderer', paint: { pattern: 'disruptive' } });
});

for (const [w, h] of [[390, 844], [320, 568]] as const) test(`the Lab is tidy at ${w}x${h}, on every tab`, async ({ browser, baseURL }) => {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', baseURL }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); await open(p, w, h); await api(p, 'openLab'); await api(p, 'setLabConfig', { plan: 'flyer', limbs: 'wings', parts: ['flippers', 'legs', 'chroma', 'spines'], name: 'Sea-and-Sky Diver Supreme' });
  for (const t of ['build', 'species', 'paint', 'saved']) { await p.locator(`[data-lab-tab=${t}]`).tap(); await p.waitForTimeout(100); await tidy(p, `${t} at ${w}`); await shot(p, `${w}-${t}`); } await expect(p.locator('#lab-drop-btn')).toBeInViewport({ ratio: 1 }); await api(p, 'labSpecies', 'flying-fish'); await tidy(p, `a species at ${w}`); await shot(p, `${w}-codex`); await c.close();
});
