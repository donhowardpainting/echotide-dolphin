import { defineConfig } from '@playwright/test';
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** CHROMIUM_PATH wins; then Playwright's own download; then any other Playwright or system Chromium already installed. */
function browser(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache/ms-playwright');
  if (existsSync(chromium.executablePath())) return undefined;
  const dirs = existsSync(cache) ? readdirSync(cache).sort().reverse() : [];
  const found = dirs.flatMap((d) => [join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell'), join(cache, d, 'chrome-linux64/chrome')]);
  return [...found, '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
}

/** Another port, for when something else on this machine already has this one. */
const PORT = process.env.PORT ?? '4173';

export default defineConfig({
  testDir: 'tests',
  timeout: 240_000,
  /** A software renderer can hold one frame for several seconds, and the HUD only changes with a frame. */
  expect: { timeout: 25_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    navigationTimeout: 120_000,
    launchOptions: {
      executablePath: browser(),
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'],
    },
  },
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
