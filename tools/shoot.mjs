// node tools/shoot.mjs [checkpoints] [d,m] : captures review checkpoints from a running preview server.
import { chromium } from '@playwright/test';
const names = (process.argv[2] || 'dolphin,dolphin-flip,breach,orca,bird,insect,crab,whale,micro,atom,planet,star,octopus,squid,giant-squid,shark-pod').split(','), vps = (process.argv[3] || 'd').split(',');
const VP = { d: { width: 1440, height: 900 }, s: { width: 720, height: 450 }, m: { width: 390, height: 844 }, l: { width: 844, height: 390 } }, base = process.env.BASE || 'http://localhost:4173', out = process.env.OUT || 'shots';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const v of vps) {
  const touch = v === 'm' || v === 'l', c = await b.newContext({ viewport: VP[v], hasTouch: touch, isMobile: touch });
  const open = async () => { const p = await c.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(v, m.type(), (m.text().match(/ERROR:.*|^>.*/gm)?.join('\n') ?? m.text()).slice(0, 900)); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.stack?.slice(0, 900))); return p; };
  for (const n of names) { const t = Date.now(), p = await open(); await p.goto(`${base}/?review=1&seed=5612&freeze=1&checkpoint=${n}${process.env.Q || ''}`, { timeout: 120000 }); await p.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 240000 }); if (process.env.JS) { await p.evaluate(process.env.JS); await p.waitForTimeout(1500); } await p.screenshot({ path: `${out}/${process.env.TAG || ''}${n}-${v}.png`, timeout: 120000 }); const s = await p.evaluate(() => window.__GAME_DEBUG__.snapshot()); console.log(v, n, `${Date.now() - t}ms`, s.form, 'target', s.nearbyTarget, 'draws', s.draws, 'fps', s.fps); await p.close(); }
  await c.close();
}
await b.close();
