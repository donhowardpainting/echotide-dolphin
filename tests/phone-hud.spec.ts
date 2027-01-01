import { expect, test, type Page } from '@playwright/test';

/** A phone keeps its screen for the sea: who you are, one Menu button and the thumbs. Everything else is in the Menu, or comes back when it is asked for. */
const URL = '/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin', SIZES = [[390, 844], [320, 568], [844, 390]] as const;
const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => { (window as any).__echotide[f as string](...(a as unknown[])); }, [f, a] as const);
const ready = async (p: Page) => { await p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 }); await api(p, 'step', 5); };
/** Every control on the glass, by name, with its box. */
const controls = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('#hud button, #hud .rest')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.sheet')).map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || e.className, x: r.x, y: r.y, w: r.width, h: r.height }; }).filter((r) => r.w > 0 && r.h > 0));
const clashes = (b: Awaited<ReturnType<typeof controls>>) => b.flatMap((a, i) => b.slice(i + 1).filter((c) => Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 1 && Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y) > 1).map((c) => `${a.n} / ${c.n}`));

test.describe('the phone HUD', () => {
  test.describe.configure({ timeout: 240_000 }); test.use({ hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  for (const [width, height] of SIZES) test(`${width}x${height}: a name, a Menu and the thumbs, none of them over another`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await page.goto(URL); await ready(page); await expect(page.locator('#hud')).toHaveClass(/\bneat\b/);
    for (const q of ['.id', '#menu-btn', '.pad .dsh', '.pad .act']) await expect(page.locator(`#hud ${q}`).first(), q).toBeInViewport({ ratio: 1 });
    for (const q of ['#minimap', '#region-pill', '#depth-meter', '.rail-pill', '.an-btn', '.cf-zoom', '.feat:not(.tn)']) for (const e of await page.locator(`#hud ${q}`).all()) await expect(e, q).toBeHidden();
    for (const what of ['dolphin', 'orca', 'hunt']) {
      if (what === 'orca') await api(page, 'becomeForm', 'orca'); if (what === 'hunt') await api(page, 'startOrcaPodHunt', 24); if (what !== 'dolphin') await api(page, 'step', 90); await page.waitForTimeout(400);
      const b = (await controls(page)).filter((c) => !/inside|micro/i.test(c.n)); /* that one belongs to an animal in the sea, and goes where it goes */ expect(clashes(b), what).toEqual([]); for (const c of b) { expect(c.x, `${what}: ${c.n}`).toBeGreaterThanOrEqual(0); expect(c.x + c.w, `${what}: ${c.n}`).toBeLessThanOrEqual(width); expect(c.y, `${what}: ${c.n}`).toBeGreaterThanOrEqual(0); expect(c.y + c.h, `${what}: ${c.n}`).toBeLessThanOrEqual(height); }
    }
  });
  test('the map, the goal and every button come back when asked for, and are remembered', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); await page.goto(URL); await ready(page); await page.locator('#menu-btn').tap(); await expect(page.locator('[data-extra=ping]')).toBeVisible(); await page.locator('[data-hub=settings]').tap();
    for (const k of ['minimap', 'goal']) { const s = page.locator(`[data-set=${k}]`); await expect(s).toHaveAttribute('aria-checked', 'false'); await s.tap(); await expect(s).toHaveAttribute('aria-checked', 'true'); }
    await page.reload(); await ready(page); await expect(page.locator('#minimap')).toBeVisible(); await expect(page.locator('#hud')).not.toHaveClass(/\bnogoal\b/);
    await page.evaluate(() => (window as any).__echotide.settings.set({ allHud: true })); await expect(page.locator('#hud')).not.toHaveClass(/\bneat\b/); await expect(page.locator('.an-btn')).toBeVisible();
  });
});
test('a desk keeps its map and its goal', async ({ page }) => {
  test.setTimeout(240_000); await page.setViewportSize({ width: 1280, height: 720 }); await page.goto(URL); await ready(page); await expect(page.locator('#hud')).not.toHaveClass(/\b(neat|nogoal)\b/); await expect(page.locator('#minimap')).toBeVisible();
});
