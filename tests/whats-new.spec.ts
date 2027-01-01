import { expect, test, type Page } from '@playwright/test';
import { api, apart, frozen, get, ready, SIZES, watch } from './support/new';

/** What's New: the card on a first visit, buttons that go there, badges that stay until something is tried, one suggestion at a time, and a memory for all of it. */
let errors: string[];
test.beforeEach(({ page }) => { errors = []; watch(page, errors); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));
const card = '#whats-new', KEY = 'echotide.updates.v1';
/** As a player would load it, rather than an automated browser. */
const visit = async (p: Page, q = '') => { await p.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false })); await p.setViewportSize({ width: 400, height: 300 }); await p.goto(`/?seed=5612&quality=low${q}`); await ready(p); await p.setViewportSize({ width: 640, height: 400 }); };

test('a first visit is met by the card; Got it puts it away for good', async ({ page }) => {
  await visit(page); await expect(page.locator(card)).toBeVisible(); await expect(page.locator(`${card} h2`)).toHaveText("What's New in ECHOTIDE v13"); await expect(page.locator(`${card} [data-feature]`)).toHaveCount(4); await expect(page.locator(`${card} [data-try]`)).toHaveCount(4); await expect(page.locator(`${card} .new-tag:visible`)).toHaveCount(4); await expect(page.locator(card)).not.toContainText('Don Howard');
  await page.locator(`${card} .go`).click(); await expect(page.locator(card)).toBeHidden(); expect(await get(page, 'updates')).toMatchObject({ seen: ['13'], tried: [], any: true }); await page.reload(); await ready(page); await page.waitForTimeout(1500); expect(await get(page, 'newsOpen'), 'not again').toBe(false);
});

test('a review is left alone unless it asks', async ({ page }) => {
  await visit(page, '&review=1&freeze=1&checkpoint=dolphin'); expect(await get(page, 'newsOpen')).toBe(false); await api(page, 'openNews'); await expect(page.locator(card)).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator(card)).toBeHidden(); await api(page, 'openNews'); await page.locator(`${card} .close`).click(); await expect(page.locator(card)).toBeHidden(); expect((await get(page, 'updates')).seen).toEqual(['13']); await api(page, 'resetNews'); expect((await get(page, 'updates')).seen).toEqual([]);
});

test('every Try it goes there, and takes its badge away', async ({ page }) => {
  await frozen(page, 1280, 720); const go = async (id: string) => { await api(page, 'openNews'); await expect(page.locator(card)).toBeVisible(); await page.locator(`[data-try=${id}]`).click(); await expect(page.locator(card)).toBeHidden(); }, tried = async () => (await get(page, 'updates')).tried;
  await api(page, 'openHub'); for (const id of ['news', 'micro', 'microbe', 'lab', 'worldmap']) await expect(page.locator(`[data-new=${id}]`), id).toBeVisible(); await expect(page.locator('#menu-btn u')).toHaveClass(/on/); await api(page, 'closeMenus');
  await go('microbe'); await expect.poll(async () => await api(page, 'getMicrobeState')).toMatchObject({ on: true, form: 'bacterium' }); expect(await tried()).toEqual(['microbe']); await api(page, 'exitMicrobe'); await go('lab'); await expect(page.locator('#creature-lab')).toBeVisible(); expect(await tried()).toContain('lab'); await api(page, 'closeMenus');
  await go('travel'); await expect(page.locator('#world-map')).toBeVisible(); expect(await tried()).toContain('travel'); await api(page, 'closeMenus'); await go('ai'); expect(await tried()).toHaveLength(4); expect((await get(page, 'learnedAI')).enabled).toBe(true);
  await api(page, 'openHub'); await expect(page.locator('#pause-hub .new-tag:visible')).toHaveCount(0); await expect(page.locator('#menu-btn u')).not.toHaveClass(/on/); expect(await get(page, 'updates')).toMatchObject({ next: null, any: false });
});

