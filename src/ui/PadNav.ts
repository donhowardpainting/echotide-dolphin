import { B } from '../core/Pad';

/**
 * Getting about any menu without a mouse. One thing is marked at a time, for arrow keys, Tab, a D-pad and a stick alike: it moves to its
 * nearest neighbour that way, and Enter, Space or A presses it. The mark is also the browser's own focus, so the two never disagree.
 */
export class PadNav {
  private at: HTMLElement | null = null; private sheet: HTMLElement | null = null;
  constructor() { addEventListener('focusin', (e) => { const t = e.target as HTMLElement; if (this.sheet?.contains(t) && this.items(this.sheet).includes(t)) this.mark(t, false); }); }
  private items(s: HTMLElement) { return [...s.querySelectorAll<HTMLElement>('button, input[type=range], input[data-nav]')].filter((e) => !(e as HTMLButtonElement).disabled && e.offsetWidth > 0); }
  /** Follow whichever menu is open, starting from wherever you are in it. */
  watch(s: HTMLElement | null) {
    if (s !== this.sheet) { const was = this.sheet, f = document.activeElement; this.sheet = s; this.mark(null); if (!s) { if (f instanceof HTMLElement && was?.contains(f)) f.blur(); return; } this.mark(s.querySelector<HTMLElement>('[data-nav-first], .here, [aria-pressed="true"]') ?? this.items(s)[0] ?? null); }
    else if (s && !(this.at?.isConnected && this.at.offsetWidth)) this.mark(this.items(s)[0] ?? null);
  }
  private mark(e: HTMLElement | null, focus = true) { if (this.at === e) return; this.at?.classList.remove('xfocus', 'pad-focus'); this.at = e; if (!e) return; e.classList.add('xfocus', 'pad-focus'); const t = document.activeElement; if (focus && (e.matches('input[data-nav]') || !(t instanceof HTMLInputElement && t.type !== 'range') || t.matches('input[data-nav]'))) e.focus({ preventScroll: true }); if (focus) e.scrollIntoView({ block: 'nearest' }); }
  press() { const a = this.at; if (a && !(a instanceof HTMLInputElement)) a.click(); }
  /** Tab and Shift+Tab: every item in turn, round and round, and never out of the menu. */
  tab(d: 1 | -1) { const s = this.sheet; if (!s) return; const l = this.items(s), i = this.at ? l.indexOf(this.at) : -1; if (l.length) this.mark(l[(i + d + l.length) % l.length]); }
  move(b: number) {
    const s = this.sheet, a = this.at; if (!s || !a) return; const dx = b === B.Left ? -1 : b === B.Right ? 1 : 0, dy = b === B.Up ? -1 : b === B.Down ? 1 : 0;
    if (dx && a instanceof HTMLInputElement && a.type === 'range') { a.value = String(Number(a.value) + dx * Number(a.step) * Number(a.dataset.nudge ?? 2)); a.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (this.slide(s, a, dy)) return; /* where a neighbour is not the nearest thing but the obvious one, it is named */ const wide = matchMedia('(min-width: 800px)').matches, target = dx > 0 ? ((wide && a.dataset.navRightWide) || a.dataset.navRight) : dx < 0 && wide ? a.dataset.navLeftWide : undefined; const named = target ? s.querySelector<HTMLElement>(target) : null, best = named && named.offsetWidth > 0 ? named : this.next(s, a, dx, dy); if (best) this.mark(best); else if (dy) this.scroll(dy * 120);
  }
  /** Below a row of tabs there may be a list with nothing in it to press: up and down read through it instead. */
  private slide(s: HTMLElement, a: HTMLElement, dy: number) { const l = s.querySelector<HTMLElement>('[data-scroll]'); if (!dy || !l || !a.closest('[role=tablist]') || l.scrollHeight <= l.clientHeight + 2 || (dy < 0 && l.scrollTop <= 0)) return false; l.scrollTop += dy * 110; return true; }
  private next(s: HTMLElement, a: HTMLElement, dx: number, dy: number): HTMLElement | null {
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best: HTMLElement | null = null, bs = 1e9;
    for (const e of this.items(s)) { if (e === a) continue; const q = e.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy, along = x * dx + y * dy; if (along < 4) continue; const gap = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), off = Math.abs(dx ? y : x), score = along + gap * 4 + off * 0.35; if (score < bs) { bs = score; best = e; } }
    return best;
  }
  scroll(px: number) { let e = this.at?.parentElement ?? this.sheet; while (e && e !== this.sheet?.parentElement) { if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop += px; return; } e = e.parentElement; } this.sheet?.querySelector<HTMLElement>('[data-scroll]')?.scrollBy(0, px); }
}
