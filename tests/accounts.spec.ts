import { expect, test, type Page } from '@playwright/test';

/** Accounts and cloud saves: nobody needs one to play, everything fits, and a save comes back on the other side of signing out. The server is played by `cloud`. */
type Any = Record<string, any>;
const DESKTOP = { width: 1280, height: 720 };
let errors: string[];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { /* the browser says this itself whenever a sign-in is refused */ if (m.type() === 'error' && !/Failed to load resource.*\b401\b/.test(m.text())) errors.push(m.text().slice(0, 400)); }); });
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const open = async (p: Page) => { await p.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin'); await ready(p); await p.evaluate(() => { const e = (window as any).__echotide; e.resume(); e.freeze(); e.step(5); }); };
const M = (p: Page) => p.locator('#account-modal');
const type = async (p: Page, tab: string, values: Record<string, string>) => { for (const [k, v] of Object.entries(values)) await p.locator(`#acc-${tab}-${k}`).fill(v); await M(p).locator(`form[data-form=${tab}] [type=submit]`).click(); };

interface Account { username: string; password: string; code: string; slots: Any; profile: Any; at: number }
/** A server small enough to hold in one hand: the same addresses and answers as `worker/`. */
async function cloud(page: Page) {
  const users = new Map<string, Account>(), tokens = new Map<string, Account>(), calls: string[] = []; let n = 0;
  /* whoever signs in goes online too, into a room with nobody else in it */ await page.routeWebSocket(/\/api\/ws/, (ws) => { ws.send(JSON.stringify({ t: 'welcome', selfId: 'me', room: 'ocean:home', capacity: 16, players: [] })); });
  await page.route('**/api/**', async (route) => {
    const q = route.request(), path = new URL(q.url()).pathname.replace(/^.*\/api/, ''), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type, Authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (q.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return; }
    calls.push(`${q.method()} ${path}`); const say = (json: Any, status = 200) => route.fulfill({ status, headers, json }), no = (error: string, status = 401) => say({ ok: false, error }, status), body = (q.postData() ? q.postDataJSON() : {}) as Any, token = (q.headers().authorization ?? '').replace('Bearer ', ''), me = tokens.get(token);
    const enter = (u: Account, code?: string) => { const t = `token-${++n}`; tokens.set(t, u); return say({ ok: true, user: { id: `id-${u.username}`, username: u.username }, token: t, expiresAt: Date.now() + 1e9, ...(code ? { recoveryCode: code } : {}) }); }, found = users.get(String(body.username).toLowerCase());
    if (path === '/auth/signup') { if (found) return no('That username is taken. Try another.', 409); const u: Account = { username: body.username, password: body.password, code: 'ECHO-ABCD-EFGH-JKMN', slots: {}, profile: {}, at: 0 }; users.set(u.username.toLowerCase(), u); return enter(u, u.code); }
    if (path === '/auth/login') return found?.password === body.password ? enter(found!) : no('That username and password do not match.');
    if (path === '/auth/recover') { if (found?.code !== body.recoveryCode) return no('That username and recovery code do not match.'); found!.password = body.newPassword; found!.code = 'ECHO-PQRS-TUVW-XYZ2'; for (const [t, u] of tokens) if (u === found) tokens.delete(t); return enter(found!, found!.code); }
    if (!me) return no('Please sign in again.'); if (path === '/auth/me') return say({ ok: true, user: { id: `id-${me.username}`, username: me.username }, expiresAt: Date.now() + 1e9 }); if (path === '/auth/logout') { tokens.delete(token); return say({ ok: true }); }
    if (path === '/saves' && q.method() === 'GET') return say({ ok: true, slots: me.slots, profile: me.profile, profileUpdatedAt: me.at });
    if (path === '/saves' && q.method() === 'PUT') { Object.assign(me.slots, body.slots); if (body.profile) me.profile = body.profile; me.at = Date.now(); return say({ ok: true, syncedAt: me.at }); }
    if (q.method() === 'DELETE') { delete me.slots[path.split('/')[2]]; return say({ ok: true }); } return no('There is nothing here.', 404);
  });
  return { users, tokens, calls };
}
/** Nothing sticks out sideways, and everything that can be pressed is big enough for a thumb. */
const fits = async (p: Page, what: string, sheet = '#account-modal') => {
  const got = await p.locator(`${sheet} .sheet-card`).evaluate((c) => { const box = c.getBoundingClientRect(), seen = [...c.querySelectorAll<HTMLElement>('button, input, output, h2, h3, p, span, b')].filter((e) => e.offsetWidth && e.offsetHeight); return { over: c.scrollWidth - c.clientWidth, page: document.documentElement.scrollWidth - innerWidth, card: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight, wide: seen.filter((e) => e.getBoundingClientRect().right > box.right + 0.5 || e.scrollWidth > e.clientWidth + 1 && e.matches('button, output')).map((e) => e.textContent), small: seen.filter((e) => e.matches('button, input') && e.offsetHeight < 38).map((e) => e.textContent || e.id) }; });
  expect(got, what).toEqual({ over: 0, page: 0, card: true, wide: [], small: [] });
};

test('a guest plays and saves as before, and nothing is sent anywhere', async ({ page }) => {
  const { calls } = await cloud(page); await page.setViewportSize(DESKTOP); await open(page); expect(await get(page, 'account')).toMatchObject({ username: null, sync: 'idle' });
  expect(await api(page, 'saveToSlot', 1)).toEqual({ ok: true }); expect((await api(page, 'readSlot', 1)).form).toBe('dolphin'); expect(await api(page, 'loadFromSlot', 1)).toEqual({ ok: true }); expect(await api(page, 'autosave')).toBe(true);
  await api(page, 'openSaveModal'); await expect(page.locator('#save-modal .cloud-bar')).toContainText('Playing as Guest'); await expect(page.locator('#save-modal [data-cloud]')).toHaveText('Sign in for cloud saves'); await api(page, 'closeMenus');
  await page.waitForTimeout(2000); expect(calls).toEqual([]); expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('echotide.auth.')))).toEqual([]);
});

