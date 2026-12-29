import { expect, test, type Page } from '@playwright/test';

/** Opening the page: a clean start, no more GPU memory than it should ask for, and somewhere to go when something breaks. */
test.use({ viewport: { width: 480, height: 300 } });
const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const watch = (p: Page) => { const bad: string[] = []; p.on('pageerror', (e) => bad.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /Echotide:|THREE\./.test(m.text())) bad.push(m.text().slice(0, 300)); }); return bad; };
const seed = (p: Page, s: Record<string, string>) => p.addInitScript((s) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, s);
const recovery = (p: Page) => p.locator('#recovery');

test('a first visit starts cleanly, shows the news and forgets it was starting', async ({ page }) => {
  const bad = watch(page); await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })); await page.goto('/'); await ready(page);
  await expect(page.locator('#whats-new')).toBeVisible(); await expect(recovery(page)).toHaveCount(0); await expect(page.locator('#graphics-note')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('echotide.starting'))).toBeNull(); expect(bad).toEqual([]);
});

test('shaders are waited for without blocking where the driver can compile side by side', async ({ page }) => {
  const bad = watch(page); await page.addInitScript(() => { const G = WebGL2RenderingContext.prototype as any, x = G.getExtension, q = G.getProgramParameter; let asked = 0; (window as any).__asked = () => asked; G.getExtension = function (n: string) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : x.call(this, n); }; G.getProgramParameter = function (p: WebGLProgram, k: number) { return k === 0x91b1 ? ++asked > 40 : q.call(this, p, k); }; });
  await page.goto('/'); await ready(page); expect(await page.evaluate(() => (window as any).__asked())).toBeGreaterThan(40); expect(bad).toEqual([]);
});

test('damaged saves do not stop the game, and good ones are kept', async ({ page }) => {
  const bad = watch(page); await seed(page, { 'echotide.v1': '{"best":4200,"forms":"dolphin","chain":null}', 'echotide.mastery': '{"dolphin":2500,"unicorn":90,"orca":"x"}', 'echotide.notes': '{}', 'echotide.trophies': 'broken', 'echotide.feed': '??' });
  await page.goto('/'); await ready(page); const s = await page.evaluate(() => ({ best: (window as any).__GAME_DEBUG__.best, mastery: JSON.parse(localStorage.getItem('echotide.mastery')!).dolphin }));
  expect(s.best).toBeGreaterThanOrEqual(4200); expect(s.mastery).toBeGreaterThanOrEqual(2500); await page.keyboard.press('KeyK'); await expect(page.locator('.sheet.on').first()).toBeVisible(); await expect(recovery(page)).toHaveCount(0); expect(bad).toEqual([]);
});

test('a 4K window is drawn within the pixel budget', async ({ page }) => {
  // Only the arithmetic is under test, so the page is told it is 4K after it has started, and nothing is drawn at that size.
  await page.goto('/?review=1&freeze=1&quality=high&checkpoint=dolphin'); await ready(page);
  const size = await page.evaluate(async () => { const c = document.getElementById('view') as HTMLCanvasElement, small = c.width * c.height; const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 300)); Object.defineProperty(window, 'innerWidth', { value: 3840, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 2160, configurable: true }); dispatchEvent(new Event('resize')); const big = c.width * c.height, ratio = c.width / c.height; window.requestAnimationFrame = raf; return { small, big, ratio }; });
  expect(size.small).toBe(480 * 300); expect(size.big).toBeLessThanOrEqual(3.7e6); expect(size.big).toBeGreaterThan(3.5e6); expect(size.ratio).toBeCloseTo(16 / 9, 2);
});

test('no WebGL says so, and only then', async ({ page }) => {
  await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext as any; (HTMLCanvasElement.prototype as any).getContext = function (t: string, ...a: unknown[]) { return /webgl/.test(t) ? null : o.call(this, t, ...a); }; });
  await page.goto('/'); await expect(recovery(page)).toHaveAttribute('data-why', 'webgl'); await expect(recovery(page)).toContainText('WebGL 2'); await expect(recovery(page).getByRole('button', { name: 'Reload' })).toBeFocused();
});

test('any other failure to start offers a reload and lighter graphics, and the save survives', async ({ page }) => {
  await seed(page, { 'echotide.v1': '{"best":4200,"forms":["dolphin"],"chain":3,"leap":4}' });
  await page.addInitScript(() => { if (localStorage.getItem('echotide.graphics')) return; WebGL2RenderingContext.prototype.createTexture = () => { throw new Error('out of memory'); }; });
  await page.goto('/'); await expect(recovery(page)).toHaveAttribute('data-why', 'start'); await expect(recovery(page)).not.toContainText('WebGL'); await page.getByRole('button', { name: 'Use lighter graphics' }).click();
  await ready(page); await expect(recovery(page)).toHaveCount(0); expect(await page.evaluate(() => (window as any).__GAME_DEBUG__.best)).toBeGreaterThanOrEqual(4200);
});

test('a missing game file shows the recovery screen', async ({ page }) => {
  await page.route('**/assets/*.js', (r) => r.fulfill({ status: 404, body: 'gone' })); await page.goto('/'); await expect(recovery(page)).toHaveAttribute('data-why', 'script'); await expect(recovery(page)).not.toContainText('WebGL');
});

test('one bad frame is skipped, and a run of them ends in the recovery screen', async ({ page }) => {
  await page.goto('/'); await ready(page);
  const broken = (n: number) => page.evaluate((n) => { const G = WebGL2RenderingContext.prototype as any, o = G.__draw ?? (G.__draw = G.drawElements); let k = n; G.drawElements = function (...a: unknown[]) { if (k-- > 0) throw new Error('bad frame'); return o.apply(this, a); }; }, n);
  await broken(2); const f = await page.evaluate(() => (window as any).__GAME_DEBUG__.frame); await page.waitForFunction((f) => (window as any).__GAME_DEBUG__.frame > f + 3, f, { timeout: 60_000 }); await expect(recovery(page)).toHaveCount(0);
  await broken(1e9); await expect(recovery(page)).toHaveAttribute('data-why', 'frame', { timeout: 90_000 });
});

test('a lost graphics context comes back, and one that does not is explained', async ({ page }) => {
  await page.goto('/'); await ready(page); const lose = () => page.evaluate(() => { const x = ((window as any).__x ??= (document.getElementById('view') as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!); x.loseContext(); });
  await lose(); await expect(page.locator('.gl-lost')).toHaveCount(1); const f = await page.evaluate(() => (window as any).__GAME_DEBUG__.frame); await page.evaluate(() => (window as any).__x.restoreContext());
  await page.waitForFunction((f) => (window as any).__GAME_DEBUG__.frame > f + 2, f, { timeout: 90_000 }); await expect(page.locator('.gl-lost')).toHaveCount(0); await expect(recovery(page)).toHaveCount(0);
  await lose(); await expect(recovery(page)).toHaveAttribute('data-why', 'lost', { timeout: 60_000 }); await expect(page.getByRole('button', { name: 'Use lighter graphics' })).toBeVisible();
});

test('after a visit that died while starting, the next one is lighter and says so', async ({ page }) => {
  await seed(page, { 'echotide.starting': '1' }); await page.goto('/'); await ready(page); expect(await page.evaluate(() => localStorage.getItem('echotide.graphics'))).toBe('medium');
  await page.getByRole('button', { name: 'Use full graphics' }).click(); await page.waitForFunction(() => localStorage.getItem('echotide.graphics') === null); await ready(page); await expect(page.locator('#graphics-note')).toHaveCount(0);
});
