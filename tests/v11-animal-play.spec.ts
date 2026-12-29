import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

type Snap = Record<string, any>;
const SHOTS = process.env.SHOTS_V11 ?? '/workspace/opus-games-wave2/shots/echotide-v11';
const LAPTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 };

let errors: string[];
const watch = (page: Page) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
};
test.beforeEach(async ({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const snap = (p: Page) => p.evaluate(() => (window as any).__echotide.snapshot()) as Promise<Snap>;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const);
const step = (p: Page, n: number, c: object = {}) => api(p, 'step', n, c);
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const frozen = async (p: Page, q = 'low', more = '') => {
  await p.goto(`/?review=1&seed=5612&freeze=1&quality=${q}&checkpoint=dolphin${more}`);
  await ready(p);
};
const frames = async (p: Page, n = 2) => {
  const f = await p.evaluate(() => (window as any).__echotide.frame);
  await p.waitForFunction((k) => (window as any).__echotide.frame >= k, f + n, { timeout: 60_000 });
};

const CHROME = [
  '.id', '.globe', '#lab-btn', '.score', '[data-k=mute]', '.god-btn', '.pad-btn', '.more',
  '.rail-pill', '#scale-rail', '.gbar', '.wbadge', '#biome-badge',
  '.crest [data-c=cam]', '.crest [data-c=cup]', '.crest [data-c=log]', '#activity-pill', '.crest .ver',
  '#boss-bar', '.hint', '.thint span:first-child', '.thint span:last-child',
  '.kit header', '.kit-slot[data-slot="1"]', '.kit-slot[data-slot="2"]', '.kit-slot[data-slot="3"]',
  '.act', '.dsh', '.stk', '.bec', '.rest'
];

async function checkNoOverlaps(p: Page) {
  const res = await p.evaluate((qs) => {
    const W = innerWidth, H = innerHeight;
    const boxes: { q: string; l: number; t: number; r: number; b: number }[] = [];
    for (const q of qs) {
      const el = document.querySelector<HTMLElement>(q);
      if (!el) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      boxes.push({ q, l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
    const out: string[] = [];
    const hits: string[] = [];
    for (const a of boxes) {
      if (a.l < -2 || a.t < -2 || a.r > W + 2 || a.b > H + 2) out.push(`${a.q} out of viewport`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (ox > 4 && oy > 4) hits.push(`${a.q} overlaps ${b.q} (${Math.round(ox)}x${Math.round(oy)})`);
      }
    }
    return { out, hits };
  }, CHROME);
  expect(res.out, 'all HUD elements inside viewport').toEqual([]);
  expect(res.hits, 'no HUD overlaps').toEqual([]);
}

test('v11 movement feel & natural camera across core animals', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await frozen(page);

  // Dolphin boost widens FOV and increases speed
  await step(page, 20, { y: 0.4 });
  const dCalm = (await snap(page)).movement;
  expect(dCalm).toBeTruthy();
  await step(page, 40, { y: 1, boost: true });
  const dFast = (await snap(page)).movement;
  expect(dFast.speed).toBeGreaterThan(dCalm.speed);
  expect(dFast.fov).toBeGreaterThanOrEqual(dCalm.fov);

  // Shark burst-and-glide
  await api(page, 'becomeForm', 'shark');
  await step(page, 35, { y: 1, boost: true });
  const sharkBurst = (await snap(page)).movement;
  expect(sharkBurst.speed).toBeGreaterThan(4);
  await step(page, 20, { y: 0.1, boost: false });
  const sharkCoast = (await snap(page)).movement;
  expect(sharkCoast.speed).toBeGreaterThan(1.5);

  // Octopus, Sea Turtle, Reef Crab, Seabird, Savanna Lion, Savanna Bat all switch & move cleanly
  for (const form of ['octopus', 'turtle', 'crab', 'bird', 'lion', 'bat']) {
    expect(await api(page, 'becomeForm', form)).toBe(true);
    await step(page, 25, { y: 1, x: 0.3 });
    const s = await snap(page);
    expect(s.form).toBe(form);
    expect(s.movement).toBeTruthy();
    expect(typeof s.movement.fov).toBe('number');
  }
});

test('v11 per-animal signature activities, progress & Trophy Reef integration', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await frozen(page);

  // Every core animal has 2-4 signature activities
  for (const form of ['dolphin', 'shark', 'octopus', 'turtle', 'crab', 'bird', 'lion', 'bat']) {
    const acts = await api(page, 'activityList', form) as any[];
    expect(acts.length, `${form} has signature activities`).toBeGreaterThanOrEqual(2);
  }

  // Activity pill is visible on HUD
  await expect(page.locator('#activity-pill')).toBeVisible();

  // Completing an activity updates collection summary & trophies
  const dolphinActs = await api(page, 'activityList', 'dolphin') as any[];
  const first = dolphinActs[0];
  expect(first.done).toBe(false);
  await api(page, 'triggerActivityProgress', first.id, first.goal);
  await step(page, 10);
  const afterActs = await api(page, 'activityList', 'dolphin') as any[];
  expect(afterActs[0].done).toBe(true);

  const col = (await snap(page)).collection;
  expect(col.activitiesDone).toBeGreaterThanOrEqual(1);
});

test('v11 collectibles, landmarks, discovery pop-ups & persistence', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await frozen(page);

  const items = await api(page, 'collectibleList') as any[];
  const places = await api(page, 'landmarkList') as any[];
  expect(items.length, 'at least 24 collectibles across biomes/eras').toBeGreaterThanOrEqual(24);
  expect(places.length, 'at least 8 landmarks').toBeGreaterThanOrEqual(8);

  // Collect an ocean collectible
  const oceanItem = items.find((i) => i.world === 'ocean' && !i.found);
  expect(oceanItem).toBeTruthy();
  expect(await api(page, 'teleportToCollectible', oceanItem.id)).toBe(true);
  await step(page, 15);
  const colAfterItem = (await snap(page)).collection;
  expect(colAfterItem.found).toBeGreaterThanOrEqual(1);

  // Discover an ocean landmark
  const oceanPlace = places.find((l) => l.world === 'ocean' && !l.found);
  expect(oceanPlace).toBeTruthy();
  expect(await api(page, 'teleportToLandmark', oceanPlace.id)).toBe(true);
  await step(page, 15);
  const colAfterPlace = (await snap(page)).collection;
  expect(colAfterPlace.landmarksFound).toBeGreaterThanOrEqual(1);

  // Verify localStorage persistence across reload
  const raw = await page.evaluate(() => localStorage.getItem('echotide.collection'));
  expect(raw).toBeTruthy();
  await page.reload();
  await ready(page);
  const colReloaded = (await snap(page)).collection;
  expect(colReloaded.found).toBeGreaterThanOrEqual(1);
  expect(colReloaded.landmarksFound).toBeGreaterThanOrEqual(1);
});

test('v11 Collection Log modal & HUD zero-overlap on desktop and mobile + screenshots', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });

  // --- DESKTOP 1280x720 ---
  await page.setViewportSize(LAPTOP);
  await frozen(page, 'medium');
  await step(page, 25, { y: 1, boost: true });
  await frames(page, 3);
  await checkNoOverlaps(page);
  await page.screenshot({ path: `${SHOTS}/desktop-dolphin-activity.png` });

  // Seabird soaring / dive-bomb view
  await api(page, 'becomeForm', 'bird');
  await step(page, 35, { y: 1, boost: true });
  await frames(page, 3);
  await page.screenshot({ path: `${SHOTS}/desktop-bird-soar.png` });

  // Octopus in reef
  await api(page, 'becomeForm', 'octopus');
  await step(page, 25, { y: 0.6 });
  await frames(page, 3);
  await page.screenshot({ path: `${SHOTS}/desktop-octopus-reef.png` });

  // Savanna Lion
  await api(page, 'becomeForm', 'lion');
  await step(page, 30, { y: 1 });
  await frames(page, 3);
  await page.screenshot({ path: `${SHOTS}/desktop-lion-savanna.png` });

  // Discovery moment (collectible pickup in ocean)
  const items = await api(page, 'collectibleList') as any[];
  const pick = items.find((i) => i.world === 'ocean' && !i.found);
  await api(page, 'teleportToCollectible', pick.id);
  await step(page, 8);
  await frames(page, 2);
  await page.screenshot({ path: `${SHOTS}/desktop-discovery-moment.png` });

  // Open Collection Log via Crest button
  await page.locator('.crest [data-c=log]').click();
  await page.waitForTimeout(280);
  await frames(page, 2);
  const logModal = page.locator('#collection-log');
  await expect(logModal).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/desktop-collection-log.png` });
  await page.keyboard.press('Escape');
  await expect(logModal).toBeHidden();

  // Keyboard shortcut G opens Collection Log
  await page.keyboard.press('g');
  await expect(logModal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(logModal).toBeHidden();

  // --- MOBILE 390x844 ---
  await page.setViewportSize(PHONE);
  await frozen(page, 'low');
  await step(page, 20, { y: 0.8 });
  await frames(page, 3);
  await checkNoOverlaps(page);
  await page.screenshot({ path: `${SHOTS}/mobile-hud-activity.png` });

  await page.locator('.crest [data-c=log]').click();
  await page.waitForTimeout(280);
  await frames(page, 2);
  await expect(logModal).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/mobile-collection-log.png` });
  await page.keyboard.press('Escape');
  await expect(logModal).toBeHidden();
});
