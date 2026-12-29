/** Getting started, and what happens when something goes wrong. The screen itself lives in index.html, so it works even if this file never arrives. */
export type Tier = 'high' | 'medium' | 'mobile' | 'lite' | 'low';
export type Trouble = 'webgl' | 'script' | 'start' | 'frame' | 'lost';
declare global { interface Window { __recover?: (why: Trouble, detail?: string) => void; __BOOTED__?: boolean } }

/** A graphics level chosen on the recovery screen, or stepped down to after a visit that never got going. */ const CHOICE = 'echotide.graphics';
/** Present only while a visit is starting. If it is still there next time, the tab died before it could say so. */ const TRYING = 'echotide.starting';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

/** There is no WebGL 2 here, as opposed to anything else that can go wrong. */
export class NoWebGL extends Error { constructor() { super('WebGL 2 is not available'); } }

/** Show the recovery screen. */
export function fail(why: Trouble, e?: unknown) { put(TRYING, null); if (e !== undefined) console.error(e); window.__recover?.(why, e instanceof Error ? `${e.name}: ${e.message}` : e === undefined ? '' : String(e)); }

/** Note that a visit is starting, and draw the lesson if the last one never finished. */
export function begin() {
  if (get(TRYING)) put(CHOICE, get(CHOICE) ? 'lite' : 'medium'); put(TRYING, String(Date.now()));
  const done = () => put(TRYING, null); addEventListener('pagehide', done); // left on purpose; a crash never gets this far
  const t = setInterval(() => { if (window.__GAME_READY__) { clearInterval(t); setTimeout(done, 4000); } }, 500);
}

/** The level for this machine when none was asked for in the address. */
export function graphics(maxTexture: number): Tier {
  const saved = get(CHOICE), coarse = matchMedia('(pointer: coarse)').matches, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8; if (saved === 'lite') return 'lite';
  if (coarse) return 'mobile'; return saved === 'medium' || memory <= 4 || maxTexture < 8192 ? 'medium' : 'high';
}

/** A line saying graphics are turned down, with the way back. */
export function note() {
  if (!get(CHOICE)) return; const e = document.createElement('div'), b = document.createElement('button'); e.id = 'graphics-note'; e.setAttribute('role', 'status'); e.append('Playing with lighter graphics', b); b.type = 'button'; b.textContent = 'Use full graphics';
  b.onclick = () => { put(CHOICE, null); const u = new URL(location.href); u.searchParams.delete('quality'); location.replace(u); }; for (const k of ['keydown', 'pointerdown'] as const) e.addEventListener(k, (v) => v.stopPropagation()); document.body.append(e); setTimeout(() => e.remove(), 14_000);
}

/** Runs the parts the game can do without. One that keeps failing is switched off, and the rest carries on. */
export class Guard {
  private readonly bad = new Map<string, number>();
  run(name: string, f: () => void) {
    const n = this.bad.get(name) ?? 0; if (n >= 3) return;
    try { f(); if (n) this.bad.delete(name); } catch (e) { this.bad.set(name, n + 1); console.warn(`Echotide: ${name} failed${n === 2 ? ' and has been switched off' : ''}`, e); }
  }
}
