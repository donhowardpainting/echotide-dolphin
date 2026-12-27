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

export default defineConfig({
  testDir: 'tests',
  timeout: 240_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    navigationTimeout: 120_000,
    launchOptions: {
      executablePath: browser(),
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'],
    },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
