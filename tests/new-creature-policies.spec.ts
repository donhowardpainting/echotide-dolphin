import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** The five newer creature policies: fetched only when somebody needs them, each on its own, and never at the player's expense. */
type Any = Record<string, any>;
const SHOTS = process.env.SHOTS ?? '/workspace/shots/echotide-new-creatures', CORE = ['orca_pod', 'predator_prey', 'fish_schooling'], NEXT = ['raptor_dive', 'raptor_pack', 'shark_hunt', 'sea_lion_hunt', 'reef_stealth'];
test.describe.configure({ mode: 'serial' });

let errors: string[], asked: string[];
test.beforeAll(() => { mkdirSync(SHOTS, { recursive: true }); });
test.beforeEach(({ page }) => { errors = []; asked = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('request', (r) => { if (/ai\/policies|\.wasm/.test(r.url())) asked.push(r.url()); }); });
test.afterEach(() => expect(errors, 'no uncaught errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const ai = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotideAI[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const status = (p: Page) => ai(p, 'status') as Promise<Any>, now = (p: Page) => get(p, 'creaturePolicies') as Promise<Any>;
const fetched = (n: string) => asked.some((u) => u.includes(`/ai/policies/${n}.onnx`));
const open = async (p: Page) => {
  await p.setViewportSize({ width: 1280, height: 800 }); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
  await p.evaluate(() => { const e = (window as any).__echotide; e.resume(); e.freeze(); });
};
const on = async (p: Page) => { await ai(p, 'setEnabled', true); await expect.poll(async () => (await status(p)).state, { timeout: 90_000 }).toBe('active'); };
/** One step at a time, with a breath between for the policies to answer. */
const swim = (p: Page, n: number) => p.evaluate(async (n) => { for (let i = 0; i < n; i++) { (window as any).__echotide.step(1); await new Promise((r) => setTimeout(r, 0)); } }, n);
/** Go on until something is so. */
const until = async (p: Page, what: string, f: () => Promise<boolean>, tries = 60, n = 10) => { for (let i = 0; i < tries; i++) { if (await f()) return; await swim(p, n); } expect(await f(), what).toBe(true); };
const shot = async (p: Page, name: string) => { const f = await get(p, 'frame'); await api(p, 'step', 1); await p.waitForFunction((k) => (window as any).__echotide.frame > k, f, { timeout: 90_000 }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
/** It is loaded, it runs, what goes in and comes out is sane, and the player is nobody's puppet. */
const works = async (p: Page, name: string) => {
  await until(p, `${name} runs`, async () => { const s = await status(p); return s.runs[name] > 1 && s.batches[name] > 0; }); const s = await status(p); expect(s.state).toBe('active'); expect(s.next[name]).toEqual({ state: 'ready', reason: null });
  const seen = (await ai(p, 'observations', name)) as number[][], agents = (await ai(p, 'agents', name)) as Any[]; expect(seen.length).toBeGreaterThan(0); expect(seen.length).toBeLessThanOrEqual(10); expect(seen.every((o) => o.length === 32 && o.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))).toBe(true); expect(agents.every((a) => a.goal.every((v: number) => Number.isFinite(v) && Math.abs(v) <= 1))).toBe(true);
  expect((await now(p)).steering.some((k: Any) => k.player), 'the player is never steered').toBe(false);
};
/** Look at an animal from a few metres off. */
const visit = async (p: Page, id: number, back = 6) => { const c = ((await get(p, 'wildlife')) as Any[]).find((k) => k.id === id)!, [x, y, z] = c.position as number[]; await api(p, 'moveTo', x + back, Math.min(-1.2, y + 1), z, Math.PI / 2); };

test('nothing is fetched while it is off, and each new policy only when it is needed', async ({ page }) => {
  await open(page); await swim(page, 60); expect(asked).toEqual([]); await on(page); for (const n of CORE) expect(fetched(n), n).toBe(true); for (const n of NEXT) expect(fetched(n), `${n} waits`).toBe(false);
  await until(page, 'the reef has its own', async () => (await status(page)).next.reef_stealth.state === 'ready'); expect(fetched('raptor_pack'), 'no raptors in the sea').toBe(false);
  await api(page, 'becomeForm', 'trex'); await until(page, 'wings over the old sea', async () => (await status(page)).next.raptor_dive.state === 'ready'); const s = await status(page); expect(s.state).toBe('active'); for (const n of CORE) expect(s.loadedPolicies).toContain(n);
  await ai(page, 'setEnabled', false); await swim(page, 20); expect(await status(page)).toMatchObject({ state: 'off', batchedAgentCount: 0 }); expect((await now(page)).world, 'everything lent is taken back').toBeNull();
});

test('a seabird dives with raptor_dive', async ({ page }) => {
  await open(page); await on(page); expect(await api(page, 'stageCreaturePolicy', 'raptor_dive')).toBe(true); await works(page, 'raptor_dive'); const k = (await now(page)).steering.find((s: Any) => s.policy === 'raptor_dive'); expect(k?.form).toBe('bird'); await shot(page, 'seabird-dive');
});

test('sharks hunt with shark_hunt', async ({ page }) => {
  await open(page); await on(page); expect(await api(page, 'stageCreaturePolicy', 'shark_hunt')).toBe(true); await works(page, 'shark_hunt'); const k = (await now(page)).steering.find((s: Any) => s.policy === 'shark_hunt'); expect(k?.form).toBe('shark'); await visit(page, k.id, 10); await shot(page, 'shark-hunt');
});

test('sea lions hunt with sea_lion_hunt, and come up to breathe', async ({ page }) => {
  await open(page); await on(page); await until(page, 'ready', async () => (await status(page)).next.sea_lion_hunt.state === 'ready'); expect(await api(page, 'stageCreaturePolicy', 'sea_lion_hunt')).toBe(true); await works(page, 'sea_lion_hunt'); const k = (await now(page)).steering.find((s: Any) => s.policy === 'sea_lion_hunt'); expect(k?.form).toBe('sea-lion'); await visit(page, k.id, 7); await shot(page, 'sea-lion-hunt');
  expect(await api(page, 'stageCreaturePolicy', 'sea_lion_breath')).toBe(true); await swim(page, 3); const low = (await now(page)).breath.find((b: Any) => b.rising); expect(low, 'one of them needs air').toBeTruthy(); await until(page, 'it breathes', async () => { const b = (await now(page)).breath.find((b: Any) => b.id === low.id); return b.left > 0.9; }, 90); await visit(page, low.id, 6); await shot(page, 'sea-lion-breath');
});

test('the octopus and crabs live by reef_stealth, and hide from a shark', async ({ page }) => {
  await open(page); await on(page); await works(page, 'reef_stealth'); expect((await now(page)).steering.some((s: Any) => s.form === 'crab')).toBe(true); expect(await api(page, 'stageCreaturePolicy', 'reef_hide')).toBe(true);
  await until(page, 'an octopus blends in', async () => ((await now(page)).hidden as Any[]).some((h) => h.form === 'octopus' && h.hush > 0.7), 80, 6); const h = ((await now(page)).hidden as Any[]).find((h) => h.form === 'octopus')!; await visit(page, h.id, 3); await shot(page, 'octopus-hidden');
});

test('raptors hunt as a pack with raptor_pack, and take turns; Pteranodon fish with raptor_dive', async ({ page }) => {
  await open(page); await on(page); await api(page, 'becomeForm', 'trex'); await api(page, 'placeAt', 60, 0, 40, 0); expect(await api(page, 'stageCreaturePolicy', 'raptor_pack')).toBe(true); await works(page, 'raptor_pack'); const s = await now(page); expect(s.steering.filter((k: Any) => k.policy === 'raptor_pack').length).toBeGreaterThan(1); expect(s.steering.length).toBeLessThanOrEqual(7); expect(s.balance.attackers).toBe(3);
  await api(page, 'becomeForm', 'pteranodon'); await until(page, 'ready', async () => (await status(page)).next.raptor_dive.state === 'ready'); expect(await api(page, 'stageCreaturePolicy', 'raptor_dive')).toBe(true); await works(page, 'raptor_dive'); const t = (await now(page)).trip; expect(t).toBeTruthy(); const b = ((await get(page, 'eraWildlife')) as Any[]).find((k) => k.id === t.id)!; expect(b.species).toBe('pteranodon'); expect(b.player).toBe(false);
  await api(page, 'placeAt', b.position[0] + 16, b.position[1] + 3, b.position[2], Math.PI / 2); await shot(page, 'pteranodon-fishing');
});

test('one new policy failing leaves the rest alone, and its animals to the older ways', async ({ page }) => {
  await page.route('**/ai/policies/raptor_pack.onnx', (r) => r.fulfill({ status: 500, body: 'no' })); await open(page); await on(page); await ai(page, 'simulatePolicyFailure', 'shark_hunt'); const was = (await status(page)).runs.predator_prey; expect(await api(page, 'stageCreaturePolicy', 'shark_hunt')).toBe(true);
  await until(page, 'the older policy has the shark', async () => { const s = await status(page); return s.next.shark_hunt.state === 'failed' && s.runs.predator_prey > was; }); await until(page, 'the reef goes on', async () => (await status(page)).runs.reef_stealth > 0); let s = await status(page); expect(s.state).toBe('active'); expect(s.runs.shark_hunt).toBe(0);
  await api(page, 'becomeForm', 'trex'); await api(page, 'placeAt', 60, 0, 40, 0); expect(await api(page, 'startHunt', 'velociraptor')).toBe(true); await until(page, 'the pack is refused', async () => (await status(page)).next.raptor_pack.state === 'failed'); s = await status(page); expect(s.next.raptor_pack.reason).toContain('500'); expect(s.state).toBe('active');
  await until(page, 'Pteranodon still can', async () => (await status(page)).next.raptor_dive.state === 'ready'); expect(((await get(page, 'eraWildlife')) as Any[]).some((b) => b.species === 'velociraptor' && ['stalking', 'hunting'].includes(b.state)), 'and the raptors hunt as they always did').toBe(true);
});

test('playing as a crab stays fair, and in the player’s hands', async ({ page }) => {
  await open(page); await on(page); await api(page, 'becomeForm', 'crab'); await swim(page, 30); let s = await now(page); expect(s.respite, 'a longer peace after every attack').toBeGreaterThan(2); expect(s.steering.some((k: Any) => k.player)).toBe(false);
  await until(page, 'the wild crabs are at it', async () => (await status(page)).runs.reef_stealth > 1); const from = (await get(page, 'position')) as number[]; await page.evaluate(async () => { for (let i = 0; i < 60; i++) { (window as any).__echotide.step(1, { x: 0, y: 1 }); await new Promise((r) => setTimeout(r, 0)); } }); const to = (await get(page, 'position')) as number[]; expect(Math.hypot(to[0] - from[0], to[2] - from[2]), 'it goes where it is told').toBeGreaterThan(0.2); await shot(page, 'crab-player');
  await ai(page, 'setEnabled', false); await swim(page, 5); s = await now(page); expect(s.respite).toBe(1); expect(s.hidden).toEqual([]);
});
