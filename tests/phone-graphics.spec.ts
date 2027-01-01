import { expect, test, type Page } from '@playwright/test';
import { Scaler } from '../src/core/Scaler';

/** Graphics on a phone: sharp when it can be, softer only while it must, and never turned down for good by one bad start. */
/** Play for so many seconds on a machine whose frames take `ms(k)`. */
const play = (s: Scaler, sec: number, ms: (k: number) => number) => { let n = 0; for (let t = 0; t < sec; ) { const d = ms(s.k) / 1000; t += d; if (s.step(d)) n++; } return n; };
const sync = (ms: number) => Math.max(1, Math.ceil(ms / 16.67 - 0.01)) * 16.67;

test('a phone that keeps up is never touched', () => { const s = new Scaler({ floor: 0.5 }); expect(play(s, 300, () => 16.67)).toBe(0); expect(s.k).toBe(1); });
test('a 50 Hz screen is not late', () => { const s = new Scaler({ floor: 0.5 }); expect(play(s, 120, () => 20)).toBe(0); });
test('late frames cost resolution only as far as it takes, and no further than the floor', () => {
  const s = new Scaler({ floor: 0.5 }); play(s, 30, (k) => 24 * k * k); expect(s.k).toBeLessThan(0.95); expect(s.k).toBeGreaterThan(0.75); const bad = new Scaler({ floor: 0.5 }); play(bad, 30, (k) => 20 + 60 * k * k); expect(bad.k).toBeCloseTo(0.5); expect(bad.strained).toBe(true);
});
test('it climbs back once there is room', () => { const s = new Scaler({ floor: 0.5 }); play(s, 20, (k) => 40 * k * k); expect(s.k).toBeLessThan(0.8); play(s, 90, () => 16.67); expect(s.k).toBe(1); });
test('where the last step is too much it tries less and less often', () => { const s = new Scaler({ floor: 0.5 }), ms = (k: number) => sync(19 * k * k); play(s, 120, ms); const a = play(s, 300, ms), b = play(s, 300, ms); expect(a).toBeLessThan(14); expect(b).toBeLessThanOrEqual(8); expect(s.k).toBeGreaterThan(0.75); });
test('a battery saver that holds a phone to 30 does not make it a blur', () => { const s = new Scaler({ floor: 0.5 }); play(s, 40, () => 33.33); expect(s.k).toBe(1); expect(s.strained).toBe(false); });
test('one hitch is not a slow phone', () => { const s = new Scaler({ floor: 0.5 }); let i = 0; expect(play(s, 60, () => (++i % 300 ? 16.67 : 180))).toBe(0); });

const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
const choice = (p: Page) => p.evaluate(() => localStorage.getItem('echotide.graphics'));
const ratio = (p: Page) => p.evaluate(() => (document.getElementById('view') as HTMLCanvasElement).width / innerWidth);
const light = (p: Page) => p.evaluate(() => (window as any).__echotide.worldStats().detail.fx);
test.describe('on a phone', () => {
  test.use({ viewport: { width: 200, height: 300 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  test('drawn at two pixels to a point, with the rich light; Sharp has more, Smooth less, and the choice is kept', async ({ page }) => {
    await page.goto('/?review=1&seed=5612&freeze=1&quality=mobile&checkpoint=dolphin'); await ready(page); expect(await ratio(page)).toBeCloseTo(2, 1); expect(await light(page)).toBe(1);
    await page.setViewportSize({ width: 390, height: 700 }); await page.evaluate(() => (window as any).__echotide.openSettings()); const b = (q: string) => page.locator(`#settings-modal [data-graphics=${q}]`);
    await expect(b('auto')).toHaveAttribute('aria-pressed', 'true'); await b('high').tap(); await expect(b('high')).toHaveAttribute('aria-pressed', 'true'); expect(await ratio(page)).toBeCloseTo(2.5, 1); await b('low').tap(); expect(await ratio(page)).toBeCloseTo(1.25, 1);
    await page.setViewportSize({ width: 200, height: 300 }); await page.reload(); await ready(page); expect(await ratio(page)).toBeCloseTo(1.25, 1);
  });
});
test.describe('after a bad start', () => {
  test.use({ viewport: { width: 320, height: 200 } });
  const seed = (p: Page, s: Record<string, string>) => p.addInitScript((s) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, s);
  test('lighter graphics last until a visit has gone well', async ({ page }) => { await seed(page, { 'echotide.graphics': 'medium', 'echotide.starting': '1' }); await page.goto('/?tutorial=0'); await ready(page); expect(await choice(page)).toBe('lite'); await expect.poll(() => choice(page), { timeout: 60_000 }).toBeNull(); });
  test('unless the player asked for them', async ({ page }) => { await seed(page, { 'echotide.graphics': 'lite', 'echotide.graphics.by': 'player' }); await page.goto('/?tutorial=0'); await ready(page); await page.waitForTimeout(24_000); expect(await choice(page)).toBe('lite'); });
});