test('Try next suggests one thing, can be sent away, and is remembered here and in saves', async ({ page }) => {
  await frozen(page, 1280, 720); await api(page, 'showHints'); const N = page.locator('#try-next'); await expect(N).toBeVisible(); await expect(N).toContainText('Become a bacterium'); await N.locator('.tn-x').click(); await expect(N).toBeHidden(); expect(await get(page, 'updates')).toMatchObject({ dismissed: ['microbe'], next: 'lab' });
  await api(page, 'showHints'); await expect(N).toContainText('Build a creature'); await N.locator('.tn-go').click(); await expect(page.locator('#creature-lab')).toBeVisible(); await api(page, 'closeMenus'); await api(page, 'openNews'); await api(page, 'closeNews'); const code = await api(page, 'exportSaveCode'), want = { seen: ['13'], tried: ['lab'], dismissed: ['microbe'] };
  await page.reload(); await ready(page); expect(await get(page, 'updates')).toMatchObject(want); await api(page, 'resetNews'); expect((await get(page, 'updates')).next).toBe('microbe'); expect((await api(page, 'importSaveCode', code)).ok).toBe(true); expect(await get(page, 'updates')).toMatchObject(want);
  await api(page, 'openNews'); await page.locator('[data-hush]').click(); await expect(page.locator(`${card} .new-tag:visible`)).toHaveCount(0); expect((await get(page, 'updates')).any).toBe(false); expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).dismissed.length, KEY)).toBeGreaterThanOrEqual(3);
});

test('two devices on one account add up', async () => {
  const { mergeProfiles, PROFILE_KEYS } = await import('../src/net/merge'); expect(PROFILE_KEYS).toContain(KEY); expect(PROFILE_KEYS).toContain('echotide.microbe.v1');
  const m = mergeProfiles({ [KEY]: JSON.stringify({ seen: ['13'], tried: ['lab'], dismissed: [] }) }, { [KEY]: JSON.stringify({ seen: [], tried: ['microbe'], dismissed: ['ai'] }) }), d = JSON.parse(m[KEY]); expect(d.seen).toEqual(['13']); expect([...d.tried].sort()).toEqual(['lab', 'microbe']); expect(d.dismissed).toEqual(['ai']);
});

test('tidy at every size: the card, the menu and the suggestion', async ({ browser }) => {
  for (const [w, h] of SIZES) {
    const c = await browser.newContext({ hasTouch: w < 800, isMobile: w < 800, viewport: { width: w, height: h } }), p = await c.newPage(); watch(p, errors); await frozen(p, w, h); const at = `${w}x${h}`;
    await api(p, 'openNews'); await expect(p.locator(card)).toBeVisible(); await apart(p, ['h2', '.close', 'li b', 'li p', 'li .new-tag', '[data-try]', '[data-hush]', '.go'].map((q) => `${card} ${q}`), `card at ${at}`); expect(await p.locator(`${card} .sheet-card`).evaluate((e) => [e.scrollTop, e.scrollHeight - e.clientHeight]), 'all of it is in view').toEqual([0, 0]); await api(p, 'closeNews');
    await api(p, 'openHub'); await p.waitForTimeout(500); expect(await p.locator('#pause-hub .sheet-card').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0); const over = await p.locator('#pause-hub').evaluate((e) => { const b = [...e.querySelectorAll<HTMLElement>('[data-hub]')].filter((x) => x.offsetWidth).map((x) => [x.dataset.hub, x.getBoundingClientRect()] as const); return b.flatMap(([n, r], i) => b.slice(i + 1).filter(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1).map(([m]) => `${n} on ${m}`)); }); expect(over, `menu at ${at}`).toEqual([]); await api(p, 'closeMenus');
    await api(p, 'showHints'); await expect(p.locator('#try-next')).toBeVisible(); await apart(p, ['#try-next', '.id', '#menu-btn', '.rail-pill', '#biome-badge', '.crest [data-c=log]', '#activity-pill', '#controls-bar', '.kit-slot', '#minimap', '#go-inside', '.act', '.dsh', '.stk'], `suggestion at ${at}`); await c.close();
  }
});
