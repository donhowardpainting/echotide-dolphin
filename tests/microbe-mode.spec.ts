import { expect, test, type Page } from '@playwright/test';
import { api, apart, frozen, get, SIZES, watch, type Any } from './support/new';

/** Microbe Mode: into a living animal and out again, the current, the places, the food, the hunters, the colony, the quest, and every way of steering it. */
let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = []; watch(page, errors); await page.addInitScript(() => {
    const w = window as any, pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    let on = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [on ? pad : null, null, null, null] }); w.__PAD__ = pad; w.__plug = () => { on = true; };
  });
});
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));
const state = (p: Page) => api(p, 'getMicrobeState') as Promise<Any>;
const step = (p: Page, n: number, c: object = {}) => api(p, 'microbeStep', n, c) as Promise<Any>;
const box = '#microbe', PARTS = ['.mb-id', '[data-b=forms]', '[data-b=exit]', '.mb-goal', '.mb-say.on', '.mb-stats', '.mb-hearts', '.mb-food', '.mb-colony', '.mb-seen', '.mb-next', '.mb-id b', '.mb-id small', '[data-act]', '.mb-hint'].map((q) => `${box} ${q}`);

test('in and out: the sea waits, and is just as it was', async ({ page }) => {
  await frozen(page); const was = await get(page, 'position'); await api(page, 'enterMicrobe', 'dolphin', 'bacterium'); await expect(page.locator(box)).toBeVisible(); const s = await state(page);
  expect(s).toMatchObject({ on: true, phase: 'on', form: 'bacterium', host: 'dolphin', lung: true, hearts: 3, colony: 0, next: 'absorb', unlocked: ['bacterium'] }); expect(s.redCells).toBeGreaterThan(20); expect(s.hunters.length).toBeGreaterThan(2); expect(s.antibodies).toBeGreaterThan(5); expect(s.drawCalls).toBeGreaterThan(5);
  await expect(page.locator('#menu-btn'), 'nothing of the sea is left on screen').toBeHidden(); await page.locator(`${box} [data-b=exit]`).click(); await expect.poll(async () => (await state(page)).on).toBe(false); await expect(page.locator(box)).toBeHidden(); expect(await get(page, 'position')).toEqual(was);
  // The journey itself, not hurried.
  await api(page, 'enterMicrobe', 'shark', null, false); expect((await state(page)).phase).toBe('in'); await expect.poll(async () => (await state(page)).phase).toBe('on'); expect((await state(page)).lung).toBe(false); await page.keyboard.press('Escape'); await expect.poll(async () => (await state(page)).phase).toBe('off');
});

test('the current carries you through the gut, the lungs and the heart, and the heart beats', async ({ page }) => {
  await frozen(page); await api(page, 'enterMicrobe', 'whale'); const a = await state(page), b = await step(page, 180); expect(b.u, 'with nothing held it still moves on').toBeGreaterThan(a.u + 0.01); expect(b.current).toBeGreaterThan(1);
  const r = await step(page, 45, { x: 1 }); expect(Math.abs(r.yaw - b.yaw), 'and it steers').toBeGreaterThan(0.5);
  for (const z of ['gut', 'gills', 'heart']) { const s = await api(page, 'microbeGoto', z); expect(s.zone).toBe(z); expect(s.done).toContain(z); await expect(page.locator(`${box} [data-stop=${z}]`)).toHaveClass(/done/); }
  await expect(page.locator(`${box} [data-stop=gills] b`), 'a whale has lungs').toHaveText('Lungs'); const beat = await page.evaluate(() => { const e = (window as any).__echotide; e.microbeGoto('heart'); const v: number[] = []; for (let i = 0; i < 60; i++) v.push(e.microbeStep(3).current); return [Math.min(...v), Math.max(...v)]; }); expect(beat[1], 'in surges').toBeGreaterThan(beat[0] * 1.3);
});

