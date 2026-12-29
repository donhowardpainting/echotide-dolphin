import { B } from '../core/Pad';

/** Getting about a sheet of buttons with a D-pad: the marked one moves to its nearest neighbour that way, and A presses it. */
export class PadNav {
  private at: HTMLElement | null = null; private sheet: HTMLElement | null = null;
  private items(s: HTMLElement) { return [...s.querySelectorAll<HTMLElement>('button, input[type=range]')].filter((e) => !(e as HTMLButtonElement).disabled && e.offsetWidth > 0); }
  /** Follow whichever sheet is open, starting from wherever you are in it. */
  watch(s: HTMLElement | null, on: boolean) {
    if (!on) s = null; if (s !== this.sheet) { this.sheet = s; this.mark(null); if (s) this.mark(s.querySelector<HTMLElement>('[data-nav-first], .here, [aria-pressed="true"]') ?? this.items(s)[0] ?? null); } else if (s && !(this.at?.isConnected && this.at.offsetWidth)) this.mark(this.items(s)[0] ?? null);
  }
  private mark(e: HTMLElement | null) { if (this.at === e) return; this.at?.classList.remove('xfocus'); this.at = e; e?.classList.add('xfocus'); e?.scrollIntoView({ block: 'nearest' }); }
  press() { this.at?.click(); }
  move(b: number) {
    const s = this.sheet, a = this.at; if (!s || !a) return; const dx = b === B.Left ? -1 : b === B.Right ? 1 : 0, dy = b === B.Up ? -1 : b === B.Down ? 1 : 0;
    if (dx && a instanceof HTMLInputElement) { a.value = String(Number(a.value) + dx * Number(a.step) * 2); a.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (this.slide(s, a, dy)) return; const best = this.next(s, a, dx, dy); if (best) this.mark(best);
  }
  /** The same for arrow keys, which move the browser's own focus. */
  walk(s: HTMLElement, b: number) { const f = document.activeElement as HTMLElement | null, a = f && s.contains(f) ? f : null; if (a && this.slide(s, a, b === B.Up ? -1 : b === B.Down ? 1 : 0)) return; const to = a ? this.next(s, a, b === B.Left ? -1 : b === B.Right ? 1 : 0, b === B.Up ? -1 : b === B.Down ? 1 : 0) : s.querySelector<HTMLElement>('[data-nav-first]') ?? this.items(s)[0]; to?.focus(); }
  /** Below a row of tabs there may be a list with nothing in it to press: up and down read through it instead. */
  private slide(s: HTMLElement, a: HTMLElement, dy: number) { const l = s.querySelector<HTMLElement>('[data-scroll]'); if (!dy || !l || !a.closest('[role=tablist]') || l.scrollHeight <= l.clientHeight + 2 || (dy < 0 && l.scrollTop <= 0)) return false; l.scrollTop += dy * 110; return true; }
  private next(s: HTMLElement, a: HTMLElement, dx: number, dy: number): HTMLElement | null {
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best: HTMLElement | null = null, bs = 1e9;
    for (const e of this.items(s)) { if (e === a) continue; const q = e.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy, along = x * dx + y * dy; if (along < 4) continue; const gap = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), off = Math.abs(dx ? y : x), score = along + gap * 4 + off * 0.35; if (score < bs) { bs = score; best = e; } }
    return best;
  }
  scroll(px: number) { let e = this.at?.parentElement ?? this.sheet; while (e && e !== this.sheet?.parentElement) { if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop += px; return; } e = e.parentElement; } this.sheet?.querySelector<HTMLElement>('[data-scroll]')?.scrollBy(0, px); }
}
