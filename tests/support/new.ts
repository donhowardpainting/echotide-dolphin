import { expect, type Page } from '@playwright/test';

/** What the Microbe Mode and What's New specs share. */
export type Any = Record<string, any>;
export const SIZES = [[1280, 720], [390, 844], [320, 568]] as const;
export const watch = (p: Page, errors: string[]) => { p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); }); };
export const api = (p: Page, f: string, ...a: unknown[]) => p.evaluate(([f, a]) => (window as any).__echotide[f as string](...(a as unknown[])), [f, a] as const) as Promise<any>;
export const get = (p: Page, k: string) => p.evaluate((k) => (window as any).__echotide[k], k) as Promise<any>;
export const ready = (p: Page) => p.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180_000 });
/** Loaded small, since a software renderer is slow, then made the size that is wanted. */
export const frozen = async (p: Page, w = 640, h = 400, more = '') => { await p.setViewportSize({ width: 400, height: 300 }); await p.goto(`/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin${more}`); await ready(p); await p.setViewportSize({ width: w, height: h }); };
/** Every visible piece named is inside the window, clear of the others, and its words fit. */
export async function apart(p: Page, qs: string[], what: string) {
  await p.waitForTimeout(500); const bad = await p.evaluate((qs) => {
    const out: string[] = [], seen = qs.flatMap((q) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => (e as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1).map((e, i) => ({ q: `${q}#${i}`, e, r: e.getBoundingClientRect() })));
    if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways'); seen.forEach((a, i) => { const r = a.r; if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${a.q} leaves the window`); if (a.e.closest('#microbe, #whats-new, #try-next') && a.e.scrollWidth > a.e.clientWidth + 1 && getComputedStyle(a.e).display !== 'inline') out.push(`${a.q} is too full`); for (const b of seen.slice(i + 1)) if (!a.e.contains(b.e) && !b.e.contains(a.e) && r.left < b.r.right - 0.5 && b.r.left < r.right - 0.5 && r.top < b.r.bottom - 0.5 && b.r.top < r.bottom - 0.5) out.push(`${a.q} overlaps ${b.q}`); }); return out;
  }, qs); expect(bad, what).toEqual([]);
}