test('eat, divide, glow and dash', async ({ page }) => {
  await frozen(page); await api(page, 'enterMicrobe', 'whale');
  const ate = await page.evaluate(() => { const e = (window as any).__echotide, s = e.microbeSim; for (let i = 0; i < 5; i++) { s.pos.copy(s.motes.find((m: any) => m.kind === 'glucose' && m.gone <= 0).p); e.microbeStep(1); } return e.getMicrobeState(); }); expect(ate.absorbed).toBeGreaterThanOrEqual(5); expect(ate).toMatchObject({ canDivide: true, next: 'divide' }); expect(ate.done).toContain('absorb');
  const reach = ate.reach; await page.keyboard.press('KeyE'); let s = await state(page); expect(s.colony, 'it split').toBe(1); expect(s.done).toContain('divide'); expect(s.reach, 'a colony shines further').toBeGreaterThan(reach); expect(await api(page, 'microbeDivide'), 'not twice on one meal').toBe(false);
  await api(page, 'microbeGoto', 'vessel'); s = await state(page); await page.keyboard.press('Space'); const d = await step(page, 8); expect(d.dashing).toBe(true); expect(d.speed).toBeGreaterThan(s.speed + 4); expect(await api(page, 'microbeDash'), 'it needs a breath first').toBe(false);
  // Light dazzles whatever is near, shakes antibodies off, and shows what is hidden.
  await page.evaluate(() => { const S = (window as any).__echotide.microbeSim; S.seekers[0].stuck = 5; S.hunters[0].p.copy(S.pos).x += 4; S.motes.find((m: any) => m.kind === 'atp').home.copy(S.pos).y += 3; }); s = await state(page); expect(s.tags).toBe(1); await page.keyboard.press('KeyF'); const g = await state(page); expect(g).toMatchObject({ glowing: true, tags: 0 }); expect(g.dazed).toBeGreaterThanOrEqual(2); expect(g.hidden).toBeLessThan(s.hidden);
});

test('a colony grows and shrinks rather than popping, the heart is shown from further back, and what has been seen is counted', async ({ page }) => {
  await frozen(page); await api(page, 'enterMicrobe', 'whale'); await expect(page.locator(`${box} .mb-colony`)).toHaveText('Colony 1'); await expect(page.locator(`${box} .mb-seen`)).toHaveText('0% explored'); await expect(page.locator(`${box} .mb-next`)).toHaveText('Swim into the glowing food'); await api(page, 'feedMicrobe', 5); await expect(page.locator(`${box} .mb-next`)).toHaveText('Press E to divide');
  /* how big each follower is drawn, from its own instance */ const grow = await page.evaluate(() => { const e = (window as any).__echotide, S = e.microbeSim, size: number[] = [], away: number[] = []; e.microbeDivide(); const first = e.getMicrobeState().growing; for (let i = 0; i < 80; i++) { e.microbeStep(1); S.safe = 9; away.push(S.colony[0].distanceTo(S.pos)); size.push(S.ages[0]); } const after = e.getMicrobeState().growing; S.safe = 0; S.hurt(S.pos.clone()); const lost = S.lost.length; e.microbeStep(60); return { first, after, lost, gone: S.lost.length, near: away[3], far: away[79], jump: Math.max(...away.map((a, i) => (i ? Math.abs(a - away[i - 1]) : 0))) }; });
  expect(grow).toMatchObject({ first: 1, after: 0, lost: 1, gone: 0 }); expect(grow.near, 'it begins at its parent').toBeLessThan(0.7); expect(grow.far, 'and drifts off').toBeGreaterThan(grow.near + 0.4); expect(grow.jump, 'without a jump').toBeLessThan(0.15);
  let s = await api(page, 'microbeGoto', 'gut'); expect(s.explored).toBe(25); await expect(page.locator(`${box} .mb-next`)).toContainText(/Eat|Swim|gut|lungs/i); await api(page, 'microbeGoto', 'heart'); s = await step(page, 60); expect(s.explored).toBe(50); expect(s.reveal, 'the camera stands back').toBeGreaterThan(0.9); await expect(page.locator(`${box} .mb-say b`)).toHaveText('Inside a humpback whale’s heart'); s = await step(page, 150); expect(s.reveal, 'and comes back').toBe(0);
  s = await api(page, 'microbeGoto', 'exit'); expect(s.explored).toBe(75); await page.emulateMedia({ reducedMotion: 'reduce' }); await api(page, 'exitMicrobe'); await api(page, 'enterMicrobe', 'orca'); await expect(page.locator(`${box} [data-b=host]`)).toHaveText('In an orca'); await api(page, 'microbeGoto', 'heart'); expect((await step(page, 60)).reveal, 'not with less movement').toBe(0);
});

