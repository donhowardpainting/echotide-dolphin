import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__GAME_DEBUG__[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const snap = (p: Page) => api(p, 'snapshot') as Promise<Snap>;
const until = async (p: Page, what: string, ok: (s: Snap) => boolean, n = 10, tries = 60) => { for (let i = 0; i < tries; i++) { const s = await snap(p); if (ok(s)) return s; await api(p, 'step', n); } throw new Error(`never happened: ${what}`); };
const open = async (p: Page) => { await p.setViewportSize({ width: 640, height: 360 }); await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); };
const podLines = (s: Snap) => s.feed.entries.filter((e: any) => e.channel === 'events' && e.tag === 'Pod').map((e: any) => e.text);
const ticker = (p: Page) => p.locator('#wildlife-event.on', { hasText: '[Pod]' });
const GIVES_WAY = /Shark (giving the orcas a wide berth|turned and ran|dropped its hunt)/;

test('a dolphin with no hunt on sees no pod messages when a shark yields to the orcas', async ({ page }) => {
  await open(page); let s = await snap(page); expect(s.form).toBe('dolphin'); expect(s.podHunt.active).toBe(false);
  // Bring a shark, and the player, within sight of a grown orca.
  const orca = s.wildlife.find((w: any) => w.form === 'orca' && !w.isCalf), shark = s.wildlife.find((w: any) => w.form === 'shark'), [x, y, z] = orca.position;
  await api(page, 'moveTo', x + 20, y, z); await api(page, 'moveTo', x + 9, y, z, 0, shark.id);
  s = await until(page, 'the shark gives way', (s) => GIVES_WAY.test(s.wildlifeLog.join()), 5, 40);
  expect(s.podHunt.active).toBe(false); expect(podLines(s)).toEqual([]); expect(s.wildlifeEvent ?? '').not.toMatch(GIVES_WAY); await expect(ticker(page)).toHaveCount(0);
});

test('a pod hunt still shows its messages, and they go when it ends or the player becomes a dolphin', async ({ page }) => {
  await open(page); await api(page, 'step', 120); expect(await api(page, 'startHunt', 'orca')).toBe(true); await api(page, 'step', 1);
  let s = await snap(page); expect(s.podHunt.active).toBe(true); expect(s.wildlifeEvent).toMatch(/^Orca pod fanning out/); await expect(ticker(page)).toHaveCount(1);
  s = await until(page, 'the hunt ends', (s) => !s.podHunt.active, 10, 260); expect(podLines(s).length, 'the story is kept in the feed').toBeGreaterThan(1); expect(s.wildlifeEvent ?? '').not.toMatch(/orca/i); await expect(ticker(page)).toHaveCount(0);

  // The orca whose hunt it was becomes a dolphin with the message still fresh.
  await api(page, 'becomeForm', 'orca'); await api(page, 'step', 60);
  await until(page, 'a hunt can start', (s) => !s.podDefense.active, 10, 60); expect(await api(page, 'startHunt', 'orca')).toBe(true); await api(page, 'step', 1); expect((await snap(page)).wildlifeEvent).toMatch(/^Orca pod fanning out/);
  await api(page, 'becomeForm', 'dolphin'); s = await snap(page); expect(s.form).toBe('dolphin'); expect(s.podHunt.active).toBe(false); expect(s.wildlifeEvent ?? '').not.toMatch(/orca/i); await expect(ticker(page)).toHaveCount(0);
});
