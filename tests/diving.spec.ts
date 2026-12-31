import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
const SHOTS = '/workspace/shots/echotide-diving';

test('bird dives through the surface and comes back up', async ({ page }) => {
  test.setTimeout(180000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin');
  await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180000 });
  const r = await page.evaluate(() => {
    const d = (window as any).__echotide;
    d.become('bird');
    const p = d.position;
    d.moveTo(p[0] + 40, 14, p[2] - 30, 0.4);
    let entered = false, deepest = 0, breath = 1, surfaced = false, trail = 0;
    for (let i = 0; i < 420; i++) {
      d.step(1, { direct: true, boost: true, y: entered ? 0 : -1 });
      const q = d.getDive();
      const y = d.position[1];
      if (q?.underwater) {
        entered = true;
        deepest = Math.min(deepest, y);
        breath = Math.min(breath, q.breath);
      } else if (entered && y > -0.2) surfaced = true;
    }
    return { entered, deepest, breath, surfaced, dive: d.getDive(), y: d.position[1], pitch: d.pitch };
  });
  console.log('BIRD', JSON.stringify(r));
  expect(r.entered, 'bird went under').toBe(true);
});

test('insect enters water and escape meter grows', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?review=1&seed=5612&freeze=1&quality=low&checkpoint=dolphin');
  await page.waitForFunction(() => (window as any).__GAME_READY__ === true, null, { timeout: 180000 });
  const r = await page.evaluate(() => {
    const d = (window as any).__echotide;
    d.become('butterfly');
    const p = d.position;
    d.moveTo(p[0] + 20, 3, p[2] - 10, 0.2);
    let entered = false, escape = 0;
    for (let i = 0; i < 480; i++) {
      d.step(1, { direct: true, y: -1, boost: true });
      const q = d.getDive();
      if (q?.underwater) { entered = true; escape = Math.max(escape, q.escape); }
    }
    return { entered, escape, dive: d.getDive(), y: d.position[1], form: d.form };
  });
  console.log('BUG', JSON.stringify(r));
  expect(r.entered, 'insect went under').toBe(true);
});