test('hunters are a scare, not an ending: the colony goes first, then hearts, then the current saves you', async ({ page }) => {
  await frozen(page); await api(page, 'enterMicrobe', 'whale'); await api(page, 'feedMicrobe', 5); await api(page, 'microbeDivide'); await api(page, 'microbeGoto', 'vessel');
  const bite = () => page.evaluate(() => { const e = (window as any).__echotide, S = e.microbeSim; S.safe = 0; S.dashT = 0; const h = S.hunters[0]; h.mood = 'patrol'; h.p.copy(S.pos); e.microbeStep(1); return e.getMicrobeState(); }) as Promise<Any>;
  expect(await bite()).toMatchObject({ colony: 0, hearts: 3 }); expect((await bite()).hearts).toBe(2); expect((await bite()).hearts).toBe(1); const s = await bite(); expect(s).toMatchObject({ on: true, hearts: 3 }); expect(s.done, 'nothing is lost').toContain('divide');
  const hunt = await page.evaluate(() => { const e = (window as any).__echotide, S = e.microbeSim; e.microbeGoto('gut'); S.safe = 0; const h = S.hunters[1], seen = new Set<string>(); for (let i = 0; i < 400; i++) { S.safe = Math.min(S.safe, 0); if (i === 0) { h.mood = 'patrol'; h.t = 0; h.p.copy(S.pos).y += 7; h.home = S.at.u; } S.step(1 / 60, { x: 0, y: 0, push: false }); seen.add(h.mood); } return [...seen]; }); expect(hunt).toContain('stalk');
  // A body's own cell is left alone, and swallows germs instead.
  await api(page, 'setMicrobeForm', 'leukocyte'); const w = await bite(); expect(w).toMatchObject({ form: 'leukocyte', hearts: 4 }); expect(w.steps).toContain('clear'); const c = await page.evaluate(() => { const e = (window as any).__echotide, S = e.microbeSim; S.germs[0].gone = 0; S.germs[0].p.copy(S.pos); return e.microbeStep(1); }); expect(c.cleared).toBeGreaterThan(0);
});

