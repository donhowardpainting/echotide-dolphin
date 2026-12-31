import './magic.css';
import { clamp } from '../core/math';
import { still } from '../core/motion';

/** What there is to be glad about. */
export type Joy = 'level' | 'quest' | 'badge' | 'evolve' | 'wonder' | 'micro' | 'den' | 'save';
/** Two colours, how many motes, how far they drift in pixels, and for how long. */
interface Look { hues: [string, string]; n: number; far: number; ms: number }
const LOOKS: Record<Joy, Look> = {
  level:  { hues: ['#ffd27a', '#6cf6ff'], n: 18, far: 74, ms: 1300 },
  quest:  { hues: ['#ffb84d', '#fff0c8'], n: 16, far: 66, ms: 1200 },
  badge:  { hues: ['#ffd27a', '#ff9fd8'], n: 20, far: 80, ms: 1400 },
  evolve: { hues: ['#b4ef8a', '#ffd75e'], n: 26, far: 110, ms: 1900 },
  wonder: { hues: ['#6cf6ff', '#ffd27a'], n: 24, far: 90, ms: 1700 },
  micro:  { hues: ['#c79bff', '#ffc65c'], n: 18, far: 70, ms: 1500 },
  den:    { hues: ['#ffe2a8', '#7be0a8'], n: 10, far: 38, ms: 900 },
  save:   { hues: ['#6cf6ff', '#f7fbf9'], n: 8, far: 34, ms: 900 },
};
/** Never more motes than this at once, whatever happens together: fewer on a phone. */ const MOST = matchMedia('(pointer: coarse)').matches ? 22 : 44;
export interface Spot { left: number; top: number; width: number; height: number }

/**
 * Light round the edges of a good moment. Everything here is a handful of small elements moved by the browser's own animations, on opacity and
 * transform alone, so it asks nothing of the frame that draws the sea. It sits over the HUD, takes no presses, and clears up after itself.
 */
class Magic {
  private readonly el = document.createElement('div'); private readonly shade = document.createElement('div'); private live = 0;
  constructor() { this.el.className = 'magic'; this.shade.className = 'magic-veil'; for (const e of [this.el, this.shade]) { e.setAttribute('aria-hidden', 'true'); document.body.append(e); } }
  private play(e: HTMLElement, k: Keyframe[], o: KeyframeAnimationOptions) { this.el.append(e); const a = e.animate(k, { fill: 'both', ...o }), done = () => e.remove(); a.onfinish = a.oncancel = done; return a; }

  /** Motes and a halo from the edges of whatever has just been said, so none of it is over the words. */
  burst(joy: Joy, on: Element | Spot | null | undefined) {
    if (!on || document.hidden) return; const b = on instanceof Element ? on.getBoundingClientRect() : on; if (b.width < 1) return;
    const L = LOOKS[joy], cx = b.left + b.width / 2, cy = b.top + b.height / 2, calm = still(), halo = document.createElement('i'); halo.className = 'magic-halo'; halo.style.cssText = `left:${b.left - 12}px;top:${b.top - 9}px;width:${b.width + 24}px;height:${b.height + 18}px;--c:${L.hues[0]}`;
    this.play(halo, calm ? [{ opacity: 0 }, { opacity: 0.5, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(.98)' }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: 'scale(1.05)' }], { duration: L.ms, easing: 'ease-out' }); if (calm) return;
    const n = Math.min(MOST > 30 ? L.n : Math.ceil(L.n * 0.65), MOST - this.live); for (let i = 0; i < n; i++) {
      const m = document.createElement('i'), a = ((i + Math.random() * 0.7) / n) * Math.PI * 2, x = cx + Math.cos(a) * b.width * 0.48, y = cy + Math.sin(a) * b.height * 0.5, far = L.far * (0.45 + Math.random() * 0.65), dx = Math.cos(a) * far, dy = Math.sin(a) * far * 0.7 - L.far * 0.35 /* like bubbles, they rise */, s = 4 + Math.random() * 6;
      m.className = i % 3 ? 'magic-mote' : 'magic-mote ring'; m.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;--c:${L.hues[i % 2]}`; this.live++;
      const gone = this.play(m, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: `translate(${dx * 0.5}px, ${dy * 0.4}px) scale(1.15)`, offset: 0.3 }, { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.4)` }], { duration: L.ms * (0.7 + Math.random() * 0.3), delay: Math.random() * 140, easing: 'cubic-bezier(.2, .7, .3, 1)' }), done = () => { m.remove(); this.live--; }; gone.onfinish = gone.oncancel = done;
    }
  }
  /** One ring opening out: a new scale reached under the lens. */
  ripple(x: number, y: number, r: number, color: string) {
    if (still() || document.hidden) return; const e = document.createElement('i'), d = r * 2; e.className = 'magic-ring'; e.style.cssText = `left:${x}px;top:${y}px;width:${d}px;height:${d}px;--c:${color}`;
    this.play(e, [{ opacity: 0, transform: 'translate(-50%, -50%) scale(.35)' }, { opacity: 0.6, offset: 0.25 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.05)' }], { duration: 1100, easing: 'cubic-bezier(.2, .6, .3, 1)' });
  }
  /** Deep water that clears: for being put somewhere else in one step. */
  veil(words: string) { const e = this.shade; for (const a of e.getAnimations()) a.cancel(); e.textContent = words; if (!document.hidden) e.animate([{ opacity: 1 }, { opacity: 0.92, offset: 0.4 }, { opacity: 0 }], { duration: 1700, easing: 'ease-in-out' }); }

  /** The name over the water, up since the page itself: once the sea has been drawn it opens onto it, and any press opens it sooner. */
  reveal() {
    const t = document.getElementById('title'); if (!t) return; let ready = 0, over = false; const from = performance.now();
    const open = () => { if (over) return; over = true; clearInterval(tick); for (const k of ['pointerdown', 'keydown'] as const) removeEventListener(k, hurry, true); t.classList.add('off'); document.body.classList.add('surfacing'); setTimeout(() => { t.remove(); document.body.classList.remove('surfacing'); }, 1500); }, hurry = () => { if (ready) open(); };
    const tick = setInterval(() => { const now = performance.now(); if (window.__GAME_READY__) ready ||= now; if ((ready && now - ready > clamp(2600 - (ready - from), 900, 2200)) || document.getElementById('recovery')) open(); }, 100); for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, hurry, true);
  }
}
export const magic = new Magic();
