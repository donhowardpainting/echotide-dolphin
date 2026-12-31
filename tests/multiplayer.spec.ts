import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { mpServer, type MpServer } from './support/mp-server';

/** Two players, two browsers and one small server: they meet, one moves and speaks, the other sees and hears it, and nobody has to put up with anybody. */
type Any = Record<string, any>;
const DESKTOP = { width: 1280, height: 720 }, PHONE = { width: 390, height: 844 }, SMALL = { width: 320, height: 568 };
const ALPHA = { token: 'token-alpha-0123456789abcdef', id: 'id-alpha', username: 'qatest_alpha' }, BETA = { token: 'token-beta-0123456789abcdef', id: 'id-beta', username: 'qatest_beta' };
const USERS = Object.fromEntries([ALPHA, BETA].map(({ token, id, username }) => [token, { id, username }]));
test.describe.configure({ timeout: 420_000 });

let server: MpServer; const open: BrowserContext[] = [];
test.beforeEach(async () => { server = await mpServer(USERS); });
test.afterEach(async () => { for (const c of open.splice(0)) await c.close(); await server.stop(); });

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const mp = (p: Page) => p.evaluate(() => (window as any).__echotide.mp) as Promise<Any>;
const pill = (p: Page) => p.locator('#online-pill'), panel = (p: Page) => p.locator('#online-panel');
const seen = async (p: Page, id: string) => ((await mp(p)).remotes as Any[]).find((r) => r.id === id);
const near = (a: number[], b: number[], d: number) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < d;
/** Signed in on an earlier visit, and swimming. `errors` has only what the page itself got wrong: a browser logs every connection that fails, whoever handles it. */
async function player(browser: Browser, who: typeof ALPHA, o: { viewport?: { width: number; height: number }; touch?: boolean } = {}) {
  const context = await browser.newContext({ viewport: o.viewport ?? DESKTOP, hasTouch: !!o.touch, isMobile: !!o.touch }), errors: string[] = []; open.push(context);
  await context.addInitScript((w) => { localStorage.setItem('echotide.auth.token', w.token); localStorage.setItem('echotide.auth.user', w.username); localStorage.setItem('echotide.auth.owner', w.id); }, who);
  const page = await context.newPage(); page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (/Echotide: .*(failed|skipped)|THREE\.|Shader Error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin&mpApi=${encodeURIComponent(server.url)}`); await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); await page.evaluate(() => { const e = (window as any).__echotide; e.resume(); e.freeze(); e.step(5); }); return { page, errors };
}
/** Nothing sticks out sideways, and nothing in the panel is too small for a thumb or cut off. */
const fits = async (p: Page, what: string) => {
  const got = await p.evaluate(() => { const c = document.querySelector<HTMLElement>('#online-panel')!, b = c.getBoundingClientRect(), all = [...c.querySelectorAll<HTMLElement>('button')].filter((e) => e.offsetWidth); return { page: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth, panel: c.scrollWidth - c.clientWidth, inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, small: all.filter((e) => e.offsetHeight < 36).map((e) => e.textContent), cut: all.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > b.right).map((e) => e.textContent) }; });
  expect(got, what).toEqual({ page: 0, body: 0, panel: 0, inside: true, small: [], cut: [] });
};
/** What the pill runs into, of everything else that is showing. */
const bumps = (p: Page) => p.evaluate(() => {
  const a = document.querySelector('#online-pill')!.getBoundingClientRect(), out: string[] = []; if (a.left < 0 || a.right > innerWidth || !a.width) out.push('the edge');
  for (const s of ['.id h1', '.id p', '#stamina', '#menu-btn', '.rail-pill', '#minimap', '.sv', '.sv-threat', '.cf-zoom', '.cf-line.on', '.crest button', '#region-pill', '#sonar-btn', '#depth-meter', '.wbadge', '.kit-slot', '.pad button', '.rest', '#activity-pill']) for (const e of document.querySelectorAll<HTMLElement>(s)) { const b = e.getBoundingClientRect(), c = getComputedStyle(e); if (!b.width || !b.height || c.visibility === 'hidden' || c.opacity === '0' || e.closest('#online-pill')) continue; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(s); } return out;
});

test('two players meet, one swims and the other sees it, and what is said is heard until it is muted', async ({ browser }) => {
  const A = await player(browser, ALPHA), B = await player(browser, BETA), a = A.page, b = B.page;
  for (const p of [a, b]) await expect(pill(p)).toContainText('2/16', { timeout: 30_000 }); await expect(pill(a)).toContainText('Online'); expect((await mp(a)).room).toBe((await mp(b)).room);

  // seen where they are, as what they are
  await expect.poll(async () => (await seen(b, ALPHA.id))?.form, { timeout: 20_000 }).toBe('dolphin'); expect(await seen(b, ALPHA.id)).toMatchObject({ name: ALPHA.username, kind: 'creature', muted: false }); const from = (await seen(b, ALPHA.id))!.position as number[], to = [from[0] + 9, -7, from[2] - 6];
  await api(a, 'moveTo', to[0], to[1], to[2], 1.2); const path: number[][] = []; await expect.poll(async () => { const at = (await seen(b, ALPHA.id))!.position as number[]; path.push(at); return near(at, to, 0.6); }, { timeout: 20_000, intervals: [50] }).toBe(true); expect(near(path.at(-1)!, from, 5), 'it really moved').toBe(false);
  await api(a, 'becomeForm', 'orca'); await expect.poll(async () => (await seen(b, ALPHA.id))?.form, { timeout: 20_000 }).toBe('orca'); expect((await mp(b)).remotes).toHaveLength(1);

  // said on one side, heard on the other; and there is nowhere to type
  await b.keyboard.press('t'); await expect(panel(b)).toBeVisible(); await expect(panel(b)).toContainText('Players here (2/16)'); await pill(a).click(); await expect(panel(a)).toBeVisible(); await expect(panel(a).locator('[data-chat]')).toHaveCount(12); expect(await panel(a).locator('input, textarea, [contenteditable]').count()).toBe(0);
  await panel(a).locator('[data-chat=ahoy]').click(); await expect(panel(b).locator('.on-feed')).toContainText('@qatest_alpha'); await expect(panel(b).locator('.on-feed')).toContainText('Ahoy!'); await expect(panel(a).locator('.on-feed')).toContainText('You'); expect((await seen(b, ALPHA.id))!.bubble).toBe(true);
  server.tell(BETA.username, { t: 'chat', from: ALPHA.id, name: ALPHA.username, id: 'come to my house', at: Date.now() }); await b.waitForTimeout(300); await expect(panel(b)).not.toContainText('house');

  // reported: muted at once, and still muted for everything after
  await panel(b).locator(`[data-player=${ALPHA.id}] [data-do=report]`).click(); await expect(panel(b).locator('.on-notice')).toContainText('Reported and muted @qatest_alpha'); await expect(panel(b).locator('.on-feed')).not.toContainText('@qatest_alpha'); expect(await b.evaluate(() => JSON.parse(localStorage.getItem('echotide.mp.muted')!))).toEqual([ALPHA.id]); await expect.poll(async () => { const r = (await seen(b, ALPHA.id))!; return [r.bubble, r.tag]; }).toEqual([false, false]);
  await a.waitForTimeout(1800); await panel(a).locator('[data-chat=race]').click(); await expect(panel(a).locator('.on-feed')).toContainText('Want to race?'); await expect.poll(async () => ((await mp(b)).feed as Any[]).some((c) => c.id === 'race')).toBe(true); await expect(panel(b).locator('.on-feed')).not.toContainText('Want to race?'); expect((await seen(b, ALPHA.id))!.bubble).toBe(false);
  await panel(b).locator(`[data-player=${ALPHA.id}] [data-do=mute]`).click(); await expect(panel(b).locator('.on-feed')).toContainText('Want to race?');

  // out by choice, and gone from the other side
  await panel(a).locator('.on-switch').click(); await expect(pill(a)).toHaveText('Offline'); await expect(pill(b)).toContainText('1/16'); expect((await mp(b)).remotes).toEqual([]); await panel(a).locator('.on-switch').click(); await expect(pill(b)).toContainText('2/16'); await a.keyboard.press('Escape'); await expect(panel(a)).toBeHidden();
  await api(a, 'openAccount'); await expect(a.locator('.acc-mp')).toHaveText('Multiplayer: Online (2/16 in area)'); await api(a, 'closeMenus'); expect(server.heard.filter((h) => h.m.t === 'chat').map((h) => Object.keys(h.m).sort())).toEqual([['id', 't'], ['id', 't']]); expect([...A.errors, ...B.errors]).toEqual([]);
});

test('it fits a phone, clear of everything else on the screen', async ({ browser }) => {
  const A = await player(browser, ALPHA, { viewport: PHONE, touch: true }), B = await player(browser, BETA, { viewport: SMALL, touch: true });
  for (const [who, p] of [['390', A.page], ['320', B.page]] as const) { await expect(pill(p)).toContainText('2/16', { timeout: 30_000 }); await p.locator('canvas#view').tap({ position: { x: 200, y: 330 }, force: true }); await p.waitForTimeout(400); expect(await bumps(p), `${who}: the pill has its own place`).toEqual([]); expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); }
  for (const [who, p] of [['390', A.page], ['320', B.page]] as const) { await pill(p).tap(); await expect(panel(p)).toBeVisible(); await expect(panel(p).locator('.on-players [data-player]')).toHaveCount(1); await fits(p, who); await p.screenshot({ path: `shots/multiplayer-${who}.png` }); await panel(p).locator('.close').tap(); await expect(panel(p)).toBeHidden(); }
  expect([...A.errors, ...B.errors]).toEqual([]);
});

test('when the server goes away the game goes on', async ({ browser }) => {
  const { page, errors } = await player(browser, ALPHA); await expect(pill(page)).toContainText('1/16', { timeout: 30_000 }); await server.stop(); await expect(pill(page)).toHaveText(/Offline|Connecting/); await expect.poll(async () => (await mp(page)).status, { timeout: 15_000 }).toBe('offline');
  const at = await page.evaluate(() => { const e = (window as any).__echotide, p = [...e.position]; e.step(60, { x: 0, y: 0.2, boost: true }); return [p, e.position]; }); expect(near(at[0], at[1], 1), 'still swimming').toBe(false); expect(await api(page, 'saveToSlot', 1)).toEqual({ ok: true });
  await page.waitForTimeout(3000); expect(await page.evaluate(() => document.querySelectorAll('.toast.on, #recovery').length)).toBe(0); expect(errors).toEqual([]);
  const port = Number(new URL(server.url).port); server = await mpServer(USERS, port); await expect(pill(page), 'and it finds its own way back').toContainText('1/16', { timeout: 60_000 });
});