test('the quest: finish it, leave by the blue ring, and be paid for it; a new body unlocks and it is all kept', async ({ page }) => {
  await frozen(page); const xp = () => page.evaluate(() => JSON.stringify((window as any).__echotide.snapshot().progress ?? localStorage.getItem('echotide.levels.v1'))); const was = await xp(); await api(page, 'enterMicrobe', 'whale'); await page.evaluate(() => { const e = (window as any).__echotide, s = e.microbeSim; for (let i = 0; i < 5; i++) { s.pos.copy(s.motes.find((m: any) => m.kind === 'glucose' && m.gone <= 0).p); e.microbeStep(1); } });
  await api(page, 'microbeDivide'); for (const z of ['gut', 'gills', 'heart']) await api(page, 'microbeGoto', z); let s = await state(page); expect(s).toMatchObject({ won: true, next: 'exit' }); await expect(page.locator(`${box} [data-b=goal]`)).toHaveText('Leave by the blue ring');
  await api(page, 'microbeGoto', 'exit'); /* swim at it, as anybody would */ const swam = await page.evaluate(() => { const S = (window as any).__echotide.microbeSim; let out = false; const was = S.on.out; S.on.out = () => { out = true; was(); }; for (let i = 0; i < 900 && !out; i++) { const d = S.door.clone().sub(S.pos).normalize(), turn = Math.atan2(Math.sin(S.yaw - Math.atan2(d.x, d.z)), Math.cos(S.yaw - Math.atan2(d.x, d.z))), up = Math.asin(d.y) - S.pitch; S.step(1 / 60, { x: Math.max(-1, Math.min(1, turn * 4)), y: Math.max(-1, Math.min(1, up * 4)), push: false }); } return out; }); expect(swam, 'the ring can be reached').toBe(true); await expect.poll(async () => (await state(page)).on).toBe(false); s = await state(page); expect(s.quests).toBe(1); expect(s.hosts).toEqual(['whale']); expect(s.unlocked).toContain('leukocyte'); expect(await xp()).not.toBe(was);
  // In a save, in the account, and after a reload.
  const code = await api(page, 'exportSaveCode'); await page.reload(); await page.waitForFunction(() => (window as any).__GAME_READY__ === true); expect((await state(page)).quests).toBe(1); await page.evaluate(() => localStorage.clear()); await page.evaluate(() => addEventListener('pagehide', () => localStorage.removeItem('echotide.microbe.v1'))); await page.reload(); await page.waitForFunction(() => (window as any).__GAME_READY__ === true); expect((await state(page)).quests).toBe(0);
  expect((await api(page, 'importSaveCode', code)).ok).toBe(true); s = await state(page); expect(s.quests).toBe(1); expect(s.unlocked).toContain('leukocyte');
});

test('change microbe from the picker, the number keys and the Creature Lab; locked ones say how', async ({ page }) => {
  await frozen(page, 1280, 720); await api(page, 'enterMicrobe', 'dolphin'); await page.keyboard.press('Tab'); const P = page.locator(`${box} .mb-forms`); await expect(P).toBeVisible(); await expect(P.locator('[data-form]')).toHaveCount(3); await expect(P.locator('[data-form=phytoplankton]')).toContainText('To unlock'); await page.keyboard.press('Escape'); await expect(P).toBeHidden(); expect((await state(page)).on, 'Escape shut only the picker').toBe(true);
  await page.keyboard.press('Digit2'); expect((await state(page)).form, 'still locked').toBe('bacterium'); await api(page, 'setMicrobeForm', 'phytoplankton'); expect((await state(page)).form).toBe('phytoplankton'); await page.keyboard.press('Digit1'); expect((await state(page)).form).toBe('bacterium'); await page.locator(`${box} [data-b=forms]`).click(); await P.locator('[data-form=phytoplankton]').click(); await expect(P).toBeHidden(); expect((await state(page)).form).toBe('phytoplankton'); await api(page, 'exitMicrobe');
  await api(page, 'openLab'); const lab = page.locator('#creature-lab'); await lab.locator('[data-lab-tab=micro]').click(); await expect(lab.locator('[data-lab-microbe]')).toHaveCount(3); await lab.locator('[data-lab-microbe=bacterium]').click(); await lab.locator('[data-lab-inside]').first().click(); await expect.poll(async () => (await state(page)).on).toBe(true); expect((await state(page)).form).toBe('bacterium');
});

test('every way in: the menu, the Micro-Lens, the 9 key and the glow at an animal’s mouth', async ({ page }) => {
  await frozen(page, 1280, 720); await page.keyboard.press('Escape'); await page.locator('[data-hub=microbe]').click(); await expect.poll(async () => (await state(page)).on, { message: 'menu' }).toBe(true); await api(page, 'exitMicrobe');
  await api(page, 'openMicroZoom', 'shark'); await page.locator('[data-m=inside]').click(); await expect.poll(async () => (await state(page)).host, { message: 'lens' }).toBe('shark'); await api(page, 'exitMicrobe'); await page.keyboard.press('Digit9'); await expect.poll(async () => (await state(page)).on, { message: 'key' }).toBe(true); await api(page, 'exitMicrobe');
  await api(page, 'tryFeature', 'ai'); await api(page, 'showHints'); await api(page, 'step', 2); await expect(page.locator('#go-inside')).toBeVisible(); await page.locator('#go-inside').click(); await expect.poll(async () => (await state(page)).host, { message: 'mouth' }).toBe('shark');
});

