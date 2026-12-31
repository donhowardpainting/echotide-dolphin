import { svg } from './glyphs';

export const PAD_ICON = svg('<path d="M8 6.500h8c2.200 0 3.600 1.300 4.200 3.600l1 4.600c.5 2.600-2.300 4-4 2l-2-2.400H8.800l-2 2.400c-1.700 2-4.500.6-4-2l1-4.600C4.400 7.800 5.800 6.500 8 6.500z"/><path d="M8.500 9v3M7 10.500h3M15 9.500h.010M17 11.500h.010" />');
/** Anything a notice must not sit on. */
const BUSY = '.sv, .sv-threat, .id, .feat, .tr > button, .tut, .ret, .tag, .rail, .cf-zoom, .cf-panel, .cf-line, .toast, .trick, .hint, .kit, .thint span, .book, .world, .online.on, .fg, .beacon, .pad button, .rest, .xmap-card, .deck, .gbar, .wbadge, .crest, .boss, .sheet-card, .photo-bar, .photo-note, .lab-head, .lab-opts, .lab-stage p, .lab-chips, .lab-tabs, .lab-stats, .lab-out, .lab-scroll, .lab-drop';
const GAP = 8;

/** "Xbox Controller Connected". It looks for a free place, so it never covers the reticle or anything else on screen. */
export class PadToast {
  readonly el = document.createElement('p'); /** When to go, by the clock: a slow machine should not leave it up longer. */ private until = 0; private x = -1; private y = -1; private look = 0;
  constructor(private readonly root: HTMLElement) { this.el.className = 'xtoast'; this.el.setAttribute('role', 'status'); root.append(this.el); const fit = () => { if (this.until && performance.now() <= this.until) { this.x = -1; this.place(); } }; addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 160)); }
  show(text: string, on: boolean) { this.el.innerHTML = PAD_ICON; const b = document.createElement('b'); b.textContent = text; this.el.append(b); this.el.classList.toggle('off', !on); this.until = performance.now() + 3200; this.x = -1; this.look = 0; this.place(); this.el.classList.add('on'); }
  frame(dt: number) { if (!this.until) return; if (performance.now() > this.until) { this.until = 0; this.el.classList.remove('on'); return; } if ((this.look -= dt) <= 0) this.place(); }
  /** Stay put while it is clear; otherwise top centre, then the gap in the top row, then down the middle to the first free line. */
  private place() {
    this.look = 0.1; const w = this.el.offsetWidth, h = this.el.offsetHeight, W = innerWidth, H = innerHeight, boxes: DOMRect[] = [];
    for (const e of this.root.querySelectorAll<HTMLElement>(BUSY)) { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; const r = e.getBoundingClientRect(); if (r.width && r.height) boxes.push(r); }
    const clear = (x: number, y: number) => x >= 4 && y >= 4 && x + w <= W - 4 && y + h <= H - 4 && !boxes.some((r) => x < r.right + GAP && x + w > r.left - GAP && y < r.bottom + GAP && y + h > r.top - GAP);
    if (this.x >= 0 && clear(this.x, this.y)) return; const mid = (W - w) / 2, id = this.root.querySelector('.id')!.getBoundingClientRect(), tr = this.root.querySelector('.tr')!.getBoundingClientRect(), top = Math.max(8, tr.top + (tr.height - h) / 2);
    const spots: [number, number][] = [[mid, top], [(id.right + tr.left - w) / 2, top]]; for (let y = top + 12; y < H - h; y += 12) spots.push([mid, y]); const [x, y] = spots.find((s) => clear(...s)) ?? spots[0]; this.x = Math.round(x); this.y = Math.round(y); this.el.style.left = `${this.x}px`; this.el.style.top = `${this.y}px`;
  }
}