test('the account opens from the menu, the settings and the saves, goes back to where it came from, and typing is only typing', async ({ page }) => {
  await cloud(page); await page.setViewportSize(DESKTOP); await open(page); const hub = page.locator('#pause-hub'), set = page.locator('#settings-modal'), saves = page.locator('#save-modal');
  await page.locator('#menu-btn').click(); await expect(page.locator('[data-hub=account] small')).toHaveText('Sign in to save & play online'); await fits(page, 'menu', '#pause-hub'); await page.locator('[data-hub=account]').click(); await expect(M(page)).toBeVisible(); await expect(hub).toBeHidden(); await expect(page.locator('#acc-signin-username')).toBeFocused();
  const at = (await get(page, 'position')) as unknown; await page.keyboard.type('mgkpl_o8w'); await expect(page.locator('#acc-signin-username')).toHaveValue('mgkpl_o8w'); expect((await get(page, 'menus')).open, 'no key did anything else').toBe('account-modal'); expect(await get(page, 'position')).toEqual(at);
  for (const t of ['signin', 'signup', 'recover']) { await M(page).locator(`[role=tab][data-tab=${t}]`).click(); await expect(M(page).locator(`form[data-form=${t}]`)).toBeVisible(); await fits(page, t); }
  await page.locator('#acc-recover-username').focus(); await page.keyboard.press('Escape'); await expect(M(page)).toBeHidden(); await expect(hub, 'back to the menu').toBeVisible();
  await page.locator('[data-hub=settings]').click(); await expect(set).toBeVisible(); await set.locator('[data-account]').click(); await expect(M(page)).toBeVisible(); await expect(set).toBeHidden(); await page.keyboard.press('Escape'); await expect(set, 'back to the settings').toBeVisible(); await page.keyboard.press('Escape'); await expect(hub, 'and from there to the menu').toBeVisible();
  await page.locator('[data-hub=saves]').click(); await saves.locator('[data-cloud]').click(); await expect(M(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(saves).toBeVisible(); await api(page, 'closeMenus'); expect((await get(page, 'menus')).open).toBeNull();
});

test('sign up, keep the code, sync, sign out, sign in again, and get back in without the password', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); const C = await cloud(page); await page.setViewportSize(DESKTOP); await open(page); const m = M(page), pill = m.locator('.acc-pill'), code = m.locator('.acc-code'), error = (t: string) => m.locator(`form[data-form=${t}] .acc-error`);
  await api(page, 'grantXp', 70); const xp = (await api(page, 'masteryOf', 'dolphin')).xp; expect(await api(page, 'saveToSlot', 1)).toEqual({ ok: true }); const saved = await api(page, 'readSlot', 1);
  await api(page, 'openAccount'); await m.locator('[role=tab][data-tab=signup]').click();
  await type(page, 'signup', { username: 'no', password: 'secret1', confirm: 'secret1' }); await expect(error('signup')).toContainText('3 to 16'); await type(page, 'signup', { username: 'qatest_reef', password: 'secret1', confirm: 'secret2' }); await expect(error('signup')).toContainText('aren’t quite the same'); expect(C.calls, 'nothing sent until it makes sense').toEqual([]);
  await type(page, 'signup', { confirm: 'secret1' }); await expect(code).toHaveText('ECHO-ABCD-EFGH-JKMN'); await fits(page, 'the code'); await m.locator('[data-do=copy]').click(); await expect(m.locator('[data-do=copy]')).toHaveText('Copied!'); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ECHO-ABCD-EFGH-JKMN');
  await page.keyboard.press('Escape'); await expect(m).toBeHidden(); await api(page, 'openAccount'); await expect(code, 'not lost by closing it').toBeVisible(); await m.locator('[data-do=saved]').click(); await expect(code).toBeHidden();
  await expect(m.locator('.acc-who b')).toHaveText('@qatest_reef'); await expect(pill).toHaveText('Synced'); await expect(m.locator('.acc-when')).toContainText('Last synced: just now'); await fits(page, 'signed in');
  const account = C.users.get('qatest_reef')!; expect(account.slots['1'].updatedAt).toBe(saved.at); expect(Object.keys(account.profile)).toContain('echotide.mastery'); expect(Object.keys(account.profile).filter((k) => /auth|save|settings|graphics|starting/.test(k))).toEqual([]);

  // A save made while signed in goes up by itself, and so does emptying a slot.
  await m.locator('[data-do=saves]').click(); await expect(page.locator('#save-modal .cloud-bar')).toContainText('Cloud synced as @qatest_reef'); await api(page, 'closeMenus'); await api(page, 'saveToSlot', 2); await expect.poll(() => !!account.slots['2']).toBe(true); await api(page, 'clearSlot', 2); await expect.poll(() => !!account.slots['2']).toBe(false);
  await page.locator('#menu-btn').click(); await expect(page.locator('[data-hub=account] small')).toHaveText('@qatest_reef · Cloud saves on'); await api(page, 'closeMenus'); await api(page, 'openSettings'); await expect(page.locator('[data-account]')).toContainText('Signed in as @qatest_reef'); await api(page, 'closeMenus');

  // Remembered after a reload.
  await page.reload(); await ready(page); await expect.poll(async () => (await get(page, 'account')).sync).toBe('synced'); expect((await get(page, 'account')).username).toBe('qatest_reef');

  // Out, with this browser wiped, and in again: everything is back.
  await api(page, 'openAccount'); await m.locator('[data-do=out]').click(); await expect(m.locator('form[data-form=signin]')).toBeVisible(); await expect.poll(() => C.tokens.size, { message: 'the session is over' }).toBe(0); expect((await api(page, 'readSlot', 1)).at, 'signing out takes nothing away').toBe(saved.at);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await ready(page); expect(await api(page, 'readSlot', 1)).toBeNull(); expect((await api(page, 'masteryOf', 'dolphin')).xp).toBe(0);
  await api(page, 'openAccount'); await type(page, 'signin', { username: 'QATEST_reef', password: 'wrong-one' }); await expect(error('signin')).toContainText('don’t match'); await type(page, 'signin', { password: 'secret1' }); await expect(pill).toHaveText('Synced');
  expect((await api(page, 'readSlot', 1)).at).toBe(saved.at); expect((await api(page, 'masteryOf', 'dolphin')).xp, 'the running game knows too').toBe(xp); expect(await api(page, 'loadFromSlot', 1)).toEqual({ ok: true });

  // Forgotten password.
  await m.locator('[data-do=out]').click(); await m.locator('.acc-link').click(); await type(page, 'recover', { username: 'qatest_reef', code: 'ECHO-12', password: 'secret3' }); await expect(error('recover')).toContainText('looks like'); await type(page, 'recover', { code: 'ECHO-ABCD-EFGH-JKMN' }); await expect(code, 'and a new code, since the old one is spent').toHaveText('ECHO-PQRS-TUVW-XYZ2');
  await m.locator('[data-do=saved]').click(); await expect(pill).toHaveText('Synced'); await m.locator('[data-do=out]').click(); await type(page, 'signin', { username: 'qatest_reef', password: 'secret3' }); await expect(m.locator('.acc-who b')).toHaveText('@qatest_reef');
});

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) test.describe(`phone ${size.width}`, () => {
  test.use({ viewport: size, hasTouch: true, isMobile: true });
  test('every page of the account fits', async ({ page }) => {
    await cloud(page); await open(page); const m = M(page); await page.locator('#menu-btn').tap(); await fits(page, 'menu', '#pause-hub'); await page.locator('[data-hub=account]').tap(); await expect(m).toBeVisible(); await expect(page.locator('#acc-signin-username'), 'no keyboard until it is asked for').not.toBeFocused();
    for (const t of ['signin', 'recover', 'signup']) { await m.locator(`[role=tab][data-tab=${t}]`).tap(); await fits(page, t); const go = m.locator(`form[data-form=${t}] [type=submit]`); await go.scrollIntoViewIfNeeded(); await expect(go).toBeInViewport({ ratio: 1 }); }
    await type(page, 'signup', { username: 'WWWWWWWWWWWWWWWW', password: 'secret1', confirm: 'secret1' }); await expect(m.locator('.acc-code')).toBeVisible(); await fits(page, 'the code'); await m.locator('[data-do=saved]').tap(); await expect(m.locator('.acc-pill')).toHaveText('Synced'); await fits(page, 'signed in');
    await m.locator('[data-do=saves]').tap(); await expect(page.locator('#save-modal')).toBeVisible(); await fits(page, 'saves', '#save-modal'); await page.locator('#save-modal .close').tap(); await api(page, 'openSettings'); await page.locator('[data-account]').scrollIntoViewIfNeeded(); expect(await page.locator('#settings-modal .sheet-card').evaluate((c) => c.scrollWidth - c.clientWidth)).toBeLessThanOrEqual(0); await page.locator('[data-account]').tap(); await expect(m).toBeVisible(); await m.locator('.close').tap(); await expect(m).toBeHidden();
  });
});