test('an Xbox controller does all of it', async ({ page }) => {
  await frozen(page); await api(page, 'enterMicrobe', 'whale'); await page.evaluate(() => (window as any).__plug()); const frames = async (n = 2) => { const f = await get(page, 'frame'); await page.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 90_000 }); };
  const tap = async (b: number) => { for (const v of [1, 0]) { await page.evaluate(([b, v]) => { (window as any).__PAD__.buttons[b] = { pressed: v > 0, touched: v > 0, value: v }; }, [b, v]); await frames(); } }, rested = (k: string) => page.evaluate((k) => { const S = (window as any).__echotide.microbeSim, was = S[k]; S[k] = 0; return was as number; }, k);
  await frames(3); for (const [b, k, say] of [[2, 'glowRest', 'X glows'], [6, 'glowRest', 'LT glows'], [0, 'dashRest', 'A dashes'], [7, 'dashRest', 'RT dashes']] as const) { await rested(k); await tap(b); expect(await rested(k), say).toBeGreaterThan(0.5); }
  await expect(page.locator(box)).toHaveAttribute('data-device', 'gamepad'); await api(page, 'feedMicrobe', 6); await tap(3); expect((await state(page)).colony, 'Y divides').toBe(1); await api(page, 'setMicrobeForm', 'phytoplankton'); await tap(5); expect((await state(page)).form, 'RB goes on to the next').toBe('bacterium');
  await tap(12); expect((await state(page)).picking, 'the D-pad opens Forms').toBe(true); await tap(1); expect(await state(page)).toMatchObject({ picking: false, on: true }); await tap(1); await expect.poll(async () => (await state(page)).on, { message: 'B leaves' }).toBe(false);
});

test('tidy at every size, and a thumb steers it', async ({ browser }) => {
  for (const [w, h] of [...SIZES, [640, 360]] as const) {
    const c = await browser.newContext({ hasTouch: w < 800, isMobile: w < 800, viewport: { width: w, height: h }, reducedMotion: w === 390 ? 'reduce' : 'no-preference' }), p = await c.newPage(); watch(p, errors); await frozen(p, w, h); await api(p, 'enterMicrobe', 'whale');
    for (const z of ['vessel', 'gut', 'gills', 'heart']) { await api(p, 'microbeGoto', z); await apart(p, PARTS, `${z} at ${w}x${h}`); } if (w < 800) { const small = await p.locator(`${box} button:visible`).evaluateAll((l) => l.filter((b) => b.getBoundingClientRect().height < 40).length); expect(small, 'big enough for a thumb').toBe(0); }
    if (w < 800) { const f = (t: string, x: number, y: number) => p.locator(box).dispatchEvent(t, { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: y }); await f('pointerdown', w / 2, h / 2); await f('pointermove', w / 2 + 60, h / 2); await expect(p.locator(`${box} .mb-stick`)).toHaveClass(/on/); await f('pointerup', w / 2 + 60, h / 2); await expect(p.locator(`${box} .mb-stick`)).not.toHaveClass(/on/); }
    await p.locator(`${box} [data-b=forms]`).click(); await expect(p.locator(`${box} .mb-forms`)).toBeVisible(); await expect(p.locator(`${box} .mb-say`), 'nothing shows through').toBeHidden(); await apart(p, [`${box} .mb-card h2`, `${box} [data-b=shut]`], `forms at ${w}`); expect(await p.locator(`${box} .mb-card`).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1); await c.close();
  }
});
